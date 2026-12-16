import {welcomeLine} from './providers.mjs';
const $=id=>document.getElementById(id);
const PREF='nightdesk-welcome-01';
const original=[
 '欢迎来到今晚的故事时间，找个舒服的位置吧。',
 '晚上好，刚来的朋友，和我们一起听故事吧。',
 '欢迎你来，这一小段时光，留给自己吧。',
 '夜深了，新来的朋友，愿你今晚有个好梦。',
 '很高兴遇见你，放松肩膀，慢慢听就好。'
];
const countdown=ms=>Math.floor(Math.ceil(ms/1000)/60)+' 分 '+String(Math.ceil(ms/1000)%60).padStart(2,'0')+' 秒';
const KEY='nightdesk-welcome-voice';
export function welcomeDesk({radio:r,sound,director,bind,studio,relay,notify,request,held}){
 const enabled=$('welcomeEnabled'),interval=$('welcomeEvery'),editor=$('welcomeLines'),status=$('welcomeStatus'),notice=$('welcomeSaved');
 const source=$('welcomeSource');
 let selected=[],clips=[],previewKey=KEY;
 let lines=original,elapsed=0,index=0,last=performance.now(),running=false,job=null,queued=false,talking=false,error='',closed=false;
 try{
   const saved=JSON.parse(localStorage.getItem(PREF));
   if(saved&&Array.isArray(saved.lines)&&saved.lines.length&&saved.lines.length<=10&&saved.lines.every(welcomeLine)){
     lines=saved.lines;
     if([...interval.options].some(o=>o.value===saved.interval))interval.value=saved.interval;
     enabled.checked=saved.enabled===true;
     if(saved.source==='recorded')source.value='recorded';
     if(Array.isArray(saved.selected))selected=saved.selected.filter(id=>studio.phrases.some(p=>p.id===id))
   }
 }catch{notify('未能读取欢迎语设置，请重新检查。')}
 editor.value=lines.join('\n');
 function cache(){
   try{
     localStorage.setItem(PREF,JSON.stringify({interval:interval.value,enabled:enabled.checked,lines,source:source.value,selected}));
     notice.textContent='已在这台电脑保存';notice.classList.remove('warn')
   }catch{notice.textContent='保存失败，仅本次生效';notice.classList.add('warn');notify(notice.textContent)}
 }
 function setRecordings(){
   const current=studio.phrases.filter(p=>p.actor===r.actor.id);
   const use=source.value==='recorded';
   $('welcomeTextBox').hidden=$('defaultLines').hidden=use;
   $('welcomeAudioBox').hidden=!use;
   $('welcomeActor').textContent=r.actor.name+' · 勾选要轮播的短句';
   const list=$('welcomeChoices'),captions=new Map();
   list.replaceChildren();
   const selection=()=>selected.map(id=>current.find(p=>p.id===id)).filter(Boolean);
   function numberChoices(){
     for(const [clip,caption] of captions){
       const position=clips.indexOf(clip);
       caption.textContent=(position<0?'':(position+1)+' · ')+clip.line+' · '+sound.length(clip.key).toFixed(1)+' 秒'
     }
   }
   clips=selection();
   if(index>=(use?clips.length:lines.length))index=0;
   for(const clip of [...clips,...current.filter(p=>!selected.includes(p.id))]){
     const label=document.createElement('label'),box=document.createElement('input'),caption=document.createElement('span');
     label.className='check';box.type='checkbox';box.checked=selected.includes(clip.id);box.value=clip.id;
     captions.set(clip,caption);label.append(box,caption);
     box.onchange=()=>{
       if(box.checked)selected.push(clip.id);
       else selected=selected.filter(id=>id!==clip.id);
       // Keep the rows still under the pointer. Sort them again when the editor closes.
       index=0;clips=selection();numberChoices();change()
     };
     list.append(label)
   }
   numberChoices()
 }
 $('welcomeEditor').ontoggle=()=>{if(!$('welcomeEditor').open)setRecordings()};
 source.onchange=()=>{index=0;setRecordings();change()};
 $('welcomeFile').onchange=()=>{$('welcomeFileName').textContent=$('welcomeFile').files[0]?.name||'选择本机录音'};
 $('welcomeUpload').onsubmit=async e=>{
   e.preventDefault();
   if(!$('welcomeRights').checked||$('saveWelcomeClip').disabled)return;
   $('saveWelcomeClip').disabled=true;
   try{
     const item=await studio.savePhrase($('welcomeCaption').value,$('welcomeFile').files[0]);
     $('welcomeUpload').reset();$('welcomeFileName').textContent='选择本机录音';selected.push(item.id);setRecordings();change();
     notify('已加入「'+item.line+'」 · '+(enabled.checked?'定时欢迎已开':'打开定时欢迎即可轮播'))
   }catch(e){notice.textContent=e.message;notice.classList.add('warn')}
   finally{$('saveWelcomeClip').disabled=false}
 };
 setRecordings();
 function timer(){
   const now=performance.now();
   if(running)elapsed+=now-last;
   last=now;
   running=!held()&&enabled.checked&&(source.value==='local'||clips.length>0)&&r.phase==='story'&&!r.muted&&relay()
 }
 function cancel(){
   job?.abort();job=null;
   if(sound.monitor&&sound.monitor.buffer===sound.buffers.get(previewKey))sound.cancelPreview();
   if(r.pending?.welcome)r.skip()
 }
 function canQueue(){
   return !held()&&relay()&&r.phase==='story'&&!r.muted&&!r.canSkip&&!director.configuring&&r.story.clips.slice(r.part).some(c=>c.canReply)
 }
 function canPreview(){
   return relay()&&!r.muted&&!r.canSkip&&!director.configuring&&['idle','paused'].includes(r.phase)
 }
 async function queue(preview=false){
   if(job||!(preview?canPreview():canQueue()))return;
   const recorded=source.value==='recorded',clip=recorded?clips[index]:null;
   if(recorded&&!clip)return;
   const line=recorded?clip.line:lines[index],work=job=new AbortController();
   error='';elapsed=0;
   try{
     if(preview)await sound.unlock();
     if(work!==job)return;
     const key=recorded?clip.key:KEY;
     if(!recorded){
       const a=await request('welcome',{line},work.signal);
       if(work!==job)return;
       const decoded=await sound.decode(Uint8Array.from(atob(a.audio),c=>c.charCodeAt(0)).buffer);
       if(work!==job||!(preview?canPreview():canQueue()))return;
       if(decoded.duration>10.01||Math.abs(decoded.duration-a.seconds)>.02)throw Error('欢迎语超出十秒，请缩短这一句。');
       sound.buffers.set(KEY,decoded)
     }
     if(preview){
       if(!canPreview())return;
       previewKey=key;sound.preview(key);notify('正在本机试听 · '+line);return
     }
     director.queueRecorded({actor:r.actor.id,line,key,welcome:true,original:recorded});
   }catch(e){
     if(work===job){error=e.message;enabled.checked=false;cache();r.tell('WELCOME_FAILED');notify('已暂停定时欢迎。'+error)}
   }finally{if(work===job){job=null;update()}}
 }
 function update(){
   if(closed)return;
   timer();
   const due=+interval.value*60000;
   const recorded=source.value==='recorded',count=recorded?clips.length:lines.length;
   const next=recorded?clips[index]?.line:lines[index];
   const block=director.block();
   if(running&&elapsed>=due&&!job&&!block&&canQueue())queue();
   const state=r.reply?.welcome?'正在欢迎 · '+r.reply.line:r.pending?.welcome?'等下个停顿 · '+r.pending.line:
     job?'正在本机准备欢迎语…':error||(!count?'当前角色还没选欢迎录音，定时欢迎暂未生效。':!enabled.checked?'开启后按播放时长轮换，'+(recorded?'使用当前角色的原声。':'使用免费的本机声音。'):
     held()?'待人工处理，欢迎计时已暂停。':!running?'计时已暂停，故事播放时继续。':block?'定时欢迎 · '+block:elapsed>=due?'正在等空闲停顿。':
     '还剩 '+countdown(due-elapsed)+' · 下一句「'+next+'」');
   if(status.textContent!==state)status.textContent=state;
   status.classList.toggle('warn',!!error||!count);
   $('needsGreeting').hidden=!!count||!recorded||$('welcomeEditor').open;
   const title='编辑欢迎语 · '+count+(recorded?' 句原声':' 句轮播');
   if($('welcomeTitle').textContent!==title)$('welcomeTitle').textContent=title;
   const buttonText=r.pending?.welcome?'撤回这句':r.reply?.welcome?'跳过这句':canPreview()?'试听一句':'下个停顿试播';
   if($('welcomeNow').textContent!==buttonText)$('welcomeNow').textContent=buttonText;
   $('welcomeNow').disabled=!count||!!job||(!r.pending?.welcome&&!r.reply?.welcome&&!canPreview()&&(!canQueue()||!!block));
   source.disabled=$('welcomeAudioBox').disabled=editor.disabled=$('defaultLines').disabled=!!r.reply?.welcome
 }
 function change(){
   cancel();error='';timer();elapsed=0;cache();update()
 }
 enabled.onchange=interval.onchange=change;
 function edit(){
   const all=editor.value.split('\n').map(s=>s.trim()).filter(Boolean);
   const invalid=all.findIndex(s=>!welcomeLine(s));
   if(all.length<1||all.length>10||invalid!==-1){
     notice.textContent=(invalid!==-1?'第 '+(invalid+1)+' 句请用 2 至 32 个字和中文标点。':'请填写 1 至 10 句。')+'仍使用上次保存的文案。';
     notice.classList.add('warn');return
   }
   lines=all;index=0;change()
 }
 editor.onchange=edit;
 editor.oninput=()=>{notice.textContent='移开光标时自动保存'};
 bind('pickGreeting',()=>{$('welcomeEditor').open=true;$('welcomeCaption').focus();update()});
 bind('useWritten',()=>{source.value='local';source.onchange()});
 bind('defaultLines',()=>{editor.value=original.join('\n');edit()});
 bind('welcomeNow',()=>{
   if(r.pending?.welcome||r.reply?.welcome){r.skip();return}
   if(canPreview())queue(true);else if(!director.block())queue();
   update()
 });
 function event(e){
   if(['PHRASE_SAVED','REMOVE_PHRASE','ACTOR_SWITCH','RESTORED'].includes(e.type)){
     if(e.type==='ACTOR_SWITCH')index=0;
     if(e.type==='REMOVE_PHRASE'){
       selected=selected.filter(id=>studio.phrases.some(p=>p.id===id));cache()
     }
     setRecordings()
   }
   if(e.type==='STORY_START'&&!queued&&!talking)sound.buffers.delete(KEY);
   if(e.type==='WELCOME_ARM')queued=true;
   if(queued&&!r.pending?.welcome){
     queued=false;
     if(e.type==='REPLY_START'&&r.reply?.welcome){talking=true;index=(index+1)%(source.value==='recorded'?clips.length:lines.length)}
     else sound.buffers.delete(KEY)
   }
   if(talking&&!r.reply?.welcome){talking=false;sound.buffers.delete(KEY);elapsed=0}
   if(['HARD_STOP','HUMAN_TAKEOVER','CUE','ACTOR_SWITCH','PROGRAM_END','AUDIO_ERROR','CLEAR_UNPLAYED'].includes(e.type)){
     cancel();elapsed=0
   }
   if(e.type==='PAUSE'||e.type==='MUTE'&&r.muted)cancel();
   if(e.type==='REPLY_START')elapsed=0
 }
 return {update,event,append(values){
   const all=[...new Set([...lines,...values])];
   if(all.length>10)throw Error('合并后超过 10 句，请在欢迎语中先调整原文。');
   editor.value=all.join('\n');edit()
 },yieldToViewer(){cancel();elapsed=0},dispose(){closed=true;cancel();sound.buffers.delete(KEY)}}
}
