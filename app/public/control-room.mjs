import {rail,top,previewHead,previewFoot,flow,inbox} from './control-view.mjs';
import {stamp} from './portrait.mjs';
import {faceStudio} from './face-studio.mjs';

const $=id=>document.getElementById(id);
const clock=new Intl.DateTimeFormat('zh-CN',{hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const events={
 LOCAL_READY:'本机工作台就绪',STORY_START:'播放节目',REPLY_START:'开始插话',REPLY_FINISH:'插话结束',
 MANUAL_RELEASE:'已结束接管',VIRTUAL_STOP:'虚拟设备停止发送',
 PAUSE:'节目暂停',HUMAN_TAKEOVER:'真人接管',HARD_STOP:'急停，停止输出',PROGRAM_END:'本轮节目结束',
 AUDIO_ERROR:'声音出现异常，请检查',CUE:'定位到新段落',ACTOR_SWITCH:'切换角色',REPLY_ARM:'回应已排入停顿',
 SKIP_REPLY:'跳过本次回应',CANCEL_REPLY:'取消待播回应',UNLOCK_NO_RESUME:'已解除急停',READER_CLEAR:'弹幕来源已断开'
};

// The original preview stays attached. Move only controls, keeping their listeners and input state.
function placeControls(){
 const controls=Array.from(document.querySelectorAll('[data-slot]'),anchor=>{
  const control=$(anchor.dataset.slot),marker=document.createComment(anchor.dataset.slot);
  return {anchor,control,marker}
 });
 return active=>{
  for(const {anchor,control,marker} of controls){
   if(active){control.before(marker);anchor.replaceWith(control)}
   else{control.before(anchor);marker.replaceWith(control)}
  }
 }
}
function structure(){
 const style=document.createElement('link');
 style.rel='stylesheet';style.href='/control-room.css';document.head.append(style);
 const preview=document.querySelector('.desk>.preview');
 const filters=document.querySelectorAll('#airMessages [data-air-filter]');
 for(const [i,name] of ['All','Waiting','Spoken'].entries())filters[i].id='nd'+name;
 $('modeBar').insertAdjacentHTML('beforebegin',rail+top);
 preview.insertAdjacentHTML('afterbegin',previewHead);
 preview.insertAdjacentHTML('beforeend',previewFoot);
 preview.insertAdjacentHTML('afterend',flow+inbox);
 $('modeBar').insertAdjacentHTML('afterbegin','<button id="ndEnter">直播控制台</button>');
 return placeControls()
}
export function controlRoom(env,audio,center,air,check,toggle){
 const {radio:r,studio,sound,live,playable,relay,put,bind,wrap,disc,director}=env;
 const body=document.body,place=structure(),feed=studio.feed,play=$('ndPlay');
 const faces=faceStudio(env,note,readSample,audio.launch);
 let on=false,journal=false,loadingDemo=false,timeline;
 const watch=$('ndWatchLabel').closest('button'),delivery=$('ndEncoderClock').closest('button');
 const tracks=$('ndTrackToggle');
 const filters=Array.from($('airMessages').querySelectorAll('[data-air-filter]'));
 function replyTool(ask){
  $('ndPhrases').setAttribute('aria-pressed',String(!ask));
  $('ndTryReply').setAttribute('aria-pressed',String(ask));
  $('ndReply').hidden=!ask;$('ndLines').hidden=ask;
  $('ndTools').querySelector('[data-open=airSkills]').hidden=ask;
  $('ndTools').querySelector('[data-open=airFacts]').hidden=!ask
 }
 replyTool(false);
 bind('ndPhrases',()=>replyTool(false));
 bind('ndTryReply',()=>{replyTool(true);$('studioAsk').focus()});
 $('airRows').addEventListener('click',e=>{if(on&&e.target.closest('.lookupAir'))replyTool(true)},true);
 $('lineReplace').addEventListener('click',()=>{if(on)replyTool(false)},true);
 function menu(open){
  body.toggleAttribute('data-rail-open',open);$('ndMenu').setAttribute('aria-expanded',String(open));
  if(open)$('ndCloseMenu').focus()
 }
 function switchTo(next){
  if(on===next)return;
  on=next;menu(false);
  if(!on){
   tracks.setAttribute('aria-expanded','false');
   tab(false);
   $('airRows').hidden=false
  }
  body.toggleAttribute('data-control',on);place(on);
  if(on)update(r.snapshot());
 }
 bind('ndMenu',()=>menu(!body.hasAttribute('data-rail-open')));
 bind('ndCloseMenu',()=>{menu(false);$('ndMenu').focus()});
 bind('ndTrackToggle',()=>tracks.setAttribute('aria-expanded',String(tracks.getAttribute('aria-expanded')!=='true')));
 document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#ndTrackDock'))tracks.setAttribute('aria-expanded','false');
  if(body.hasAttribute('data-rail-open')&&!e.target.closest('#ndRail,#ndMenu'))menu(false)
 });
 $('ndTrackDock').addEventListener('focusout',e=>{
  if(e.relatedTarget&&!$('ndTrackDock').contains(e.relatedTarget))tracks.setAttribute('aria-expanded','false')
 });
 $('ndRail').addEventListener('focusout',e=>{if(e.relatedTarget&&!$('ndRail').contains(e.relatedTarget))menu(false)});
 bind('ndEnter',()=>toggle(true));
 for(const b of document.querySelectorAll('.ndUi [data-open]')){
  const id=b.dataset.open;
  if(id==='current')b.setAttribute('aria-current','page');
  b.onclick=wrap(()=>{
   if(body.hasAttribute('data-rail-open')){menu(false);$('ndMenu').focus()}
   if(id==='layout')return toggle(false);
   if(id==='faceStudio')return faces.open();
   if(id==='studioAsset')return $('ndFiles').click();
   if(id==='current')return window.scrollTo(0,0);
   if(id==='check')return check();
   $(id).click()
  })
 }
 for(const b of $('ndAspect').children)b.onclick=()=>{
  const shape=$('liveShape');
  if(shape.disabled)return;
  shape.value=shape.value.replace(/^[^-]+/,b.dataset.aspect);
  shape.dispatchEvent(new Event('change',{bubbles:true}))
 };
 function tab(log){
  journal=log;$('ndJournal').setAttribute('aria-pressed',String(log));
  for(const b of filters)b.setAttribute('aria-pressed',String(!log&&air.filter===b.dataset.airFilter));
  messages(live.state)
 }
 for(const b of filters)b.addEventListener('click',()=>{if(on)tab(false)});
 bind('ndJournal',()=>tab(true));
 bind('ndPlay',()=>$(needsFile()?'ndFiles':'airPlay').click());
 bind('ndPresenter',()=>faces.open());
 bind('ndLaunch',()=>audio.launch());
 const drop=$('ndDrop'),now=$('ndNow'),picker=$('ndFiles');
 picker.accept=$('assetFiles').accept;
 bind('ndDrop',()=>picker.click());
 function select(files){
  if(on&&files.length&&!faces.intake(files))return disc.selectFiles(files)
 }
 picker.onchange=wrap(()=>{
  const files=Array.from(picker.files);picker.value='';return select(files)
 });
 now.ondragover=e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();now.classList.toggle('over',!$('selectAssets').disabled)
 };
 now.ondragleave=e=>{if(!now.contains(e.relatedTarget))now.classList.remove('over')};
 now.ondrop=wrap(e=>{
  e.preventDefault();now.classList.remove('over');
  if(['stopped','manual'].includes(r.phase))throw Error('请先解除急停或结束接管，再导入节目。');
  if($('selectAssets').disabled||loadingDemo)throw Error('正在处理节目，请稍后导入。');
  return select(Array.from(e.dataTransfer.files))
 });
 bind('ndParts',()=>{
  env.go('show');
  const item=$('segments').children[r.part]||$('segments');
  item.scrollIntoView({block:'center'});
  item.querySelector('button:not(:disabled)')?.focus({preventScroll:true})
 });
 async function readSample(operation,name,type){
  const auth=director.auth();
  const response=await fetch('/api/desktop/'+operation,{method:'POST',headers:{'content-type':'application/json',
    'x-desk-token':auth.owner,'x-operator-proof':auth.operator},body:'{}'});
  if(!response.ok)throw Error('未能读取随附素材，请选择本机文件。');
  return new File([await response.blob()],name,{type})
 }
 bind('ndDemo',async()=>{
  if(!needsFile())throw Error('请先解除急停或结束接管，再导入节目。');
  const btn=$('ndDemo');loadingDemo=btn.disabled=true;
  try{
   const clip=await readSample('auditionFile','最后一班船靠岸的时候.mp3','audio/mpeg');
   if(!on||!needsFile())throw Error('节目状态已改变，未导入随附录音。');
   await disc.selectFiles([clip])
  }finally{loadingDemo=false;btn.disabled=!needsFile()}
 });
 $('ndDemo').hidden=!body.hasAttribute('data-audition-file');
 function note(text,at=Date.now()){
  const log=$('ndEntries'),line=document.createElement('li'),time=document.createElement('time');
  time.textContent=clock.format(at);line.append(time,document.createTextNode(text));
  log.prepend(line);if(log.children.length>60)log.lastElementChild.remove()
 }
 function event(e){
  faces.event(e);
  if(studio.audition)return;
  if(e.type==='MUTE')note(r.muted?'节目静音':'节目声音已恢复',e.at);
  else if(e.type==='MISSING_STORY')note(r.problem,e.at);
  else if(e.type==='VIRTUAL_START')note([e.camera&&'摄像头',e.mic&&'麦克风'].filter(Boolean).join('、')+'开始本机发送',e.at);
  else if(e.type==='DELIVERY_CHANGE'&&e.reason)note(e.reason,e.at);
  else if(events[e.type])note(events[e.type]+(e.type==='STORY_START'?' · 第 '+(e.part+1)+' 段':''),e.at);
  if(e.type==='HARD_STOP'){menu(false);tracks.setAttribute('aria-expanded','false')}
 }
 const needsFile=()=>!playable(r.story)&&!['stopped','manual'].includes(r.phase)&&!r.busy;
 function messages(s){
  const rows=s.rows,empty=!rows.length;
  if(journal)for(const b of filters){
   if(b.getAttribute('aria-pressed')==='true')b.setAttribute('aria-pressed','false')
  }
  $('ndNoMessages').hidden=journal||!empty;$('airRows').hidden=journal||empty;$('ndEntries').hidden=!journal;
  put('ndInboxTitle',s.reading?'等待新的留言':s.cropping?'确认弹幕选区':'等待接入弹幕');
  put('ndInboxText',s.reading?'新留言会显示在这里。':s.cropping?'框选接收软件中的聊天内容。':'点上方「接入弹幕」选择聊天窗口。');
  put('ndChatState',s.hold?'需要人工处理':live.repliesPaused?'回应已暂停':s.reading?'正在识别':s.cropping?'选区中':'尚未接入');
  $('ndChatState').dataset.tone=s.hold?'alert':s.reading?'good':'';
 }
 function state(id,text,tone=''){
  put('nd'+id,text);
  const el=$('nd'+id),box=el.closest('.ndRoute')||el;
  if(box.dataset.tone!==tone)box.dataset.tone=tone
 }
 function routes(v,s){
  const d=audio.devices,shots=feed.shots?.state;
  const sent=[d.camera&&'摄像头',d.mic&&'麦克风'].filter(Boolean).join('、');
  const other=s.window||feed.encoder?.flowing||sound.mix.delivery||sound.mix.routed;
  const warning=r.phase==='stopped'?'急停锁定':r.phase==='error'?'声音异常':r.story.source==='missing'?'缺少录音':faces.warning;
  const sending=d.starting?'准备发送':sent?'设备发送中':other?'本机输出中':'';
  const local=r.busy?'本机播放':r.phase==='paused'?'已暂停':r.phase==='ended'?'节目结束':'本机预览';
  state('State',warning||(r.phase==='manual'?'真人接管':sending||local),
    warning?'alert':sent||other?'good':r.busy?'hot':'');
  state('Cam',d.camera?d.fps?d.fps+' 帧/秒':'发送中':'未发送',d.camera?'good':'');
  state('Mic',d.mic?r.muted?'节目静音':'48 kHz · 双声道':'未发送',d.mic?r.muted?'alert':'good':'');
  state('Scene',!shots||shots.mode==='off'?'手动':shots.locked?'镜头锁定':shots.name||'自动',shots?.mode&&shots.mode!=='off'?'good':'');
  put('ndShot',shots?.name||'镜头导播');
  state('Mark',feed.performer?'AI 合成':feed.marked?'已显示':'纯画面',feed.marked?'good':'');
  state('Rec',feed.rec?feed.finalizing?'正在保存':'录制中':'未录制',feed.rec?'hot':'');
  state('Auto',s.hold?'待人工':live.repliesPaused?'暂停':!s.reading?'待接入':!s.auto?'仅查看':'自动回应',s.hold?'alert':s.auto&&s.reading&&!live.repliesPaused?'good':'');
  const monitor=$('airWatch'),timer=$('encoderLeft');
  put('ndWatchLabel',monitor.textContent);
  watch.title=monitor.title;watch.dataset.warn=monitor.dataset.warn;
  delivery.dataset.warn=$('airDelivery').dataset.warn;
  delivery.title=delivery.dataset.warn==='true'?(timer.hidden?'本机监听关闭，尚未连接独立送声':timer.textContent):'虚拟设备与送声检查';
  $('ndEncoderClock').hidden=timer.hidden;
  put('ndEncoderClock',timer.textContent);
  const wide=$('preview').dataset.layout==='landscape';
  const shape=wide?'landscape':'portrait';
  if(body.dataset.ratio!==shape){
   body.dataset.ratio=shape;tracks.hidden=wide;tracks.setAttribute('aria-expanded','false')
  }
  for(const b of $('ndAspect').children){
   b.disabled=$('liveShape').disabled;
   b.title=b.disabled?'先停止画面输出，再切换画幅。':'切换节目画幅';
   b.setAttribute('aria-pressed',String(b.dataset.aspect===shape))
  }
  put('ndPicture',d.camera?feed.canvas.width+' × '+feed.canvas.height:s.window?s.size:wide?'16:9 · 横屏':'9:16 · 竖屏');
  put('ndRoomName',v.scene.name);put('ndHost',feed.performer?.label||r.actor.name);
  put('ndTime',clock.format());state('Engine',relay()?'本机引擎在线':'主控未连接',relay()?'good':'alert')
 }
 function update(v){
  if(!on)return;
  const s=live.state,run=center.run,needs=needsFile(),valid=playable(r.story);
  const missing=r.story.source==='missing';
  put('ndPlay',needs?'导入节目':r.phase==='manual'?valid?'关麦并继续':'结束接管':r.phase==='stopped'?'解除急停':r.busy?'暂停播放':r.phase==='paused'?'继续播放':r.phase==='ended'?'重新播放':'播放节目');
  play.dataset.kind=needs?'import':r.busy?'pause':'play';play.disabled=needs?$('selectAssets').disabled:$('airPlay').disabled;
  play.title=needs?'选择本机节目文件':'仅控制本机节目，不会启动平台直播';
  $('ndEmpty').hidden=valid;$('ndPlaying').hidden=!valid;
  if(!valid){
   const locked=r.phase==='stopped'?'请先解除急停，再导入节目。':r.phase==='manual'?'请先结束接管，再导入节目。':'';
   drop.disabled=!needs||$('selectAssets').disabled||loadingDemo;
   put('ndEmptyTitle',missing?'缺少节目录音':'拖入或选择录音、视频');
   put('ndEmptyHelp',locked||(missing?r.problem||'请补回「'+v.title+'」的原录音或恢复备份。':'一起选录音、动作视频和照片可换脸\n已有成片，和录音一起选就能对口型'));
   $('ndEmpty').dataset.missing=String(missing);
   $('ndDemo').hidden=missing||!body.hasAttribute('data-audition-file');
   $('ndDemo').disabled=loadingDemo||!needs
  }
  $('ndFlow').classList.toggle('ndBusy',r.busy);
  const prepare=valid&&!r.busy&&!s.hold&&!r.canSkip&&!studio.audition&&!feed.live&&!feed.virtualActive&&!audio.devices.starting&&
   !sound.mix.delivery&&['paused','idle'].includes(r.phase);
  $('ndPrepare').hidden=!prepare;
  $('ndPresenter').hidden=r.story.source==='film';
  put('ndPresenterName',faces.attached?faces.warning?'检查人脸':'查看主持人':'换脸与口型');
  $('ndPresenter').dataset.ready=String(!!feed.performer);
  $('ndLaunch').disabled=!env.ready()||!!faces.warning;
  put('ndSeq',valid||missing?'第 '+(r.index+1)+' / '+r.queue.length+' 篇':'');
  put('ndStory',v.title);$('ndStory').title=v.title;
  const automatic=!v.caption||v.caption===v.title||/^第\s*\d+\s*段$/.test(v.caption);
  put('ndCaption',v.phase==='reply'?v.source:automatic?'第 '+v.part+' / '+v.count+' 段　·　'+(r.story.source==='film'?'视频原声':'节目原声'):v.caption);
  const cuts=valid?r.story.clips.map(c=>c.duration+(c.canReply?'|':',')).join(''):'';
  if(timeline!==cuts){
   timeline=cuts;
   const ticks=document.createDocumentFragment();
   let end=0;
   if(valid)for(const clip of r.story.clips.slice(0,-1)){
    end+=clip.duration;
    if(!clip.canReply)continue;
    const mark=document.createElement('i');mark.style.left=(end/v.duration*100)+'%';ticks.append(mark)
   }
   $('ndCuts').replaceChildren(ticks)
  }
  put('ndProgress',Math.floor(v.progress*100)+'%');
  put('ndElapsed',stamp(v.elapsed)+' / '+stamp(v.duration));
  put('ndPause',r.phase==='reply'?'插话中':r.story.clips.slice(r.part).some(c=>c.canReply)?'下一停顿 '+Math.ceil(v.next)+' 秒':'第 '+v.part+' / '+v.count+' 段');
  for(const id of ['studioStory','bedVolume']){
   const slider=$(id),level=slider.value+'%';
   if(slider.style.getPropertyValue('--filled')!==level)slider.style.setProperty('--filled',level)
  }
  const recent=run||center.latest;
  put('ndDurationTitle',!run&&recent?'上场播出':'本场播出');
  put('ndDuration',stamp(recent?.seconds||0));
  const counted=s.reading||s.stats.comments>0;
  put('ndMessages',counted?s.stats.comments:'—');
  put('ndAnswers',counted?s.stats.completed:'—');
  if(!valid&&!s.hold&&!r.pending&&!r.reply&&!r.waiting){
   put('lineKind','插话安排');put('lineText','播放中遇到合适的停顿时，可插入原声短句。');put('lineDetail','')
  }
  routes(v,s);messages(s)
 }
 return {update,event,switchTo,dispose:faces.dispose}
}
