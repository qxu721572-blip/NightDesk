import {receiveLayers} from './mouth.mjs';
import {paint,call,stamp} from './portrait.mjs';
const $=id=>document.getElementById(id),remote=!!$('pairform');
let key='',pending=null,online=false,serial=0;
const menuButtons=Array.from(document.querySelectorAll('[data-choice]'));
function display(v,menu){
 paint($('program'),v);
 if(!remote)return;
 for(const b of menuButtons){
   const k=b.dataset.choice,items=menu?.[k]||[],sel=$('r'+k),previous=sel.value,signature=JSON.stringify(items);
   if(sel.dataset.values!==signature){
     sel.replaceChildren(...items.map((x,i)=>new Option(x.name+(k==='select'?' · '+x.id:''),x.id)));
     if(!items.length)sel.add(new Option('暂无可用选项',''));else if(items.some(x=>x.id===previous))sel.value=previous;
     sel.dataset.values=signature
   }
   b.disabled=sel.disabled=!online||!v||!items.length||['stopped','manual'].includes(v.phase)
 }
 $('rTitle').textContent=v?.title||'等待主控';
 $('rTime').textContent=stamp(v?.elapsed)+' / '+stamp(v?.duration);
 $('rNext').textContent=v&&v.phase==='story'?'下个停顿 '+Math.ceil(v.next)+' 秒 · '+v.source:(v?.source||'');
 $('rLine').textContent=pending?'待确认：'+pending.text:'暂无可确认的本地试音';
 for(const b of document.querySelectorAll('[data-act]')){
   const a=b.dataset.act;
   b.disabled=!online||!v||v.phase==='stopped'||(a==='approve'&&!pending?.ready)||(a==='pause'&&!['story','reply'].includes(v.phase))||(a==='resume'&&v.phase!=='paused')||(a==='skip'&&!v.canSkip)
 }
}
function say(t){if(remote)$('hint').textContent=t}
function toggle(){if(remote){$('pairform').hidden=!!key;$('controls').hidden=!key}}
if(remote){
 $('pairform').onsubmit=async ev=>{
   ev.preventDefault();
   try{const r=await call('pair',{code:$('pin').value});key=r.key;$('pin').value='';toggle();say('已配对 · 等待主控状态');serial++}
   catch(e){say(e.message)}
 };
 for(const b of menuButtons)b.onclick=async()=>{
   const action=b.dataset.choice,id=$('r'+action).value;if(!id||!online||!key)return;
   try{await call('control',{action,id},key);say('请求已送到主控，以节目状态为准')}catch(e){say(e.message)}
 };
 for(const b of document.querySelectorAll('[data-act]'))b.onclick=async()=>{
   const action=b.dataset.act;if(!online||!key)return;
   try{await call('control',{action,id:pending?.id},key);say('已送达本机服务 · 以主控状态为准')}
   catch(e){say(e.message)}
 }
}
async function refresh(){
 const n=serial;
 try{
   if(remote&&!key)return;
   const r=remote?await call('monitor',{},key):await call('view');
   if(n!==serial)return;
   online=r.live;pending=r.pending;display(r.frame,r.menu);
   say(online?'已配对 · '+r.frame.status:'主控已断开 · 禁用控制')
 }catch(e){
   online=false;pending=null;display(null);say(e.message);
   if(remote&&e.code===403){key='';serial++;toggle()}
 }finally{setTimeout(refresh,remote?280:155)}
}
receiveLayers();display(null);refresh();