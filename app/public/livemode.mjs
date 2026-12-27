import {sceneOnly,SAMPLE} from './packs.mjs';
import {stamp} from './portrait.mjs';
import {helloLine} from './providers.mjs';
import {liveGuide} from './liveguide.mjs';
import {rehearsal} from './audition.mjs';
import {cueDesk} from './cue-desk.mjs';
import {skillDesk} from './skills.mjs';
import {liveCenter} from './insights.mjs';
import {soundDesk} from './sound-desk.mjs';
import {onAir} from './air-panel.mjs';
import {controlRoom} from './control-room.mjs';

const $=id=>document.getElementById(id),body=document.body;
 const MODE='nightdesk-view-05',FROM='nightdesk-prep-05',STUDIO='nightdesk-studio-view-01';
const title={rooms:'房间管理',audio:'混音与试音',output:'输出与录制',casts:'角色与场景',review:'评论队列',library:'故事和录音',channels:'直播工具',save:'备份与恢复',show:'节目单',health:'体检与日志',guide:'一页上手',chat:'接入与识别'};
export function layoutDesk(env){
 const {radio:r,sound,studio,live,director,action,bind,el,button,notify,put,go,choose,sceneChange,actors,sets,stories,playable,useStory,legacy,ready}=env;
 const app=body.dataset,guide=liveGuide(env),test=rehearsal(env);
 const air=onAir({...env,chat,prepare:()=>switchMode('simple')});
 const audio=soundDesk(env),skills=skillDesk(env,audio),cue=cueDesk(env),center=liveCenter(env,audio);
 const stored=localStorage.getItem(MODE);
 let previous=localStorage.getItem(FROM)==='pro'?'pro':'simple',returnTo=null,listKey='',listening=false,lastTick=0;
 const peek=$('appearance05'),check=$('checkRoom');
 const platform=$('platformTarget');
 let consoleMode=body.hasAttribute('data-console-edition');
 const deck=consoleMode?controlRoom(env,audio,center,air,showCheck,enabled=>{
   consoleMode=enabled;
   if(!enabled)studioView(localStorage.getItem(STUDIO)!=='classic');
   switchMode('live')
 }):null;
 function remember(){
   try{localStorage.setItem(MODE,app.mode);localStorage.setItem(FROM,previous)}
   catch{notify('无法保存模式选择，下次需要重选。')}
 }
 function switchMode(next){
   guide.close();env.helper.close();go('home');
   if(next!=='live')previous=next;
   app.mode=next;
   const control=consoleMode&&next==='live';
   if(control)studioView(false);
   deck?.switchTo(control);
   if(!control)remember();
   window.scrollTo(0,0);
   put('modeCaption',next==='live'?'直播模式':'简易模式');
   $('assistant05').hidden=next==='live';
   update();if(!control)$('modeBar').scrollIntoView({block:'start'})
 }
 function drawerPanel(key){
   if(key==='chat')return $('liveDesk');
   if(key==='services')return $('wizard').hidden?$('serviceCard'):$('wizard');
   return document.querySelector('.work > [data-page="'+key+'"]')
 }
 function drawer(key){
   if(app.drawer==='services'&&key!=='services')env.hideServices();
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
   app.drawer=key;$('drawerHead').hidden=false;put('drawerTitle',key==='services'?'模型与声音':title[key]||'更多设置');
   const panel=drawerPanel(key);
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
   if(!items.length)root.append(el('p','还没有节目，导入一段录音或视频就能开始。'));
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
 const castKey=id=>'nightdesk-zoom-'+id;
 const paired=()=>actors.find(a=>a.movie&&director.bank?.actors.includes(a.id));
 const sizes=Array.from($('movieZoom').options,o=>Number(o.value));
 for(const a of actors.filter(a=>a.movie)){
   try{
     const value=Number(localStorage.getItem(castKey(a.id)));
     a.zoom=sizes.includes(value)?value:1
   }catch{notify('人物大小未能读取，请在切换画面中核对。')}
 }
 let lastActor=r.actor===sceneOnly?null:r.actor;
 function quickCast(){
   const a=r.actor===sceneOnly?(actors.includes(lastActor)?lastActor:paired()):sceneOnly;
   if(!a)return look();
   if(a===sceneOnly)lastActor=r.actor;
   else r.mode='host';
   choose(a,'segment');
   if(r.swap)notify('将在当前段落结束时切换画面。')
 }
 function look(){
   const a=r.swap?.actor||r.actor;
   const actor=$('actor05'),scene=$('scene05');
   actor.replaceChildren(...[sceneOnly,...actors].map(x=>new Option(x===sceneOnly?'纯景电台 · 只留声音':x.name,x.id)));
   scene.replaceChildren(...sets.map(x=>new Option(x.name,x.id)));
   actor.value=a.id;scene.value=r.scene.id;
   actor.onchange=()=>{
     const selected=actors.find(n=>n.id===actor.value),own=!!(selected?.movie||selected?.photo);
     $('backdrop05').hidden=!sets.length;
     $('groups05').hidden=!sets.length;
     $('addBackdrop05').hidden=false;
     $('movieFit').hidden=!selected?.movie;
     $('movieZoom').value=String(selected?.zoom||1);
     $('movieMode').value=r.mode;
     put('lookNote',own?'透明角色会叠加在背景上。全画幅的不透明视频可能遮住背景。':actor.value===sceneOnly.id?'只显示背景。讲故事、欢迎和回复时都不出镜。':'保留故事原声，角色动作跟随节目状态。')
   };
   actor.onchange();peek.showModal()
 }
 function applyLook(){
   const actor=actors.find(a=>a.id===$('actor05').value)||sceneOnly;
   const scene=sets.find(s=>s.id===$('scene05').value);
   if(actor.movie){
     const zoom=Number($('movieZoom').value);
     actor.zoom=zoom;r.mode=$('movieMode').value;
     try{localStorage.setItem(castKey(actor.id),String(zoom))}catch{notify('这次人物大小未能保存。')}
     r.tell('MODE')
   }
   if(actor!==sceneOnly)lastActor=actor;
   choose(actor,'segment');
   if(scene&&scene!==r.scene){if(r.swap)r.swap.scene=scene;else sceneChange(scene)}
   peek.close()
 }
 async function listen(){
   if(listening||r.busy||r.muted)return;
   listening=true;update();
   try{
     await sound.unlock();
     const clip=studio.phrases.find(p=>director.acceptsPhrase(p));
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
   if(r.phase==='stopped'||r.phase==='manual'&&!playable(r.story))return notify('请先解除急停或结束接管。');
   if(r.muted)return action('mute');
   if(!playable(r.story)&&body.hasAttribute('data-control'))return $($('ndDemo').hidden?'selectAssets':'ndDemo').click();
   if(!playable(r.story)&&r.story===SAMPLE)return $('sample05').click();
   if(!playable(r.story))return $('pickFile05').click();
   go('audio')
 }
 function checks(){
   const s=live.state,has=playable(r.story),marked=studio.feed.marked,levels=sound.levels();
   const confirmed=has&&test.last?.id===r.story.id&&test.last.sound;
   const detached=sound.mix.monitorMuted&&!audio.connected;
   const audible=has&&!detached&&!r.muted&&levels.story>0&&sound.ctx.state==='running'&&(confirmed||r.busy);
   const source=$('chatRoom').value.split('@').at(-1),match=platform.value==='local'||source===platform.value;
   const markedLabel=marked?'已开':'纯画面';
   const saved=$('storageState').textContent;
   const mode=s.mode||$('listenMode').value,smart=mode==='smart';
   const method=mode==='review'?'只看留言':!s.auto?'接话已关':smart?'在线回复':director.bankName?director.bankName+'录音':!director.windowsAllowed?'仅原声规则':$('useModel').checked?'本机小模型':'本机规则';
   const modelReady=!director.windowsAllowed||!$('useModel').checked||mode!=='local'||s.model||live.modelVerified;
   const history=s.reading&&s.rows.length>0;
   const picture=studio.feed.pictureStatus();
   const sending=audio.devices;
   const inControl=body.hasAttribute('data-control'),sample=inControl&&!$('ndDemo').hidden;
   return [
     ['声音',audible,r.muted?'节目静音':detached?'未接送声':sound.mix.delivery?'独立送声':sound.mix.monitorMuted?'已关监听':!has?'准备故事':!levels.story?'音量为零':confirmed?'试播有声':audible?'播放中':'待试听',
       r.muted?'节目已静音。':detached?'本机监听已关闭，未连接独立送声。请恢复监听或重新连接设备。':sound.mix.monitorMuted?'本机监听已关闭。直播工具必须接收独立音轨，请核对电平。':!has?sample?'用随附录音试播，或从控制台导入自己的节目。':'请准备本机示例或导入录音。':confirmed?'刚才试播时检测到了节目声音，请听回放确认音量。':'故事音量 '+Math.round(levels.story*100)+'%，回复 '+Math.round(levels.reply*100)+'%。建议先听回放。',r.muted?'恢复声音':detached?'设置送声':!has?sample?'使用随附录音':inControl?'导入节目':'准备故事':!levels.story||r.busy?'调音量':'试播 30 秒',detached&&!r.muted?()=>{check.close();audio.open()}:!r.muted&&has&&levels.story&&!r.busy?test.start:soundAction],
     sending.camera?['虚拟摄像头',true,'发送中','正在发送节目画面，在接收工具选择 NightDesk Camera 并检查预览。','输出设置',()=>audio.open()]:
     [inControl?'画面输出':'节目窗',s.window,s.window?'已打开':studio.feed.native?'打开中':'未打开',s.window?'独立窗口 '+s.size+'。在直播工具中采集「NightDesk 节目画面」。竖屏节目请把直播画布也设为 9:16，等比铺满。':inControl?'先选择虚拟设备或独立节目窗，再在接收工具核对画面。':'打开无边框节目窗口，再去直播工具里核对画面。',inControl?'虚拟设备':s.window?'查看输出':'打开节目窗',inControl?()=>audio.open():windowAction],
     ['弹幕识别',history&&match&&!s.hold,s.hold?'等你处理':!match?'核对房间':history?'已读到':s.reading?'等留言':'未接入',
       !match?'平台和来源房间不一致，请核对直播账号。':s.hold?'有求助提醒，自动回应暂时停止。':history?'已读到本机选区的留言。进场提示不代表总人数。':s.reading?'接入后发一条新留言，看主控是否收到。':'分享直播工具的聊天窗口，确认聊天选区。','查看弹幕',chat],
     ['AI 标识',marked,markedLabel,marked?'画面已显示标识，仍请核对平台的 AI 内容声明。':'保留纯画面。使用合成声音或虚拟形象时，请核对平台标识。','打开标识',()=>$('toggleMark').click()],
     ['画面处理',!picture.issue,picture.aspect,picture.summary+(picture.issue?'。'+picture.issue:''),'调整画面',()=>studio.feed.editLayout()],
     ['素材保存',saved.includes('已获长期保存'),saved,saved+'。清除浏览器数据前请先备份。','备份素材',()=>go('save')],
     ['回应方式',!!modelReady&&(!smart||s.reading&&s.remaining>0&&!live.repliesPaused),method,
       smart?(s.reading?'本次剩余 '+s.remaining+' 轮在线互动。':'在线服务可能计费，接入前请确认上限。'):!modelReady?'本机模型待检查。可关闭它，继续使用免费规则。':method+'。定时欢迎和进场欢迎可独立设置。',smart?'核对上限':'互动规则',smart?chat:live.openRules]
   ]
 }
 function preflight(){
   const rows=checks(),left=rows.filter(x=>!x[1]).length;
   const inControl=body.hasAttribute('data-control');
   put('howReady',left?'还有 '+left+' 项待核对，'+(inControl?'可先在本机试播。':'可以先进入直播模式。'):'本机已就绪，请在直播工具里核对采集结果。');
   const list=$('checkItems');
   for(const [i,[label,ok,,copy,fix,fn]] of rows.entries()){
     let row=list.children[i];
     if(!row){
       row=el('div');row.append(el('span'),el('strong',label),el('p'),el('button'));list.append(row)
     }
     const [badge,,note,op]=row.children;
     row.dataset.ready=ok?'yes':'no';
     row.children[1].textContent=label;badge.textContent=ok?'已就绪':'待处理';note.textContent=copy;
     op.hidden=ok;op.textContent=fix;op.onclick=env.wrap(async()=>{check.close();await fn()})
   }
 }
 function showCheck(){
   const inControl=body.hasAttribute('data-control');
   put('enterAir',inControl?'返回控制台':'进入直播模式');
   put('closeCheck',inControl?'关闭':'回到备播');
   check.querySelector('.button05 span').textContent=inControl?'平台开播请在接收软件中操作。':'进入后，仍需在直播工具里点开播';
   guide.close();preflight();check.showModal()
 }
 function update(){
   // Losing control stops the show and blocks commands. Keep the stopped view current.
   if(!ready()&&r.phase!=='stopped')return;
   cue.update();audio.update();guide.update();if(check.open)preflight();
   if(app.mode!=='live')skills.update();
   if(app.mode==='pro')return;
   const v=r.snapshot(),simple=app.mode==='simple',s=live.state;
   put('lookName',r.actor===sceneOnly?v.scene.name+' · 纯景':v.scene.pairedHost===r.actor.id?r.actor.name:r.actor.name+' · '+v.scene.name);
   put('lookVoice',simple?studio.phrases.some(p=>director.acceptsPhrase(p))?'有原声短句':r.actor===sceneOnly?'只留声音':'故事原声':s.size||$('liveShape').selectedOptions[0]?.textContent||'');
   const info=checks();
   for(const [i,name] of ['Sound','Window','Chat','Mark'].entries()){
     const [,ok,short]=info[i],node=$((simple?'prep':'air')+name);
     node.dataset.ready=ok?'yes':'no';
     const status=node.lastElementChild;
     if(status.textContent!==short)status.textContent=short
   }
   $('panic05').hidden=simple&&!r.busy&&!r.muted&&!s.connected&&!studio.feed.native&&!studio.feed.live;
   if(!simple){
     const next=actors.includes(lastActor)?lastActor:paired();
     put('airCast',r.swap?'等待切换':r.actor!==sceneOnly?'切回纯景':next&&director.bank?.actors.includes(next.id)?director.bank.name+'出镜':next?'角色出镜':'选角色');
     $('airCast').disabled=!!r.swap||r.canSkip||['manual','stopped'].includes(r.phase);
     air.update(v);skills.update();deck?.update(v);return
   }
   list();
   const has=playable(r.story),locked=['stopped','manual'].includes(r.phase);
   $('easyStories').classList.toggle('need05',!has&&r.story!==SAMPLE);
   put('prepSummary',s.hold?'有留言需要亲自处理，请查看提醒。':studio.trial.active?$('trialState').textContent:
     r.busy?'节目正在播放。切换模式不会中断声音或画面。':!has&&r.story===SAMPLE?'可以先用免费示例，也可以导入自己的录音或视频。':!has?'先选一段可以播放的节目素材。':legacy?'上次的设置已带过来。可以先彩排，再核对平台设置。':'节目已选好。可以先做本机彩排，再检查平台。');
   $('listen05').disabled=listening||r.busy||r.muted||locked||r.canSkip;
   $('switchLook').disabled=locked;
   $('teachMe').hidden=r.busy||locked;$('test05').hidden=r.busy||locked;
   $('test05').disabled=r.busy||locked||r.canSkip||!has&&r.story!==SAMPLE||studio.trial.active;
   $('prepPlay').hidden=!r.busy&&!locked;put('prepPlay',r.phase==='stopped'?'解除急停':r.phase==='manual'?has?'关麦并继续':'结束接管':'暂停');
   $('prepWindow').disabled=locked;$('connect05').disabled=locked;
   put('connect05',s.connected?'查看实时弹幕':'帮我选弹幕窗口');
   put('easyFootnote',r.muted?'声音已静音，点声音可恢复。':studio.feed.native||studio.feed.live||s.connected?'已有节目输出或共享，停止后可单独试录。':'本机彩排不调用在线模型，也不会开播。');
   for(const n of $('platform05').children){
     n.setAttribute('aria-pressed',String(n.dataset.platform===platform.value));n.disabled=platform.disabled||s.connected
   }
 }
 function tick(v){
   if(performance.now()-lastTick<240){
     if(app.mode==='live')air.clock(v);
     return
   }
   lastTick=performance.now();update();center.tick()
 }
 function event(e){
   audio.event(e);center.event(e);test.event(e);skills.event(e);cue.event(e);deck?.event(e);
   if(e.type==='HARD_STOP'){
     guide.close();
     for(const d of document.querySelectorAll('dialog[open]'))if(d.id!=='deskDialog'||!$('sheetCancel').disabled)d.close();
     drawer('home')
   }
 }
 bind('drawerClose',()=>go('home'));bind('drawerStop',()=>action('stop'));
 function studioView(active){
   body.toggleAttribute('data-studio',active);
   $('studioToggle').setAttribute('aria-pressed',String(active));
   put('studioToggle',active?'经典布局':'浅色工作台')
 }
 studioView(localStorage.getItem(STUDIO)==='light');
 function chooseStudio(next){
   studioView(next);
   try{localStorage.setItem(STUDIO,next?'light':'classic')}
   catch{notify('已切换布局，本机未能保存这次选择。')}
 }
 bind('studioToggle',()=>{chooseStudio(!body.hasAttribute('data-studio'));update()});
 bind('easyStudio',()=>{consoleMode=false;chooseStudio(true);switchMode('live')});
 bind('studioAsset',()=>$('selectAssets').click());
 bind('studioMix',()=>go('audio'));
 bind('studioQueue',()=>go('show'));
 const models=$('studioModels'),purpose=$('modelPurpose');
 function modelInfo(){
   const [heading,note,action]={
     answer:[$('textHeadline').textContent,$('textBrief').textContent,'设置文字回复'],
     voice:[$('voiceHeadline').textContent,$('voiceBrief').textContent,'设置互动配音'],
     assistant:['独立 AI 助手','助手使用单独的服务设置。修改这里不会替换弹幕中控或配音。','配置独立 API'],
     cue:['主播与草稿','可分别选声音、调语速和试听。节目单里的原声文件不会重新合成。','打开口播台'],
     actor:[r.actor.name,'选择出镜形象、视频动作或纯景。随声口型使用本机布景里已准备的素材。','选择画面与角色']
   }[purpose.value];
   put('modelCurrent',heading);put('modelNote',note);put('modelOpen',action)
 }
 bind('studioServices',()=>{modelInfo();models.showModal()});
 purpose.onchange=modelInfo;
 bind('closeModels',()=>models.close());
 bind('modelOpen',()=>{
   models.close();
   if(purpose.value==='assistant')return env.helper.configure();
   if(purpose.value==='cue')return $('airCue').click();
   if(purpose.value==='actor')return look();
   drawer('services');
   const setup=$(purpose.value==='answer'?'setupTextAPI':'setupVoiceAPI');
   if(!setup.disabled&&$('wizard').hidden)setup.click()
 });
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
 bind('airCast',quickCast);bind('switchLook',look);bind('airLook',look);bind('applyLook',applyLook);bind('closeLook',()=>peek.close());
 bind('groups05',()=>{applyLook();$('cycleSetup').click()});
 bind('addBackdrop05',()=>$('backdropFiles').click());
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
   const root=drawerPanel(app.drawer);
   const controls=[$('drawerClose'),...($('drawerStop').getClientRects().length?[$('drawerStop')]:[]),...[...root.querySelectorAll('button,input,select,a[href],textarea,summary')].filter(x=>!x.disabled&&x.tabIndex>=0&&x.getClientRects().length)];
   const index=controls.indexOf(document.activeElement);
   if(index<0||e.shiftKey&&index===0||!e.shiftKey&&index===controls.length-1){e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus()}
 }
 window.addEventListener('keydown',keys,true);
 const initial=['simple','live','pro'].includes(stored)?stored:legacy?'pro':'simple';
 const destination=location.hash.slice(1);
 switchMode(consoleMode?'live':initial);
 if(Object.hasOwn(title,destination)&&destination!=='chat')go(destination);
 else if(!stored&&legacy)notify('原有设置已保留，顶栏可以切换简易模式。');
 else if(!legacy&&!stored&&!localStorage.getItem('nightdesk-taught-05'))requestAnimationFrame(()=>{if(app.mode==='simple'&&!r.busy&&!app.drawer&&!document.querySelector('dialog[open]'))guide.home()});
 return {tick,update,drawer,event,switchMode,dispose(){window.removeEventListener('keydown',keys,true);deck?.dispose();guide.close();test.dispose();cue.dispose();skills.dispose();center.dispose();audio.dispose()}}
}
