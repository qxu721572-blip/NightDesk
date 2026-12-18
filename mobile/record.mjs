import {stopTracks} from './audio.mjs';

const limit=96*1024*1024;
export function takeVideo(stream,done,report){
 let recorder;
 try{
   if(!window.MediaRecorder)throw Error('此浏览器没有录制功能。');
   const format=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm']
     .find(t=>MediaRecorder.isTypeSupported(t));
   if(!format)throw Error('这里没有可用的 MP4 或 WebM 编码器。');
   recorder=new MediaRecorder(stream,{mimeType:format,videoBitsPerSecond:2400000,audioBitsPerSecond:128000});
   const chunks=[];let size=0,bad=false;
   recorder.ondataavailable=e=>{
     if(!e.data?.size)return;
     chunks.push(e.data);size+=e.data.size;
     if(size>=limit&&recorder.state==='recording'){report('短录已达 96 MB，正在保存。');recorder.stop()}
   };
   recorder.onerror=()=>{bad=true;report('设备编码失败。本条录像未完成。')};
   recorder.onstop=()=>{
     stopTracks(stream);
     if(!size||bad){done(null);if(!bad)report('没有录到有效内容。');return}
     const type=(chunks[0].type||format).split(';')[0],ext=type==='video/mp4'?'mp4':'webm';
     done(new File(chunks,'NightDesk-'+Date.now()+'.'+ext,{type}))
   };
   recorder.start(1000);return recorder
 }catch(e){stopTracks(stream);throw e}
}
