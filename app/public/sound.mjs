// Only this module owns an AudioContext. A single active voice slot, a separate ambience bus,
// and a monitor that cannot start during a spoken line. No speech synthesis, mic or outbound I/O.
import {StoryFilms} from './film.mjs';
import {VoiceShapes} from './voice-shapes.mjs';
import {LocalMix} from './mix.mjs';
export class Sound {
 constructor(levels={},lastBedLevel){
  this.ctx=new AudioContext({latencyHint:'interactive'});
  const gain=(v,target)=>{const g=this.ctx.createGain();g.gain.value=v;g.connect(target);return g};
  this.master=gain(1,this.ctx.destination);
  this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=512;this.analyser.connect(this.master);
  this.wave=new Float32Array(512);this.buffers=new Map();this.events=[];this.rain=null;this.live=null;
  this.lanes={story:gain(.85,this.analyser),reply:gain(.84,this.analyser),rain:gain(.13,this.master),fx:gain(.11,this.master),monitor:gain(.7,this.master)};
  this.duck=gain(1,this.master);this.lanes.rain.disconnect();this.lanes.rain.connect(this.duck);
  this.duringSpeech=.52;this.until=0;this.target=1;this.bedOffset=0;
  this.films=new StoryFilms(this.ctx,this.lanes.story);
  this.mix=new LocalMix(this);
  this.bedAudition=gain(this.lanes.rain.gain.value,this.lanes.monitor);
  this.lastBedLevel=Number.isFinite(lastBedLevel)&&lastBedLevel>=.01&&lastBedLevel<=1?lastBedLevel:this.lanes.rain.gain.value;
  for(const k in levels)if(Number.isFinite(levels[k]))this.level(k,levels[k]);
 }
 async unlock(){if(this.ctx.state!=='running')await this.ctx.resume();if(this.ctx.state!=='running')throw Error('请在主控窗口点击一次播放，允许本机声音')}
 level(k,v){
   if(!Number.isFinite(v))return;
   const value=Math.min(1,Math.max(0,v));
   if(k==='duck')this.duringSpeech=value;
   else if(Object.hasOwn(this.lanes,k))this.lanes[k].gain.value=value;
   if(k==='rain'){
     this.bedAudition.gain.value=value;
     if(value>0)this.lastBedLevel=value
   }
 }
 levels(){return {...Object.fromEntries(Object.entries(this.lanes).map(([k,n])=>[k,n.gain.value])),duck:this.duringSpeech}}
 adjustMusic(){
   if(this.duringSpeech===1&&this.target===1)return;
   const now=this.ctx.currentTime;
   if(this.live&&this.mouth()>.025)this.until=now+.38;
   const target=now<this.until?this.duringSpeech:1;
   if(target===this.target)return;
   this.target=target;this.duck.gain.setTargetAtTime(target,now,target===1?.22:.035)
 }
 mute(m){this.master.gain.value=m?0:1;this.mix.mute(m)}
 length(key){return this.buffers.get(key)?.duration||this.films.items.get(key)?.duration||0}
 async decode(bytes){
  // Keep low-rate PCM recordings at source rate. Web Audio resamples only during playback.
  let decoder=this.ctx;
  if(bytes.byteLength>=44){
    const v=new DataView(bytes);
    if(v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57415645&&v.getUint32(12)===0x666d7420&&v.getUint16(20,true)===1){
      const hz=v.getUint32(24,true);
      if(hz>=8000&&hz<this.ctx.sampleRate){
        if(this.pcm?.sampleRate!==hz)this.pcm=new OfflineAudioContext(1,1,hz);
        decoder=this.pcm
      }
    }
  }
  const b=await decoder.decodeAudioData(bytes);
  if(!b.length||b.duration<=0||b.duration>1200)throw Error('单条录音需在 20 分钟以内');
  return b
 }
 async localSamples(samples){
  const available=[];
  await Promise.all(samples.map(async i=>{
    try{
      const r=await fetch('/sample/'+i+'.wav',{signal:AbortSignal.timeout(4000)});
      if(!r.ok)return;
      const b=await this.decode(await r.arrayBuffer());
      this.buffers.set('demo'+i,b);available.push(i)
    }catch{}
  }));
  return available
 }
 record(type,data={}){
   this.events.push({type,at:Number(this.ctx.currentTime.toFixed(4)),...data});
   if(this.events.length>300)this.events.shift()
 }
 position(){
   const l=this.live;if(!l)return 0;
  if(l.film)return Math.max(0,this.films.video.currentTime-l.clip.start);
   return Math.min(l.clip.duration,l.offset+Math.max(0,this.ctx.currentTime-l.started)*l.speed)
 }
 play(track,done,failed){
   this.cancelPreview();if(this.live)throw Error('上一条人声仍在播放');
   const {clip,offset,ticket,kind}=track,b=this.buffers.get(clip.key);
   if(kind==='story'&&this.films.items.has(clip.key)){
    this.live={...track,film:true};
    this.films.play(track,()=>{
      this.live=null;this.record('ended',{kind,ticket});done(ticket)
    },message=>failed(ticket,message));
    this.record('started',{kind,ticket,key:clip.key,from:clip.start+offset,to:clip.start+clip.duration,rate:1});
    return
  }
  if(!b||!Number.isFinite(clip.duration)||clip.duration<=0||clip.start+clip.duration>b.duration+.0001)throw Error('录音缺失或停顿点越界');
   const src=this.ctx.createBufferSource();src.buffer=b;
   const speed=kind==='reply'?(clip.speed||1):1;
   src.playbackRate.value=speed;src.connect(this.lanes[kind]);
   const from=Math.round((clip.start+offset)*b.sampleRate)/b.sampleRate;
   const end=Math.min(b.duration,Math.round((clip.start+clip.duration)*b.sampleRate)/b.sampleRate);
   const token={...track,src,started:this.ctx.currentTime,speed};
   this.live=token;
   src.onended=()=>{
     if(this.live!==token)return;
     this.live=null;src.disconnect();this.record('ended',{kind,ticket});done(ticket)
   };
   if(end<=from){queueMicrotask(()=>src.onended?.());return}
   src.start(0,from,end-from);
   this.record('started',{kind,ticket,key:clip.key,from,to:end,rate:speed})
 }
 halt(){
  if(this.live){
    const {src,ticket,kind,film}=this.live;this.live=null;
    if(film)this.films.stop();
    else{src.onended=null;try{src.stop()}catch{}src.disconnect()}
    this.record('halted',{ticket,kind})
  }
  this.cancelPreview();this.cancelFx()
 }
 preview(key,speed=1,finished){
   if(this.live)throw Error('为免串音，请先暂停节目再试听');
   const b=this.buffers.get(key);if(!b)throw Error('音色未就绪');
   this.cancelPreview();const n=this.ctx.createBufferSource();this.monitor=n;this.monitorKey=key;
   n.buffer=b;n.playbackRate.value=speed;n.connect(key===this.bed?this.bedAudition:this.lanes.monitor);
   n.onended=()=>{if(this.monitor===n)this.monitor=null;n.disconnect();finished?.()};
   this.monitorStart=this.ctx.currentTime;n.start(this.monitorStart);
 }
 cancelPreview(){if(this.monitor){const n=this.monitor;this.monitor=null;n.onended=null;try{n.stop()}catch{}n.disconnect()}}
 setBed(key,style,disabled=false){
   const active=!!this.rain;
   this.quiet();this.bed=key;this.bedDisabled=disabled;
   if(active)this.ambience(style)
 }
 ambience(style){
   if(this.bedDisabled)return;
   if(this.rain&&(this.bed||this.background===style))return;
   if(this.bed){
     const track=this.buffers.get(this.bed);
     if(!track)throw Error('背景音乐没有载入，请重新选择。');
     if(this.rain)this.quiet();
     const src=this.ctx.createBufferSource();src.buffer=track;src.loop=true;
     src.connect(this.lanes.rain);this.bedStart=this.ctx.currentTime;
     src.start(this.bedStart,this.bedOffset);this.rain=src;this.background=style;
     return
   }
   this.quiet();
   if(style==='none'||style==='picture')return;
   const c=this.ctx,b=c.createBuffer(1,Math.floor(c.sampleRate*4),c.sampleRate),w=b.getChannelData(0);
   let past=0,seed=11;
   for(let i=0;i<w.length;i++){
     seed=seed*16807%2147483647;
     past=.94*past+.06*(seed/1073741824-1);
     w[i]=past*(style==='rain'?.72:.38)*Math.min(1,i/1800,(w.length-i)/1800)
   }
   const rain=c.createBufferSource();rain.buffer=b;rain.loop=true;rain.connect(this.lanes.rain);rain.start();
   this.rain=rain;this.background=style
 }
 effect(){
   this.cancelFx();
   const c=this.ctx,b=c.createBuffer(1,Math.floor(c.sampleRate*.28),c.sampleRate),a=b.getChannelData(0);
   let seed=23,prev=0;
   for(let i=0;i<a.length;i++){
    seed=seed*16807%2147483647;const t=i/a.length;
    prev=prev*.7+.3*(seed/1073741824-1);a[i]=prev*.24*Math.sin(t*Math.PI)*(t>.35?1:.5)
   }
   const src=c.createBufferSource();this.fx=src;src.buffer=b;src.connect(this.lanes.fx);
   src.onended=()=>{if(this.fx===src)this.fx=null;src.disconnect()};src.start()
 }
 cancelFx(){if(this.fx){this.fx.onended=null;try{this.fx.stop()}catch{}this.fx.disconnect();this.fx=null}}
 bedPosition(){
   if(!this.rain||!this.bed)return this.bedOffset;
   return (this.ctx.currentTime-this.bedStart+this.bedOffset)%this.rain.buffer.duration
 }
 monitorPosition(){
   if(!this.monitor)return 0;
   return Math.min(this.monitor.buffer.duration,(this.ctx.currentTime-this.monitorStart)*this.monitor.playbackRate.value)
 }
 quiet(pause=false){
   this.cancelFx();
   this.bedOffset=pause?this.bedPosition():0;
   if(this.rain){this.rain.stop();this.rain.disconnect();this.rain=null}
 }
 silence(){this.halt();this.quiet();this.mix.closeMic()}
 // Read the current line directly. A soft voice should articulate the same way when
 // monitoring is muted or music is ducked. Never sample the mixed program or microphone.
 articulation(){
   const line=this.live,buffer=line?.src?.buffer;
   if(!buffer||!this.lanes[line.kind].gain.value||this.ctx.state!=='running')return null;
   const {clip}=line;
   line.shapes??=new VoiceShapes(buffer,clip.start+line.offset,clip.start+clip.duration);
   return line.shapes.at(clip.start+this.position())
 }
 mouth(){
   if(!this.live)return 0;
   this.analyser.getFloatTimeDomainData(this.wave);
   let q=0;for(const n of this.wave)q+=n*n;
   return Math.min(1,Math.max(0,Math.sqrt(q/this.wave.length)*10-.025))
 }
}
