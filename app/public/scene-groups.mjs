import {sceneOnly} from './packs.mjs';
import {stamp} from './portrait.mjs';
const pref='nightdesk-scene-groups-01',$=id=>document.getElementById(id);
export function sceneGroups({radio:r,sets,bind,button,el,locked,notify,sheet}){
 const menu=$('sceneGroup'),find=id=>sets.find(s=>s.id===id);
 let groups=[],active='',elapsed=0,last=r.now(),signature='',playing=false;
 try{
   const saved=JSON.parse(localStorage.getItem(pref));
   if(saved){
     for(const g of saved.groups){
       if(typeof g.name!=='string'||typeof g.id!=='string'||!Array.isArray(g.ids)||!Number.isInteger(g.hold)||g.hold<2||g.hold>3600)continue;
       const ids=[...new Set(g.ids)].filter(find);if(ids.length)groups.push({...g,ids})
     }
     if(groups.some(g=>g.id===saved.active))active=saved.active
   }
 }catch{notify('画面组设置读取失败，可以重新编排。')}
 const group=()=>groups.find(g=>g.id===active);
 function persist(){
   try{localStorage.setItem(pref,JSON.stringify({groups,active}))}
   catch{notify('画面组没能保存，本次仍可用。')}
 }
 function select(id,save=true){
   active=id;elapsed=0;last=r.now();
   r.cycleScene=r.actor===sceneOnly&&active?find(group()?.ids[0]):null;
   if(save)persist();
   update()
 }
 function next(){
   const g=group();
   if(!g||!r.cycleScene||r.temporaryScene||locked())return;
   const i=g.ids.indexOf(r.cycleScene.id);
   r.cycleScene=find(g.ids[(i+1)%g.ids.length]);elapsed=0;last=r.now();r.tell('SCENE_ROTATE')
 }
 function ended(e){
   if(e.target.matches('video.motionBackdrop')&&playing&&r.busy)next()
 }
 $('preview').addEventListener('ended',ended,true);
 function update(){
   const pure=r.actor===sceneOnly,g=group();
   $('cycleSetup').hidden=!pure;$('cycleSetup').disabled=locked()||!sets.length;
   $('cycleBar').hidden=!pure||!groups.length;
   menu.disabled=locked()||!!r.temporaryScene;
   $('cycleNext').disabled=menu.disabled||!g||g.ids.length<2;
   const sig=JSON.stringify(groups);
   if(signature!==sig){
     menu.replaceChildren(new Option('固定主景',''),...groups.map(o=>new Option(o.name+' · '+o.ids.length+' 景',o.id)));
     signature=sig
   }
   if(menu.value!==active)menu.value=active;
   r.grouped=g?.ids.length>1&&pure&&!r.temporaryScene;
   const now=r.now();
   if(playing)elapsed+=now-last;
   last=now;playing=!!r.grouped&&r.busy;
   if(playing&&r.cycleScene?.kind!=='scene-video'&&elapsed>=g.hold*1000)next()
 }
 function event(e){
   if(e.type==='SCENE'&&active)select('');
   if(e.type==='REMOVE_PACK'||e.type==='RESTORED'){
     for(const g of groups)g.ids=g.ids.filter(find);
     groups=groups.filter(g=>g.ids.length);
     select(e.type==='RESTORED'?'':group()?.id||'')
   }
   if(e.type==='ACTOR_SWITCH')select(active,false);
   if(['SCENE_TEMPORARY','SCENE_RETURN','STORY_START','PAUSE','HARD_STOP','PROGRAM_END','HUMAN_TAKEOVER','AUDIO_ERROR'].includes(e.type))update()
 }
 function edit(){
   let current;
   sheet({title:'画面组 · 顺序循环',apply:'保存并使用',confirmRemoval:'删除这组编排？原始背景会保留。',
     html:`<p class="note">视频静音，播完换下一景。图片按停留时间切换。切换画面组不改变故事、配乐和欢迎语。</p>
       <label>编辑画面组<select id="editingGroup"></select></label>
       <div class="row wrap"><label>组名<input id="groupName" required maxlength="24"></label>
       <label>图片停留（秒）<input type="number" id="holdSeconds" min="2" max="3600" step="1" required></label></div>
       <div class="spread"><strong>勾选并调整顺序</strong><button type="button" id="toggleGroup">选全部</button></div>
       <div id="groupScenes"></div>`,
     open(){
       const change=$('editingGroup'),list=$('groupScenes');
       change.replaceChildren(new Option('＋ 新建画面组',''),...groups.map(g=>new Option(g.name,g.id)));change.value=active;
       change.onchange=()=>{
         current=groups.find(g=>g.id===change.value);
         $('sheetRemove').hidden=!current;
         $('groupName').value=current?.name||'晚间画面 '+(groups.length+1);$('holdSeconds').value=current?.hold||30;
         const ids=current?.ids||[r.scene.id];
         const all=[...ids.map(find).filter(Boolean),...sets.filter(s=>!ids.includes(s.id))];
         list.replaceChildren();
         for(const s of all){
           const row=el('div',null,'groupScene'),label=el('label'),flag=el('input');
           flag.type='checkbox';flag.checked=ids.includes(s.id);flag.value=s.id;
           label.append(flag,document.createTextNode(s.name+(s.duration?' · 视频 '+stamp(s.duration):'')));
           const earlier=button('上移',()=>{if(row.previousElementSibling)list.insertBefore(row,row.previousElementSibling)}),
             later=button('下移',()=>{if(row.nextElementSibling)list.insertBefore(row.nextElementSibling,row)});
           earlier.type=later.type='button';row.append(label,earlier,later);list.append(row)
         }
       };
       change.onchange();
       $('toggleGroup').onclick=()=>{
         const all=Array.from(list.querySelectorAll('input')),value=all.some(el=>!el.checked);
         for(const box of all)box.checked=value;
         $('toggleGroup').textContent=value?'取消全选':'选全部'
       }
     },
     remove(){
       groups=groups.filter(g=>g!==current);select(active===current.id?'':active);r.tell('GROUP_EDIT')
     },
     submit(){
       const ids=[...$('groupScenes').querySelectorAll('input:checked')].map(n=>n.value);
       const name=$('groupName').value.trim(),hold=Number($('holdSeconds').value);
       if(!ids.length||!ids.every(find)||!name||!Number.isInteger(hold)||hold<2||hold>3600)throw Error('请填写组名、停留时间，并勾选可用背景。');
       if(locked()||r.actor!==sceneOnly)throw Error('请先恢复纯景电台。');
       const value={ids,hold,name,id:current?.id||crypto.randomUUID()};
       if(current)groups[groups.indexOf(current)]=value;else groups.push(value);
       select(value.id);r.tell('GROUP_EDIT')
     }
   })
 }
 menu.onchange=()=>{select(menu.value);r.tell('GROUP_SWITCH')};
 bind('cycleSetup',edit);bind('cycleNext',next);
 select(active,false);
 return {update,event,dispose:()=>$('preview').removeEventListener('ended',ended,true)}
}
