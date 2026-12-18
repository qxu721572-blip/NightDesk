import {welcomeLine} from './providers.mjs';
import {formatFor} from './skill-plan.mjs';
const $=id=>document.getElementById(id),key='nightdesk-cue-01';
const rates=['0.80','0.90','0.95','1.00','1.05','1.10','1.20'];
export function cutScript(value){
 const lines=[];
 for(const block of value.replace(/[!?,;]/g,c=>({'!':'！','?':'？',',':'，',';':'；'})[c]).split(/\r?\n/)){
  for(const part of block.match(/[^。！？…]+(?:[。！？…]+[”’]?)?|[。！？…]+/gu)||[]){
   let line=part.trim();
   while(line.length>32){
    const end=line.slice(0,32).lastIndexOf('，');
    if(end<1)break;
    lines.push(line.slice(0,end+1));
    line=line.slice(end+1).trimStart()
   }
   if(line)lines.push(line)
  }
 }
 return lines
}
// Keep the voice speed and phrasing of a saved draft when played as a normal programme.
async function wavFile(buffer,speed,pause,i){
 const rate=24000,frames=Math.ceil((buffer.duration/speed+pause)*rate);
 const context=new OfflineAudioContext(1,frames,rate),node=context.createBufferSource();
 node.buffer=buffer;node.playbackRate.value=speed;node.connect(context.destination);node.start();
 const data=(await context.startRendering()).getChannelData(0);
 const wav=new ArrayBuffer(44+frames*2),view=new DataView(wav);
 function tag(offset,str){for(let j=0;j<str.length;j++)view.setUint8(offset+j,str.charCodeAt(j))}
 tag(0,'RIFF');view.setUint32(4,wav.byteLength-8,true);tag(8,'WAVEfmt ');view.setUint32(16,16,true);
 view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,2*rate,true);
 view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,frames*2,true);
 for(let n=0;n<frames;n++)view.setInt16(44+n*2,Math.round(Math.max(-1,Math.min(1,data[n]))*32767),true);
 return new File([wav],'口播-'+String(i+1).padStart(3,'0')+'.wav',{type:'audio/wav'})
}
export function cueDesk({radio:r,live,director,sound,studio,disc,bind,notify,put,ready,relay}){
 const dialog=$('cueRoom'),editor=$('cueText'),picker=$('cuePick'),gap=$('cueGap');
 const settings=['hostVoice','scratchVoice','hostRate','scratchRate','cueGap'];
 let undo=null,work=null,cue='',state={},saved=true;
 const status=s=>put('cueStatus',s);
 const recordings=()=>studio.phrases.filter(x=>director.acceptsPhrase(x)&&sound.length(x.key));
 const recorded=line=>director.hasRecording(line)||recordings().some(p=>p.line===line);
 const inputs=[editor,...settings.map($),$('cueAdd'),$('cueSplit'),$('cueUndo'),$('cueLibrary')];
 try{
  state=JSON.parse(localStorage.getItem(key))||{};
  if(typeof state.text==='string')editor.value=state.text
 }catch{saved=false;notify('口播台读取本机草稿失败。')}
 const counts=()=>{
  put('cueCountText',cutScript(editor.value).length+' 句 · '+editor.value.length+' 字');
  put('cueSaved',saved?'草稿已在本机保存':'本次未保存')
 };
 function save(){
  state={text:editor.value,...Object.fromEntries(settings.map(id=>[id,$(id).value]))};
  try{localStorage.setItem(key,JSON.stringify(state));saved=true}catch{saved=false}
  counts()
 }
 function voices(){
   const names=new Set([...(director.bankName?director.bank.lines:[]),...recordings().map(p=>p.line)]);
   const f=formatFor(r.format);
   picker.replaceChildren(...[...new Set([...f.lines.filter(s=>names.has(s)),...names])].map(line=>new Option(line,line)));
   if(!names.size)picker.add(new Option('当前角色没有录音',''));
   for(const prefix of ['host','scratch']){
    const node=$(prefix+'Voice'),rate=$(prefix+'Rate'),options=[];
    if(names.size)options.push(new Option((director.bankName||r.actor.name)+' · 原声','recorded'));
    if(director.windowsAllowed)options.push(new Option('Windows 慧慧','windows'));
    node.replaceChildren(...options);
    if(!options.length)node.add(new Option('无可用声音',''));
    if(options.some(o=>o.value===state[node.id]))node.value=state[node.id];
    rate.replaceChildren(...rates.map(x=>new Option(x+'×',x)));
    rate.value=rates.includes(state[rate.id])?state[rate.id]:'1.00'
   }
   gap.value=['250','600','1000'].includes(state.cueGap)?state.cueGap:'600';
   counts()
 }
 function update(){
   if(!dialog.open)return;
   const blocked=!ready()||!relay()||r.muted||studio.audition||live.pendingHuman||['stopped','manual'].includes(r.phase);
   const preview=blocked||r.busy||sound.mix.monitorMuted||!!work;
   for(const id of ['cueRead','hostSample'])$(id).disabled=preview||!$('hostVoice').value;
   for(const id of ['cueDraft','scratchSample'])$(id).disabled=preview||!$('scratchVoice').value;
   for(const n of inputs)n.disabled=!!work;
   $('cueAdd').disabled=!!work||!picker.value;
   $('cueUndo').disabled=!!work||undo===null;
   $('cueProgram').disabled=!!work||blocked||r.busy||r.canSkip||!$('hostVoice').value;
   $('cueSend').disabled=!!work||blocked||r.phase!=='story'||r.canSkip||r.handover||r.swap||!$('hostVoice').value;
   $('cueStop').disabled=!work&&!cue
 }
 function halt(){
   if(work){
    const job=work;work=null;job.abort();
    clearTimeout(job.timer);job.settle?.();
    if(job.preview)sound.cancelPreview()
   }
   update()
 }
 function stop(){
   halt();
   if(cue&&(r.pending?.clip?.key===cue||r.reply?.clip?.key===cue))r.skip();
   status('已停止本次口播。')
 }
 function selected(one){
   const from=editor.selectionStart,to=editor.selectionEnd;
   const lines=cutScript(editor.value);
   if(from!==to)return cutScript(editor.value.slice(from,to));
   if(!one)return lines;
   const preceding=editor.value.slice(0,from);
   let n=cutScript(preceding).length;
   if(!/([。！？…!?][”’]?|\n)\s*$/u.test(preceding))n--;
   return lines.length?[lines[Math.max(0,Math.min(lines.length-1,n))]]:[]
 }
 async function read(buffer,rate,job){
   sound.buffers.set('cue-preview',buffer);
   try{await new Promise((done,reject)=>{
     job.settle=done;
     try{sound.preview('cue-preview',rate,done)}catch(e){reject(e)}
   })}finally{sound.buffers.delete('cue-preview')}
 }
 async function voice(line,windows,signal){
   if(!windows){
     const own=recordings().find(x=>x.line===line);
     if(own)return sound.buffers.get(own.key)
   }
   const take=await live.speech(line,signal,windows);
   const b=await sound.decode(Uint8Array.from(atob(take.audio),c=>c.charCodeAt(0)).buffer);
   if(b.duration>10.01||Math.abs(take.seconds-b.duration)>.02)throw Error('语音长度不合适，请拆短后再试。');
   return b
 }
 async function perform(mode,who='host'){
   const insert=mode==='insert',create=mode==='program',one=insert||mode==='sample';
   const lines=create?cutScript(editor.value):selected(one);
   const windows=$(who+'Voice').value==='windows',rate=+$(who+'Rate').value,pause=+gap.value/1000;
   if(work)return;
   if(!lines.length||one&&lines.length!==1)return status(one?'把光标放在一句话里，或只选中一句。':'请先填写口播稿。');
   if(create&&lines.length>60)return status('节目最多 60 句，请分篇保存。');
   if(!$(who+'Voice').value)return status('当前角色还没有可用的本机声音。');
   const bad=lines.findIndex(line=>!welcomeLine(line));
   if(bad>=0)return status('第 '+(bad+1)+' 句不符合要求。每句限 2 至 32 个字，用中文和中文标点。');
   const missing=windows?-1:lines.findIndex(line=>!recorded(line));
   if(missing>=0)return status('第 '+(missing+1)+' 句没有对应原声。请插入已录好的句子，未切换音色。');
   const job=work=new AbortController(),actor=r.actor,story=r.story;
   job.preview=!create&&!insert;
   const valid=()=>work===job&&dialog.open&&ready()&&relay()&&actor===r.actor&&story===r.story&&!r.muted&&!studio.audition&&!live.pendingHuman&&
     (insert?r.phase==='story'&&!r.canSkip&&!r.swap&&!r.handover:!r.busy&&!['manual','stopped'].includes(r.phase));
   update();
   try{
    if(job.preview)await sound.unlock();
    const files=[];
    for(const [i,line] of lines.entries()){
     if(!valid())throw Error('节目状态已变化，已停止本次口播。');
     status((create?'正在制稿':insert?'准备插话':'本机试听')+' · '+(i+1)+' / '+lines.length+'　'+line);
     const buffer=await voice(line,windows,job.signal);
     if(!valid())throw Error('节目状态已变化，已停止本次口播。');
     if(create){files.push(await wavFile(buffer,rate,i+1<lines.length?pause:0,i));continue}
     if(insert){
       if(!r.story.clips.slice(r.part).some(c=>c.canReply))throw Error('本篇没有可用的停顿。');
       if(buffer.duration/rate>10)throw Error('按当前语速超过十秒，请缩短单句。');
       cue='cue-'+crypto.randomUUID();sound.buffers.set(cue,buffer);
       try{director.queueRecorded({actor:actor.id,key:cue,line,original:!windows,windows,speed:rate,occasion:'cue'})}
       catch(e){sound.buffers.delete(cue);cue='';throw e}
       status('已排到下个停顿 · '+line);return
     }
     await read(buffer,rate,job);
     if(i+1<lines.length&&valid())await new Promise(resolve=>{job.settle=resolve;job.timer=setTimeout(resolve,pause*1000)})
    }
    if(create&&valid()){
     await disc.storeScript(files,'口播 · '+lines[0].slice(0,18),lines);
     status('已在素材库保存 '+lines.length+' 句。未更换当前节目。')
    }else if(work===job)status('本机试听结束。')
   }catch(e){if(work===job)status(e.message)}
   finally{if(work===job){work=null;update()}}
 }
 function open(){
   voices();dialog.showModal();update();
   status(r.busy?'节目播出中。试听需暂停节目，可以在下一停顿插入一句。':sound.mix.monitorMuted?'监听已关闭。请先恢复监听再试听。':'可选中文字试听，草稿与主播的声音和语速分别保存。')
 }
 bind('cueDesk',open);bind('airCue',open);
 bind('cueStop',stop);bind('cueClose',()=>dialog.close());
 dialog.onclose=halt;
 for(const id of settings)$(id).onchange=save;
 editor.oninput=()=>{undo=null;save();update()};
 bind('cueSplit',()=>{
   const text=cutScript(editor.value).join('\n');
   if(text===editor.value)return status('已经是一行一句。');
   undo=editor.value;editor.value=text;save();update()
 });
 bind('cueUndo',()=>{editor.value=undo;undo=null;save();update()});
 bind('cueAdd',()=>{
   const before=editor.value.slice(0,editor.selectionStart),after=editor.value.slice(editor.selectionEnd);
   editor.setRangeText((before&&!before.endsWith('\n')?'\n':'')+picker.value+(after&&!after.startsWith('\n')?'\n':''),editor.selectionStart,editor.selectionEnd,'end');
   editor.oninput();editor.focus()
 });
 bind('hostSample',()=>perform('sample'));bind('scratchSample',()=>perform('sample','scratch'));
 bind('cueRead',()=>perform('read'));bind('cueDraft',()=>perform('read','scratch'));
 bind('cueSend',()=>perform('insert'));bind('cueProgram',()=>perform('program'));
 bind('cueLibrary',()=>{
   try{const lines=selected(false);if(!lines.length)throw Error('请先写好短句。');
    disc.appendReplies(lines);status('已保存到「话术与规则 → 回复」，原有话术保留。')
   }catch(e){status(e.message)}
 });
 function event({type}){
   if(['HARD_STOP','HUMAN_TAKEOVER','STORY_START','AUDIO_ERROR','ACTOR_SWITCH','WINDOWS_VOICE_CHANGE','CUE'].includes(type)||type==='MUTE'&&r.muted){
     if(work)halt();
     if(dialog.open&&['ACTOR_SWITCH','WINDOWS_VOICE_CHANGE'].includes(type))voices()
   }
   if(cue&&r.pending?.clip?.key===cue&&(['PAUSE','CUE'].includes(type)||r.muted))r.skip();
   if(cue&&r.reply?.clip?.key!==cue&&r.pending?.clip?.key!==cue){
     sound.buffers.delete(cue);cue='';
     status(type==='REPLY_FINISH'?'本句已播完。':'本次口播已结束。')
   }
   update()
 }
 return {event,update,dispose:halt}
}
