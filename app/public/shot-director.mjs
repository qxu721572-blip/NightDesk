import {unpackFrame} from './frame-pack.mjs';
import {movieActions,movieFrame,playbackHint} from './movies.mjs';
import {slots} from './rolepack.mjs';
import {scenery} from './stills.mjs';
import {stamp} from './portrait.mjs';
import {clipKey,modes,preferences,readCuts,shotGeometry,shotNames,shotPrefs} from './shot-plan.mjs';

const $=id=>document.getElementById(id);
const empty={};
const stopped=new Set(['HARD_STOP','HUMAN_TAKEOVER','PROGRAM_END','AUDIO_ERROR','CUE','RESTORED']);
const strategies={
 off:'保留手动布局和画面组轮换。',
 story:'开场用第一段，随后回主讲。听到回应时拉近。',
 chat:'直接进入主讲。有声问答切近景，结束后恢复。',
 product:'保留商品和资料的位置。靠近商品的构图保持不动。'
};

export function shotDirector(env,cycles){
 const {radio:r,sound,studio,put,notify,bind,el,locked}=env,feed=studio.feed;
 const panel=$('shotPanel'),root=feed.preview,shape=()=>root.dataset.layout;
 let settings=preferences();
 try{settings=preferences(JSON.parse(localStorage.getItem(shotPrefs)))}catch{notify('导播设置无法读取。已保留手动布局。')}
 const remember=()=>{
   try{localStorage.setItem(shotPrefs,JSON.stringify(settings))}
   catch{notify('导播设置未能保存，本次仍可用。')}
 };
 const cache=new WeakMap();
 let layout,decision=empty,liveName='手动',explain='导播已关闭',lastReason='',openTicket,replyTicket,ignore,manualTicket;
 let activeScene,actor,stampKey='',reported='',prior='',pushClock=0,last=0,pushing=false,sceneReady=false;
 let plan={},program,planLayout,stack=false,shown='',editorKey='',draft,undo;
 const baseScene=()=>r.cycleScene||r.scene;
 const canMove=()=>!studio.audition&&r.story.source!=='film'&&settings.mode!=='off';
 const pushKey=()=>shape()+'/'+baseScene().id;
 const showLock=()=>settings.locked||cycles.pinned;
 function cue(reason,kind='auto'){
   lastReason=reason;r.tell('SHOT_CHANGE',{kind,reason})
 }
 function block(reason,key){
   if(reported===key)return;
   reported=key;r.tell('SHOT_BLOCKED',{reason})
 }
 function clear(){
   decision=empty;liveName='手动';replyTicket=openTicket=ignore=manualTicket=null;reported=prior='';last=pushClock=0;pushing=false
 }
 function manual(){
   clear();manualTicket=r.active?.ticket;explain='手动布局优先';cue('手动应用布局','manual')
 }
 function restorePlan(){
   program=r.story;planLayout=shape();plan={};undo=null;
   if(!program.clips.length)return;
   try{plan=readCuts(JSON.parse(localStorage.getItem(clipKey(program,planLayout))),program.clips.length)}
   catch{notify('段落镜头表未能读取，本次沿用导播模式。')}
 }
 function event(e){
   if(stopped.has(e.type)){clear();return}
   if(['SCENE','GROUP_SWITCH','ACTOR_SWITCH','NEXT_STORY','REMOVE_PACK'].includes(e.type)){
     clear();if(r.phase==='reply')ignore=r.active?.ticket
   }
   if(e.type==='SCENE_ROTATE'||e.type==='SCENE_TEMPORARY'||e.type==='SCENE_RETURN'){
     pushClock=last=0;
     if(e.reason==='manual'&&r.phase==='reply'){ignore=r.active?.ticket;decision=empty}
   }
   if(e.type==='STORY_START'){
     openTicket=!e.offset&&!e.part&&r.story.clips.length>1&&settings.mode==='story'&&!settings.locked?e.ticket:null;
     replyTicket=ignore=null
   }
   if(e.type==='REPLY_START'){
     replyTicket=null;
     ignore=settings.locked||r.muted||!sound.lanes.reply.gain.value||!canMove()?e.ticket:null;
     if(settings.mode!=='off'&&ignore)block(settings.locked?'镜头锁定':r.story.source==='film'?'原片优先':'回复静音','reply'+e.ticket)
   }
   if(['PAUSE','REPLY_FINISH','SKIP_REPLY'].includes(e.type)){
     replyTicket=null;ignore=null;
     if(liveName==='互动'&&!settings.locked&&e.type==='PAUSE'){decision=empty;liveName='主讲';prior=''}
   }
   if(e.type==='MUTE'&&r.phase==='reply'&&r.muted){replyTicket=null;ignore=r.active?.ticket}
 }
 function geometry(file){
   if(!file)return null;
   if(!cache.has(file)){
     const slot={};cache.set(file,slot);
     // Completion only populates this exact file's cache. Never apply from a promise.
     unpackFrame(file,shape(),{geometryOnly:true}).then(items=>{slot.items=items},()=>{slot.failed=true})
   }
   return cache.get(file)
 }
 function tick(v,host){
   if(layout!==shape()||actor!==r.actor){
     if(layout!==undefined){clear();if(r.phase==='reply')ignore=r.active?.ticket}
     layout=shape();actor=r.actor
   }
   if(program!==r.story||planLayout!==layout)restorePlan();
   const now=r.now(),back=baseScene();
   if(back!==activeScene){activeScene=back;pushClock=last=0}
   const saved=feed.profiles[feed.layoutKey(layout)]||feed.defaults;
   const layer=saved.find(l=>l.kind==='back'),subject=saved.find(l=>l.kind==='host');
   sceneReady=!!(scenery(back)&&!layer.locked&&!layer.hidden&&layer.scale<3&&r.story.source!=='film');
   const move=sceneReady&&settings.pushes.includes(pushKey())&&canMove()&&!r.temporaryScene;
   if(!move)pushClock=0;
   if(pushing&&last&&move)pushClock=Math.min(45000,pushClock+Math.max(0,now-last));
   pushing=move&&r.phase==='story'&&!showLock();last=now;
   if(!canMove()||locked()||v.film){
     decision=empty;prior='';liveName=v.film?'原片':'手动';
     explain=studio.audition?'本机彩排':r.story.source==='film'?'原声视频保留原片':locked()?'已暂停导播':'导播已关闭';return
   }
   if(settings.locked){explain='锁定中 · 人声和动作继续';return}
   if(!r.busy){
     if(r.phase!=='paused'){decision=empty;liveName='待播'}
     explain=r.phase==='paused'?'已暂停 · 等待继续播放':'播放时自动取景';return
   }
   if(manualTicket===r.active.ticket){explain='手动布局优先';return}
   const backdrop=v.actor.id==='nd-backdrop'&&!feed.performer;
   if(backdrop||subject.hidden||subject.locked){
     decision=empty;liveName=backdrop||subject.hidden?'纯景':'手动';
     explain=subject.locked?'人物图层已锁定':'保留纯景';
     if(r.phase==='reply')block(explain,'reply'+r.active.ticket);
     return
   }
   const ticket=r.active.ticket;
   if(r.phase==='reply'){
     if(r.muted||!sound.lanes.reply.gain.value){
       ignore=ticket;replyTicket=null;block('回复静音','reply'+ticket)
     }
     if(ignore!==ticket&&sound.live?.ticket===ticket&&sound.ctx.state==='running'&&v.mouth>0)replyTicket=ticket
     if(ignore!==ticket&&replyTicket!==ticket){explain='等待人声';return}
   }
   const mapping=r.phase==='story'?plan[r.part+1]:undefined;
   const index=r.phase==='reply'?(ticket===replyTicket?2:1):mapping??(ticket===openTicket?0:1);
   const file=feed.shortcuts?.read(layout,index),slot=geometry(file);
   if(!host&&(v.actor.movie||v.actor.photo)){
     explain='等待人物画面';return
   }
   if(slot&&!slot.failed&&!slot.items){explain='正在读取快切';return}
   const target=slot?.failed?{reason:'快切不可用，保留当前构图'}:shotGeometry({
     items:saved,index,preset:slot?.items,host,paired:host?.dataset?.paired==='true',zoom:feed.performer?1:r.actor.zoom||1,layout,product:settings.mode==='product'
   });
   const next=JSON.stringify([target.host,target.back]),was=prior||'[null,null]';
   if(next!==was){
     const reason=mapping!==undefined?'按段落编排':index===0?'篇首开场':index===2?v.welcome?'欢迎发声':r.reply?.occasion==='host'?'主持提问':'回应发声':liveName==='互动'?'恢复主讲':'进入主讲';
     cue(reason)
   }
   prior=next;decision=target;
   liveName=target.host||target.back||index===1?shotNames[index]:'主讲';
   explain=r.phase==='reply'&&ignore===ticket?'本次接话不切镜':r.phase==='reply'&&!replyTicket?'等待人声':target.reason;
   if(index!==1&&!target.host&&!target.back&&target.reason!=='沿用当前构图')block(target.reason,'skip'+ticket)
 }
 function layers(saved,aspect){
   if(aspect!==layout||!canMove())return saved;
   const step=pushClock/45000,zoom=step*step*(3-2*step)*.035;
   if(!zoom&&!decision.host&&!decision.back)return saved;
   return saved.map(l=>{
     if(l.locked||l.hidden)return l;
     if(l.kind==='host'&&decision.host)return {...l,...decision.host};
     if(l.kind==='back'&&!r.temporaryScene&&(decision.back||zoom)){
       const b={...l,...decision.back};
       b.scale=Math.min(3,b.scale*(1+zoom));return b
     }
     return l
   })
 }
 function setMode(mode){
   settings.mode=mode;settings.locked=false;clear();
   if(r.phase==='reply')ignore=r.active.ticket;
   remember();cycles.update();r.tell('SHOT_MODE',{reason:modes[mode]})
 }
 function lock(){
   settings.locked=!settings.locked;
   if(r.phase==='reply'){
     if(liveName==='互动'){decision=empty;prior='';liveName='主讲'}
     ignore=r.active.ticket;replyTicket=null
   }
   remember();cycles.update();r.tell('SHOT_LOCK',{reason:settings.locked?'锁定镜头':'解除锁定'})
 }
 function visual(v){
   const pic=feed.pictureStatus(),src=movieFrame(root,v.actor.id);
   const hidden=v.actor.id==='nd-backdrop'&&!feed.performer||v.film||feed.currentFrame(layout).find(l=>l.kind==='host').hidden;
   const available=movieActions(v.actor.id),active=src?.dataset.slot;
   const nodes=[],actions=$('shotVisual');
   const hint=hidden?pic.scenery:feed.performer?pic.motion:playbackHint(root,v)||pic.motion;
   put('shotMotion',[hint,pic.tone,pic.cut==='未启用'?'':pic.cut,pic.issue].filter(Boolean).join(' · '));
   const rows=stack?feed.currentFrame(layout).map(l=>[l.name,l.hidden||l.kind==='host'&&hidden?'隐藏':l.locked?'已锁定':'可见']):
     hidden?[[pic.scenery,'仅画面']]:feed.performer?[[feed.performer.label,'播放中']]:!v.actor.movie?[[v.actor.name,pic.motion]]:
     Object.entries(slots).map(([k,title])=>[title,active===k&&src&&!src.paused?'播放中':available.includes(k)?'已绑定':'缺素材']);
   const signature=JSON.stringify([stack,rows]);if(stampKey===signature)return;stampKey=signature;
   for(const [name,status] of rows){
     const card=el('div');card.append(el('strong',name),el('span',status));card.dataset.on=String(status==='播放中');nodes.push(card)
   }
   const more=el('button',stack?'编辑图层':'＋ 角色动作');
   more.onclick=()=>{panel.close();$(stack?'editFrame':'newVideoRole').click()};
   actions.replaceChildren(...nodes,more)
 }
 function update(v){
   const bg=cycles.status(),mode=settings.mode;
   const short=bg.next?bg.reason+' → '+bg.next:bg.reason;
   const now=(settings.locked?'锁定':liveName)+' · '+bg.current;
   put('shotCurrent',now);put('shotNext',short);
   const text=now+' · '+bg.mode+' · '+short+' · '+explain;
   if(text!==shown){shown=text;$('shotNow').title=text;$('shotNow').setAttribute('aria-label',text)}
   $('showShots').dataset.on=String(mode!=='off');
   $('sceneForward').title=bg.next?'下一景 · '+bg.next:'请先编排至少两景';
   for(const id of ['shotLock','holdShot']){
     put(id,settings.locked?'解锁':id==='shotLock'?'锁定':'锁定镜头');
     const b=$(id);b.setAttribute('aria-pressed',String(settings.locked));b.disabled=locked()||!!studio.audition
   }
   if(!panel.open)return;
   put('shotFormat',(layout==='landscape'?'横屏 16∶9':'竖屏 9∶16')+' · '+modes[mode]);
   put('shotLive',now);put('shotReason',[explain,lastReason&&'最近 · '+lastReason].filter(Boolean).join('　'));
   put('shotPlan',strategies[mode]);
   put('shotQueue',bg.current+' · '+(bg.mode===short?'':bg.mode+' · ')+short);
   $('shotStop').hidden=!r.busy&&r.phase!=='manual';
   for(const b of panel.querySelectorAll('[data-shot-mode]')){
     b.setAttribute('aria-pressed',String(b.dataset.shotMode===mode));b.disabled=locked()||!!studio.audition
   }
   $('pushScene').checked=settings.pushes.includes(pushKey());
   $('pushScene').disabled=!sceneReady||mode==='off'||!!r.temporaryScene;
   put('pushHint',!sceneReady?'请选未锁定的图片或视频':mode==='off'?'需先开启导播':r.temporaryScene?'临时背景不推近':showLock()?'推近暂停':'仅移动背景');
   visual(v);
   if($('shotScript').open&&editorKey!==clipKey(r.story,shape()))editPlan()
 }
 function editPlan(){
   editorKey=clipKey(r.story,shape());draft={...plan};
   const box=$('shotMap');box.replaceChildren();
   if(!r.story.clips.length||['missing','film'].includes(r.story.source)){
     box.append(el('p','请先选择可播放的分段音频。原声视频保留原片。'));return
   }
   const list=el('div',null,'cutRows'),controls=el('div',null,'row wrap'),msg=el('p');
   msg.setAttribute('role','status');
   const story=r.story,actor=r.actor,key=editorKey,scene=baseScene();
   const valid=()=>story===r.story&&actor===r.actor&&key===clipKey(r.story,shape())&&scene===baseScene();
   let time=0;
   story.clips.forEach((clip,i)=>{
     const row=el('label'),pick=el('select'),k=i+1;
     row.append(el('strong','第 '+k+' 段'),el('span',stamp(time)+'　'+(clip.caption||'原声录音')));time+=clip.duration;
     pick.add(new Option('跟随模式',''));shotNames.forEach((name,j)=>pick.add(new Option(name,String(j))));
     pick.value=String(plan[k]??'');pick.onchange=()=>{if(pick.value==='')delete draft[k];else draft[k]=Number(pick.value);msg.textContent='待确认 · 尚未应用'};
     row.append(pick);list.append(row)
   });
   const change=cuts=>{
     if(!valid())throw Error('节目、画面或角色已变化，请重新打开镜头表。');
     const next=readCuts(cuts,story.clips.length);
     localStorage.setItem(key,JSON.stringify(next));undo=plan;plan=next;editPlan();
     $('shotMap').lastChild.textContent='已保存。'+(settings.mode==='off'?'启用导播后生效。':'讲述时按段落取景。')
   };
   const show=cuts=>{
     draft={...cuts};Array.from(list.querySelectorAll('select'),(n,i)=>n.value=String(draft[i+1]??''));
     msg.textContent='待确认 · 尚未应用'
   };
   controls.append(env.button('本机建议',()=>show(story.clips.length>1?{1:0}:{})),
     env.button('清空',()=>show({})),env.button('撤销应用',()=>change(undo),!undo),env.button('确认应用',()=>change(draft),false,'main'));
   msg.textContent='只按分段建议开场。其余跟随模式，不分析录音内容。';
   box.append(list,controls,msg)
 }
 for(const id of ['shotLock','holdShot'])bind(id,lock);
 for(const id of ['showShots','shotNow'])bind(id,()=>{panel.showModal();cycles.update();update(r.snapshot())});
 for(const b of panel.querySelectorAll('[data-shot-mode]'))b.onclick=()=>setMode(b.dataset.shotMode);
 bind('shotClose',()=>panel.close());bind('shotStop',()=>{panel.close();$('stop').click()});
 bind('shotLayout',()=>{panel.close();$('editFrame').click()});
 for(const id of ['shotAssets','shotStack'])bind(id,()=>{
   stack=id==='shotStack';$('shotAssets').setAttribute('aria-pressed',String(!stack));$('shotStack').setAttribute('aria-pressed',String(stack))
 });
 $('shotScript').ontoggle=()=>{if($('shotScript').open)editPlan()};
 panel.onclose=()=>{$('shotScript').open=false};
 $('pushScene').onchange=e=>{
   const key=pushKey();settings.pushes=settings.pushes.filter(k=>k!==key);
   if(e.target.checked)settings.pushes.push(key);remember()
 };
 return {event,tick,update,layers,manual,get locked(){return settings.locked},get holdBackground(){return showLock()},
   useLayers:aspect=>layout===aspect&&canMove()&&!!(decision.host||decision.back||pushClock),
   get state(){return {mode:settings.mode,name:liveName,reason:explain,layout,locked:settings.locked,background:cycles.status(),pushClock}}}
}
