// Only the selected film owns a decoder. Its native timeline drives both picture and sound.
export class StoryFilms {
 constructor(ctx,bus){
   this.ctx=ctx;this.bus=bus;this.items=new Map();
 }
 register({files,story}){
   const key=story.clips[0].key,last=story.clips.at(-1);
   this.forget(key);
   this.items.set(key,{url:URL.createObjectURL(files[0]),duration:last.start+last.duration})
 }
 forget(key){
   const item=this.items.get(key);
   if(!item)return;
   if(this.key===key)this.release();
   URL.revokeObjectURL(item.url);this.items.delete(key)
 }
 select(key){
   if(this.key===key)return this.video;
   this.release();
   const item=this.items.get(key);
   if(!item)throw Error('故事视频未载入，请重新选择原片。');
   const el=document.createElement('video');
   el.className='movieVisual';el.dataset.slot='film';el.playsInline=true;el.preload='auto';
   el.disablePictureInPicture=true;el.disableRemotePlayback=true;
   el.setAttribute('aria-label','原声故事视频');
   this.source=this.ctx.createMediaElementSource(el);
   this.source.connect(this.bus);
   this.video=el;this.key=key;
   el.src=item.url;
   return el
 }
 // A queued segment is allowed to pre-load, but never to unpause by itself.
 view(radio){
   if(radio.story.source!=='film'||!radio.clip||!this.items.has(radio.clip.key)){
     if(this.video)this.release();
     return null
   }
   if(!['story','paused','idle'].includes(radio.phase))return null;
   const v=this.select(radio.clip.key);
   if(radio.phase!=='story'){
     const at=radio.clip.start+radio.offset;
     if(this.cue!==at){
       this.cue=at;
       if(Math.abs(v.currentTime-at)>.04)v.currentTime=at
     }
   }
   return v
 }
 play(track,onEnd,onError){
   const {clip,offset}=track,v=this.select(clip.key);
   const at=clip.start+offset,end=clip.start+clip.duration;
   const last=end>=this.items.get(clip.key).duration-.001;
   this.cue=null;
   if(v.error)throw Error('无法播放故事视频，请检查原片或重新导入。');
   if(Math.abs(v.currentTime-at)>.04||v.ended)v.currentTime=at;
   const finish=()=>{
     if(this.running!==track)return;
     this.stop();onEnd()
   };
   const fail=()=>{
     if(this.running!==track)return;
     this.stop();onError('视频播放中断。已暂停，请检查原片或重新导入。')
   };
   const boundary=()=>{
     if(this.running!==track)return;
     const left=end-v.currentTime;
     if(left<=0)return finish();
     this.timer=setTimeout(boundary,Math.max(15,Math.min(500,left*1000)))
   };
   this.running=track;
   v.onended=finish;v.onerror=fail;
   v.play().catch(fail);
   if(!last)boundary()
 }
 stop(){
   clearTimeout(this.timer);this.running=null;
   if(!this.video)return;
   this.video.onended=this.video.onerror=null;this.video.pause()
 }
 release(){
   this.stop();
   if(!this.video)return;
   this.source.disconnect();
   this.video.removeAttribute('src');this.video.load();
   this.key=this.video=this.source=this.cue=null
 }
 dispose(){
   this.release();
   for(const key of this.items.keys())this.forget(key)
 }
}

// DOM media stays local. The heartbeat contains only the public story state.
export function programView(radio){
 const v=radio.snapshot();
 // A rotating backdrop or gift must not select a different take of the presenter.
 v.hostScene=radio.scene;
 if(v.welcome){
   v.welcomeId=radio.reply.bankId||radio.reply.clip.key;
   v.greeting={at:radio.position(),rate:radio.reply.clip.speed||1,ticket:radio.active.ticket,silent:v.muted||!radio.port.lanes.reply.gain.value}
 }
 v.film=radio.actor.id==='nd-backdrop'?null:radio.port.films.view(radio);
 return v
}
