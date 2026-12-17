import {sceneOnly,SAMPLE} from './packs.mjs';
import {stamp} from './portrait.mjs';
import {helloLine} from './providers.mjs';
import {liveGuide} from './liveguide.mjs';
import {rehearsal} from './audition.mjs';
import {onAir} from './air-panel.mjs';

const $=id=>document.getElementById(id),body=document.body;
const MODE='nightdesk-view-05',FROM='nightdesk-prep-05';
const title={rooms:'房间管理',audio:'混音与试音',output:'输出与录制',casts:'角色与场景',review:'评论队列',library:'故事和录音',channels:'直播工具',save:'备份与恢复',show:'节目单',health:'体检与日志',guide:'一页上手',chat:'接入与识别'};
export function layoutDesk(env){
 const {radio:r,sound,studio,live,director,action,bind,el,button,notify,put,go,choose,sceneChange,actors,sets,stories,playable,useStory,legacy,ready}=env;
 const app=body.dataset,guide=liveGuide(env),test=rehearsal(env);
 const air=onAir({...env,chat,prepare:()=>switchMode('simple')});
 const stored=localStorage.getItem(MODE);
 let previous=localStorage.getItem(FROM)==='pro'?'pro':'simple',returnTo=null,listKey='',listening=false,lastTick=0;
 const peek=$('appearance05'),check=$('checkRoom');
 const platform=$('platformTarget');
 function remember(){
   try{localStorage.setItem(MODE,app.mode);localStorage.setItem(FROM,previous)}
   catch{notify('无法保存模式选择，下次需要重选。')}
 }
 function switchMode(next){
   guide.close();env.helper.close();go('home');
   if(next!=='live')previous=next;
   app.mode=next;remember();window.scrollTo(0,0);
   put('modeCaption',next==='live'?'直播模式':'简易模式');
   $('assistant05').hidden=next==='live';
   update();$('modeBar').scrollIntoView({block:'start'})
 }
 function drawer(key){
   if(key!=='chat')guide.close();
   if(key==='home'){
     if(app.drawer){
       delete app.drawer;$('drawerHead').hidden=true;
       if(returnTo?.isConnected)returnTo.focus({preventScroll:true});returnTo=null
     }
     return
   }
   env.helper.close();
   if(!app.drawer)returnTo=document.activeElement;
   app.drawer=key;$('drawerHead').hidden=false;put('drawerTitle',title[key]||'更多设置');
   const panel=key==='chat'?$('liveDesk'):document.querySelector('.work > [data-page="'+key+'"]');
   panel.scrollTop=0;$('drawerClose').focus({preventScroll:true})
 }
 function chat(force=false){
   if(app.mode==='pro'){
     go('home');$('liveDesk').scrollIntoView({block:'center'})
   }else drawer('chat');
   if(!live.state.connected)$('findPanel').click();
   guide.chat(force===true)
 }
 function selectPlatform(name){
   if(platform.disabled||live.state.connected)return;
   const room=$('chatRoom');
   const match=Array.from(room.options).find(o=>o.value.endsWith('@'+name));
   if(match&&!room.value.endsWith('@'+name)){room.value=match.value;room.dispatchEvent(new Event('change'))}
   platform.value=name;platform.dispatchEvent(new Event('change'));update();
   if(name!=='local'&&!match)notify('当前编排没有这个平台。请先在房间管理里设置来源。')
 }
 function list(){
   const key=JSON.stringify([r.actor.id,r.story.id,r.phase,r.canSkip,studio.trial.active,stories.map(s=>[s.id,s.title,playable(s)])]);
   if(key===listKey)return;
   listKey=key;
   const root=$('storyList05'),items=stories.filter(s=>s===SAMPLE||playable(s));
   root.replaceChildren();
   if(!items.length)root.append(el('p','还没有故事，选一段录音就能开始。'));
   const blocked=r.busy||r.canSkip||studio.trial.active||['stopped','manual'].includes(r.phase);
   const use=async story=>{
     if(blocked)return;
     if(story===SAMPLE&&!playable(story))await studio.trial.prepare(true);
     if(playable(story))useStory(story)
   };
   if(items.length>3){
     const choice=el('select');choice.setAttribute('aria-label','故事库');
     choice.replaceChildren(...items.map(s=>new Option(s.title,s.id)));choice.value=r.story.id;
     choice.onchange=env.wrap(()=>use(items.find(s=>s.id===choice.value)));
     choice.disabled=blocked;root.append(choice)
   }
   for(const s of [r.story,...items.filter(s=>s!==r.story)].filter(s=>items.includes(s)).slice(0,items.length>3?2:3)){
     const b=button('',()=>use(s),blocked);b.setAttribute('aria-pressed',String(s===r.story));
     b.append(el('strong',s.title),el('span',playable(s)?stamp(s.clips.reduce((n,c)=>n+c.duration,0)):studio.trial.active?'准备中':'免费示例'));
     root.append(b)
   }
   $('sample05').hidden=!stories.includes(SAMPLE)||items.length>2;
   $('sample05').disabled=blocked;
   $('sample05').onclick=env.wrap(()=>use(SAMPLE));$('pickFile05').disabled=blocked
 }
 function look(){
   const a=r.swap?.actor||r.actor;
   const actor=$('actor05'),scene=$('scene05');
   actor.replaceChildren(...[sceneOnly,...actors].map(x=>new Option(x===sceneOnly?'纯景电台 · 只留声音':x.name,x.id)));
   scene.replaceChildren(...sets.map(x=>new Option(x.name,x.id)));
   actor.value=a.id;scene.value=r.scene.id;
   actor.onchange=()=>{
     const selected=actors.find(n=>n.id===actor.value),own=!!(selected?.movie||selected?.photo);
     $('backdrop05').hidden=own;
     $('groups05').hidden=!!selected||!sets.length;
     $('addBackdrop05').hidden=own;
     put('lookNote',own?'使用角色自带的画面。':actor.value===sceneOnly.id?'只显示背景。讲故事、欢迎和回复时都不出镜。':'保留故事原声，角色动作跟随节目状态。')
   };
   actor.onchange();peek.showModal()
 }
 function applyLook(){
   const actor=actors.find(a=>a.id===$('actor05').value)||sceneOnly;
   const scene=sets.find(s=>s.id===$('scene05').value);
   choose(actor,'segment');
   if(scene&&scene!==r.scene){if(r.swap)r.swap.scene=scene;else sceneChange(scene)}
   peek.close()
 }
 async function listen(){
   if(listening||r.busy||r.muted)return;
   listening=true;update();
   try{
     await sound.unlock();
     const clip=studio.phrases.find(p=>p.actor===r.actor.id);
     if(clip){sound.preview(clip.key);notify('正在试听当前角色的原声。');return}
     const actor=r.actor,voice=await live.speech(helloLine),b=await sound.decode(Uint8Array.from(atob(voice.audio),c=>c.charCodeAt(0)).buffer);
     if(!director.canSpeak||actor!==r.actor||r.busy||r.muted||['stopped','manual'].includes(r.phase))return;
     sound.buffers.set('prepare-voice',b);sound.preview('prepare-voice');notify('本机试听 · '+(voice.kind==='recording'?director.bankName:'Windows 慧慧'))
   }finally{listening=false;update()}
 }
 function windowAction(){
   if(live.state.window||studio.feed.native||studio.feed.bridgeActive)go('output');
   else $('windowStart').click()
 }
 function soundAction(){
   if(r.muted)return action('mute');
   if(!playable(r.story)&&r.story===SAMPLE)return $('sample05').click();
   if(!playable(r.story))return $('pickFile05').click();
   go('audio')
 }
 function checks(){
   const s=live.state,has=playable(r.story),marked=['mark','both'].includes(r.overlay),levels=sound.levels();
   const confirmed=has&&test.last?.id===r.story.id&&test.last.sound;
   const audible=has&&!r.muted&&levels.story>0&&sound.ctx.state==='running'&&(confirmed||r.busy);
   const source=$('chatRoom').value.split('@').at(-1),match=platform.value==='local'||source===platform.value;
   const markedLabel=marked?'已开':'纯画面';
   const saved=$('storageState').textContent;
   const mode=s.mode||$('listenMode').value,smart=mode==='smart';
   const method=mode==='review'?'只看留言':!s.auto?'接话已关':smart?'在线回复':director.bankName?director.bankName+'录音':!director.windowsAllowed?'仅原声规则':$('useModel').checked?'本机小模型':'本机规则';
   const modelReady=!director.windowsAllowed||!$('useModel').checked||mode!=='local'||s.model||live.modelVerified;
   const history=s.reading&&s.rows.length>0;
   return [
     ['声音',audible,r.muted?'已静音':!has?'准备故事':!levels.story?'音量为零':confirmed?'试播有声':audible?'播放中':'待试听',
       r.muted?'节目已静音。':!has?'请准备本机示例或导入录音。':confirmed?'刚才试播时检测到了节目声音，请听回放确认音量。':'故事音量 '+Math.round(levels.story*100)+'%，回复 '+Math.round(levels.reply*100)+'%。建议先听回放。',r.muted?'恢复声音':!has?'准备故事':!levels.story||r.busy?'调音量':'试播 30 秒',!r.muted&&has&&levels.story&&!r.busy?test.start:soundAction],
     ['节目窗',s.window,s.window?'已打开':studio.feed.native?'打开中':'未打开',s.window?'独立窗口 '+s.size+'。请在直播工具里采集「NightDesk 节目画面」。':'打开无边框节目窗口，再去直播工具里核对画面。',s.window?'查看输出':'打开节目窗',windowAction],
     ['弹幕识别',history&&match&&!s.hold,s.hold?'等你处理':!match?'核对房间':history?'已读到':s.reading?'等留言':'未接入',
       !match?'平台和来源房间不一致，请核对直播账号。':s.hold?'有求助提醒，自动回应暂时停止。':history?'已读到本机选区的留言。进场提示不代表总人数。':s.reading?'接入后发一条新留言，看主控是否收到。':'分享直播工具的聊天窗口，确认聊天选区。','查看弹幕',chat],
     ['AI 标识',marked,markedLabel,marked?'画面已显示标识，仍请核对平台的 AI 内容声明。':'保留纯画面。使用合成声音或虚拟形象时，请核对平台标识。','打开标识',()=>$('toggleMark').click()],
     ['素材保存',saved.includes('已获长期保存'),saved,saved+'。清除浏览器数据前请先备份。','备份素材',()=>go('save')],
     ['回应方式',!!modelReady&&(!smart||s.reading&&s.remaining>0&&!live.repliesPaused),method,
       smart?(s.reading?'本次剩余 '+s.remaining+' 轮在线互动。':'在线服务可能计费，接入前请确认上限。'):!modelReady?'本机模型待检查。可关闭它，继续使用免费规则。':method+'。定时欢迎和进场欢迎可独立设置。',smart?'核对上限':'互动规则',smart?chat:live.openRules]
   ]
 }
 function preflight(){
   const rows=checks(),left=rows.filter(x=>!x[1]).length;
   put('howReady',left?'还有 '+left+' 项待核对，可以先进入直播模式。':'本机已就绪，请在直播工具里核对采集结果。');
   const list=$('checkItems');
   for(const [i,[label,ok,,copy,fix,fn]] of rows.entries()){
     let row=list.children[i];
     if(!row){
       row=el('div');row.append(el('span'),el('strong',label),el('p'),el('button'));list.append(row)
     }
     const [badge,,note,op]=row.children;
     row.dataset.ready=ok?'yes':'no';
     badge.textContent=ok?'已就绪':'待处理';note.textContent=copy;
     op.hidden=ok;op.textContent=fix;op.onclick=env.wrap(async()=>{check.close();await fn()})
   }
 }
 function showCheck(){
   guide.close();preflight();check.showModal()
 }
 function update(){
   if(!ready())return;
   guide.update();if(check.open)preflight();
   if(app.mode==='pro')return;
   const v=r.snapshot(),simple=app.mode==='simple',s=live.state;
   put('lookName',r.actor===sceneOnly?v.scene.name+' · 纯景':r.actor.name+' · '+v.scene.name);
   put('lookVoice',simple?studio.phrases.some(p=>p.actor===r.actor.id)?'有原声短句':r.actor===sceneOnly?'只留声音':'故事原声':s.size||$('liveShape').selectedOptions[0]?.textContent||'');
   const info=checks();
   for(const [i,name] of ['Sound','Window','Chat','Mark'].entries()){
     const [,ok,short]=info[i],node=$((simple?'prep':'air')+name);
     node.dataset.ready=ok?'yes':'no';
     const status=node.lastElementChild;
     if(status.textContent!==short)status.textContent=short
   }
   $('panic05').hidden=simple&&!r.busy&&!r.muted&&!s.connected&&!studio.feed.native&&!studio.feed.live;
   if(!simple){air.update(v);return}
   list();
   const has=playable(r.story),locked=['stopped','manual'].includes(r.phase);
   $('easyStories').classList.toggle('need05',!has&&r.story!==SAMPLE);
   put('prepSummary',s.hold?'有留言需要亲自处理，请查看提醒。':studio.trial.active?$('trialState').textContent:
     r.busy?'节目正在播放。切换模式不会中断声音或画面。':!has&&r.story===SAMPLE?'可以直接试播免费示例，也可以导入自己的故事。':!has?'先选一个能播放的故事。':legacy?'上次的设置已带过来。先听一段，再核对画面和弹幕。':'故事已选好，先试播一段吧。');
   $('listen05').disabled=listening||r.busy||r.muted||locked||r.canSkip;
   $('switchLook').disabled=locked;
   $('teachMe').hidden=r.busy||locked;$('test05').hidden=r.busy||locked;
   $('test05').disabled=r.busy||locked||r.canSkip||!has&&r.story!==SAMPLE||studio.trial.active;
   $('prepPlay').hidden=!r.busy&&!locked;put('prepPlay',r.phase==='stopped'?'解除急停':r.phase==='manual'?'关麦并继续':'暂停');
   $('prepWindow').disabled=locked;$('connect05').disabled=locked;
   put('connect05',s.connected?'查看实时弹幕':'帮我选弹幕窗口');
   put('easyFootnote',r.muted?'声音已静音，点声音可恢复。':studio.feed.native||studio.feed.live||s.connected?'已有节目输出或共享，停止后可单独试录。':'先录 30 秒听听看，不会开播。');
   for(const n of $('platform05').children){
     n.setAttribute('aria-pressed',String(n.dataset.platform===platform.value));n.disabled=platform.disabled||s.connected
   }
 }
 function tick(){
   if(performance.now()-lastTick<240)return;
   lastTick=performance.now();update()
 }
 function event(e){
   test.event(e);
   if(e.type==='HARD_STOP'){
     guide.close();
     for(const d of document.querySelectorAll('dialog[open]'))if(d.id!=='deskDialog'||!$('sheetCancel').disabled)d.close();
     drawer('home')
   }
 }
 bind('drawerClose',()=>go('home'));bind('drawerStop',()=>action('stop'));
 bind('assistant05',()=>$('openAssistant').click());
 bind('teachMe',guide.home);
 bind('test05',()=>{guide.close();return test.start()});
 bind('toCheck',showCheck);
 bind('proSimple',()=>switchMode('simple'));bind('easyPro',()=>switchMode('pro'));
 bind('proAir',()=>switchMode('live'));bind('airBack',()=>switchMode(previous));
 bind('closeCheck',()=>check.close());
 bind('enterAir',()=>{check.close();switchMode('live')});bind('checkAgain',preflight);
 bind('panic05',()=>action('stop'));bind('prepPlay',()=>$('play').click());
 bind('listen05',listen);bind('connect05',()=>chat());
 bind('teachChat',()=>chat(true));
 for(const prefix of ['air','prep']){
   bind(prefix+'Chat',()=>chat());bind(prefix+'Mark',()=>$('toggleMark').click());
   bind(prefix+'Window',windowAction);bind(prefix+'Sound',soundAction)
 }
 bind('switchLook',look);bind('airLook',look);bind('applyLook',applyLook);bind('closeLook',()=>peek.close());
 bind('groups05',()=>{applyLook();if(r.actor===sceneOnly)$('cycleSetup').click();else notify('切换到纯景后就可以编排画面组。')});
 bind('addBackdrop05',()=>{peek.close();$('backdropFiles').click()});
 for(const n of $('platform05').children)n.onclick=()=>selectPlatform(n.dataset.platform);
 bind('pickFile05',()=>$('selectAssets').click());
 const drop=$('dropStory');
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};
 drop.ondragleave=()=>drop.classList.remove('over');
 drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');$('mediaDesk').ondrop(e)};
 drop.onclick=()=>$('pickFile05').click();
 function keys(e){
   if(e.key==='Escape'&&(app.mode==='live'||app.drawer||studio.audition||$('testRoom').open||document.querySelector('#interactionDialog[open]')&&r.busy)){
     e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)action('stop');return
   }
   if(e.key!=='Tab'||!app.drawer||document.querySelector('dialog[open]'))return;
   const root=app.drawer==='chat'?$('liveDesk'):document.querySelector('.work > [data-page="'+app.drawer+'"]');
   const controls=[$('drawerClose'),...($('drawerStop').getClientRects().length?[$('drawerStop')]:[]),...[...root.querySelectorAll('button,input,select,a[href],textarea,summary')].filter(x=>!x.disabled&&x.tabIndex>=0&&x.getClientRects().length)];
   const index=controls.indexOf(document.activeElement);
   if(index<0||e.shiftKey&&index===0||!e.shiftKey&&index===controls.length-1){e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus()}
 }
 window.addEventListener('keydown',keys,true);
 const initial=['simple','live','pro'].includes(stored)?stored:legacy?'pro':'simple';
 const destination=location.hash.slice(1);
 switchMode(initial);
 if(Object.hasOwn(title,destination)&&destination!=='chat')go(destination);
 else if(!stored&&legacy)notify('原有设置已保留，顶栏可以切换简易模式。');
 else if(!legacy&&!stored&&!localStorage.getItem('nightdesk-taught-05'))requestAnimationFrame(()=>{if(app.mode==='simple'&&!r.busy&&!app.drawer&&!document.querySelector('dialog[open]'))guide.home()});
 return {tick,update,drawer,event,switchMode,dispose(){window.removeEventListener('keydown',keys,true);guide.close();test.dispose()}}
}
