import {sceneGroups} from './scene-groups.mjs';
import {shotDirector} from './shot-director.mjs';
import {giftScenes} from './scenes.mjs';
import {materialShelf} from './shelf.mjs';
import {scriptBook} from './scripts.mjs';
import {welcomeLine} from './providers.mjs';
const $=id=>document.getElementById(id);
const intents={name:'起名字',hello:'问好',cat:'小猫',night:'道晚安',rain:'雨声',other:'陪伴'};
const pref='nightdesk-source-01';
const key=room=>room.id+'@'+room.platform;

// All sheet markup is static. File names, messages and other variable content use DOM text/value.
function sheet({title,html,open,submit,remove,confirmRemoval='移除这条规则？素材和录音会保留。',apply='保存'}){
 const dialog=$('deskDialog'),form=$('deskForm'),ok=$('sheetApply'),cancel=$('sheetCancel'),del=$('sheetRemove'),close=$('dismissSheet');
 if(dialog.open)return;
 let working=false;
 const lock=value=>{
   working=value;ok.disabled=del.disabled=cancel.disabled=close.disabled=value;
   ok.textContent=value?'处理中…':apply
 };
 $('sheetContent').innerHTML=html;$('deskDialogTitle').textContent=title;
 $('sheetError').textContent='';lock(false);del.hidden=!remove;
 const run=async fn=>{
   if(working)return;
   lock(true);
   try{await fn();finish()}
   catch(e){$('sheetError').textContent=e.message||'未能保存，请检查输入。'}
   finally{lock(false)}
 };
 form.onsubmit=e=>{e.preventDefault();run(submit)};
 del.onclick=()=>{if(remove&&confirm(confirmRemoval))run(remove)};
 close.onclick=cancel.onclick=()=>{if(!working)finish()};
 dialog.oncancel=e=>{e.preventDefault();if(!working)finish()};
 function finish(){
   for(const v of dialog.querySelectorAll('video')){v.pause();v.removeAttribute('src');v.load()}
   $('sheetContent').replaceChildren();form.onsubmit=del.onclick=null;
   dialog.close()
 };
 open();dialog.showModal()
}
export function workbench(options){
 const env={...options,sheet,checkLine:welcomeLine};
 const {radio:r,el,put,bind,wrap,go,planner,notify,director,live}=env;
 const from=$('chatRoom');
 let preferred='',selected=null,history=null,answering=null,focus='',signature='',logKey='';
 try{preferred=localStorage.getItem(pref)||''}catch{notify('未能读取房间选择。')}
 planner.open();
 const shelf=materialShelf(env),gifts=giftScenes(env),cycles=sceneGroups(env);
 const shots=env.studio.feed.shots=shotDirector(env,cycles);
 const scripts=scriptBook({...env,shelf});
 function origin(kind){
   const items=planner.list(),room=items.find(v=>key(v)===from.value)||items[0];
   const audience=items.filter(x=>x.track===room.track).length;
   return {kind,room:key(room),key:kind+':'+key(room),name:room.name,audience,platform:room.platform}
 }
 function reach(src){return src.audience===1?'独立编排':'共用音轨 · '+src.audience+' 个账号位'}
 function showRooms(){
   if(live.capture()){lockSource();return}
   const list=planner.list();
   from.replaceChildren(...list.map(room=>new Option(room.name,key(room))));
   if(list.some(room=>key(room)===preferred))from.value=preferred;
   selected=origin('manual');put('roomReach',reach(selected));
   scripts.refresh()
 }
 function lockSource(){
   const captured=live.capture();
   from.disabled=!!captured;
   if(captured){
     put('roomReach','识别中 · '+reach(captured))
   }else if(selected)put('roomReach',reach(selected))
 }
 from.onchange=wrap(()=>{
   preferred=from.value;selected=origin('manual');lockSource();live.sourceChanged();
   localStorage.setItem(pref,preferred)
 });
 $('rooms').addEventListener('rosterchange',showRooms);
 showRooms();
 function inbox(){
   const manual=r.groups.filter(g=>g.origin?.kind!=='panel');
   const root=$('inbox');
   const sig=JSON.stringify(manual.map(g=>[g.id,g.count,g.reason,focus===g.id]));
   if(sig===signature)return;
   signature=sig;
   root.replaceChildren(...manual.map(g=>{
     const n=el('button',null,'entry');n.type='button';
     const text=g.text+(g.count>1?' × '+g.count:'');
     n.append(el('span',g.origin?.name||'本机'),el('b',text),el('small',g.origin?.kind==='sample'?'模拟':'手动'));
     n.title=g.reason;n.setAttribute('aria-pressed',String(g.id===focus));
     n.onclick=()=>{focus=g.id;r.tell('SELECT_MESSAGE')};return n
   }))
 }
 function active(){
   return r.waiting||(!r.pending?.recorded&&!r.pending?.welcome?r.pending:null)||r.groups.find(g=>g.id===focus)||r.groups[0]
 }
 function update(){
   cycles.update();shelf.update();scripts.refresh();inbox();lockSource();$('sheetPanic').hidden=!r.busy&&r.phase!=='manual';
   const g=active(),target=r.reply||r.pending||g,src=target?.origin;
   const smart=$('listenMode').value==='smart',reading=live.capture(),mode=$('listenMode').value;
   const status=director.status;
   const local=director.windowsAllowed&&(live.state.model||($('useModel').checked?$('modelSize').value:''));
   put('engineMode',live.pendingHuman?'待人工处理':mode==='review'?'仅看留言':smart?(status?.text?.online?status.text.provider:'在线 AI 待配置'):local?'本机 Qwen '+local.toUpperCase():'本机规则');
   put('engineVoice',live.pendingHuman||mode==='review'?'不自动出声':director.bankName?director.bankName+(smart&&status?.voice?.online?' + '+status.voice.provider:'录音'):smart&&status?.voice?.online?status.voice.provider:director.windowsAllowed?'Windows 慧慧':'仅原声规则');
   const responding=r.pending||r.reply||r.waiting;
   const liveVisible=reading&&!$('readerBox').hidden;
   $('responseNow').hidden=!liveVisible;
   $('quietReply').hidden=!!(live.pendingHuman||liveVisible||g||responding||history);
   const stage=r.reply?4:r.pending||r.waiting?3:g?2:history?4:0;
   for(const [index,step] of Array.from($('flow').children).entries()){
     step.classList.toggle('reached',index<stage);
     step.classList.toggle('current',index===stage-1)
   }
   let text='';
   if(live.pendingHuman)text='自动回应已暂停，请查看顶部提醒。';
   else if(src)text=(src.kind==='panel'?'窗口识别':'本机测试')+' · '+src.name+'　'+(target.ruleTitle||intents[target.topic]||'互动')+' · '+reach(src);
   else if(responding)text=responding.status+' · '+(responding.line||'正在准备');
   else if(!g&&history)text=history;
   put('routeDetail',text);
   $('routeDetail').hidden=!text;
   $('suggestion').hidden=!!(liveVisible&&g?.origin?.kind==='panel'&&(r.waiting===g||r.pending===g));
   $('answerDesk').dataset.active=String(!!stage);
   const k=g?.id+'-'+g?.reason;
   if(k!==logKey){logKey=k;if(g&&g.reason==='待选评')$('suggestion').scrollTop=0}
 }
 function incoming(text,kind='manual'){
   const source=live.capture();
   const src=source?{...source,kind,key:kind+':'+source.room}:origin(kind);
   const item=r.receive(text,src);
   if(!item)return null;
   history=null;focus=item.id;
   const rule=scripts.match(item);
   if(rule&&kind==='manual'){
     item.reason='命中「'+rule.words+'」';
     item.line='点「执行规则」在当前节目试播。不会向平台发送。'
   }
   return item
 }
 function ruleButton(g){
   const rule=scripts.match(g);
   if(!rule||g.done||r.waiting||r.pending||r.reply)return;
   return env.button('执行规则',()=>scripts.execute(g,rule),r.phase!=='story'||r.muted,'direct')
 }
 function event(e){
   scripts.onEvent(e);gifts.event(e);cycles.event(e);shots.event(e);
   if(e.type==='REPLY_START')answering=r.reply?.origin?'刚刚已回应 · '+r.reply.origin.name+'　'+r.reply.line:null;
   if(e.type==='REPLY_FINISH'&&answering){history=answering;answering=null}
   if(['SKIP_REPLY','PAUSE','HUMAN_TAKEOVER','AUDIO_ERROR'].includes(e.type))answering=null;
   if(['HARD_STOP','ACTOR_SWITCH','CUE','CLEAR_UNPLAYED','PROGRAM_END','READER_CLEAR'].includes(e.type)){history=null;answering=null;focus=''}
   if(e.type==='FILTER'){history='这条留言已被本机过滤，没有进入互动队列。';focus=''}
 }
 bind('sheetPanic',()=>$('stop').click());
 for(const [id,target] of Object.entries({compactCue:'cueDesk',compactCenter:'proCenter',compactSkills:'skillDesk'}))bind(id,()=>$(target).click());
 bind('deskExtras',()=>{$('moreDesk').open=true;$('toolsBar').scrollIntoView({block:'start'})});
 bind('addRecording',()=>{go('library');$('phrasesPanel').open=true;$('phrasesPanel').scrollIntoView({block:'start'})});
 $('welcomeEnabled').addEventListener('change',()=>shelf.update());
 $('welcomeEvery').addEventListener('change',()=>shelf.update());
 $('listenMode').addEventListener('change',update);
 live.connect({origin:()=>origin('panel'),gifts:gifts.receive,cancelGiftVoice:gifts.cancelVoice,onActive(){if(!live.capture()){gifts.end();history=null;answering=null;focus='';showRooms()}update()},
   match:scripts.match,execute:scripts.execute,yieldToViewer:scripts.yieldToViewer,selected(g){history=null;focus=g?.id||''}});
 return {update,event,incoming,ruleButton,active,appendReplies:scripts.appendReplies,storeScript:shelf.storeScript,selectFiles:shelf.selectFiles,
   meters(v){cycles.tick();shots.update(v);shelf.meters(v)},
   tick(){if(!env.studio.audition)scripts.tick();lockSource()},
   dispose(){cycles.dispose();gifts.dispose();shelf.dispose();scripts.dispose()}}
}
