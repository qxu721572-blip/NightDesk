import {sealFields} from './keys.mjs';
import {call} from './portrait.mjs';
import {canned,reviewable,helloLine} from './providers.mjs';
import {PROBE_LINE,PROBE_TOPIC,titleOf} from './routes.mjs';
// A draft is scoped to one owner, character, clip boundary and comment. Never publish it before play().
export class Director{
 windowsAllowed=true;
 get bankName(){return this.bank?.actors.includes(this.radio.actor.id)?this.bank.name:''}
 get canSpeak(){return !!this.bankName||this.windowsAllowed}
 get recordingNames(){return !!this.bankName&&this.bank.names>0}
 acceptsPhrase(p){return p.actor===this.radio.actor.id||!!(p.bankId&&this.bankName&&this.bank.greetings.includes(p.line))}
 hasRecording(line){return !!this.bankName&&this.bank.lines.includes(line)}
 get example(){return this.bank?.lines.includes(helloLine)?helloLine:this.bank?.lines.find(line=>!this.bank.greetings.includes(line))}
 previewing=false;
 async previewRecording(line=this.example,stillHere=()=>true){
   const {radio:r,sound}=this,actor=r.actor;
   const available=()=>stillHere()&&actor===r.actor&&['idle','paused'].includes(r.phase)&&!r.muted&&!r.canSkip;
   if(this.previewing||!available()||!this.hasRecording(line))return;
   this.previewing=true;
   try{
     await sound.unlock();
     const result=await this.recording(line);
     const buffer=await sound.decode(Uint8Array.from(atob(result.audio),c=>c.charCodeAt(0)).buffer);
     if(!available())return;
     sound.buffers.set('bank-preview',buffer);
     try{sound.preview('bank-preview')}finally{sound.buffers.delete('bank-preview')}
     this.notify('本机试听 · '+line);
     return sound.monitor
   }finally{this.previewing=false}
 }
 requireLocal(line){
   if(this.hasRecording(line))return;
   if(this.bankName&&!this.windowsAllowed)throw Error('语音包没有这句录音，已跳过，不切换音色。');
   this.requireWindows()
 }
 requireWindows(){
  if(!this.windowsAllowed)throw Error('慧慧已关闭。请用录音，或在「话术与规则」允许 Windows 慧慧。')
 }
 constructor({radio,sound,changed,notify,auth,bank,bankError}){Object.assign(this,{radio,sound,changed,notify,auth,bank,bankError});this.status=null;this.job=null;this.liveAudio=null;this.seq=0;this.fault='';this.last='';this.voiceChoice='fixture-a'}
 async refresh(){
  const rev=++this.seq;
  try{
   const s=await this.ask('status',{});if(rev!==this.seq)return;this.status=s;this.fault=''
  }catch{if(rev!==this.seq)return;this.fault='未连接本机模型服务，原声仍可播放';this.status=null}
  this.changed()
 }
 async ask(op,data,signal,charged='',fields){
  if(op==='trial'||op==='voice'&&this.status?.voice?.mode==='windows'||
    (op==='configure'||op==='mode')&&data.voice==='windows'&&data.keepRoute!=='voice')this.requireWindows();
  const timeout=AbortSignal.timeout(op==='status'?2500:op==='configure'||op==='voices'?259000:13500),{owner,operator,spki}=this.auth();
  const revision=this.status?.revision||0;
  if(fields&&Object.keys(fields).length)data=await sealFields(fields,spki,operator,revision,op,data);
  const r=await fetch('/api/assist/'+op,{method:'POST',credentials:'same-origin',cache:'no-store',signal:signal?AbortSignal.any([timeout,signal]):timeout,
   headers:{'Content-Type':'application/json','x-desk-token':owner,'x-operator-proof':operator,'x-radio-revision':String(revision),'x-cost-confirmed':charged,'x-radio-mode':this.status?.[op==='test'?data.kind:op==='draft'?'text':'voice']?.mode||'unknown'},body:JSON.stringify(data)});
  const result=await r.json();if(!r.ok)throw Error(result.error||'服务未完成本条回复');return result
 }
 async setModes(text,voice,systemVoice){
  if(this.radio.canSkip)throw Error('请先结束或取消待播互动');
  const rev=++this.seq;const s=await this.ask('mode',{text,voice,systemVoice});if(rev!==this.seq)return;
  this.status=s;this.fault='';this.radio.tell('MODEL_SWITCH');this.notify('本次接口设置已更新，不自动发起模型请求')
 }
 payment(kind,probe=false,comment=null){
  const d=this.status?.[kind];if(!d?.enabled)throw Error(d?.reason||'请先连接本机模型服务');
  if(!d.online)return true;
  const dest=d.provider+(d.host?' · '+d.host:'');
  const payload=kind==='text'?(probe?'仅发送测试话题「'+PROBE_TOPIC+'」和主持语气。':'下方这句话和主题二选一。不会发送录音、昵称字段或节目单。'):
   (probe?'发送「'+PROBE_LINE+'」及所选音色。测试音不进节目。':'用已选声音朗读「'+this.job?.group.line+'」。');
  const $=id=>document.getElementById(id),box=$('chargeDialog');
  if(!box||box.open||this.endConsent)return false;
  const rev=this.status.revision;
  $('chargeTitle').textContent=titleOf(kind)+(probe?'测试':'请求')+' · 可能计费';
  $('chargeNote').textContent=(this.status.test?'【隔离测试 · 不实际计费】':'')+'发给 '+dest+'（'+d.model+'）。'+payload;
  const writing=kind==='text'&&!probe&&comment;
  const entry=$('reviewedLine');
  $('commentPreview').hidden=!writing;
  $('chargeYes').classList.toggle('main',!writing);
  const topic={hello:'问好',cat:'小猫',night:'晚安',rain:'雨声',name:'小满',other:'陪伴'};
  $('chargeYes').textContent=writing?'只发主题 · '+topic[comment.topic]:'确认发送一次';
  entry.value=writing?reviewable(comment.text):'';
  const check=()=>{
    const ok=reviewable(entry.value);
    $('sendLine').disabled=!ok;
    $('reviewHint').textContent=ok?'请先删掉个人信息。确认后将发送上方内容。':'请改成不含个人信息的简短中文，或只发送主题。'
  };
  if(writing){entry.oninput=check;check()}
  $('chargeDetail').textContent='本次会占用 1 次请求，当前剩 '+(d.budget-d.attempted)+' 次。发送后取消或超时也可能计费，不自动重试。';
  return new Promise(resolve=>{
    const end=ok=>{
      if(this.endConsent!==end)return;
      this.endConsent=null;
      $('sendLine').onclick=entry.oninput=$('chargeYes').onclick=$('chargeNo').onclick=$('chargeStop').onclick=box.oncancel=null;
       entry.value='';
      if(box.open)box.close();
      resolve(this.status?.revision===rev&&this.status?.[kind]?.mode===d.mode?ok:false)
    };
    this.endConsent=end;
    if(writing)$('sendLine').onclick=()=>{const line=reviewable(entry.value);if(line)end(line)};
     $('chargeYes').onclick=()=>end(true);$('chargeNo').onclick=()=>end(false);
    $('chargeStop').onclick=()=>{end(false);$('stop').click()};
    box.oncancel=e=>{e.preventDefault();end(false)};
    box.showModal();$('chargeNo').focus()
  })
 }
 get candidate(){const j=this.job;return j?.phase==='review'&&this.status?.voice?.mode==='local'&&this.localVoice(j)&&!this.block?.()?j.group:null}
 localVoice(j){
   if(this.bankName)return this.hasRecording(j.group.line);
   const c=canned[j.fixture];return !!(c&&c.text===j.group.line&&this.sound.length(c.key)>0)
 }
 valid(j){
   const r=this.radio;
   return !!j&&j===this.job&&!j.abort.signal.aborted&&r.groups.includes(j.group)&&r.actor.id===j.actor&&r.story.id===j.story&&
    r.now()-j.group.since<60000&&!['manual','stopped','ended','error'].includes(r.phase)
 }
 cancel(why='已取消，不会补播',silent=false){
  this.endConsent?.(false);
  const j=this.job;if(!j)return false;
  this.job=null;this.radio.waiting=null;j.abort.abort();
  this.ask('cancel',{id:j.id}).catch(()=>{});
  j.group.done=true;j.group.reason=why;j.group.ready=false;j.group.line='本条不会播出。';this.last=why;
  this.radio.tell(!silent?'ASSIST_CANCEL':why.includes('错过')?'ASSIST_MISSED':'ASSIST_INVALID');
  this.changed();return true
 }
 onEvent(e){
  const r=this.radio;
  if(['HUMAN_TAKEOVER','HARD_STOP','CUE','ACTOR_SWITCH','PROVIDER_STATE','CLEAR_UNPLAYED','PROGRAM_END','AUDIO_ERROR'].includes(e.type))this.endConsent?.(false);
  if(this.job){
    if(this.job.automatic&&(e.type==='PAUSE'||e.type==='MUTE'&&r.muted))this.cancel('已暂停或静音，本条不补播',true);
    else if(e.type==='STORY_FINISH'&&(!this.job.automatic&&r.clip?.canReply||r.part+1===r.story.clips.length))this.cancel('错过本次停顿，未播出',true);
    else if(['HUMAN_TAKEOVER','HARD_STOP','CUE','ACTOR_SWITCH','PROVIDER_STATE','CLEAR_UNPLAYED','PROGRAM_END','AUDIO_ERROR'].includes(e.type)||!this.valid(this.job))this.cancel('本轮状态变化，已撤销',true)
  }
  if(this.liveAudio&&r.pending?.clip?.key!==this.liveAudio&&r.reply?.clip?.key!==this.liveAudio){this.sound.buffers.delete(this.liveAudio);this.liveAudio=null}
 }
 async draft(g,remote=false){
  if(remote&&this.status?.text?.mode!=='local')return;
  const r=this.radio;
  if(!r.groups.includes(g)||g.done||r.canSkip||['manual','stopped','ended','error'].includes(r.phase))return;
  if(r.providers.failText)throw Error('文字故障模拟中，已阻止请求');
  if(this.configuring||!this.status?.text?.enabled)return;
  const approval=this.status.text.online?await this.payment('text',false,g):true;
  if(!approval)return;
  const reviewed=typeof approval==='string'?{reviewed:{line:approval,confirmed:true}}:{};
  if(!r.groups.includes(g)||g.done||r.canSkip||this.configuring||r.providers.failText||['manual','stopped','ended','error'].includes(r.phase)||r.now()-g.since>=60000)return;
  const profile=['lili','wanzhou','shanlan'].includes(r.actor.id)?r.actor.id:'guest';
  const fixture=r.actor.id==='lili'?this.voiceChoice:r.actor.voice;
  const j={actor:r.actor.id,story:r.story.id,id:crypto.randomUUID(),fixture,phase:'writing',abort:new AbortController(),group:g};
  this.job=j;r.waiting=g;g.reason='正在拟答';g.line='未确认，未播出。';this.last='';r.tell('ASSIST_DRAFT');
  try{
   const ans=await this.ask('draft',{id:j.id,intent:g.topic,actor:profile,fixture,...reviewed},j.abort.signal,this.status.text.online&&!remote?'text':'');
   if(!this.valid(j))return;
   if(ans.id!==j.id||!ans.ticket||!ans.line)throw Error('本轮草稿不匹配');
   j.ticket=ans.ticket;j.phase='review';g.line=ans.line;g.action=ans.action;
   g.reason=ans.source==='local'?'本机拟答 · 待确认':'模型拟答 · 待确认';
   if(ans.voice==='local'&&!this.localVoice(j))g.reason='本机无对应音频 · 仅供人工提词';
   r.tell('ASSIST_REVIEW')
  }catch(e){this.failure(j,e)}finally{this.refresh()}
 }
 failure(j,e){
  if(this.job!==j)return;
  const t=e.name==='TimeoutError'?'接口超时，本条不重试':e.name==='TypeError'?'本机接口连接中断，本条不重试':e.message||'接口异常';
  this.cancel(t);this.notify(t);this.radio.tell('ASSIST_FAILED')
 }
 async revise(line){
  const j=this.job;
  if(!this.valid(j)||j.phase!=='review'||(!this.status?.voice?.online&&this.status?.voice?.mode!=='windows'))throw Error('请选择能合成新短句的声音。');
  if(!line||line.length>48)throw Error('请填写四十八字以内的中文短句');
  j.phase='revising';this.changed();
  try{
   const result=await this.ask('revise',{id:j.id,ticket:j.ticket,line},j.abort.signal);
   if(!this.valid(j))return;
   if(result.id!==j.id||!result.ticket||line!==result.line)throw Error('修改未通过核对');
   j.ticket=result.ticket;j.phase='review';j.group.line=line;j.group.reason='人工已改 · 待确认';this.radio.tell('ASSIST_REVISED');this.notify('已修改，仍需确认后才会合成')
  }catch(e){if(this.valid(j)){j.phase='review';this.changed();this.notify(e.message)}}
 }
 async confirm(g,remote=false){
  const r=this.radio,j=this.job;
  if(!this.valid(j)||j.group!==g||j.phase!=='review'||r.pending||r.reply)return;
  if(remote&&this.candidate!==g)return;
  const blocked=this.block?.();if(blocked)throw Error(blocked);
  if(r.providers.failVoice)throw Error('语音故障模拟中，已阻止请求');
  const recorded=this.hasRecording(g.line);
  if(this.configuring||!recorded&&(!this.status?.voice?.enabled||this.status.voice.online&&!(await this.payment('voice')))||!this.valid(j)||r.providers.failVoice)return;
  j.windows=!recorded&&this.status.voice.mode==='windows';
  if(j.windows)this.requireWindows();
  j.phase='synthesizing';g.reason='已确认，准备语音';r.tell('ASSIST_CONFIRM');
  try{
    let answer;
    if(recorded){
      // Close the draft without invoking a configured (possibly paid) voice provider.
      await this.ask('cancel',{id:j.id},j.abort.signal);
      if(!this.valid(j))return;
      answer={id:j.id,line:g.line,...await this.recording(g.line,j.abort.signal)}
    }else answer=await this.ask('voice',{id:j.id,ticket:j.ticket,confirmed:true},j.abort.signal,this.status.voice.online&&!remote?'voice':'');
    if(!this.valid(j))return;
    if(answer.id!==j.id||answer.line!==g.line)throw Error('语音与已确认文字不一致');
    await this.installVoice(j,answer)
  }catch(e){this.failure(j,e)}finally{this.refresh()}
 }
 async automatic(g,ask,windows=false){
   const r=this.radio;
   const j={actor:r.actor.id,story:r.story.id,id:crypto.randomUUID(),automatic:true,windows,phase:'synthesizing',abort:new AbortController(),group:g};
   this.job=j;r.waiting=g;this.last='';
   Object.assign(g,{automatic:true,line:'',reason:'已选中，正在准备回应'});
   r.tell('AUTO_SELECTED');
   try{
     const answer=await ask(j.id,j.abort.signal);
     if(!this.valid(j))return;
     if(answer.id!==j.id)throw Error('自动回应与本条留言不匹配。');
     if(answer.skipped){
       this.job=null;r.waiting=null;g.done=true;g.reason=answer.skipped;
       r.tell('AUTO_DECLINED');return
     }
     g.line=answer.line;g.action=answer.action;
     await this.installVoice(j,answer)
   }catch(e){this.failure(j,e)}finally{this.refresh()}
 }
 async installVoice(j,answer){
    const r=this.radio,g=j.group;
    let key,clip,label;
    if(answer.kind==='fixture'){
     key=answer.key;if(key!==canned[j.fixture]?.key||!this.localVoice(j))throw Error('本地没有匹配的已确认试音');
     clip={key,start:0,duration:this.sound.length(key),speed:r.actor.speed};label='本地合成回复试音'
    }else if(answer.kind==='recording'||answer.kind==='audio'||answer.kind==='windows'){
     if(typeof answer.audio!=='string'||answer.audio.length>650000)throw Error('无效或过长的语音');
     const bytes=Uint8Array.from(atob(answer.audio),c=>c.charCodeAt(0));
     const decoded=await this.sound.decode(bytes.buffer);if(!this.valid(j))return;
     if(decoded.duration>10.01||Math.abs(decoded.duration-answer.seconds)>.02)throw Error('合成语音长度不符');
     key='approved-'+j.id;this.sound.buffers.set(key,decoded);this.liveAudio=key;
     clip={key,start:0,duration:decoded.duration,speed:1};label=answer.kind==='windows'?'Windows 本地合成 · 已确认':this.status?.test?'合成协议测试 · 本地假上游':'AI 合成回复 · 已确认'
    }else throw Error('语音协议不支持');
    if(!this.valid(j))return;
    if(j.automatic)label=g.model?'本机 Qwen · 本机配音':answer.kind==='windows'?'自动回应 · 本机合成':'自动回应 · AI 合成';
    if(answer.kind==='recording')label=this.bankName+' · 本机录音';
    this.job=null;r.waiting=null;Object.assign(g,{ready:true,clip,label,windows:answer.kind==='windows',reason:j.automatic?'自动回应 · 等待段末':'已确认 · 等待本段停顿',status:answer.kind==='recording'?'本机录音回应':answer.kind==='fixture'?'合成试音回应':'AI 合成回应'});
    if(!r.approve(g.id)){
     if(this.liveAudio===key){this.sound.buffers.delete(key);this.liveAudio=null}
     g.ready=false;g.done=true;g.reason='已过期，本条未播';r.tell('ASSIST_STALE')
    }
 }
 queueRecorded(p){
  const r=this.radio;if(r.canSkip||['manual','stopped','ended','error'].includes(r.phase))throw Error('有待播内容，或当前不可插话');
  const speed=p.speed??1;
  if(!Number.isFinite(speed)||speed<.8||speed>1.2)throw Error('短句语速超出范围。');
  const duration=this.sound.length(p.key);if(!(duration>0&&duration<=10&&duration/speed<=10))throw Error('请准备十秒内的原声短句');
  if(!this.acceptsPhrase(p))throw Error('这条预录不属于当前角色');
  if(!r.story.clips.slice(r.part).some(c=>c.canReply))throw Error('本篇剩余段落没有可插话的停顿。');
  // A shared bank clip can belong to the backdrop. The boundary checks the host who queued it.
  r.pending={id:'rec'+(++r.revision),actor:r.actor.id,line:p.line,action:'nod',since:r.now(),recorded:true,ready:true,
     untilBoundary:!p.welcome&&!p.atEnd&&p.occasion!=='gift',
     script:p.script,atEnd:p.atEnd,welcome:!!p.welcome,bankId:p.bankId,occasion:p.occasion,windows:!!p.windows,
     status:p.occasion==='cue'?'主播口播':p.occasion==='host'?'主动主持':p.occasion==='gift'?'礼物致谢':p.script?'话术插播':p.occasion==='idle'?'空闲闲聊':p.occasion==='entry'?'进场欢迎':p.welcome?'定时欢迎':'预录短句',
     label:p.occasion==='cue'?(p.windows?'口播台 · 慧慧':'口播台 · 录音'):p.occasion==='host'?'主动主持 · '+(p.windows?'本机语音':this.bankName):p.original&&this.bankName&&!p.windows?this.bankName+' · 本机录音':p.script?'话术 · 本机语音':p.occasion==='idle'?'闲聊 · 本机合成':p.welcome?(p.original?'欢迎语 · 预录原声':'欢迎语 · 本机合成'):'预录短句 · 直接播放',clip:{key:p.key,duration,start:0,speed}};
  r.tell(p.welcome?'WELCOME_ARM':'RECORDED_ARM')
 }
}
