import {sceneOnly} from './packs.mjs';
import {targets} from './channels.mjs';
import {screen,LocalText} from './providers.mjs';

const platforms=['douyin','bilibili','wechat'],key='nightdesk-rooms-01';
const $=id=>document.getElementById(id);
const writer=new LocalText();

// One source can feed many destinations. A typed reply always follows the incoming account.
export function planRooms(route,plan){
 const common=route==='cross'||!plan.split;
 return plan.rows.slice(0,plan.count).map((row,i)=>{
   const platform=route==='cross'?row.platform:route;
   const slot=String(i+1).padStart(2,'0');
   return {id:route+'-'+slot,platform,slot,alias:row.alias,
     name:targets[platform].label+' · '+slot+(row.alias.trim()?' '+row.alias.trim():''),
     track:common?route+'-shared':route+'-'+slot,program:common?plan.program:row.program}
 })
}
export function routeComment(rooms,source,raw,actors){
 const room=rooms.find(x=>x.id===source);
 if(!room)throw Error('留言来源不在本次编排中，请重新选择。');
 const checked=screen(raw);
 if(!checked)throw Error('这条留言未通过本机筛选，未生成回复。');
 const actor=actors.find(a=>a.id===room.program.actor);
 if(!actor)throw Error('这个账号的角色不可用，请重新选一个角色。');
 return {source:room,reply:writer.suggest(checked.topic,actor).text,
   textTo:room.id,voiceTo:rooms.filter(x=>x.track===room.track).map(x=>x.id)}
}
function readPlans(raw){
 const state=JSON.parse(raw);
 if(!state||!['cross',...platforms].includes(state.route)||!platforms.includes(state.single))throw Error();
 const plans={};
 const program=p=>{
   if(typeof p?.actor!=='string'||typeof p.story!=='string')throw Error();
   return {actor:p.actor,story:p.story}
 };
 for(const route of ['cross',...platforms]){
   const item=state.plans[route];
   if(!item)continue;
   if(!Number.isInteger(item.count)||item.count<2||item.count>5||!Array.isArray(item.rows)||item.rows.length!==5)throw Error();
   const rows=item.rows.map(row=>{
     if(!platforms.includes(row.platform)||typeof row.alias!=='string'||row.alias.length>24)throw Error();
     return {platform:row.platform,alias:row.alias,program:program(row.program)}
   });
   plans[route]={count:item.count,split:route!=='cross'&&item.split===true,program:program(item.program),rows}
 }
 return {route:state.route,single:state.single,plans}
}
export function roomPlanner({actors,stories,radio,playable,loadProgram,wrap}){
 let state={route:'cross',single:'douyin',plans:{}},plan,rooms=[],loaded=false;
 const saveLabel=$('roomSaveState'),result=$('routeResult');
 const stateNote=(text,warn=false)=>{saveLabel.textContent=text;saveLabel.classList.toggle('warn',warn)};
 const options=(n,keys,choice)=>{n.replaceChildren(...keys.map(value=>new Option(targets[value].label,value)));n.value=choice};
 const clearResult=()=>{result.replaceChildren();result.hidden=true};
 const current=()=>({story:playable(radio.story)?radio.story.id:'',actor:radio.actor.id});
 function setup(){
   const id=state.route;
   if(!state.plans[id])state.plans[id]={count:id==='cross'?3:4,split:false,program:current(),
     rows:Array.from({length:5},(_,i)=>({platform:id==='cross'?platforms[i%platforms.length]:id,alias:'',program:current()}))};
   plan=state.plans[id]
 }
 function save(){
   try{localStorage.setItem(key,JSON.stringify(state));stateNote('已保存在本机浏览器')}
   catch{stateNote('保存失败，改动只在当前页面有效。',true)}
 }
 function summary(){
   rooms=planRooms(state.route,plan);
   const n=new Set(rooms.map(x=>x.platform)).size;
   const duplicate=state.route==='cross'&&n<2;
   $('roomSummary').classList.toggle('warn',duplicate);
   $('roomSummary').textContent=duplicate?'请选择至少两个平台，或改用同平台多号。':
     n+' 个平台 · '+rooms.length+' 个账号位 · '+(plan.split?rooms.length+' 套节目':'共用 1 套节目');
   const from=$('testSource'),before=from.value;
   from.replaceChildren(...rooms.map(x=>new Option(x.name,x.id)));
   if(rooms.some(x=>x.id===before))from.value=before;
   $('roomExplain').textContent=plan.split?'文字和语音都分到各自的房间。只在本机拟答，不发送、不出声。':
     '文字只回来源账号。共用音轨时，所有账号都能听到口播。这里仅演示去向，不发送、不出声。';
   clearResult();$('rooms').dispatchEvent(new Event('rosterchange'))
 }
 function changed(){summary();save()}
 function field(parent,title,node){
   const label=document.createElement('label');
   label.append(title,node);parent.append(label);return node
 }
 function programFields(parent,program){
   const story=field(parent,'故事',document.createElement('select'));
   const actor=field(parent,'角色',document.createElement('select'));
   const load=document.createElement('button');load.type='button';load.className='loadRoom';load.textContent='载入排练';
   parent.append(load);
   const choices=stories.filter(playable);
   if(!choices.length){load.textContent='导入故事';load.onclick=()=>$('pickStory').click()}
   if(!choices.some(s=>s.id===program.story))story.add(new Option(program.story?'缺少录音，请重选':choices.length?'选择故事':'故事库为空',''));
   story.disabled=!choices.length;
   for(const s of choices)story.add(new Option(s.title,s.id));
   const cast=!actors.length||program.actor===sceneOnly.id?[sceneOnly,...actors]:actors;
   if(!cast.some(a=>a.id===program.actor))actor.add(new Option('角色已移除',''));
   for(const a of cast)actor.add(new Option(a.name,a.id));
   if(choices.some(s=>s.id===program.story))story.value=program.story;
   if(cast.some(a=>a.id===program.actor))actor.value=program.actor;
   const update=()=>{load.disabled=choices.length>0&&(!story.value||!actor.value)};
   story.onchange=()=>{program.story=story.value;update();changed()};
   actor.onchange=()=>{program.actor=actor.value;update();changed()};
   if(choices.length)load.onclick=wrap(()=>loadProgram(stories.find(x=>x.id===program.story),cast.find(x=>x.id===program.actor)));
   update()
 }
 function render(){
   setup();
   const cross=state.route==='cross';
   $('crossRoute').setAttribute('aria-pressed',String(cross));$('singleRoute').setAttribute('aria-pressed',String(!cross));
   $('sameTarget').hidden=$('shareField').hidden=cross;
   $('roomCount').value=String(plan.count);$('roomShare').value=plan.split?'split':'shared';
   options($('roomPlatform'),platforms,state.single);
   const common=$('commonProgram'),rows=$('accountRows');
   common.replaceChildren();common.hidden=plan.split;
   if(!plan.split)programFields(common,plan.program);
   rows.replaceChildren();rows.classList.toggle('split',plan.split);
   summary();
   for(const [i,room] of rooms.entries()){
     const item=plan.rows[i],line=document.createElement('div');line.className='accountRow';
     const number=document.createElement('b');number.textContent=room.slot;line.append(number);
     if(cross){
       const platform=document.createElement('select');platform.setAttribute('aria-label',room.slot+' 平台');
       options(platform,platforms,item.platform);platform.onchange=()=>{item.platform=platform.value;changed()};line.append(platform)
     }
     const alias=document.createElement('input');
     alias.setAttribute('aria-label',room.slot+' 账号备注');alias.placeholder='账号备注（选填）';
     alias.maxLength=24;alias.autocomplete='off';alias.value=item.alias;
     alias.oninput=()=>{item.alias=alias.value;changed()};line.append(alias);
     if(plan.split)programFields(line,item.program);
     rows.append(line)
   }
 }
 function switchPlan(id){
   state.route=id;if(id!=='cross')state.single=id;
   $('testComment').value='';render();save()
 }
 $('crossRoute').onclick=()=>switchPlan('cross');
 $('singleRoute').onclick=()=>switchPlan(state.single);
 $('roomPlatform').onchange=()=>switchPlan($('roomPlatform').value);
 $('roomCount').onchange=()=>{plan.count=Number($('roomCount').value);render();save()};
 $('roomShare').onchange=()=>{plan.split=$('roomShare').value==='split';render();save()};
 $('testSource').onchange=clearResult;$('testComment').oninput=clearResult;
 $('roomTest').onsubmit=e=>{
   e.preventDefault();clearResult();result.hidden=false;
   try{
     const draft=routeComment(rooms,$('testSource').value,$('testComment').value,[...actors,sceneOnly]);
     const reply=document.createElement('b'),text=document.createElement('p'),audio=document.createElement('p');
     reply.textContent='本机拟答　'+draft.reply;
     text.textContent='文字只回　'+draft.source.name;
     audio.textContent=draft.voiceTo.length>1?'若作口播　共用节目的 '+draft.voiceTo.length+' 个账号都会听到':'若作口播　仅 '+draft.source.name+' 的独立音轨';
     result.append(reply,text,audio)
   }catch(err){result.textContent=err.message}
 };
 function open(){
   if(!loaded){
     loaded=true;
     try{
       const raw=localStorage.getItem(key);
       if(raw)state=readPlans(raw);
       stateNote(raw?'已读取本机方案':'修改后自动保存在本机浏览器')
     }catch{stateNote('未能读取本机方案。当前为新方案，修改后会重新保存。',true)}
   }
   render()
 }
 return {open,list:()=>rooms}
}
