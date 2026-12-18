// Program-only bus and explicit host mic. No device request until a human presses the takeover button again.
export class LocalMix{
 constructor(sound){
   const c=sound.ctx;this.sound=sound;
   this.output=c.createMediaStreamDestination();
   this.audition=c.createGain();this.audition.gain.value=1;this.audition.connect(c.destination);
   this.speakers=c.createGain();this.speakers.gain.value=1;this.speakers.connect(c.destination);
   sound.master.disconnect();sound.master.connect(this.output);sound.master.connect(this.speakers);
   sound.lanes.monitor.disconnect();sound.lanes.monitor.connect(this.audition);
   this.mic=c.createGain();this.mic.gain.value=0;this.mic.connect(this.output);
   this.micVolume=c.createGain();this.micVolume.gain.value=.7;this.micVolume.connect(this.mic);
   sound.lanes.mic=this.micVolume;this.generation=0;this.muted=false;
   this.source=null;this.input=null;this.pending=false;this.routed=false;this.monitorMuted=false;this.delivery=''
 }
 updateMonitor(){
  this.speakers.gain.value=this.routed||this.monitorMuted?0:1;
  this.audition.gain.value=this.muted||this.monitorMuted?0:1
 }
 setRoute(toWindow){this.routed=!!toWindow;this.updateMonitor()}
 setMonitorMuted(flag){this.monitorMuted=!!flag;this.updateMonitor()}
 mute(flag){this.muted=!!flag;this.updateMonitor();this.mic.gain.value=this.input&&!flag?1:0}
 async openMic(allowed,refresh){
  if(!allowed()||this.pending||this.input)return;
  if(!navigator.mediaDevices?.getUserMedia)throw Error('当前浏览器不支持本机麦克风输入');
  if(!confirm('仅在真人接管期间启用本机麦克风，声音将进入独立节目输出和正在进行的本机录制，不在主控扬声器回放。继续吗？'))return;
  const token=++this.generation;this.pending=true;refresh();
  try{
   await this.sound.unlock();
   if(token!==this.generation||!allowed())return;
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:false},video:false});
   if(token!==this.generation||!allowed()){stream.getTracks().forEach(t=>t.stop());return}
   this.input=stream;this.source=this.sound.ctx.createMediaStreamSource(stream);this.source.connect(this.micVolume);
   stream.getTracks().forEach(t=>{t.onended=()=>{this.closeMic();refresh()}});
   this.mute(this.muted)
  }catch{this.closeMic();throw Error('麦克风未启用，请检查设备或授权，接管状态保留')}
  finally{this.pending=false;refresh()}
 }
 closeMic(){
  this.generation++;this.pending=false;this.mic.gain.value=0;
  if(this.source){this.source.disconnect();this.source=null}
  if(this.input){this.input.getTracks().forEach(t=>{t.onended=null;t.stop()});this.input=null}
 }
}
