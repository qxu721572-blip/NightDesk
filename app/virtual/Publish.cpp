#include "Bus.h"
#include <wincodec.h>
#include <stdio.h>
#include <stdlib.h>

static BYTE jpeg[3200000], topDown[VIDEO_BYTES];
static bool readPipe(void *to,DWORD size){
 auto p=static_cast<BYTE*>(to);
 while(size){
  DWORD got;
  if(!ReadFile(GetStdHandle(STD_INPUT_HANDLE),p,size,&got,nullptr)||!got)return false;
  p+=got;size-=got;
 }
 return true;
}
static bool decode(IWICImagingFactory *factory,DWORD length,Bus *bus){
 IWICStream *stream=nullptr;
 IWICBitmapDecoder *decoder=nullptr;
 IWICBitmapFrameDecode *frame=nullptr;
 IWICFormatConverter *converter=nullptr;
 UINT w=0,h=0;
 bool ok=SUCCEEDED(factory->CreateStream(&stream))&&
  SUCCEEDED(stream->InitializeFromMemory(jpeg,length))&&
  SUCCEEDED(factory->CreateDecoder(GUID_ContainerFormatJpeg,nullptr,&decoder))&&
  SUCCEEDED(decoder->Initialize(stream,WICDecodeMetadataCacheOnDemand))&&
  SUCCEEDED(decoder->GetFrame(0,&frame))&&SUCCEEDED(frame->GetSize(&w,&h))&&
  w==UINT(bus->width)&&h==(w==720?1280:720)&&
  SUCCEEDED(factory->CreateFormatConverter(&converter))&&
  SUCCEEDED(converter->Initialize(frame,GUID_WICPixelFormat24bppBGR,WICBitmapDitherTypeNone,nullptr,0,WICBitmapPaletteTypeCustom))&&
  SUCCEEDED(converter->CopyPixels(nullptr,w*3,VIDEO_BYTES,topDown));
 if(converter)converter->Release();
 if(frame)frame->Release();
 if(decoder)decoder->Release();
 if(stream)stream->Release();
 if(!ok)return false;
 // DirectShow RGB24 bitmaps are bottom-up. Publish only after the entire back buffer is ready.
 auto target=bus->pixels[(bus->videoSequence+1)&1];
 for(UINT y=0;y<h;y++)memcpy(target+y*w*3,topDown+(h-1-y)*w*3,w*3);
 bus->videoTime=GetTickCount();
 InterlockedIncrement(&bus->videoSequence);
 return true;
}
int main(int argc,char **argv){
 if(argc!=3)return 2;
 int flags=atoi(argv[1]),width=atoi(argv[2]);
 if(flags<1||flags>3||(width!=720&&width!=1280))return 2;
 HANDLE owner=CreateMutexW(nullptr,TRUE,L"Local\\NightDesk.Capture.7ee43f99.Publisher");
 if(!owner||GetLastError()==ERROR_ALREADY_EXISTS)return 3;
 if(FAILED(CoInitializeEx(nullptr,COINIT_MULTITHREADED)))return 4;
 IWICImagingFactory *factory=nullptr;
 if((flags&1)&&FAILED(CoCreateInstance(CLSID_WICImagingFactory,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&factory))))return 4;
 HANDLE mapping=CreateFileMappingW(INVALID_HANDLE_VALUE,nullptr,PAGE_READWRITE,0,sizeof(Bus),BUS_NAME);
 auto bus=static_cast<Bus*>(MapViewOfFile(mapping,FILE_MAP_WRITE,0,0,sizeof(Bus)));
 if(!bus)return 5;
 InterlockedExchange(&bus->active,0);
 InterlockedIncrement(&bus->generation);
 bus->width=width;
 bus->videoSequence=0;bus->audioSequence=0;
 bus->videoTime=0;bus->audioTime=0;
 InterlockedExchange(&bus->active,flags);
 puts("READY");fflush(stdout);
 DWORD header[2];
 int result=0;
 while(readPipe(header,sizeof(header))){
  DWORD type=header[0],size=header[1];
  if(type==1&&(flags&1)&&size&&size<=sizeof(jpeg)){
   if(!readPipe(jpeg,size)||!decode(factory,size,bus)){result=6;break;}
  }else if(type==2&&(flags&2)&&size==PCM_BYTES){
   if(!readPipe(bus->pcm[bus->audioSequence%BLOCKS],size)){result=7;break;}
   bus->audioTime=GetTickCount();
   InterlockedIncrement(&bus->audioSequence);
  }else{result=8;break;}
 }
 InterlockedExchange(&bus->active,0);
 ZeroMemory(bus->pcm,sizeof(bus->pcm));ZeroMemory(bus->pixels,sizeof(bus->pixels));
 UnmapViewOfFile(bus);CloseHandle(mapping);
 if(factory)factory->Release();
 CoUninitialize();
 ReleaseMutex(owner);CloseHandle(owner);
 return result;
}
