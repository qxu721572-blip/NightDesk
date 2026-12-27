import {sceneOnly} from './packs.mjs';
import {paint} from './portrait.mjs';
import {startLights} from './stills.mjs';

const $=id=>document.getElementById(id);
const storageKey='nightdesk-gift-scenes-01';
const names={douyin:'抖音',bilibili:'B 站',wechat:'微信视频号'};
const actions={scene:'限时换景',firefly:'萤火虫',star:'星光',shower:'流星雨＋致谢'};
const durations=[10,20,30,60,120];
const validName=v=>typeof v==='string'&&/^[\u3400-\u9fffA-Za-z0-9·]{1,16}$/u.test(v);
const lightSeconds=kind=>kind==='shower'?10:7;

// A gift never creates a text, TTS or name-reading request. Only exact local recordings qualify.
const thanks=['谢谢你在这里陪我听故事。','谢谢你的喜欢，能陪你听故事真好。','谢谢你在这个安静的晚上来听故事。'];
const interval=45000;
function giftVoice({radio:r,director,sound,live,studio,ready,relay},status){
 let waiting=null,last=-Infinity,rotation=0,key='';
 const lines=()=>thanks.filter(line=>director.hasRecording(line));
 const allowed=()=>live.state.reading&&live.state.auto&&['local','smart'].includes(live.captureMode)&&
   !live.pendingHuman&&!live.repliesPaused&&!r.muted&&!r.swap&&!r.handover&&!studio.audition&&
   !director.configuring&&!director.block()&&ready()&&relay();
 function cancel(){
   if(waiting){
     waiting.controller.abort();clearTimeout(waiting.timer);waiting=null;status('')
   }
   if(r.phase==='reply'&&r.reply?.occasion==='gift'||r.pending?.occasion==='gift')r.skip()
 }
 async function request(){
   if(!allowed()){status(live.captureMode==='review'?'仅看留言 · 不致谢':'本次仅动画');return}
   if(waiting||r.now()-last<interval){status(waiting?'已合并 · 等待停顿':'已合并 · 不重复致谢');return}
   const available=lines();
   if(!available.length){status('没有匹配的致谢录音 · 仅动画');return}
   const line=available[rotation%available.length];
   const task=waiting={line,controller:new AbortController(),since:r.now()};
   task.timer=setTimeout(()=>{cancel();status('未等到空闲停顿 · 已跳过')},interval);
   status('准备致谢');
   try{
     const audio=await director.recording(line,task.controller.signal);
     const buffer=await sound.decode(Uint8Array.from(atob(audio.audio),c=>c.charCodeAt(0)).buffer);
     if(task!==waiting)return;
     if(!allowed()){cancel();return}
     task.buffer=buffer;status('致谢等停顿')
   }catch(e){
     if(waiting===task){cancel();status('致谢录音读取失败 · 已跳过')}
   }
 }
 function event({type}){
   if(key&&(r.reply?.clip?.key!==key||r.phase!=='reply')&&r.pending?.clip?.key!==key){
     sound.buffers.delete(key);key='';
     status(type==='REPLY_FINISH'?'已致谢':type==='REPLY_UNAVAILABLE'?'录音未能播出':'')
   }
   if(type==='REPLY_START'&&r.reply?.occasion==='gift'){
     last=r.now();rotation++;status('正在致谢');return
   }
   if(!waiting)return;
   if(['PAUSE','MUTE','HARD_STOP','HUMAN_TAKEOVER','ACTOR_SWITCH','SWAP_QUEUED','CUE','RESTORED','AUDIO_ERROR','CLEAR_UNPLAYED','NEXT_STORY','PROGRAM_END'].includes(type)){
     cancel();return
   }
   // Let existing chat, host controls and already queued audio own the voice lane first.
   if(type!=='STORY_FINISH'||!r.clip?.canReply||!waiting.buffer)return;
   if(!allowed()||r.now()-waiting.since>=interval){cancel();return}
   if(r.canSkip||director.job)return;
   const {buffer,line,timer}=waiting;clearTimeout(timer);waiting=null;
   key='thanks-'+crypto.randomUUID();sound.buffers.set(key,buffer);
   try{director.queueRecorded({actor:r.actor.id,key,line,occasion:'gift',original:true})}
   catch(e){sound.buffers.delete(key);key='';status('致谢未排入 · '+e.message)}
 }
 return {request,event,cancel,lines,get pending(){return !!waiting},reset(){cancel();last=-Infinity}}
}

