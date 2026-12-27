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
export function welcomeDesk({radio:r,sound,director,bind,studio,relay,notify,request,held,quiet}){
 const enabled=$('welcomeEnabled'),interval=$('welcomeEvery'),editor=$('welcomeLines'),status=$('welcomeStatus'),notice=$('welcomeSaved');
 const source=$('welcomeSource');
 let selected=[],clips=[],previewKey=KEY,entryIndex=0,installed='',configured=false;
 let lines=original,elapsed=0,index=0,last=performance.now(),running=false,job=null,queued=false,talking=false,error='',closed=false;
 try{
   const saved=JSON.parse(localStorage.getItem(PREF));
   if(saved&&Array.isArray(saved.lines)&&saved.lines.length<=10&&saved.lines.every(welcomeLine)){
     lines=saved.lines;installed=saved.installed||'';configured=true;
     if([...interval.options].some(o=>o.value===saved.interval))interval.value=saved.interval;
     enabled.checked=saved.enabled===true;
     if(saved.source==='recorded')source.value='recorded';
     if(Array.isArray(saved.selected))selected=saved.selected.filter(id=>studio.phrases.some(p=>p.id===id))
   }
 }catch{notify('未能读取欢迎语设置，请重新检查。')}
 const defaults=studio.phrases.filter(p=>p.bankId);
 if(defaults.length&&installed!==director.bank.welcomeId){
   installed=director.bank.welcomeId;
   if(!selected.some(id=>studio.phrases.some(p=>p.id===id&&p.actor==='nd-backdrop'))){
     selected.push(...defaults.map(p=>p.id))
   }
   source.value='recorded';
   if(!configured)enabled.checked=true;
   cache()
 }
 if(!director.canSpeak)source.value='recorded';
 editor.value=lines.join('\n');
 function cache(){
   try{
     localStorage.setItem(PREF,JSON.stringify({interval:interval.value,enabled:enabled.checked,lines,source:source.value,selected,installed}));
     notice.textContent='已在这台电脑保存';notice.classList.remove('warn')
   }catch{notice.textContent='保存失败，仅本次生效';notice.classList.add('warn');notify(notice.textContent)}
 }
 function setRecordings(){
   const current=studio.phrases.filter(p=>director.acceptsPhrase(p));
   const use=source.value==='recorded';
   $('welcomeTextBox').hidden=$('welcomeTextActions').hidden=use;
   const written=source.querySelector('[value="local"]');
   $('useWritten').hidden=written.disabled=!director.canSpeak;
   $('useWritten').textContent=director.bankName?'改用语音包匹配':'改用慧慧读文字';
   written.textContent=director.bankName?'匹配本机语音包':'Windows 慧慧 · 读文字';
   source.querySelector('[value="recorded"]').textContent=director.bankName?director.bankName+' · 录音轮播':'用我的录音';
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
     const row=document.createElement('div'),del=studio.deleteButton(clip);
     del.setAttribute('aria-label','删除原声「'+clip.line+'」');
     row.className='welcomeClip';row.append(label,del);list.append(row)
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
 async function importWelcome(file){
   if(!file)return;
   const ids=await studio.saveWelcomePack(file);
   if(!ids)return;
   const keep=new Set(studio.phrases.filter(p=>p.actor!==r.actor.id).map(p=>p.id));
   selected=[...selected.filter(id=>keep.has(id)),...ids];
   source.value='recorded';enabled.checked=true;index=0;setRecordings();change();
   notify('纯景电台 · 已启用 '+ids.length+' 句原声，按播放时长每 '+interval.value+' 分钟轮换。')
 }
 bind('loadWelcome',()=>$('welcomePack').click());
 $('welcomePack').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';
   try{await importWelcome(file)}catch(error){notify(error.message)}
 };
 function timer(){
   const now=performance.now();
   if(running)elapsed+=now-last;
   last=now;
   running=!held()&&quiet()&&enabled.checked&&(source.value==='local'?director.canSpeak&&lines.length>0:clips.length>0)&&r.phase==='story'&&!r.muted&&relay()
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
 async function queue(preview=false,occasion='',ticket='',idleLine=''){
   if(job||!(preview?canPreview():canQueue()))return;
   if(occasion==='host'&&(!idleLine||!director.hasRecording(idleLine)&&!director.windowsAllowed))return;
   const entry=occasion==='entry';
   // Only clips explicitly selected for welcome rotation can be used on entry.
   let clip=entry&&clips.length?clips[entryIndex%clips.length]:occasion?null:source.value==='recorded'?clips[index]:null;
   if(!occasion&&source.value==='recorded'&&!clip)return;
   if(!director.windowsAllowed&&!director.recordingNames)ticket='';
   let line=idleLine||clip?.line||(lines.length?lines[(entry?entryIndex:index)%lines.length]:'');
   if(!clip&&(!director.canSpeak||!line&&!ticket))return;
   const work=job=new AbortController();work.extra=!!occasion;work.kind=occasion;
   work.windows=ticket?!director.recordingNames:!clip&&!director.hasRecording(line);
   error='';
   // 主动主持和闲聊共用人声通道，但不能重置定时欢迎的计时。
   if(!preview&&(!occasion||entry))elapsed=0;
   const valid=()=>work===job&&(preview?canPreview():canQueue());
   try{
     if(preview)await sound.unlock();
     if(!valid())return;
     let audio=null;
     if(ticket){
       try{
         audio=await request('sayName',{ticket},work.signal);
         clip=null;line='本机点名欢迎'
       }catch{
         if(!valid())return;
         notify('点名未完成，改用通用欢迎语。')
       }
     }
     if(!valid())return;
     const key=clip?.key||KEY;
     if(!clip){
       if(!audio&&!line)return;
       const a=audio||await request('welcome',{line},work.signal);
       work.windows=a.kind!=='recording';
       if(!valid())return;
       const decoded=await sound.decode(Uint8Array.from(atob(a.audio),c=>c.charCodeAt(0)).buffer);
       if(!valid())return;
       if(decoded.duration>10.01||Math.abs(decoded.duration-a.seconds)>.02)throw Error('欢迎语超出十秒，请缩短这一句。');
       sound.buffers.set(KEY,decoded)
     }
     if(preview){previewKey=key;sound.preview(key);notify('正在本机试听 · '+line);return}
     director.queueRecorded({actor:r.actor.id,line,key,bankId:clip?.bankId,welcome:true,occasion,original:!!clip||!work.windows,windows:!clip&&work.windows});
   }catch(e){
     if(work===job){
       if(occasion==='host')throw e;
       if(occasion){notify('这次插话未播出。'+e.message);return}
       error=e.message;enabled.checked=false;cache();r.tell('WELCOME_FAILED');notify('已暂停定时欢迎。'+error)
     }
   }finally{if(work===job){job=null;update()}}
 }
 function update(){
   if(closed)return;
   timer();
   const due=+interval.value*60000;
   const recorded=source.value==='recorded',count=recorded?clips.length:lines.length;
   const next=recorded?clips[index]?.line:lines[index];
   const block=director.block();
   // Wait outside the voice queue until the pause is close. Long unsplit tracks
   // can otherwise consume a welcome and expire it before reaching the boundary.
   if(running&&elapsed>=due&&!job&&!block&&canQueue()&&r.snapshot().next<=15)queue();
   const state=(r.reply||r.pending)?.occasion==='host'?'主动主持已占用当前停顿。':r.reply?.welcome?'正在欢迎 · '+r.reply.line:r.pending?.welcome?'等下个停顿 · '+r.pending.line:
     job?'正在本机准备欢迎语…':error||(!count?(recorded?'当前角色还没选欢迎录音，定时欢迎暂未生效。':'欢迎文字已清空。可填写新句子或选择录音。'):!enabled.checked?'开启后按播放时长轮换，'+(recorded?'使用当前角色的原声。':director.bankName?'优先使用本机录音。':'使用 Windows 慧慧。'):
     held()?'自动欢迎已暂停。':!quiet()?'聊天优先，自动欢迎暂缓。':!running?'计时已暂停，故事播放时继续。':block?'定时欢迎 · '+block:elapsed>=due?'正在等空闲停顿。':
     '还剩 '+countdown(due-elapsed)+' · 下一句「'+next+'」');
   if(status.textContent!==state)status.textContent=state;
   status.classList.toggle('warn',!!error||!count);
   $('needsGreeting').hidden=!!count||!recorded||$('welcomeEditor').open;
   const title='编辑欢迎语 · '+count+(recorded?' 句原声':' 句轮播');
   if($('welcomeTitle').textContent!==title)$('welcomeTitle').textContent=title;
   const buttonText=r.pending?.welcome?'撤回这句':r.reply?.welcome?'跳过这句':canPreview()?'试听一句':'下个停顿试播';
   if($('welcomeNow').textContent!==buttonText)$('welcomeNow').textContent=buttonText;
   $('welcomeNow').disabled=!count||!!job||(!r.pending?.welcome&&!r.reply?.welcome&&!canPreview()&&(!canQueue()||!!block));
   source.disabled=$('welcomeAudioBox').disabled=editor.disabled=$('defaultLines').disabled=!!r.reply?.welcome;
   $('clearWelcome').disabled=editor.disabled||!editor.value.trim()
 }
 function change(){
   cancel();error='';timer();elapsed=0;cache();update()
 }
 enabled.onchange=interval.onchange=change;
 function edit(){
   const all=editor.value.split('\n').map(s=>s.trim()).filter(Boolean);
   const invalid=all.findIndex(s=>!welcomeLine(s));
   if(all.length>10||invalid!==-1){
     notice.textContent=(invalid!==-1?'第 '+(invalid+1)+' 句请用 2 至 32 个字和中文标点。':'最多填写 10 句。')+'仍使用上次保存的文案。';
     notice.classList.add('warn');return
   }
   lines=all;index=0;
   if(!lines.length&&source.value==='local')enabled.checked=false;
   change()
 }
 editor.onchange=edit;
 editor.oninput=()=>{notice.textContent='移开光标时自动保存'};
 bind('pickGreeting',()=>{$('welcomeEditor').open=true;$('welcomeCaption').focus();update()});
 bind('useWritten',()=>{source.value='local';source.onchange()});
 bind('clearWelcome',()=>{
   if(!confirm('清空欢迎文字？原声录音保留。'))return;
   editor.value='';edit()
 });
 bind('defaultLines',()=>{editor.value=original.join('\n');edit()});
 bind('welcomeNow',()=>{
   if(r.pending?.welcome||r.reply?.welcome){r.skip();return}
   if(canPreview())queue(true);else if(!director.block())queue();
   update()
 });
 function event(e){
   if(e.type==='WINDOWS_VOICE_CHANGE'){
     if(!director.windowsAllowed){
       if(job?.windows){job.abort();job=null}
       if(!director.canSpeak&&source.value==='local'){source.value='recorded';index=0;elapsed=0;error='';cache()}
     }
     setRecordings();update()
   }
   if(['PHRASE_SAVED','REMOVE_PHRASE','ACTOR_SWITCH','RESTORED'].includes(e.type)){
     if(e.type==='ACTOR_SWITCH'){entryIndex=index=0;if(!director.canSpeak)source.value='recorded'}
     if(e.type==='REMOVE_PHRASE'){
       selected=selected.filter(id=>studio.phrases.some(p=>p.id===id));cache()
     }
     setRecordings()
   }
   if(e.type==='STORY_START'&&!queued&&!talking)sound.buffers.delete(KEY);
   if(e.type==='WELCOME_ARM')queued=true;
   if(queued&&!r.pending?.welcome){
     queued=false;
     if(e.type==='REPLY_START'&&r.reply?.welcome){
       talking=true;
       if(r.reply.occasion==='entry')entryIndex++;
       else if(!r.reply.occasion)index=(index+1)%(source.value==='recorded'?clips.length:lines.length)
     }
     else sound.buffers.delete(KEY)
   }
   if(talking&&!r.reply?.welcome){talking=false;sound.buffers.delete(KEY)}
   if(['HARD_STOP','HUMAN_TAKEOVER','CUE','ACTOR_SWITCH','PROGRAM_END','AUDIO_ERROR','CLEAR_UNPLAYED'].includes(e.type)){
     cancel();elapsed=0
   }
   if(e.type==='PAUSE'||e.type==='MUTE'&&r.muted)cancel();
   if(e.type==='REPLY_START'&&!['host','idle'].includes(r.reply?.occasion))elapsed=0
 }
 function clearDefaults(apply=false){
   const keep=lines.filter(s=>!original.includes(s)),count=lines.length-keep.length;
   if(apply&&count){
     lines=keep;editor.value=keep.join('\n');
     if(source.value==='local'){
       if(!keep.length)enabled.checked=false;
       index=0;change()
     }else cache()
   }
   return count
 }
 return {update,event,importWelcome,clearDefaults,
   get dueSoon(){return running&&+interval.value*60000-elapsed<=15000},
   get rotation(){
     if(!enabled.checked)return [];
     return source.value==='recorded'?clips.map(c=>c.line):lines
   },
   ready:()=>!job&&canQueue()&&!director.block(),
   insert:(kind,ticket,line)=>queue(false,kind,ticket,line),
   cancelExtra(){if(job?.extra||r.pending?.occasion)cancel()},
   cancelHost(){if(job?.kind==='host'||r.pending?.occasion==='host')cancel()},
   append(values){
   const all=[...new Set([...lines,...values])];
   if(all.length>10)throw Error('合并后超过 10 句，请在欢迎语中先调整原文。');
   editor.value=all.join('\n');edit()
 },yieldToViewer(){cancel();elapsed=0},dispose(){closed=true;cancel();sound.buffers.delete(KEY)}}
}
