export function mediaNode(type){
 const media=document.createElement(type);
 media.preload='metadata';media.playsInline=true;media.setAttribute('playsinline','');
 media.disablePictureInPicture=true;media.disableRemotePlayback=true;
 document.getElementById('sources').append(media);
 return media
}
export function changeFile(el,file){
 const old=el.getAttribute('src');
 el.pause();el.removeAttribute('src');el.srcObject=null;
 if(old?.startsWith('blob:'))URL.revokeObjectURL(old);
 if(file)el.src=typeof file==='string'?file:URL.createObjectURL(file);
 el.load()
}
export const stopTracks=stream=>stream?.getTracks().forEach(t=>t.stop());
export class MobileMix{
 constructor(prefs){
   this.prefs=prefs;this.parts={main:mediaNode('video'),bed:mediaNode('audio'),cue:mediaNode('audio')};
   this.parts.bed.loop=true;
 }
 async resume(){
   if(!this.audio){
     const Audio=window.AudioContext||window.webkitAudioContext;
     if(!Audio)throw Error('当前环境不支持节目混音，请在系统浏览器中打开。');
     const a=this.audio=new Audio();
     const mix=a.createGain();
     this.destination=a.createMediaStreamDestination();
     this.monitor=a.createGain();mix.connect(this.monitor);this.monitor.connect(a.destination);
     this.meter=a.createAnalyser();this.meter.fftSize=1024;this.buffer=new Float32Array(this.meter.fftSize);
     mix.connect(this.meter);this.meter.connect(this.destination);
     this.channels={};
     for(const [key,el] of Object.entries(this.parts)){
       const input=a.createMediaElementSource(el),gain=a.createGain();
       input.connect(gain);gain.connect(mix);this.channels[key]=gain
     }
     this.update()
   }
   if(this.audio.state!=='running')await this.audio.resume();
   if(this.audio.state!=='running')throw Error('声音尚未启动，请回到前台再点击播放。')
 }
 update(){
   if(!this.audio)return;
   const p=this.prefs;
   const spoken=this.speaking||!this.parts.main.paused||!this.parts.cue.paused;
   const bg=spoken?Math.min(p.duckGain,p.musicGain):p.musicGain;
   for(const [key,v] of [['main',p.mainGain],['cue',p.cueGain],['bed',bg]]){
     this.channels[key].gain.setTargetAtTime(v/100,this.audio.currentTime,key==='bed'?.16:.02)
   }
   this.monitor.gain.setTargetAtTime(this.silent?0:1,this.audio.currentTime,.01)
 }
 sample(){
   if(!this.audio)return 0;
   const amplitude=m=>{
     m.getFloatTimeDomainData(this.buffer);
     let sum=0;for(const v of this.buffer)sum+=v*v;
     return Math.sqrt(sum/this.buffer.length)
   };
   if(this.mic){
     if(amplitude(this.micMeter)>.016)this.lastSound=performance.now();
     const speaking=performance.now()-this.lastSound<650;
     if(this.speaking!==speaking){this.speaking=speaking;this.update()}
   }
   return Math.min(100,amplitude(this.meter)*450)
 }
 async enableMic(stream,ended){
   this.mic=stream;this.lastSound=-Infinity;
   this.micInput=this.audio.createMediaStreamSource(stream);
   this.micMeter=this.audio.createAnalyser();this.micMeter.fftSize=this.meter.fftSize;
   this.micInput.connect(this.micMeter);this.micMeter.connect(this.meter);
   stream.getAudioTracks()[0].onended=ended
 }
 disableMic(){
   stopTracks(this.mic);this.mic=null;this.micInput?.disconnect();this.micMeter?.disconnect();
   this.speaking=false;this.update()
 }
 feed(canvas){
   if(!canvas.captureStream)throw Error('这里不支持输出画面流，请改用平台允许的屏幕采集。');
   const stream=canvas.captureStream(24);
   stream.addTrack(this.destination.stream.getAudioTracks()[0].clone());
   return stream
 }
}