export function giftScenes(env){
 const {radio:r,sets,sheet,put,bind,el,button,notify,locked,live,director}=env;
 let rules=[],duration=20,clock,lights,sceneText='',voiceText='',extra='',noteTimer;
 const find=id=>sets.find(s=>s.id===id);
 const validScene=row=>row.action!=='scene'||!!find(row.scene);
 const main=()=>r.cycleScene||r.scene;
 function save(next,seconds){
   try{localStorage.setItem(storageKey,JSON.stringify({rules:next,seconds}))}
   catch{throw Error('礼物互动未保存，请检查本机存储。')}
   duration=seconds;rules=next
 }
 try{
   const saved=JSON.parse(localStorage.getItem(storageKey));
   if(saved){
     if(!durations.includes(saved.seconds)||!Array.isArray(saved.rules))throw Error();
     rules=saved.rules.map(row=>{
       const {platform,gift,scene,action='scene'}=row;
       if(!Object.hasOwn(names,platform)||!validName(gift)||!Object.hasOwn(actions,action)||action==='scene'&&typeof scene!=='string')throw Error();
       return {platform,gift,action,scene}
     }).filter(validScene);
     duration=saved.seconds
   }
 }catch{notify('无法读取礼物互动设置，请重新设置。')}
 const voice=giftVoice(env,text=>{voiceText=text;render()});
 function render(){
   const active=!!(r.temporaryScene||lights||voice.pending||r.reply?.occasion==='gift');
   const details=[sceneText,lights?.label,voiceText,extra].filter(Boolean).join(' · ');
   const summary=rules.length?'已设 '+rules.length+' 条礼物互动'+(rules.some(x=>x.action==='scene')?' · 换景 '+duration+' 秒':''):r.actor===sceneOnly?'纯景 · 可设置礼物换景':'可设置礼物换景与光效';
   const message=details||summary;
   put('giftNotice',message);
   $('restoreBackdrop').hidden=!active;
   put('restoreBackdrop',r.temporaryScene&&!lights&&!voice.pending?'回主景':'结束效果');
   $('quickGift').title=message;$('quickGift').classList.toggle('giftActive',active);
   if($('giftNow')){put('giftNow',message);$('giftStop').hidden=!active}
   clearTimeout(noteTimer);
   if(!active&&details)noteTimer=setTimeout(()=>{voiceText=extra='';render()},5000)
 }
 function returnScene(){
   clearTimeout(clock);sceneText='';
   if(r.temporaryScene){r.temporaryScene=null;r.tell('SCENE_RETURN')}
 }
 function stopLights(){
   if(lights){clearTimeout(lights.timer);lights.stop();lights=null}
 }
 function end(){
   stopLights();voice.cancel();returnScene();extra=voiceText='';render()
 }
 function illuminate(rule){
   if(lights&&(lights.action==='shower'||rule.action!=='shower'))return;
   stopLights();
   const seconds=lightSeconds(rule.action);
   lights={action:rule.action,label:rule.gift+' · '+(rule.action==='shower'?'流星雨':actions[rule.action]),
     stop:startLights($('preview'),rule.action,seconds),
     timer:setTimeout(()=>{stopLights();render()},seconds*1000)}
 }
 function receive(origin,gifts){
   if(!origin||!gifts.length||r.story.source==='film'&&r.actor!==sceneOnly||!r.busy||r.swap||locked()||live.pendingHuman)return;
   const hits=rules.filter(o=>o.platform===origin.platform&&gifts.includes(o.gift));
   if(!hits.length){extra='「'+gifts[0]+'」未绑定此平台';render();return}
   extra='';
   const swap=hits.find(o=>o.action==='scene'&&o.scene!==main().id&&find(o.scene));
   if(swap&&env.studio.feed.shots?.holdBackground){
     extra='背景已固定 · 本次不换景';r.tell('SHOT_BLOCKED',{reason:'已固定背景'})
   }else if(!r.temporaryScene&&swap){
     r.temporaryScene=find(swap.scene);
     sceneText=swap.gift+' · '+r.temporaryScene.name+' · '+duration+' 秒后回主景';
     r.tell('SCENE_TEMPORARY');
     clock=setTimeout(()=>{returnScene();render()},duration*1000)
   }else if(!swap&&hits.every(o=>o.action==='scene'&&o.scene===main().id))extra='已是当前主景';
   const effect=hits.find(o=>o.action==='shower')||hits.find(o=>o.action!=='scene');
   if(effect){
     illuminate(effect);
     if(effect.action==='shower')void voice.request()
   }
   render()
 }
 function event(e){
   voice.event(e);
   if(e.type==='BASE_SCENE'&&r.temporaryScene){returnScene();render()}
   if(e.type==='ACTOR_SWITCH')render();
   if(e.type==='REMOVE_PACK'||e.type==='RESTORED'){
     const left=rules.filter(validScene);
     if(left.length!==rules.length){
       rules=left;
       try{save(left,duration)}catch(err){notify(err.message)}
       render()
     }
   }
   if((lights||r.temporaryScene||voice.pending||voiceText||extra)&&(
     r.temporaryScene&&!sets.includes(r.temporaryScene)||live.pendingHuman||
     ['ACTOR_SWITCH','SCENE','RESTORED','HARD_STOP','HUMAN_TAKEOVER','PAUSE','PROGRAM_END','AUDIO_ERROR','CUE'].includes(e.type)))end()
 }

 function edit(){
   const dialog=$('deskDialog');
   let stopPreview,timer;
   const clear=()=>{clearTimeout(timer);stopPreview?.();stopPreview=null};
   sheet({title:'礼物互动',apply:'保存互动',
     html:'<p class="note">支持纯景和人物叠加。接入互动窗口后，只响应新增的「送出玫瑰 ×1」等文字记录。首次画面、普通聊天和单独图标不触发。共用节目画面的账号会一起看到效果。</p>'+
       '<div class="giftEditor"><div><div class="row wrap"><button type="button" id="giftExample">填入视频号示例</button><button type="button" id="giftAdd">＋ 添加礼物</button><label>回主景<select id="giftDuration"></select></label></div>'+
       '<div id="giftRows"></div><p class="note" id="giftTip">礼物名要和消息区一致。示例只补充缺少的规则，可按实际名称修改。</p>'+
       '<p class="note" id="giftThanks"></p></div><div class="giftSample"><div id="giftDemo" class="portrait" aria-hidden="true"></div><span id="giftLabel">仅本机预览 · 无声</span></div></div>'+
       '<div class="row wrap"><span id="giftNow" role="status"></span><button type="button" class="thin" id="giftStop" hidden>结束当前效果</button></div>',
     open(){
       const seconds=$('giftDuration'),rows=$('giftRows'),demo=$('giftDemo');
       seconds.replaceChildren(...durations.map(n=>new Option(n+' 秒',n)));seconds.value=duration;
       const show=scene=>paint(demo,{actor:sceneOnly,scene,phase:'paused',caption:'',mark:false});
       function resetPreview(){clear();show(main());put('giftLabel','仅本机预览 · 无声')}
       function add(item){
         const row=el('div',null,'giftEntry'),platform=el('select'),gift=el('input'),action=el('select'),scene=el('select');
         platform.setAttribute('aria-label','礼物平台');scene.setAttribute('aria-label','切换背景');
         action.setAttribute('aria-label','互动效果');
         gift.setAttribute('aria-label','礼物名称');gift.maxLength=16;gift.placeholder='如 玫瑰';
         platform.replaceChildren(...Object.entries(names).map(([id,title])=>new Option(title,id)));
         platform.value=item?.platform||live.capture()?.platform||$('chatRoom').value.split('@').at(-1)||'wechat';
         gift.value=item?.gift||'';
         action.replaceChildren(...Object.entries(actions).map(([id,title])=>new Option(title,id)));
         action.value=item?.action||'firefly';
         scene.replaceChildren(...sets.map(s=>new Option(s.name+(s===main()?' · 主景':''),s.id)));
         scene.value=item?.scene||sets.find(s=>s!==main())?.id||main().id;
         const timing=el('span',null,'note');
         action.onchange=()=>{
           scene.hidden=action.value!=='scene';timing.hidden=!scene.hidden;
           timing.textContent=lightSeconds(action.value)+' 秒'+(action.value==='shower'?' · 等停顿':'')
         };
         action.onchange();
         const preview=button('预览',()=>{
           const kind=action.value,s=find(scene.value);
           if(kind==='scene'&&!s){put('sheetError','先选一个可用背景。');return}
           resetPreview();put('sheetError','');
           if(kind==='scene')show(s);
           else stopPreview=startLights(demo,kind,lightSeconds(kind));
           put('giftLabel',(kind==='scene'?s.name:actions[kind])+' · 静音预览');
           timer=setTimeout(resetPreview,kind==='scene'?5000:lightSeconds(kind)*1000)
         });
         const remove=button('删除',()=>row.remove(),false,'thin');
         row.append(platform,gift,action,scene,timing,preview,remove);rows.append(row)
       }
       if(rules.length)rules.forEach(add);else add();
       $('giftAdd').onclick=()=>{add();rows.lastChild.querySelector('input').focus()};
       $('giftExample').onclick=()=>{
         const platform='wechat',used=new Set();
         for(const row of [...rows.children]){
           const [p,g]=row.children;
           if(!g.value.trim())row.remove();
           else if(p.value===platform)used.add(g.value.trim().normalize('NFKC'))
         }
         let n=0,missing=[];
         for(const [gift,action,title] of [['小心心','firefly'],['星星','star'],['玫瑰','scene','微光森林'],['晚安','scene','雨夜阁楼'],['烟花','shower']]){
           if(used.has(gift))continue;
           const s=title&&sets.find(s=>s.name.includes(title));
           if(title&&!s){missing.push(title);continue}
           add({gift,action,platform,scene:s?.id});n++
         }
         put('giftTip','补充了 '+n+' 条示例。请核对礼物名称后保存。'+(missing.length?'未找到「'+missing.join('、')+'」，对应换景已跳过。':''))
       };
       const count=voice.lines().length;
       put('giftThanks','流星雨只用本机录音。'+(count?'可用 '+count+' 句，空闲停顿再播，45 秒内合并。仅看留言或暂停回应时不播。':'未找到致谢录音，只显示动画。'));
       dialog.addEventListener('close',clear,{once:true});
       $('giftStop').onclick=end;resetPreview();render()
     },
     submit(){
       const next=[];
       for(const row of $('giftRows').children){
         const [p,g,a,s]=row.children,gift=g.value.trim().normalize('NFKC');
         if(!Object.hasOwn(names,p.value)||!validName(gift)||!Object.hasOwn(actions,a.value)||a.value==='scene'&&!find(s.value))throw Error('请选择平台、效果和可用背景，填写 1 至 16 字的礼物名称。');
         if(next.some(v=>v.platform===p.value&&v.gift===gift))throw Error('同一平台的同名礼物只需设置一次。');
         next.push({platform:p.value,gift,action:a.value,scene:a.value==='scene'?s.value:undefined})
       }
       const seconds=Number($('giftDuration').value);
       if(!durations.includes(seconds))throw Error('请选择自动回主景的时间。');
       save(next,seconds);end();notify(next.length?'礼物互动已保存在本机。':'礼物互动已关闭。')
     }
   })
 }
 bind('quickGift',edit);bind('giftSetup',edit);bind('restoreBackdrop',end);
 render();
 return {receive,event,end,cancelVoice:voice.cancel,dispose(){end();clearTimeout(noteTimer)}}
}
