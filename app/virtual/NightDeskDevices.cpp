#include "Bus.h"
#include <dshow.h>
#include <stdlib.h>
extern "C" void __cxa_pure_virtual(){abort();}


const GUID Camera={0x86187148,0xfa90,0x4209,{0x88,0xbc,0xea,0x1d,0x29,0xd3,0x69,0x17}};
const GUID Microphone={0x38b368ac,0xb12a,0x44b0,{0xbf,0x16,0x78,0x99,0x95,0x3d,0xe9,0x87}};
static LONG objects;
struct Object {
 LONG refs=1;
 Object(){InterlockedIncrement(&objects);}
 ~Object(){InterlockedDecrement(&objects);}
 static void *operator new(size_t n){return HeapAlloc(GetProcessHeap(),HEAP_ZERO_MEMORY|HEAP_GENERATE_EXCEPTIONS,n);}
 static void operator delete(void *p){HeapFree(GetProcessHeap(),0,p);}
};
#define REFS ULONG STDMETHODCALLTYPE AddRef() override{return InterlockedIncrement(&refs);} \
 ULONG STDMETHODCALLTYPE Release() override{LONG n=InterlockedDecrement(&refs);if(!n)delete this;return n;}
constexpr REFERENCE_TIME FRAME_TIME=400000,AUDIO_TIME=200000;
static void freeType(AM_MEDIA_TYPE *mt){
 if(mt->pUnk)mt->pUnk->Release();
 CoTaskMemFree(mt->pbFormat);CoTaskMemFree(mt);
}
struct Reader{
 HANDLE mapping=nullptr;
 const Bus *bus=nullptr;
 LONG audio=0,generation=-1;
 bool buffering=true;
 ~Reader(){if(bus)UnmapViewOfFile(bus);if(mapping)CloseHandle(mapping);}
 bool open(){
  if(!mapping)mapping=OpenFileMappingW(FILE_MAP_READ,FALSE,BUS_NAME);
  if(mapping&&!bus)bus=static_cast<const Bus*>(MapViewOfFile(mapping,FILE_MAP_READ,0,0,sizeof(Bus)));
  return bus!=nullptr;
 }
 bool sample(bool video,int width,BYTE *target){
  if(!open()||!(bus->active&(video?1:2))){buffering=true;audio=0;return false;}
  if(generation!=bus->generation){generation=bus->generation;buffering=true;audio=0;}
  if(video){
   LONG seq=bus->videoSequence;
   DWORD last=bus->videoTime;
   if(!seq||width!=bus->width||GetTickCount()-last>700)return false;
   memcpy(target,bus->pixels[seq&1],VIDEO_BYTES);
   return bus->active&&bus->generation==generation&&bus->videoSequence-seq<=1;
  }
  LONG seq=bus->audioSequence;
  DWORD last=bus->audioTime;
  if(!seq||GetTickCount()-last>320){buffering=true;return false;}
  // Every graph has an independent read position. Reconnect near live after a stall.
  constexpr int lead=8; // 160 ms covers browser scheduling and capture startup jitter.
  if(buffering||seq-audio>18){if(seq-audio<lead)return false;audio=seq-lead;buffering=false;}
  if(audio>=seq){buffering=true;return false;}
  memcpy(target,bus->pcm[audio%BLOCKS],PCM_BYTES);audio++;
  return (bus->active&2)&&generation==bus->generation;
 }
};
struct Source;
template<class E,class T> struct Enumeration final: E,Object{
 Source *source;
 ULONG pos=0;
 Enumeration(Source *s,ULONG p=0);
 ~Enumeration();
 REFS
 HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id,void **p) override{
  if(!p)return E_POINTER;
  *p=(id==IID_IUnknown||id==__uuidof(E))?static_cast<E*>(this):nullptr;
  if(!*p)return E_NOINTERFACE;AddRef();return S_OK;
 }
 HRESULT STDMETHODCALLTYPE Next(ULONG count,T **dest,ULONG *fetched) override;
 HRESULT STDMETHODCALLTYPE Skip(ULONG n) override{ULONG old=pos;pos=n?1:pos;return n>1-old?S_FALSE:S_OK;}
 HRESULT STDMETHODCALLTYPE Reset() override{pos=0;return S_OK;}
 HRESULT STDMETHODCALLTYPE Clone(E **p) override{if(!p)return E_POINTER;*p=new Enumeration(source,pos);return S_OK;}
};
using Pins=Enumeration<IEnumPins,IPin>;
using Types=Enumeration<IEnumMediaTypes,AM_MEDIA_TYPE>;
struct Source final: IBaseFilter,IPin,IAMStreamConfig,IKsPropertySet,Object {
 bool video;
 int width=1280,height=720;
 FILTER_STATE state=State_Stopped;
 IFilterGraph *graph=nullptr;
 IReferenceClock *clock=nullptr;
 WCHAR name[128]={};
 IPin *peer=nullptr;
 IMemInputPin *input=nullptr;
 IMemAllocator *allocator=nullptr;
 HANDLE stop=CreateEventW(nullptr,TRUE,FALSE,nullptr),worker=nullptr;
 REFERENCE_TIME start=0;
 Source(bool v):video(v){
  lstrcpyW(name,v?L"NightDesk Camera":L"NightDesk Microphone");
  Reader r;
  if(v&&r.open()&&(r.bus->active&1)&&r.bus->width==720){width=720;height=1280;}
 }
 ~Source(){Stop();Disconnect();if(clock)clock->Release();CloseHandle(stop);}
 REFS
 HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id,void **p) override{
  if(!p)return E_POINTER;
  if(id==IID_IUnknown||id==IID_IPersist||id==IID_IMediaFilter||id==IID_IBaseFilter)*p=static_cast<IBaseFilter*>(this);
  else if(id==IID_IPin)*p=static_cast<IPin*>(this);
  else if(id==IID_IAMStreamConfig)*p=static_cast<IAMStreamConfig*>(this);
  else if(id==IID_IKsPropertySet)*p=static_cast<IKsPropertySet*>(this);
  else{*p=nullptr;return E_NOINTERFACE;}
  AddRef();return S_OK;
 }
 HRESULT STDMETHODCALLTYPE GetClassID(CLSID *id) override{if(!id)return E_POINTER;*id=video?Camera:Microphone;return S_OK;}
 HRESULT STDMETHODCALLTYPE GetState(DWORD,FILTER_STATE *p) override{
  if(!p)return E_POINTER;*p=state;return state==State_Paused?VFW_S_CANT_CUE:S_OK;
 }
 HRESULT STDMETHODCALLTYPE SetSyncSource(IReferenceClock *p) override{
  if(p)p->AddRef();if(clock)clock->Release();clock=p;return S_OK;
 }
 HRESULT STDMETHODCALLTYPE GetSyncSource(IReferenceClock **p) override{
  if(!p)return E_POINTER;*p=clock;if(clock)clock->AddRef();return S_OK;
 }
 HRESULT STDMETHODCALLTYPE EnumPins(IEnumPins **p) override{if(!p)return E_POINTER;*p=new Pins(this);return S_OK;}
 HRESULT STDMETHODCALLTYPE FindPin(LPCWSTR id,IPin **p) override{
  if(!id||!p)return E_POINTER;*p=nullptr;
  if(lstrcmpW(id,L"Capture"))return VFW_E_NOT_FOUND;*p=this;AddRef();return S_OK;
 }
 HRESULT STDMETHODCALLTYPE QueryFilterInfo(FILTER_INFO *p) override{
  if(!p)return E_POINTER;lstrcpynW(p->achName,name,128);p->pGraph=graph;if(graph)graph->AddRef();return S_OK;
 }
 HRESULT STDMETHODCALLTYPE JoinFilterGraph(IFilterGraph *g,LPCWSTR s) override{graph=g;if(s)lstrcpynW(name,s,128);return S_OK;}
 HRESULT STDMETHODCALLTYPE QueryVendorInfo(LPWSTR *p) override{if(p)*p=nullptr;return E_NOTIMPL;}
 HRESULT STDMETHODCALLTYPE Pause() override{Stop();state=State_Paused;return S_OK;}
 HRESULT STDMETHODCALLTYPE Stop() override{
  if(worker){
   SetEvent(stop);allocator->Decommit();
   WaitForSingleObject(worker,INFINITE);CloseHandle(worker);worker=nullptr;
  }
  state=State_Stopped;return S_OK;
 }
 HRESULT STDMETHODCALLTYPE Run(REFERENCE_TIME t) override{
  if(state==State_Running)return S_OK;
  if(!input)return VFW_E_NOT_CONNECTED;
  HRESULT hr=allocator->Commit();if(FAILED(hr))return hr;
  start=t;ResetEvent(stop);
  worker=CreateThread(nullptr,0,output,this,0,nullptr);
  if(!worker){allocator->Decommit();return E_FAIL;}
  state=State_Running;return S_OK;
 }
 static DWORD WINAPI output(void *opaque){
  Source *s=static_cast<Source*>(opaque);
  HRESULT init=CoInitializeEx(nullptr,COINIT_MULTITHREADED);
  s->send();if(SUCCEEDED(init))CoUninitialize();return 0;
 }
 void send(){
  Reader r;
  REFERENCE_TIME step=video?FRAME_TIME:AUDIO_TIME,at=0,first=0;
  if(clock&&SUCCEEDED(clock->GetTime(&first)))at=first>start?first-start:0;
  LARGE_INTEGER freq,base,now;QueryPerformanceFrequency(&freq);QueryPerformanceCounter(&base);
  REFERENCE_TIME due=0;
  bool firstSample=true;
  for(;;){
   QueryPerformanceCounter(&now);
   auto elapsed=(now.QuadPart-base.QuadPart)*10000000/freq.QuadPart;
   if(elapsed>due+2*step){due=elapsed;firstSample=true;}
   if(WaitForSingleObject(stop,due>elapsed?DWORD((due-elapsed+9999)/10000):0)!=WAIT_TIMEOUT)break;
   IMediaSample *sample=nullptr;
   if(FAILED(allocator->GetBuffer(&sample,nullptr,nullptr,0)))break;
   BYTE *p=nullptr;long len=video?VIDEO_BYTES:PCM_BYTES;
   if(sample->GetSize()<len||FAILED(sample->GetPointer(&p))){sample->Release();break;}
   if(!r.sample(video,width,p))ZeroMemory(p,len);
   REFERENCE_TIME t=at+due,end=t+step;due+=step;
   sample->SetActualDataLength(len);sample->SetTime(&t,&end);sample->SetSyncPoint(TRUE);
   sample->SetDiscontinuity(firstSample);firstSample=false;
   HRESULT result=input->Receive(sample);sample->Release();
   if(result!=S_OK)break;
  }
 }
 HRESULT format(AM_MEDIA_TYPE *m){
  if(!m)return E_POINTER;*m={};
  m->majortype=video?MEDIATYPE_Video:MEDIATYPE_Audio;
  m->subtype=video?MEDIASUBTYPE_RGB24:MEDIASUBTYPE_PCM;
  m->formattype=video?FORMAT_VideoInfo:FORMAT_WaveFormatEx;
  m->bFixedSizeSamples=TRUE;m->lSampleSize=video?VIDEO_BYTES:4;
  m->cbFormat=video?sizeof(VIDEOINFOHEADER):sizeof(WAVEFORMATEX);
  m->pbFormat=static_cast<BYTE*>(CoTaskMemAlloc(m->cbFormat));
  if(!m->pbFormat)return E_OUTOFMEMORY;
  ZeroMemory(m->pbFormat,m->cbFormat);
  if(video){
   auto v=reinterpret_cast<VIDEOINFOHEADER*>(m->pbFormat);
   v->AvgTimePerFrame=FRAME_TIME;v->dwBitRate=VIDEO_BYTES*8*25;
   auto &b=v->bmiHeader;b.biSize=sizeof(b);b.biWidth=width;b.biHeight=height;
   b.biPlanes=1;b.biBitCount=24;b.biCompression=BI_RGB;b.biSizeImage=VIDEO_BYTES;
  }else *reinterpret_cast<WAVEFORMATEX*>(m->pbFormat)={WAVE_FORMAT_PCM,2,48000,192000,4,16,0};
  return S_OK;
 }
 HRESULT STDMETHODCALLTYPE GetFormat(AM_MEDIA_TYPE **p) override{
  if(!p)return E_POINTER;*p=static_cast<AM_MEDIA_TYPE*>(CoTaskMemAlloc(sizeof(AM_MEDIA_TYPE)));
  if(!*p)return E_OUTOFMEMORY;
  HRESULT hr=format(*p);if(FAILED(hr)){CoTaskMemFree(*p);*p=nullptr;}return hr;
 }
 HRESULT STDMETHODCALLTYPE SetFormat(AM_MEDIA_TYPE *m) override{return QueryAccept(m)==S_OK?S_OK:VFW_E_INVALIDMEDIATYPE;}
 HRESULT STDMETHODCALLTYPE GetNumberOfCapabilities(int *count,int *size) override{
  if(!count||!size)return E_POINTER;*count=1;*size=video?sizeof(VIDEO_STREAM_CONFIG_CAPS):sizeof(AUDIO_STREAM_CONFIG_CAPS);return S_OK;
 }
 HRESULT STDMETHODCALLTYPE GetStreamCaps(int i,AM_MEDIA_TYPE **p,BYTE *caps) override{
  if(!p||!caps)return E_POINTER;if(i)return S_FALSE;
  if(video){
   auto &c=*reinterpret_cast<VIDEO_STREAM_CONFIG_CAPS*>(caps);c={};c.guid=FORMAT_VideoInfo;
   c.InputSize=c.MinCroppingSize=c.MaxCroppingSize=c.MinOutputSize=c.MaxOutputSize=SIZE{width,height};
   c.MinFrameInterval=c.MaxFrameInterval=FRAME_TIME;c.MinBitsPerSecond=c.MaxBitsPerSecond=VIDEO_BYTES*8*25;
  }else{
   auto &c=*reinterpret_cast<AUDIO_STREAM_CONFIG_CAPS*>(caps);c={};c.guid=FORMAT_WaveFormatEx;
   c.MinimumChannels=c.MaximumChannels=2;c.MinimumBitsPerSample=c.MaximumBitsPerSample=16;
   c.MinimumSampleFrequency=c.MaximumSampleFrequency=48000;
  }
  return GetFormat(p);
 }
 HRESULT STDMETHODCALLTYPE QueryAccept(const AM_MEDIA_TYPE *m) override{
  if(!m||!m->pbFormat)return S_FALSE;
  if(video){
   if(m->majortype!=MEDIATYPE_Video||m->subtype!=MEDIASUBTYPE_RGB24||m->formattype!=FORMAT_VideoInfo||m->cbFormat<sizeof(VIDEOINFOHEADER))return S_FALSE;
   auto &b=reinterpret_cast<VIDEOINFOHEADER*>(m->pbFormat)->bmiHeader;
   return b.biWidth==width&&b.biHeight==height&&b.biBitCount==24&&b.biCompression==BI_RGB?S_OK:S_FALSE;
  }
  if(m->majortype!=MEDIATYPE_Audio||m->subtype!=MEDIASUBTYPE_PCM||m->formattype!=FORMAT_WaveFormatEx||m->cbFormat<16)return S_FALSE;
  auto a=reinterpret_cast<WAVEFORMATEX*>(m->pbFormat);
  return a->wFormatTag==WAVE_FORMAT_PCM&&a->nChannels==2&&a->nSamplesPerSec==48000&&a->wBitsPerSample==16?S_OK:S_FALSE;
 }

 HRESULT STDMETHODCALLTYPE Connect(IPin *to,const AM_MEDIA_TYPE *request) override{
  if(!to)return E_POINTER;if(peer)return VFW_E_ALREADY_CONNECTED;
  AM_MEDIA_TYPE *m=nullptr;HRESULT hr=GetFormat(&m);if(FAILED(hr))return hr;
  if(request&&((request->majortype!=GUID_NULL&&request->majortype!=m->majortype)||
    (request->subtype!=GUID_NULL&&request->subtype!=m->subtype)||
    (request->pbFormat&&QueryAccept(request)!=S_OK))){freeType(m);return VFW_E_TYPE_NOT_ACCEPTED;}
  hr=to->ReceiveConnection(this,m);freeType(m);if(FAILED(hr))return hr;
  peer=to;peer->AddRef();
  hr=peer->QueryInterface(IID_PPV_ARGS(&input));
  if(SUCCEEDED(hr)&&FAILED(input->GetAllocator(&allocator)))
   hr=CoCreateInstance(CLSID_MemoryAllocator,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&allocator));
  if(SUCCEEDED(hr)){
   ALLOCATOR_PROPERTIES need={4,LONG(video?VIDEO_BYTES:PCM_BYTES),1,0},actual={};
   hr=allocator->SetProperties(&need,&actual);
   if(SUCCEEDED(hr)&&actual.cbBuffer<need.cbBuffer)hr=E_FAIL;
   if(SUCCEEDED(hr))hr=input->NotifyAllocator(allocator,FALSE);
  }
  if(FAILED(hr)){to->Disconnect();Disconnect();}
  return hr;
 }
 HRESULT STDMETHODCALLTYPE ReceiveConnection(IPin*,const AM_MEDIA_TYPE*) override{return VFW_E_INVALID_DIRECTION;}
 HRESULT STDMETHODCALLTYPE Disconnect() override{
  if(!peer)return S_FALSE;if(worker)return VFW_E_NOT_STOPPED;
  if(allocator){allocator->Release();allocator=nullptr;}
  if(input){input->Release();input=nullptr;}
  peer->Release();peer=nullptr;return S_OK;
 }
 HRESULT STDMETHODCALLTYPE ConnectedTo(IPin **p) override{if(!p)return E_POINTER;*p=peer;if(!peer)return VFW_E_NOT_CONNECTED;peer->AddRef();return S_OK;}
 HRESULT STDMETHODCALLTYPE ConnectionMediaType(AM_MEDIA_TYPE *p) override{return peer?format(p):VFW_E_NOT_CONNECTED;}
 HRESULT STDMETHODCALLTYPE QueryPinInfo(PIN_INFO *p) override{
  if(!p)return E_POINTER;p->pFilter=this;AddRef();p->dir=PINDIR_OUTPUT;lstrcpyW(p->achName,L"Capture");return S_OK;
 }
 HRESULT STDMETHODCALLTYPE QueryDirection(PIN_DIRECTION *p) override{if(!p)return E_POINTER;*p=PINDIR_OUTPUT;return S_OK;}
 HRESULT STDMETHODCALLTYPE QueryId(LPWSTR *p) override{
  if(!p)return E_POINTER;*p=static_cast<LPWSTR>(CoTaskMemAlloc(sizeof(L"Capture")));if(!*p)return E_OUTOFMEMORY;lstrcpyW(*p,L"Capture");return S_OK;
 }
 HRESULT STDMETHODCALLTYPE EnumMediaTypes(IEnumMediaTypes **p) override{if(!p)return E_POINTER;*p=new Types(this);return S_OK;}
 HRESULT STDMETHODCALLTYPE QueryInternalConnections(IPin**,ULONG*) override{return E_NOTIMPL;}
 HRESULT STDMETHODCALLTYPE EndOfStream() override{return E_UNEXPECTED;}
 HRESULT STDMETHODCALLTYPE BeginFlush() override{return E_UNEXPECTED;}
 HRESULT STDMETHODCALLTYPE EndFlush() override{return E_UNEXPECTED;}
 HRESULT STDMETHODCALLTYPE NewSegment(REFERENCE_TIME,REFERENCE_TIME,double) override{return E_UNEXPECTED;}
 HRESULT STDMETHODCALLTYPE QuerySupported(REFGUID set,DWORD id,DWORD *support) override{
  if(!support)return E_POINTER;
  if(set!=AMPROPSETID_Pin||id!=AMPROPERTY_PIN_CATEGORY)return E_NOTIMPL;
  *support=KSPROPERTY_SUPPORT_GET;return S_OK;
 }
 HRESULT STDMETHODCALLTYPE Set(REFGUID,DWORD,LPVOID,DWORD,LPVOID,DWORD) override{return E_NOTIMPL;}
 HRESULT STDMETHODCALLTYPE Get(REFGUID set,DWORD id,LPVOID,DWORD,LPVOID data,DWORD n,DWORD *returned) override{
  if(set!=AMPROPSETID_Pin||id!=AMPROPERTY_PIN_CATEGORY)return E_NOTIMPL;
  if(returned)*returned=sizeof(GUID);
  if(!data)return returned?S_OK:E_POINTER;
  if(n<sizeof(GUID))return E_INVALIDARG;
  memcpy(data,&PIN_CATEGORY_CAPTURE,sizeof(GUID));return S_OK;
 }
};
template<class E,class T> Enumeration<E,T>::Enumeration(Source *s,ULONG p):source(s),pos(p){source->AddRef();}
template<class E,class T> Enumeration<E,T>::~Enumeration(){source->Release();}
template<class E,class T> HRESULT Enumeration<E,T>::Next(ULONG n,T **dest,ULONG *got){
 if(!dest||(!got&&n>1))return E_POINTER;
 if(got)*got=0;if(!n)return S_OK;if(pos)return S_FALSE;
 if constexpr(__is_same(T,AM_MEDIA_TYPE)){
  HRESULT hr=source->GetFormat(dest);if(FAILED(hr))return hr;
 }else{*dest=static_cast<IPin*>(source);source->AddRef();}
 pos=1;if(got)*got=1;return n==1?S_OK:S_FALSE;
}
struct Factory final:IClassFactory,Object{
 bool video;
 Factory(bool v):video(v){}
 REFS
 HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id,void **p) override{
  if(!p)return E_POINTER;*p=nullptr;
  if(id!=IID_IUnknown&&id!=IID_IClassFactory)return E_NOINTERFACE;
  *p=static_cast<IClassFactory*>(this);AddRef();return S_OK;
 }
 HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown *outer,REFIID id,void **p) override{
  if(outer)return CLASS_E_NOAGGREGATION;
  auto source=new Source(video);HRESULT hr=source->QueryInterface(id,p);source->Release();return hr;
 }
 HRESULT STDMETHODCALLTYPE LockServer(BOOL lock) override{if(lock)InterlockedIncrement(&objects);else InterlockedDecrement(&objects);return S_OK;}
};
extern "C" __declspec(dllexport) HRESULT WINAPI DllGetClassObject(REFCLSID cls,REFIID id,void **p){
 if(cls!=Camera&&cls!=Microphone)return CLASS_E_CLASSNOTAVAILABLE;
 auto f=new Factory(cls==Camera);HRESULT hr=f->QueryInterface(id,p);f->Release();return hr;
}
extern "C" __declspec(dllexport) HRESULT WINAPI DllCanUnloadNow(){return objects?S_FALSE:S_OK;}
