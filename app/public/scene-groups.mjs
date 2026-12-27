import {stamp} from './portrait.mjs';
import {activeBackdrop,playsBackdrop} from './stills.mjs';
const pref='nightdesk-scene-groups-01',$=id=>document.getElementById(id);
export function sceneGroups({radio:r,sets,bind,button,el,locked,notify,sheet,studio}){
 const menu=$('sceneGroup'),direct=$('shotGroup'),find=id=>sets.find(s=>s.id===id);
 let bag=[],pinned=false;
 const held=()=>pinned||studio.feed.shots?.locked;
 const preview=$('preview'),film=()=>r.story.source==='film'&&r.actor.id!=='nd-backdrop';
 let groups=[],active='',elapsed=0,last=r.now(),signature='',playing=false,waiting=false,layout=preview.dataset.layout;
 function resetClock(){
   elapsed=0;last=r.now();playing=waiting=false
 }
 try{
   const saved=JSON.parse(localStorage.getItem(pref));
   if(saved){
     for(const g of saved.groups){
       if(typeof g.name!=='string'||typeof g.id!=='string'||!Array.isArray(g.ids)||!Number.isInteger(g.hold)||g.hold<2||g.hold>3600)continue;
       const ids=[...new Set(g.ids)].filter(find);if(ids.length)groups.push({...g,ids,shuffle:g.shuffle===true})
     }
     if(groups.some(g=>g.id===saved.active))active=saved.active;
     pinned=saved.pinned===true;
     if(pinned&&groups.find(g=>g.id===active)?.ids.includes(saved.still))r.cycleScene=find(saved.still)
   }
 }catch{notify('画面组设置读取失败，可以重新编排。')}
 const group=()=>groups.find(g=>g.id===active);
 function persist(){
   try{localStorage.setItem(pref,JSON.stringify({groups,active,pinned,still:pinned?r.cycleScene?.id:undefined}))}
   catch{notify('画面组没能保存，本次仍可用。')}
 }
 // Plan the next card once. Looking at the countdown never draws another card.
 function refill(includeCurrent=false){
   const g=group(),id=r.cycleScene?.id;bag=[];
   if(!g?.shuffle||g.ids.length<2)return;
   bag=g.ids.filter(x=>includeCurrent||x!==id);
   for(let i=bag.length-1;i>0;i--){
     const j=Math.floor(Math.random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]
   }
   if(bag[0]===id)[bag[0],bag[1]]=[bag[1],bag[0]]
 }
 function following(){
   const g=group();
   if(g?.ids.length>1&&r.cycleScene)return find(g.shuffle?bag[0]:g.ids[(g.ids.indexOf(r.cycleScene.id)+1)%g.ids.length])
 }
 function select(id,save=true,keep=false){
   active=id;resetClock();
   if(!keep||!group()?.ids.includes(r.cycleScene?.id))r.cycleScene=active?find(group()?.ids[0]):null;
   refill();
   if(save)persist();
   update()
 }
 function next(reason='manual'){
   const to=following();
   if(!to||locked()||film()||studio.audition||reason!=='manual'&&(held()||r.temporaryScene))return;
   resetClock();r.cycleScene=to;
   if(group().shuffle){bag.shift();if(!bag.length)refill(true)}
   if(pinned)persist();
   if(r.temporaryScene)r.tell('BASE_SCENE');
   r.tell('SCENE_ROTATE',{reason})
 }
 function ended(e){
   if(e.target!==activeBackdrop(r.cycleScene?.id)||!r.grouped||!r.busy||held()||r.temporaryScene||!playsBackdrop(r.cycleScene,preview.dataset.layout))return;
   if(r.phase==='reply')waiting=true;
   else next('video')
 }
 $('preview').addEventListener('ended',ended,true);
 function update(){
   const g=group();
   $('cycleSetup').hidden=false;$('cycleSetup').disabled=locked()||!sets.length;
   $('cycleBar').hidden=!groups.length;
   menu.disabled=direct.disabled=locked()||!!studio.audition;
   $('cycleNext').disabled=$('sceneForward').disabled=$('shotAdvance').disabled=menu.disabled||!following()||film();
   $('shotEditGroup').disabled=$('cycleSetup').disabled;
   $('pinScene').disabled=menu.disabled;
   $('pinScene').checked=pinned;
   $('shotOrder').disabled=$('shotHold').disabled=menu.disabled||!g;
   $('shotOrder').value=g?.shuffle?'shuffle':'order';
   if(document.activeElement!==$('shotHold'))$('shotHold').value=g?.hold||'';
   const sig=JSON.stringify(groups);
   if(signature!==sig){
     menu.replaceChildren(new Option('固定主景',''),...groups.map(o=>new Option(o.name+' · '+o.ids.length+' 景',o.id)));
     direct.replaceChildren(...Array.from(menu.options,n=>n.cloneNode(true)));
     signature=sig
   }
   if(menu.value!==active)menu.value=active;
   if(direct.value!==active)direct.value=active;
   tick()
 }
 function tick(){
   const g=group();
   if(layout!==preview.dataset.layout){layout=preview.dataset.layout;resetClock()}
   r.grouped=!!(g?.ids.length>1&&!held()&&!r.temporaryScene&&!film()&&!studio.audition);
   const now=r.now();
   if(playing)elapsed+=Math.max(0,now-last);
   last=now;
   const ready=r.grouped&&r.phase==='story',video=playsBackdrop(r.cycleScene,layout);
   playing=ready&&!video;
   if(ready&&video&&waiting)next('video');
   else if(playing&&elapsed>=g.hold*1000)next('timer')
 }
 function status(){
   const g=group(),current=r.temporaryScene||r.cycleScene||r.scene,to=following(),video=activeBackdrop(current.id);
   const mode=g?.ids.length>1?(g.shuffle?'洗牌':'顺序'):g?'单景':'固定主景';
   const reason=film()?'原片优先':studio.audition?'彩排中':r.temporaryScene?'礼物结束回主景':
     held()?'已固定':!to?mode:locked()?'已暂停换景':r.phase==='paused'?'已暂停':!r.busy?'播放后换景':
     r.phase==='reply'?waiting?'接话后切换':'接话中':
     playsBackdrop(current,layout)?video?.error?'视频异常，请手动换景':
      video&&Number.isFinite(video.duration)?stamp(video.currentTime)+' / '+stamp(video.duration):'播完切换':
      '剩 '+Math.max(0,Math.ceil(g.hold-elapsed/1000))+' 秒';
   return {current:film()?'原声视频':current.name,mode,reason,next:r.temporaryScene?(r.cycleScene||r.scene).name:to?.name}
 }
 function event(e){
   if(e.type==='SCENE'&&active)select('');
   if(e.type==='REMOVE_PACK'||e.type==='RESTORED'){
     for(const g of groups)g.ids=g.ids.filter(find);
     groups=groups.filter(g=>g.ids.length);
     if(active&&!group())notify('画面组已空，已回到主景。');
     select(e.type==='RESTORED'?'':group()?.id||'',true,true)
   }
   if(['SCENE_TEMPORARY','ACTOR_SWITCH','HARD_STOP','PROGRAM_END','HUMAN_TAKEOVER','AUDIO_ERROR','NEXT_STORY','CUE','SHOT_LOCK','PAUSE'].includes(e.type))waiting=false;
   if(['ACTOR_SWITCH','HARD_STOP','PROGRAM_END','HUMAN_TAKEOVER','AUDIO_ERROR','NEXT_STORY','CUE'].includes(e.type))resetClock();
   if(['SCENE_TEMPORARY','SCENE_RETURN','ACTOR_SWITCH','STORY_START','REPLY_START','PAUSE','HARD_STOP','PROGRAM_END','HUMAN_TAKEOVER','AUDIO_ERROR'].includes(e.type))update()
 }
 function edit(){
   let current;
   sheet({title:'编排画面组',apply:'保存并使用',confirmRemoval:'删除这组编排？原始背景会保留。',
     html:`<p class="note">视频静音，播完换下一景。图片按停留时间切换。切换画面组不改变故事、配乐和欢迎语。</p>
       <label>编辑画面组<select id="editingGroup"></select></label>
       <label>背景轮换<select id="groupOrder"><option value="order">顺序循环</option><option value="shuffle">每轮洗牌</option></select></label>
       <div class="row wrap"><label>组名<input id="groupName" required maxlength="24"></label>
       <label>图片停留（秒）<input type="number" id="holdSeconds" min="2" max="3600" step="1" required></label></div>
       <div class="spread"><strong>勾选并调整顺序</strong><button type="button" id="toggleGroup">选全部</button></div>
       <div id="groupScenes"></div>`,
     open(){
       const change=$('editingGroup'),list=$('groupScenes');
       change.replaceChildren(new Option('＋ 新建画面组',''),...groups.map(g=>new Option(g.name,g.id)));change.value=active;
       change.onchange=()=>{
         current=groups.find(g=>g.id===change.value);
         $('groupOrder').value=current?.shuffle?'shuffle':'order';
         $('sheetRemove').hidden=!current;
         $('groupName').value=current?.name||'晚间画面 '+(groups.length+1);$('holdSeconds').value=current?.hold||30;
         const ids=current?.ids||[r.scene.id];
         const all=[...ids.map(find).filter(Boolean),...sets.filter(s=>!ids.includes(s.id))];
         list.replaceChildren();
         for(const s of all){
           const row=el('div',null,'groupScene'),label=el('label'),flag=el('input');
           flag.type='checkbox';flag.checked=ids.includes(s.id);flag.value=s.id;
           label.append(flag,document.createTextNode(s.name+(playsBackdrop(s,layout)?' · 视频 '+stamp(s.duration):s.pairedHost?' · 横屏窗景':'')));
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
       if(locked())throw Error('请先解除急停或结束接管。');
       const value={ids,hold,name,id:current?.id||crypto.randomUUID(),shuffle:$('groupOrder').value==='shuffle'};
       if(current)groups[groups.indexOf(current)]=value;else groups.push(value);
       choose(value.id)
     }
   })
 }
 function choose(id){
   select(id);
   if(r.temporaryScene)r.tell('BASE_SCENE');
   r.tell('GROUP_SWITCH')
 }
 menu.onchange=direct.onchange=e=>choose(e.target.value);
 $('shotOrder').onchange=e=>{group().shuffle=e.target.value==='shuffle';refill();persist();r.tell('GROUP_EDIT')};
 $('shotHold').onchange=e=>{
   const n=e.target;
   if(!n.checkValidity()||!n.value){n.value=group().hold;notify('图片停留需要 2 到 3600 的整数秒。');return}
   group().hold=n.valueAsNumber;resetClock();persist();r.tell('GROUP_EDIT')
 };
 $('pinScene').onchange=e=>{pinned=e.target.checked;waiting=false;persist();r.tell('BACKGROUND_PIN');update()};
 bind('sceneForward',()=>next());bind('shotAdvance',()=>next());bind('shotEditGroup',edit);
 bind('cycleSetup',edit);bind('cycleNext',()=>next());
 select(active,false,true);
 return {update,tick,event,status,get pinned(){return pinned},dispose:()=>preview.removeEventListener('ended',ended,true)}
}
