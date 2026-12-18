// Only the embedded Android page receives this one-origin MessagePort. Ordinary
// browsers keep the independent recorder, screen handoff and WHIP controls.
function base64Bytes(bytes){
 let text='';
 for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(text)
}
const processorSource=`
class ProgramTap extends AudioWorkletProcessor{
 constructor(){super();this.block=new Int16Array(2048);this.count=0}
 process(inputs){
   const [l,r=l]=inputs[0];
   if(!l)return true;
   for(let i=0;i<l.length;i++){
     this.block[this.count++]=Math.round(Math.min(1,Math.max(-1,l[i]))*32767);
     this.block[this.count++]=Math.round(Math.min(1,Math.max(-1,r[i]))*32767);
     if(this.count===2048){
       const time=currentFrame+i+1-1024,buffer=this.block.buffer;
       this.port.postMessage({time,buffer},[buffer]);
       this.block=new Int16Array(2048);this.count=0
     }
   }
   return true
 }
}
registerProcessor('nightdesk-tap',ProgramTap)`;
let processorReady;
async function phoneTap(context){
 if(!processorReady){
   const path=URL.createObjectURL(new Blob([processorSource],{type:'text/javascript'}));
   try{await context.audioWorklet.addModule(path);processorReady=true}
   finally{URL.revokeObjectURL(path)}
 }
 return new AudioWorkletNode(context,'nightdesk-tap',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]})
}
export function phoneHost(ready,notice,error){
 let port,saving,session,serial=0;
 const post=(op,fields={})=>port.postMessage(JSON.stringify({op,...fields}));
 function finishSave(reason){
   if(!saving)return;
   const task=saving;
   saving=null;ready('saved');
   if(reason)task.reject(Error(reason));else task.resolve()
 }
 async function sendPart(){
   if(!saving)return;
   const {clip,offset}=saving;
   if(offset>=clip.size){post('saveEnd');return}
   try{
     const bytes=new Uint8Array(await clip.slice(offset,offset+196608).arrayBuffer());
     saving.offset+=bytes.length;post('saveChunk',{data:base64Bytes(bytes)})
   }catch{post('saveCancel');finishSave('文件读取中断，请重试。')}
 }
 if(location.origin==='https://appassets.androidplatform.net'&&window===window.top){
   window.addEventListener('message',e=>{
     if(port||e.data!=='nightdesk-host'||!e.ports.length)return;
     port=e.ports[0];port.onmessage=evt=>{
       const {op,id,detail}=JSON.parse(evt.data);
       if(op==='issue')error(detail);
       if(op==='saveNext')sendPart();
       if(op==='saveOK'||op==='saveError'){finishSave(op==='saveError'?detail:'');if(op==='saveOK')notice(detail)}
       if(id&&id===session?.id)session.receive(op,detail)
     };
     ready('android')
   })
 }
 return {
   get active(){return !!port},
   awake(on){if(port)post('awake',{on})},
   screen(on){if(port)post('screen',{on})},
   save(clip){
     if(saving)throw Error('上一份文件正在保存。');
     return new Promise((resolve,reject)=>{
       saving={clip,offset:0,resolve,reject};ready('saving');post('saveStart',{mime:clip.type})
     })
   },
   async publish(server,key,canvas,mixer,report,done){
     if(!port||session)throw Error('请先结束当前推流。');
     const a=mixer.audio,hz=a.sampleRate;
     if(!window.VideoEncoder||!a.audioWorklet||!window.VideoFrame||![44100,48000].includes(hz))
       throw Error('手机缺少直推需要的音视频编码能力。请更新 Android 系统 WebView 或使用屏幕采集。');
     const {width,height}=canvas;
     const {supported,config}=await VideoEncoder.isConfigSupported({codec:'avc1.42E01F',width,height,
       avc:{format:'avc'},latencyMode:'realtime',framerate:24,bitrate:2300000});
     if(!supported)throw Error('当前手机不支持 720p H.264 直推，请使用下方的屏幕采集。');
     const tap=await phoneTap(a);
     const id=String(++serial);
     let encoder,timer,watch,started=false,stopped=false,origin=0,lastKey=-2100,lastVideo=-100,lastSound=-100;
     const emit=(op,fields={})=>post(op,{id,...fields});
     function stop(reason='',local=true){
       if(stopped)return;
       stopped=true;session=null;clearTimeout(watch);clearInterval(timer);
       if(local)emit('stop');
       if(encoder&&encoder.state!=='closed')encoder.close();
       tap.port.close();
       if(started){mixer.meter.disconnect(tap);tap.disconnect()}
       done(reason)
     }
     function begin(){
       origin=a.currentTime;
       encoder=new VideoEncoder({
         output:(chunk,metadata)=>{
           if(stopped)return;
           const ms=Math.max(0,Math.round(chunk.timestamp/1000));
           const desc=metadata.decoderConfig?.description;
           if(desc)emit('avcc',{ms,data:base64Bytes(new Uint8Array(desc))});
           const b=new Uint8Array(chunk.byteLength);chunk.copyTo(b);
           emit('avc',{ms,key:chunk.type==='key',data:base64Bytes(b)});
           lastVideo=ms
         },
         error:()=>stop('手机的 H.264 编码器已中断。')
       });
       encoder.configure(config);
       tap.port.onmessage=e=>{
         if(stopped)return;
         lastSound=Math.max(0,Math.round(1000*(e.data.time/hz-origin)));
         emit('pcm',{ms:lastSound,data:base64Bytes(new Uint8Array(e.data.buffer))})
       };
       mixer.meter.connect(tap);tap.connect(a.destination);started=true;
       const paint=()=>{
         const ms=Math.round(1000*(a.currentTime-origin));
         if(a.state!=='running'||ms-lastVideo>4500||ms-lastSound>4500){
           stop('采集不到连续音画，已停止发送。请保持前台运行。');return
         }
         if(encoder.encodeQueueSize>2)return;
         try{
           const frame=new VideoFrame(canvas,{timestamp:ms*1000});
           const keyFrame=ms-lastKey>=1950;
           try{encoder.encode(frame,{keyFrame})}finally{frame.close()}
           if(keyFrame)lastKey=ms
         }catch{stop('无法编码当前画面。')}
       };
       timer=setInterval(paint,1000/24);paint();
       watch=setTimeout(()=>stop('未能确认音画输出，已停止推流。'),8500)
     }
     session={id,receive(op,detail){
       if(op==='ready'){
         report('服务已接受发布，正在发送音画…',false);
         try{begin()}catch{stop('无法启动手机编码器，请改用屏幕采集。')}
       }
       if(op==='media'){clearTimeout(watch);report('正在向 RTMP 服务发送节目。请在平台核对实际播出。',true)}
       if(op==='ended')stop(detail,false)
     }};
     emit('publish',{server,key,width,height,hz,mic:!!mixer.mic});
     return ()=>stop()
   }
 }
}
