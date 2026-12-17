import {validKey} from './keys.mjs';
// Presets and custom settings share the same validator. Never put keys into a saved form.
import {all,AZURE_REGIONS,AZURE_VOICES,ALI_VOICES,beijingSpace,BREEZE_HOST,isOnline,nameOf,issue,titleOf,baseInfo,spendLimit,keyLike} from './routes.mjs';
const $=id=>document.getElementById(id);
const write=(id,text)=>{$(id).textContent=text};
const val=id=>$(id).value.trim();
const kinds=['text','voice'],root=k=>k==='text'?'setupText':'setupVoice';
const selected=k=>$(root(k)).querySelector('input:checked')?.value;
const putOptions=(el,items)=>el.replaceChildren(...items.map(([id,t])=>new Option(t,id)));
const setLink=(id,href)=>{const a=$(id);a.hidden=!href;if(href)a.href=href;else a.removeAttribute('href')};
export function editor({d,bind,refresh,apply,listVoices,abandon}){
 const panel=$('wizard');let keep='',checked=null,dirty={};
 const groups=['chooseSetup','detailSetup','reviewSetup'],titles=['routeTitle','detailsTitle','confirmationTitle'];
 let invalid=null,fast=false,list=null,canReuse={},forms={};
 function clearList(){
  if(list)abandon();
  list=null;
  $('breezeChoice').hidden=true;
  $('breezeList').replaceChildren();
  $('breezeVoice').value='';
  $('manualVoice').open=false;
  write('breezeInfo','只查列表，不占用配音次数。')
 }
 function useList(){return !!list&&!val('breezeVoice')&&!!val('breezeList')}
 function fieldsFor(kindsToSend,clear=false){
   const result={};
   for(const k of kindsToSend){
     const id=k+'Secret';
     if($(k+'SecretBox').hidden)continue;
     const value=val(id);
     if(!validKey(value))return error(id,'请粘贴 '+nameOf(k,selected(k))+' 的 API Key。只填密钥本身，不要带网址或 Bearer。');
     result[k]=value
   }
   if(kindsToSend.includes('voice')&&!$('sharedKeyBox').hidden&&$('sharedKey').checked)result.voice=result.text;
   if(clear)for(const k of kindsToSend)$(k+'Secret').value='';
   return result
 }
 async function loadList(pageNumber,more=false){
   clearInvalid();
   const reuse=$('reuseKey').checked&&canReuse.voice;
   const fields=more||reuse?{}:fieldsFor(['voice']);
   if(!fields)return;
   const query=more?{ticket:list.ticket}:reuse==='saved'?{useSaved:true}:reuse?{useCurrent:true}:{};
   const result=await listVoices({confirmed:true,page:pageNumber,...query},fields);
   if(!result||panel.hidden)return;
   $('voiceSecret').value='';
   list=result;
   putOptions($('breezeList'),[['','请选择…'],...list.items.map(v=>[v.id,v.name+' · '+v.id.slice(-4)])]);
   $('breezeChoice').hidden=false;
   $('olderVoices').hidden=list.page===1;
   $('moreVoices').hidden=!list.more;
   write('breezeInfo','第 '+list.page+' 页 · '+list.items.length+' 个声音');
   $('breezeVoice').value='';$('manualVoice').open=false;
   $('breezeList').focus();refreshFast()
 }
 function refreshFast(){
   const s=d.status;if(!s)return;
   const sharedNow=!$('spaceSwitch').hidden&&$('sharedSpace').checked;
   const v=selected('voice'),t=selected('text');
   const active=kinds.filter(k=>k!==keep&&isOnline(selected(k)));
   canReuse={};
   for(const k of active){
     const mode=selected(k);
     if(mode==='breeze'&&list)continue;
     const saved=forms[k]?.[mode];
     const matches=saved&&(mode!=='custom'||saved[k+'Base']===val(k+'Base'))&&
       (mode!=='azure'||saved.voiceRegion===val('voiceRegion'))&&
       (mode!=='bailian'||(saved[k+'Workspace']||'')===beijingSpace(val(k==='voice'&&sharedNow?'textWorkspace':k+'Workspace')));
     if(mode==='bailian'&&beijingSpace(val(k==='voice'&&sharedNow?'textWorkspace':k+'Workspace'))!==''){
       if(matches)canReuse[k]='saved';
       continue
     }
     const from=(mode==='bailian'?[k,k==='text'?'voice':'text']:[k]).find(x=>s[x]?.canReuse&&s[x].mode===mode);
     if(from)canReuse[k]=from;
     else if(matches)canReuse[k]='saved'
   }
   const names=[...new Set(Object.keys(canReuse).map(k=>nameOf(k,selected(k))))];
   $('reuseBox').hidden=!names.length;
   const reused=$('reuseKey').checked?canReuse:{};
   write('reuseLabel','使用已有的 '+names.join('、')+' 密钥（取消勾选可更换）');
   const sharedEntry=sharedNow&&!reused.text&&!reused.voice;
   $('sharedKeyBox').hidden=!sharedEntry;
   for(const k of kinds){
     const total=Number(val(spendLimit(k))),used=s[k].attempted;
     write(k+'Budget',(k==='voice'?'配音':'拟答')+'剩 '+Math.max(0,total-used)+' 次');
     const hidden=!active.includes(k)||!!reused[k]||(k==='voice'&&((sharedEntry&&$('sharedKey').checked)||(v==='breeze'&&list&&!val('breezeVoice'))));
     $(k+'SecretBox').hidden=hidden;
     if(hidden)$(k+'Secret').value='';
     write(k+'SecretLabel',(sharedEntry&&$('sharedKey').checked?'百炼':(k==='text'?'写回复':'配音'))+' API Key')
   }
   const canSave=s.memory?.enabled&&!s.memory?.error;
   $('memoryBox').hidden=!canSave;
   if(!canSave)$('rememberKeys').checked=false;
   write('memoryTip',$('rememberKeys').checked?'由当前 Windows 账户加密。换到同目录的新版本也能恢复。':'仅本次使用，保留之前保存的设置。');
   const pick=v==='breeze'&&keep!=='voice'&&!useList()&&!val('breezeVoice');
   $('readVoices').classList.toggle('main',pick&&!list);
   write('readVoices',list?'换一把密钥':'读取我的音色');
   $('detailsNext').hidden=pick;
   $('fastListen').hidden=$('fastNote').hidden=!fast||pick;
   if(!fast||pick)return;
   write('fastListen',keep==='voice'?'保存并试写一句':'保存并试听一句');
   write('detailsNext',$('rememberKeys').checked?'保存设置':'仅本次使用');
   write('fastNote','保存不联网。'+(active.length===2?'试听只测试配音，文字可另试。':'')+'试用可能计费，发送前会确认。')
 }

 function clearInvalid(){
  invalid?.removeAttribute('aria-invalid');invalid?.removeAttribute('aria-describedby');invalid=null
 }
 function page(i){
  clearInvalid();
  write('setupMessage','');
  groups.forEach((id,n)=>$(id).hidden=n!==i);
  refresh();$(titles[i]).focus({preventScroll:true});panel.scrollIntoView({block:'start'})
 }
 function wipe(){
  clearInvalid();
  for(const el of panel.querySelectorAll('input:not([type=radio])')){
    if(el.type==='checkbox')el.checked=['sharedSpace','sharedKey','rememberKeys'].includes(el.id);
    else el.value=el.type==='number'?'2':''
  }
  clearList();dirty={};checked=null;fast=false;canReuse={};forms={};
  $('reuseKey').checked=true;
  for(const k of kinds)$(k+'Fine').open=false;
  $('voiceRegion').value='';$('azureVoice').selectedIndex=0;
  for(const k of kinds){write(k+'Auth','');write(k+'Hint','');$(k+'Permit').hidden=true}
  write('setupSummary','');write('setupMessage','')
 }
 function describe(){
  const current=k=>selected(k);
  write('modeNote',keep?titleOf(keep)+'保留「'+nameOf(keep,d.status[keep].mode)+'」'+(d.status[keep].online?'，仍在线，使用前会确认费用。':'。'):d.windowsAllowed?'想先免费试试？选本机规则和 Windows 慧慧。':'慧慧已关。可选已有试音或配置在线配音。');
  const chosen=kinds.filter(k=>k!==keep&&isOnline(current(k)));
  write('routeTip',chosen.length?(current('voice')==='breeze'&&keep!=='voice'?'可按需联网读取自己的音色。':'保存设置不会联网。')+(chosen.includes('text')?'发送前会让你核对内容。':'')+(chosen.includes('voice')?'语音只读你确认的回复，不替换故事原声。':''):'这次只设置本机功能，无需密钥。');
  write('setupNext',chosen.length?'继续':'使用本机设置');
  write('setupMessage','')
 }
 function show(retain,preset,options){
  keep=retain;wipe();forms=options;
  const s=d.status;
  for(const k of kinds){
   $(k==='text'?'routeText':'routeVoice').hidden=keep===k;
   const want=preset?.[k]??((!keep&&s.revision===1&&k==='voice')?'windows':s[k].mode);
   const silence=k==='voice'&&keep!==k&&!d.windowsAllowed;
   for(const i of $(root(k)).querySelectorAll('input')){
     if(i.value==='windows')i.disabled=silence;
     i.checked=i.value===(silence&&want==='windows'?'local':want)
   }
   const input=$(spendLimit(k));input.min=String(Math.min(20,s[k].attempted+1));input.value=String(s[k].online&&s[k].budget>s[k].attempted?s[k].budget:Math.min(20,s[k].attempted+5))
  }
  $('setupTimbre').value=s.systemVoice;
  describe();if(preset)step();else page(0)
 }
 const shared=()=>{$('voiceAccountID').hidden=selected('voice')!=='bailian'||(!$('spaceSwitch').hidden&&$('sharedSpace').checked)};
 function own(k){
  const ownMode=selected(k)==='custom'||$(k+'Model').value==='own';
  $(k+'Other').hidden=!ownMode;
 }
 function step(){
  const t=selected('text'),v=selected('voice');
  if(t==='off'&&isOnline(v)&&keep!=='voice'){write('setupMessage','请先用本机规则或在线中控写回复，再给语音合成。只用预录时不需要在线语音。');return}
  if(list&&v!=='breeze')clearList();
  const active=kinds.filter(k=>k!==keep&&isOnline(selected(k)));
  fast=!!(active.length>0&&active.every(k=>['bailian','breeze'].includes(selected(k)))&&(keep||active.length===2))||
       (!keep&&t==='deepseek'&&v==='bailian');
  let any=false;
  for(const k of kinds){
   const mode=selected(k),item=all[k][mode];
   const enabled=isOnline(mode)&&k!==keep;
   $(k+'Account').hidden=!enabled;if(!enabled)continue;
   any=true;
   write(k+'Brand',titleOf(k)+' · '+item.name);
   write(k+'Hint',item.tip);$(k+'Hint').hidden=fast&&mode==='deepseek';setLink(k+'Console',item.console);setLink(k+'Docs',item.doc);
   $(k+'BaseField').hidden=mode!=='custom';$(k+'AccountID').hidden=mode!=='bailian';
   const choices=(item.models||[]).map(x=>[x,x]);
   if(k==='text'&&choices.length)choices.push(['own','输入自己的模型 ID…']);
   if(dirty[k]!==mode){
     const saved=forms[k]?.[mode]||{},model=saved[k+'Model']||choices[0]?.[0]||'';
     $(k+'Secret').value='';$(k+'Workspace').value=saved[k+'Workspace']||'';
     $(k+'Base').value=saved[k+'Base']||'';putOptions($(k+'Model'),choices);
     const ownModel=mode==='custom'||!!model&&!choices.some(([id])=>id===model);
     $(k+'Own').value=ownModel?model:'';$(k+'Model').value=ownModel?'own':model;
     if(saved[spendLimit(k)])$(spendLimit(k)).value=String(saved[spendLimit(k)]);
     if(k==='voice'){
       if(mode==='breeze'&&!list){
         $('breezeVoice').value=saved.voiceName||'';
         if(saved.voiceName)write('breezeInfo','已选音色 …'+saved.voiceName.slice(-4)+'，可以直接保存。')
       }
       if(mode==='eleven')$('elevenVoice').value=saved.voiceName||'';
       if(mode==='custom')$('voiceName').value=saved.voiceName||'';
       if(mode==='azure'&&saved.voiceRegion){$('voiceRegion').value=saved.voiceRegion;$('azureVoice').value=saved.voiceName}
     }
     dirty[k]=mode
   }
   $(k+'Drop').hidden=choices.length<2;own(k);
   $(k+'Fine').open=!fast&&!['bailian','breeze'].includes(mode);
   if(k==='voice'&&mode==='bailian')write('voiceHint',fast&&keep!=='text'?'只读互动回复，你录好的故事原样播放。':'已有北京区密钥就能用。选一个声音试试。');
   write(k+'Count','已用 '+d.status[k].attempted+' 次，含测试和失败。上限 20 次。')
  }
  $('spaceSwitch').hidden=!!keep||t!=='bailian'||v!=='bailian';
  if(!$('spaceSwitch').hidden&&val('textWorkspace')!==val('voiceWorkspace'))$('sharedSpace').checked=false;
  shared();
  $('chooseTimbre').hidden=v!=='bailian';
  $('breezeBox').hidden=v!=='breeze';
  
  $('detailsNext').classList.toggle('main',!fast);
  if(!fast)write('detailsNext','检查选择');
  $('textAccount').classList.toggle('compactAli',fast&&!keep&&v==='bailian'&&t==='bailian');
  $('voiceRegionField').hidden=$('azureVoiceField').hidden=v!=='azure';
  $('elevenVoiceField').hidden=v!=='eleven';$('voiceNameField').hidden=v!=='custom';
  write('detailsTitle',fast?keep==='voice'?'百炼写回复':keep==='text'?'只换配音，保留文字设置':'让 AI 写回复，再念给观众听':any?'选择声音和服务':'本机设置');
  $('dataNotice').hidden=fast;
  write('dataNotice',any?'在本页填写各服务的 API Key。保存设置不联网。':
      [keep!=='text'?'中控：'+all.text[t].short:'',keep!=='voice'?'语音：'+all.voice[v].short:'',keep&&d.status[keep].online?'另一路保持在线，费用单独确认。':''].filter(Boolean).join('。'));
  refreshFast();page(1)
 }
 function error(id,msg){
   clearInvalid();const el=invalid=$(id);const parent=el.closest('details');if(parent)parent.open=true;write('setupMessage',msg);el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','setupMessage');el.focus();el.scrollIntoView({block:'center'});
   return null
 }
 function read(){
  refreshFast();
  const c={text:selected('text'),voice:selected('voice'),systemVoice:$('setupTimbre').value,allowPaid:false};
  if(keep)c.keepRoute=keep;
  if(keep==='voice')c.systemVoice=d.status.systemVoice;
  for(const k of kinds){
   const m=c[k];if(k===keep||!isOnline(m))continue;
   c.allowPaid=true;
   const cap=spendLimit(k),low=d.status[k].attempted+1;
   if(m==='bailian'){
     const id=k==='voice'&&$('voiceAccountID').hidden?'textWorkspace':k+'Workspace';
     const space=beijingSpace(val(id));
     if(space===null)return error(id,'仅支持百炼北京专属地址或空间 ID。清空这里即可用默认地址。');
     if(space)c[k+'Workspace']=space
   }
   if($('reuseKey').checked&&canReuse[k]){c.reuse??={};c.reuse[k]=canReuse[k]}
   if(m==='breeze'){
     if(useList()){c.voiceName=val('breezeList');c.voiceTicket=list.ticket}
     else if(val('breezeVoice'))c.voiceName=val('breezeVoice');
     else return error(list?'breezeList':'readVoices','请先读取并选择声音，或展开「我有音色编号」直接粘贴。')
   }
   if(m!=='azure')c[k+'Model']=val($(k+'Other').hidden?k+'Model':k+'Own');
   if(m==='azure'){c.voiceRegion=val('voiceRegion');c.voiceName=val('azureVoice')}
   if(m==='eleven')c.voiceName=val('elevenVoice');
   if(m==='custom'){
    c[k+'Base']=val(k+'Base');
    if(k==='voice')c.voiceName=val('voiceName')
   }
   const mismatch=issue(k,c,{preview:true});
   if(mismatch){
     let [id,msg]=mismatch;
     if(id===k+'Model'&&!$(k+'Other').hidden)id=k+'Own';
     return error(id,titleOf(k)+'：'+msg)
   }
   const n=Number(val(cap));
   if(!Number.isInteger(n)||n>20||n<low)return error(cap,titleOf(k)+(low>20?'本轮已满 20 次。请先用本机模式。':'总上限请填 '+low+' 到 20 的整数。'));
   c[cap]=n
  }
  if(c.allowPaid||d.status.memory?.enabled)c.remember=$('rememberKeys').checked;
  return c
 }
 async function review(listen=false){
  const c=read();if(!c)return;
  const fields=fieldsFor(kinds,fast);if(!fields)return;
  if(fast){await apply(c,listen?(keep==='voice'?'text':'voice'):'',fields);return}
  checked=c;
  $('onlineInputs').hidden=!c.allowPaid;$('setupConsent').checked=false;
  const summary=$('setupSummary');summary.replaceChildren();
  for(const k of kinds){
   const m=c[k],configured=k!==keep&&isOnline(m),custom=configured&&m==='custom';
   $(k+'Permit').hidden=!custom;$(k+'Allowed').checked=false;
   const details=[];
   if(custom){
    const info=baseInfo(c[k+'Base']);
    write(k+'Auth','我信任 '+info.host+'，授权在每次确认后把'+titleOf(k)+'专用密钥和必要内容发给这个域名。');
    details.push(info.base+(k==='text'?'/chat/completions':'/audio/speech'))
   }
   let label=nameOf(k,m);
   if(k===keep)details.push(d.status[k].online?'保持在线，仍单独确认费用':'保持不变');
   else if(!configured)details.push(all[k][m].short);
   else{
    if(c[k+'Workspace'])details.push('空间 '+c[k+'Workspace']);
    if(c[k+'Model'])details.push(c[k+'Model']);
    if(k==='voice'){
     if(m==='azure')details.push(c.voiceRegion,AZURE_VOICES[c.voiceName]);
     else details.push(m==='bailian'?ALI_VOICES[c.systemVoice]:['eleven','breeze'].includes(m)?'声音 …'+c.voiceName.slice(-4):c.voiceName)
    }
    if(c.reuse?.[k])details.push('使用已有密钥');
    details.push('总上限 '+c[spendLimit(k)]+' 次')
   }
   const item=document.createElement('div'),title=document.createElement('b'),p=document.createElement('p');
   title.textContent=titleOf(k)+' · '+label;p.className='note';p.textContent=details.join(' / ');item.append(title,p);summary.append(item)
  }
  write('keyReview',c.remember?'已选择在本机加密记住。下次打开会恢复设置。':'仅在本次使用，不会保存新的密钥。');
  write('setupSave',c.allowPaid?'保存设置':'使用本机设置');page(2)
 }
 function canSave(){
  return !!checked&&(!checked.allowPaid||$('setupConsent').checked&&kinds.every(k=>$(k+'Permit').hidden||$(k+'Allowed').checked))
 }
 async function save(){
  if(!canSave())return;
  const c={...checked};
  for(const k of kinds)if(c[k]==='custom'&&k!==keep)c[k+'Allowed']=baseInfo(c[k+'Base']).host;
  const fields=fieldsFor(kinds,true);if(!fields){page(1);return}
  if(!await apply(c,'',fields)&&!panel.hidden){
    const message=$('setupMessage').textContent;page(1);write('setupMessage',message)
  }
 }
 for(const k of kinds){
  const holder=$(root(k));holder.replaceChildren();
  for(const [id,provider] of Object.entries(all[k])){
    const label=document.createElement('label'),i=document.createElement('input'),name=document.createElement('b'),subtitle=document.createElement('small'),span=document.createElement('span');
    i.type='radio';i.name=k+'Provider';i.value=id;i.onchange=describe;
    name.textContent=provider.name;subtitle.textContent=provider.short;
    span.append(name,subtitle);label.append(i,span);holder.append(label)
  }
  $(k+'Model').onchange=()=>own(k);$(k+'Allowed').onchange=refresh
 }
 putOptions($('setupTimbre'),Object.entries(ALI_VOICES));
 putOptions($('voiceRegion'),[['','请选择资源区域'],...Object.entries(AZURE_REGIONS).map(([id,n])=>[id,n+' · '+id])]);
 putOptions($('azureVoice'),Object.entries(AZURE_VOICES));
 $('sharedSpace').onchange=()=>{shared();refreshFast()};
 $('breezeList').onchange=()=>{if(val('breezeList'))$('breezeVoice').value='';refreshFast()};
 $('reuseKey').onchange=$('sharedKey').onchange=$('rememberKeys').onchange=refreshFast;
 bind('readVoices',()=>{
    if(!list)return loadList(1);
    clearList();$('reuseKey').checked=false;refreshFast();$('voiceSecret').focus()
  });
 bind('olderVoices',()=>loadList(list.page-1,true));
 bind('moreVoices',()=>loadList(list.page+1,true));
 $('voiceBase').onchange=()=>{
   if(selected('voice')!=='custom'||baseInfo(val('voiceBase'))?.host!==BREEZE_HOST)return;
   const id=val('voiceName');
   $('setupVoice').querySelector('input[value=breeze]').checked=true;
   step();
   if(id.startsWith('voc_')){$('manualVoice').open=true;$('breezeVoice').value=id;refreshFast()}
   write('setupMessage','已识别 Breeze。只需选声音，接口和模型已配好。')
 };
 $('setupConsent').onchange=refresh;
 panel.addEventListener('input',ev=>{
  const el=ev.target;
  const url=/(?:Base|Workspace)$/.test(el.id);
  if(el.type==='password'){clearInvalid();write('setupMessage','');return}
   if(url)$(el.id.startsWith('voice')?'voiceSecret':'textSecret').value='';
   if(el instanceof HTMLInputElement&&!['radio','checkbox','number'].includes(el.type)){
   const value=el.value.trim();
   if(el.id==='breezeVoice'&&value)$('breezeList').value='';
   if((url?/^(?:sk[-_]|brz_|bearer|AIza|AKIA|gsk_|rk[-_]|ghp_|eyJ)/i.test(value)||/[?#@]/.test(value):keyLike(value))||/\s/.test(value)){
     el.value='';error(el.id,'这里请勿粘贴密钥或授权链接。请在本页的 API Key 密码框中填写。');return
   }
  }
  clearInvalid();write('setupMessage','');
  if(!$('detailSetup').hidden)refreshFast()
 });
 bind('setupNext',step);
 bind('detailsBack',()=>{clearList();delete dirty.voice;for(const k of kinds)$(k+'Secret').value='';describe();page(0)});
 bind('detailsNext',()=>review(false));bind('fastListen',()=>review(true));
 bind('setupBack',()=>{checked=null;page(1)});bind('setupSave',save);
 return {show,wipe,update(blocked){
    for(const el of panel.querySelectorAll('input,select,button:not(#setupClose)'))el.disabled=blocked;
    $('setupSave').disabled=blocked||!canSave()
 }}
}
