import {sceneOnly} from './packs.mjs';

const $=id=>document.getElementById(id);
const key='nightdesk-gift-scenes-01';
const names={douyin:'抖音',bilibili:'B 站',wechat:'微信视频号'};
const durations=[10,20,30,60,120];
const validName=v=>typeof v==='string'&&/^[\u3400-\u9fffA-Za-z0-9·]{1,16}$/u.test(v);
const defaultNotice='只显示背景 · 角色可随时选回';

export function giftScenes({radio:r,sets,sheet,put,bind,el,button,notify,locked,live}){
 let rules=[],duration=20,clock=null;
 const find=id=>sets.find(s=>s.id===id);
 function save(next,seconds){
   try{localStorage.setItem(key,JSON.stringify({rules:next,seconds}))}
   catch{throw Error('礼物换景未保存，请检查本机存储。')}
   duration=seconds;rules=next
 }
 const summary=()=>rules.length?'已设 '+rules.length+' 条换景 · '+duration+' 秒后回主景':defaultNotice;
 try{
   const saved=JSON.parse(localStorage.getItem(key));
   if(saved){
     if(!durations.includes(saved.seconds)||!Array.isArray(saved.rules)||!saved.rules.every(row=>row&&Object.hasOwn(names,row.platform)&&validName(row.gift)&&typeof row.scene==='string'))throw Error();
     rules=saved.rules.filter(row=>find(row.scene));duration=saved.seconds
   }
 }catch{notify('无法读取礼物换景设置，请重新设置。')}
 put('giftNotice',summary());
 function end(message=summary()){
   clearTimeout(clock);clock=null;$('restoreBackdrop').hidden=true;
   if(r.temporaryScene){r.temporaryScene=null;r.tell('SCENE_RETURN')}
   put('giftNotice',message)
 }
 function show(scene,seconds,reason){
   if(locked()||r.actor!==sceneOnly||r.swap)throw Error('请先进入纯景电台，结束接管或角色切换。');
   if(!scene)throw Error('请先导入并选择一个可用背景。');
   if(scene===(r.cycleScene||r.scene))throw Error('此图已是主景，请选另一张。');
   clearTimeout(clock);r.temporaryScene=scene;
   put('giftNotice',reason+' · '+scene.name+' · '+seconds+' 秒后回主景');
   $('restoreBackdrop').hidden=false;r.tell('SCENE_TEMPORARY');
   clock=setTimeout(()=>end(),seconds*1000)
 }
 function receive(origin,gifts){
   if(!origin||!gifts.length||r.actor!==sceneOnly||r.temporaryScene)return;
   if(!r.busy||r.swap||live.pendingHuman)return;
   // An account can affect only the programme currently listening to its panel.
   const rule=rules.find(o=>o.platform===origin.platform&&gifts.includes(o.gift));
   if(!rule){put('giftNotice','识别到「'+gifts[0]+'」 · 未绑定此平台');return}
   if(rule.scene===(r.cycleScene||r.scene).id){put('giftNotice','「'+rule.gift+'」对应当前主景');return}
   const scene=find(rule.scene);
   if(scene)show(scene,duration,names[origin.platform]+' · '+rule.gift)
 }
 function event(e){
   if(e.type==='REMOVE_PACK'||e.type==='RESTORED'){
     const left=rules.filter(o=>find(o.scene));
     if(left.length!==rules.length){
       rules=left;
       try{save(left,duration)}catch(err){notify(err.message)}
       if(!r.temporaryScene)put('giftNotice',summary())
     }
   }
   if(r.temporaryScene&&(!sets.includes(r.temporaryScene)||live.pendingHuman||
     ['ACTOR_SWITCH','SCENE','RESTORED','HARD_STOP','HUMAN_TAKEOVER','PAUSE','PROGRAM_END','AUDIO_ERROR','CUE'].includes(e.type)))end()
 }
 function edit(){
   if(!sets.length)throw Error('先点「导入背景」添加一张图片。');
   sheet({title:'礼物换景',apply:'保存换景规则',
     html:'<p class="note">只读所选互动窗口中新出现的带数量礼物行，如「送出玫瑰 ×1」。普通聊天、首次画面和未识别的图标不会触发。画面由同一节目输出的账号共享。</p>'+
       '<label>自动回主景<select id="giftDuration"></select></label><div id="giftRows"></div>'+
       '<div class="row wrap"><button type="button" id="giftAdd">＋ 添加礼物</button><span class="note">试切会改变节目输出，5 秒后返回，不调用模型。</span></div>',
     open(){
       const seconds=$('giftDuration'),rows=$('giftRows');
       seconds.replaceChildren(...durations.map(n=>new Option(n+' 秒',n)));seconds.value=duration;
       function add(item){
         const row=el('div',null,'giftEntry'),platform=el('select'),gift=el('input'),scene=el('select');
         platform.setAttribute('aria-label','礼物平台');scene.setAttribute('aria-label','切换背景');
         gift.setAttribute('aria-label','礼物名称');gift.maxLength=16;gift.placeholder='如 玫瑰';
         platform.replaceChildren(...Object.entries(names).map(([id,title])=>new Option(title,id)));
         platform.value=item?.platform||live.capture()?.platform||$('chatRoom').value.split('@').at(-1)||'douyin';
         gift.value=item?.gift||'';
         scene.replaceChildren(...sets.map(s=>new Option(s.name+(s===r.scene?' · 主景':''),s.id)));
         scene.value=item?.scene||sets.find(s=>s!==r.scene)?.id||r.scene.id;
         const preview=button('试切',()=>{
           try{show(find(scene.value),5,'本机试切');put('sheetError','');notify('试切到「'+find(scene.value).name+'」 · 5 秒后自动回主景')}
           catch(e){put('sheetError',e.message)}
         });
         const remove=button('删除',()=>row.remove(),false,'thin');
         row.append(platform,gift,scene,preview,remove);rows.append(row)
       }
       if(rules.length)rules.forEach(add);else add();
       $('giftAdd').onclick=()=>add()
     },
     submit(){
       const next=[];
       for(const row of $('giftRows').children){
         const [p,g,s]=row.children,gift=g.value.trim().normalize('NFKC');
         if(!Object.hasOwn(names,p.value)||!validName(gift)||!find(s.value))throw Error('请选择平台、背景，并按消息区填写 1 至 16 字的礼物名。');
         if(next.some(v=>v.platform===p.value&&v.gift===gift))throw Error('同一平台的同名礼物只需设置一次。');
         next.push({platform:p.value,gift,scene:s.value})
       }
       save(next,Number($('giftDuration').value));end();notify(next.length?'换景规则已保存在本机。':'礼物换景已关闭。')
     }
   })
 }
 bind('giftSetup',edit);bind('restoreBackdrop',()=>end());
 return {receive,event,end,dispose:()=>clearTimeout(clock)}
}
