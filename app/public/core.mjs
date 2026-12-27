import {moderation} from './providers.mjs';
export const phases={idle:'待试播',story:'故事播放',reply:'合成试音回应',manual:'真人接管',paused:'已暂停',stopped:'急停锁定',ended:'节目结束',error:'音频待检查'};
const emptyStory={id:'',title:'请导入故事',source:'empty',clips:[]};
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
// Single owner, single voice lane. finish(ticket) is the only ordinary route to a boundary.
// position() is elapsed *media* seconds within this clip, not a wall-clock timeout.
export class Radio{
 constructor({queue,actor,scene,port,providers,now=Date.now,mode='listen',log=()=>{},onChange=()=>{}}){
  if(!Array.isArray(queue)||!actor||!scene)throw Error('素材尚未准备好');
  Object.assign(this,{queue,actor,scene,port,providers,now,mode,log,onChange});
  Object.assign(this,{phase:'idle',index:0,part:0,offset:0,active:null,swap:null,pending:null,reply:null,waiting:null,serial:0,revision:0,blocked:0,merged:0,auto:false,replies:0,muted:false,problem:'',lastReply:-Infinity,groups:[],cooldown:12000});
 }
 get story(){return this.queue[this.index]||emptyStory}
 removeStory(story){
  const i=this.queue.indexOf(story);
  if(i<0)return;
  const current=this.story;
  this.queue.splice(i,1);
  if(current!==story){this.index=this.queue.indexOf(current);return}
  this.index=Math.max(0,Math.min(i,this.queue.length-1));
  this.part=0;this.offset=0;this.problem='';this.clearComments();
  if(this.phase!=='stopped'&&this.phase!=='manual')this.phase=this.queue.length?'paused':'idle'
 }
 get clip(){return this.story.clips[this.part]}
 get nextIndex(){
  if(this.index+1<this.queue.length)return this.index+1;
  return this.loopQueue&&this.queue.length?0:-1
 }
 get busy(){return this.phase==='story'||this.phase==='reply'}
 get canSkip(){return !!this.reply||!!this.pending||!!this.waiting}
 get cursor(){return this.index+':'+this.part}
 tell(type,detail={}){this.log({type,index:this.index,part:this.part,at:this.now(),...detail});this.onChange()}
 snapshot(){
  const clips=this.story.clips;const duration=clips.reduce((v,c)=>v+c.duration,0);
  const at=this.active?.kind==='story'?this.position():this.offset;
  const elapsed=clips.slice(0,this.part).reduce((v,c)=>v+c.duration,0)+at;
  let next=Math.max(0,this.clip?.duration-at||0);
  for(let k=this.part;k<clips.length-1&&!clips[k].canReply;k++)next+=clips[k+1].duration;
  const speaking=this.phase==='reply'||(this.phase==='story'&&this.mode==='host');
  const idle=!this.busy;
  return {actor:this.actor,grouped:!!this.grouped,scene:this.temporaryScene||this.cycleScene||this.scene,overlay:this.overlay,title:this.story.title,phase:this.phase,welcome:!!this.reply?.welcome&&this.reply.occasion!=='host',status:this.phase==='reply'?(this.reply?.status||phases.reply):phases[this.phase],mode:this.mode,
    action:this.phase==='reply'?(this.reply?.motion||'speak'):this.phase==='story'?(this.clip?.action||'listen'):this.phase==='ended'?'close':'idle',
    caption:this.phase==='reply'?(this.reply?.line||''):this.phase==='manual'?(this.port.mix?.input?'真人接管 · 麦克风已开启':'真人接管 · 本机人声已暂停'):this.phase==='stopped'?'已急停':this.phase==='ended'?'故事到这里就结束了。':this.clip?.caption||'',
    source:this.phase==='manual'?(this.port.mix?.input?'真人麦克风 · 主持人已开启':'真人接管 · 未开启麦克风'):this.phase==='stopped'?'已停止输出':this.phase==='reply'?(this.reply?.label||'本地合成回复试音'):this.story.source==='empty'?'等待导入':this.story.source==='missing'?'缺少本机录音':this.story.source==='film'?'故事视频 · 自带原声':this.story.source==='sample'?'示例合成语音':'已导入录音 · 原声直放',
    part:Math.min(this.part+1,clips.length),count:clips.length,progress:duration?clamp(elapsed/duration,0,1):0,
    next:this.phase==='reply'?0:next,elapsed,duration,muted:this.muted,canSkip:this.canSkip,
    mouth:speaking&&!idle&&!this.muted?(this.port.mouth?.()||0):0}
 }
 position(){const t=this.port.position?.();return this.active&&Number.isFinite(t)?clamp(t,0,this.active.clip.duration):this.offset}
 interrupt(){
  this.handover=false;
  if(this.phase==='ended'){this.index=0;this.part=0;this.offset=0}
  if(this.active?.kind==='story')this.offset=this.position();
  this.active=null;this.port.halt();
 }
 start(track,clip){
  if(track==='story'&&this.story.source==='missing'){
    this.phase='paused';this.problem='第 '+(this.index+1)+' 篇「'+this.story.title+'」缺少录音，已暂停。请补回原录音或恢复备份。';
    this.port.quiet?.();this.tell('MISSING_STORY');return false
  }
  const current={kind:track,clip,ticket:++this.serial,offset:track==='story'?this.offset:0};
  this.phase=track;this.active=current;
  try{this.port.play(current,ticket=>this.finish(ticket),(ticket,message)=>{
    if(this.active?.ticket!==ticket)return;
    this.interrupt();this.reply=null;this.clearComments();this.phase='error';this.problem=message;this.tell('AUDIO_ERROR')
  })}
  catch(e){this.active=null;this.port.halt();this.problem=e.message||'缺少音频';if(track==='reply'){this.reply=null;this.phase='paused';this.tell('REPLY_UNAVAILABLE');return this.afterBoundary()}this.phase='error';this.tell('AUDIO_ERROR');return false}
  if(track==='reply')this.replies++;
  this.tell(track==='story'?'STORY_START':'REPLY_START',{ticket:current.ticket,offset:current.offset});return true
 }
 play(){
  if(!this.queue.length||this.busy||this.phase==='stopped')return false;
  if(this.phase==='ended'){this.index=0;this.part=0;this.offset=0;this.clearComments()}
  this.problem='';
  if(!this.clip)return this.afterBoundary();
  if(this.clip.duration>0&&this.offset>=this.clip.duration)return this.boundary();
  return this.start('story',this.clip)
 }
 finish(ticket){
  if(!this.active||this.active.ticket!==ticket)return false;
  const {kind}=this.active;this.active=null;this.phase='paused';
  if(kind==='reply'){this.reply=null;this.tell('REPLY_FINISH',{ticket});return this.afterBoundary()}
  this.tell('STORY_FINISH',{ticket});return this.boundary()
 }
 boundary(){
  const ok=!!this.clip?.canReply;
  this.phase='paused';this.part++;this.offset=0;
  const change=this.swap&&(this.swap.when==='segment'||!this.clip);
  if(change)this.applySwap();
  this.expire();
  if(ok&&this.handover){this.handover=false;return this.take()}
  if(ok && this.pending && this.pending.actor===this.actor.id&&!change){
    const request=this.pending;this.pending=null;
    if(request.ready&&(request.recorded||(!this.providers.failText&&!this.providers.failVoice))){
      if(!request.welcome&&request.occasion!=='gift')this.lastReply=this.now();
      this.reply=request;
      this.groups=this.groups.filter(x=>x.id!==request.id);
      return this.start('reply',request.clip)
    }
    this.tell('NOT_READY')
  }
  return this.afterBoundary()
 }
 afterBoundary(paused=false){
  if(this.swap&&(this.swap.when==='segment'||!this.clip))this.applySwap();
  if(!this.clip){
    if(this.pending)this.skip();
    this.clearComments();
    const next=this.nextIndex;
    if(next>=0){
      this.index=next;this.part=0;this.offset=0;
      this.tell('NEXT_STORY',{wrapped:next===0})
    }
    else{this.phase='ended';this.port.quiet?.();this.tell('PROGRAM_END');return true}
  }
  if(paused){this.phase='paused';this.tell('PAUSE');return true}
  return this.start('story',this.clip)
 }
 pause(){
  if(!this.busy)return false;
  const answering=!!this.reply;this.interrupt();
  if(answering){this.phase='paused';this.reply=null;return this.afterBoundary(true)}
  this.phase='paused';this.tell('PAUSE');return true
 }
 skip(){
  if(this.phase==='stopped')return false;
  if(this.reply){this.interrupt();this.phase='paused';this.reply=null;this.tell('SKIP_REPLY');return this.afterBoundary()}
  if(this.pending){const welcome=!!this.pending.welcome;this.groups=this.groups.filter(g=>g.id!==this.pending.id);this.pending=null;this.tell('CANCEL_REPLY',{welcome});return true}
  return false
 }
 take(){
  if(this.phase==='stopped')return false;
  this.interrupt();this.reply=null;this.swap=null;this.clearComments();this.phase='manual';this.auto=false;
  this.port.silence?.();this.tell('HUMAN_TAKEOVER');return true
 }
 panic(){
  this.interrupt();this.reply=null;this.swap=null;this.clearComments();this.auto=false;
  this.phase='stopped';this.port.silence?.();this.tell('HARD_STOP');return true
 }
 reset(){if(this.phase!=='stopped')return false;this.phase='paused';this.tell('UNLOCK_NO_RESUME');return true}
 releaseManual(){
  if(this.phase!=='manual')return false;
  this.phase='paused';this.tell('MANUAL_RELEASE');return true
 }
 setMute(flag){this.muted=!!flag;this.port.mute?.(this.muted);this.tell('MUTE',{muted:this.muted})}
 clearComments(){this.pending=null;this.groups=[]}
 changeActor(actor,scene,when='story'){
  if(this.phase==='stopped'||!['segment','story'].includes(when))return false;
  this.swap={actor,scene,when};
  if(['idle','ended'].includes(this.phase)||this.phase==='paused'&&when==='segment'&&!this.canSkip)this.applySwap();
  else this.tell('SWAP_QUEUED');
  return true
 }
 applySwap(){
  const swap=this.swap;if(!swap)return;
  this.actor=swap.actor;if(swap.scene)this.scene=swap.scene;
  this.clearComments();this.swap=null;this.tell('ACTOR_SWITCH')
 }
 expire(){
  const at=this.now();this.groups=this.groups.filter(g=>at-g.since<60000);
  if(this.pending&&!this.pending.untilBoundary&&at-this.pending.since>=60000){this.pending=null;this.tell('REPLY_EXPIRED')}
 }
 receive(text,origin=null){
  this.expire();if(['manual','stopped','ended'].includes(this.phase))return null;
  const candidate=moderation(text,this.actor,this.providers);
  if(candidate&&this.providers.staged){candidate.ready=false;candidate.reason='待选评';candidate.line='先由主持人选择，再拟答。';candidate.clip=null;}
  if(!candidate){this.blocked++;this.tell('FILTER');return null}
  let found=this.groups.find(g=>!g.done&&g.text===candidate.text&&g.origin?.key===origin?.key);
  if(found){found.count++;this.merged++;this.tell('MERGE');return found}
  if(this.groups.length>=8){const drop=this.groups.findIndex(g=>g!==this.pending&&g!==this.waiting);this.groups.splice(Math.max(drop,0),1)}
  found={...candidate,origin,count:1,since:this.now(),actor:this.actor.id,id:'c'+(++this.revision)};
  this.groups.unshift(found);
  if(!this.providers.staged&&this.auto&&found.ready&&!this.pending&&!this.reply&&this.now()-this.lastReply>=this.cooldown)this.approve(found.id);
  this.tell('COMMENT');return found
 }
 approve(id){
  this.expire();const g=this.groups.find(g=>g.id===id);
  if(!g?.ready||this.waiting||this.pending||this.reply||g.actor!==this.actor.id||this.providers.failText||this.providers.failVoice||['manual','stopped','ended'].includes(this.phase))return false;
  this.pending=g;this.tell('REPLY_ARM');return true
 }
 fault(which,flag){
  if(!['failText','failVoice'].includes(which))throw Error('未知故障');
  this.providers[which]=!!flag;this.clearComments();this.tell('PROVIDER_STATE',{which,flag:!!flag})
 }
 cue(index,part,offset=0,{continuous=false}={}){
  const playing=continuous&&this.phase==='story';
  if((this.busy&&!playing)||this.phase==='stopped'||!this.queue[index]?.clips?.[part]||!Number.isFinite(offset)||offset<0)return false;
  // End the old voice without sending PAUSE to the device and recording pipelines.
  if(playing)this.interrupt();
  this.index=index;this.part=part;this.offset=Math.min(this.clip.duration||0,offset);
  this.reply=null;this.clearComments();this.problem='';this.phase='paused';this.tell('CUE');
  return !playing||this.play()
 }
}
