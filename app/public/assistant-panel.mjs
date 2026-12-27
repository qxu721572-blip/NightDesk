import {pages,settings,drafts,privateInput} from './assistant-actions.mjs';
import {overview,inspectDesk,localGuide,applySetting} from './assistant-commands.mjs';
import {assistantSettings} from './assistant-settings.mjs';
import {welcomeLine,needsHuman} from './providers.mjs';

const $=id=>document.getElementById(id);
const tips={
 chat:'为什么收不到弹幕？',roles:'怎么移除内置形象？',clock:'把定时欢迎改成每 5 分钟一次',
 story:'写一个约三百字的睡前小故事，主角是一只守着月亮的猫。',
 greeting:'写三句适合深夜故事电台的欢迎语，每句不超过二十个字。',
 reply:'帮我拟一句温柔的弹幕回复，观众说：今晚的故事真好听。'
};
const jumpTargets={materials:'mediaDesk',roles:'characterDesk',chat:'liveDesk',welcome:'welcomeDesk',scripts:'scriptDesk',window:'programWindow'};
const $text=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s};
const button=(title,run,style='thin')=>{
 const b=document.createElement('button');b.type='button';b.className=style;b.textContent=title;
 b.onclick=async()=>{b.disabled=true;try{await run()}catch(e){feedback(e.message,true)}finally{b.disabled=false}};
 return b
};
function feedback(message,error=false){
 const box=$('helperFeedback');box.textContent=message;box.hidden=!message;box.dataset.error=String(error)
}
export function assistantPanel(env){
 const {auth,go,live,desk,ready,radio}=env;
 const panel=$('assistantPanel'),toggle=$('openAssistant'),input=$('helperInput'),draft=$('helperDraft');
 const share=$('helperShare'),form=$('helperSettings'),result=$('helperResult'),composer=$('helperComposer');
 const visible=()=>!panel.hidden;
 let latest='',position=0;
 const service=assistantSettings({auth,feedback,showSettings,available});
 function available(){
   if(!ready()||!env.relay()){feedback('主控连接未就绪，请稍后再试。',true);return false}
   if(live.pendingHuman){feedback('请先在主控处理人工提醒。',true);return false}
   if(['manual','stopped','error'].includes(radio.phase)){feedback('请先处理接管、急停或播放异常。',true);return false}
   return true
 }
 function showSettings(enable){
   form.hidden=!enable;composer.hidden=enable;$('helperChat').hidden=enable;
   $('helperConfig').setAttribute('aria-expanded',String(enable));
   $text('helperConfig',enable?'返回助手':'独立 API');
   if(enable)service.edit();else $('helperKey').value='';
   $('helperBody').scrollTop=0;feedback('');update()
 }
 function update(){
   if(!visible())return;
   const top=Math.max(0,Math.round($('deskHead').getBoundingClientRect().bottom))+8;
   if(top!==position){position=top;panel.style.setProperty('--helper-y',top+'px')}
   const state=overview(env),signature=JSON.stringify([state,service.online,share.checked]);
   if(signature===latest)return;
   latest=signature;
   $('helperChips').replaceChildren(...[state.节目,'弹幕 · '+state.弹幕,'节目窗 · '+state.节目窗].map(label=>{
     const el=document.createElement('span');el.textContent=label;return el
   }));
   $text('helperHint',state.故事==='未就绪'?'导入录音或准备示例后，即可开始排练。':
     '故事 · '+state.故事+'　'+state.声音+'　定时欢迎 · '+state.欢迎);
   $text('helperShared',!service.online?'本机查询不联网。':(share.checked?'本次输入和以下状态将发给助手服务商。'+Object.entries(state).map(([k,v])=>k+' · '+v).join('，')+'。':'只发送本次输入。')+
     '不自动附上历史对话、观众留言、画面或文件。')
 }
 function close(){
   if(!visible())return;
   panel.hidden=true;service.clear();toggle.setAttribute('aria-expanded','false');
   (document.body.dataset.mode==='simple'?$('assistant05'):toggle).focus({preventScroll:true})
 }
 async function open(){
   if(document.body.dataset.drawer)go('home');
   panel.hidden=false;toggle.setAttribute('aria-expanded','true');showSettings(false);
   input.focus({preventScroll:true});await service.refresh();update()
 }
 function jump(target){
   if(target==='assistant'){showSettings(true);$('helperKey').focus();return}
   close();
   if(document.body.dataset.mode==='simple'){
     if(target==='chat'){$('connect05').click();return}
     if(target==='window'){go('output');return}
     if(jumpTargets[target]||target==='services')$('easyPro').click()
   }
   if(target==='services'){$('goServices').click();return}
   const id=jumpTargets[target];go(id?'home':target);
   if(!id)return;
   if(target==='welcome')$('welcomeEditor').open=true;
   const node=$(id);node.tabIndex=-1;node.focus({preventScroll:true});
   node.scrollIntoView({block:'center'});node.classList.add('helperTarget');
   setTimeout(()=>node.classList.remove('helperTarget'),2200)
 }
 function downloadStory(){
   if(!draft.value.trim())throw Error('请先填写故事正文。');
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob(['\ufeff',draft.value],{type:'text/plain;charset=utf-8'}));
   link.download='夜读电台-故事草稿.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
 }
 function addDraft(type){
   if(!available())return;
   const lines=[...new Set(draft.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))];
   if(!lines.length||lines.some(s=>!welcomeLine(s)))throw Error('请每行写 2–32 个汉字或中文标点，不要出现编号、链接或操作指令。');
   if(type==='greeting'){
     if($('welcomeSaved').classList.contains('warn'))throw Error('请先处理欢迎语区域的保存提示。');
     live.addWelcome(lines);
     if($('welcomeSaved').classList.contains('warn'))throw Error($('welcomeSaved').textContent);
     feedback($('welcomeSource').value==='recorded'?'已加入文字库。当前仍使用录音，切换到本机读文字后才会轮播。':'已加入文字欢迎语，原来的定时开关和间隔不变。')
   }else{
     desk.appendReplies(lines);feedback('已加入「话术与规则 → 回应」，没有立即播出。')
   }
   $('helperApply').remove()
 }
 function show(question,plan,remote=false){
   const {action,answer}=plan;
   const write=Object.hasOwn(drafts,action),setting=Object.hasOwn(settings,action);
   const target=action.startsWith('go-')?action.slice(3):'';
   const ops=$('helperActions');ops.replaceChildren();result.hidden=false;
   $text('helperQuestion',question);$text('helperOrigin',(remote?'AI 助手':'本机指南')+(write?' · '+drafts[action]:''));
   $('helperAnswer').hidden=write;$text('helperAnswer',write?'':answer);
   draft.hidden=!write;draft.value=write?answer:'';draft.rows=action==='story'?10:5;
   $text('helperPlan','');
   const primary=(title,fn)=>{const b=button(title,fn,'main');b.id='helperApply';ops.append(b)};
   if(target&&Object.hasOwn(pages,target))primary('前往'+pages[target],()=>jump(target));
   if(setting){
     $text('helperPlan','待确认 · '+settings[action]+(action==='mark-off'?'。请核对平台标识要求。':''));
     primary('确认'+settings[action],async()=>{
       if(!available())return;
       await applySetting(action,env);ops.replaceChildren();update();$text('helperPlan','已应用 · '+settings[action]);feedback('工作台已更新。')
     });
     ops.append(button('不更改',()=>{ops.replaceChildren();$text('helperPlan','已取消，工作台保持原样。')}))
   }
   if(write){
     if(action==='story'){
       primary('下载故事 TXT',downloadStory);
       $text('helperPlan','可编辑、下载后录制成故事音频，再导入素材库。')
     }else{
       primary(action==='greeting'?'确认加入欢迎语':'确认加入回应库',()=>addDraft(action));
       $text('helperPlan',action==='greeting'?'每行一句。已开启的文字轮播会使用新增内容。':'只加入话术库，已有轮播规则可使用这些回复。')
     }
     ops.append(button('复制',async()=>{await navigator.clipboard.writeText(draft.value);feedback('已复制草稿。')}));
     ops.append(button('继续修改',()=>{
       if(draft.value.length>1100)throw Error('草稿较长，请选取需要修改的部分粘贴到问题框。');
       input.value='请改写以下'+drafts[action]+'，要求：\n'+draft.value;input.focus();
       const pos=input.value.indexOf('\n');input.setSelectionRange(pos,pos)
     }))
   }
   result.scrollIntoView({block:'nearest'})
 }
 composer.onsubmit=async e=>{
   e.preventDefault();
   const message=input.value.trim();
   if(service.busy)return;
   if(service.blocked){showSettings(true);$('helperAdvanced').open=true;feedback(service.blocked,true);return}
   if(!message){feedback('先输入问题，或选上方的常用任务。',true);input.focus();return}
   if(privateInput(message)){feedback('请去掉密钥、联系方式和网址，再提交问题。',true);return}
   if(needsHuman(message)){feedback('这条内容需要人工关注，不会提交或自动回复。',true);return}
   const state=overview(env),online=service.online;
   feedback('');
   const plan=online?await service.ask(message,share.checked?state:undefined):localGuide(message,state);
   if(!visible()||!plan)return;
   if(input.value.trim()===message)input.value='';
   show(message,plan,online);update()
 };
 input.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();composer.requestSubmit()}};
 $('helperConfig').onclick=()=>showSettings(form.hidden);
 $('helperScan').onclick=()=>{feedback('');show('本机排查',inspectDesk(overview(env)))};
 $('helperQuick').onclick=e=>{
   const key=e.target.dataset.tip;if(!Object.hasOwn(tips,key))return;
   feedback('');
   if(key==='roles'||key==='chat'||key==='clock')show(tips[key],localGuide(tips[key],overview(env)));
   else{
     input.value=tips[key];input.focus();
     if(!service.online)feedback('文案需要单独的助手 API。点击「独立 API」设置，问题会保留。')
   }
 };
 share.onchange=update;
 toggle.disabled=false;toggle.onclick=()=>visible()?close():open();
 $('closeHelper').onclick=close;
 const observer=new ResizeObserver(update);observer.observe($('deskHead'));
 return {close,update,async configure(){await open();if(visible())showSettings(true)},dispose(){observer.disconnect();service.clear()}}
}
