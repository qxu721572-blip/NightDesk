import {formats,formatFor,intervals,awayMinutes,readPreferences,parseSkill,selectLines,nextCue} from './skill-plan.mjs';
const $=id=>document.getElementById(id);
const mirrors={skillChat:'chatEnabled',skillEntry:'entryEnabled',skillWelcome:'welcomeEnabled',skillIdle:'idleEnabled'};
const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};

export function skillDesk({radio:r,studio,live,director,ready,relay,bind,put,notify},audio){
 const dialog=$('skillCenter'),room=$('chatRoom');
 const menu=$('skillFormat'),interval=$('skillInterval'),minutes=$('skillMinutes');
 const enabled=$('skillEnabled'),custom=$('skillCustom');
 const every=$('skillEvery'),welcomeEvery=$('welcomeEvery');
 every.replaceChildren(...Array.from(welcomeEvery.options,o=>new Option(o.textContent,o.value)));
 every.onchange=()=>{welcomeEvery.value=every.value;welcomeEvery.dispatchEvent(new Event('change'));update()};
 menu.replaceChildren(...formats.map(f=>new Option(f.name,f.id)));
 interval.replaceChildren(...intervals.map(n=>new Option(n%60?n+' 秒':n/60+' 分钟',String(n))));
 minutes.replaceChildren(...awayMinutes.map(n=>new Option(n+' 分钟',String(n))));
 let pref,key='',extra=null,lines=[],all=[],signature='',previous='',index=0,elapsed=0,started=false,last=null;
 let away=null,fault='',queued=false,spoken=0,summary='',titleLine='',titleDone=false;
 const scope=()=>room.value||'default';
 function reset(){
  live.cancelHost();index=0;elapsed=0;last=null;started=false;fault='';titleDone=false;signature=''
 }
 function restore(){
  key='nightdesk-skills-01/'+scope();
  let stored;
  try{stored=JSON.parse(localStorage.getItem(key));pref=readPreferences(stored)}
  catch{pref=readPreferences({enabled:false});notify('本房间的主持设置读取失败，主动主持已暂停。')}
  extra=pref.markdown?parseSkill(pref.markdown):null;
  r.format=pref.format;
  enabled.checked=pref.enabled;menu.value=pref.format;interval.value=pref.interval;minutes.value=pref.minutes;
  custom.checked=pref.custom;put('skillSaved',stored?'本房间设置已保存':'本房间 · 初始设置');
  reset()
 }
 function save(restart=true){
  pref=readPreferences({format:menu.value,enabled:enabled.checked,interval:+interval.value,minutes:+minutes.value,
    markdown:pref.markdown,custom:custom.checked});
  if(r.format!==pref.format)live.formatChanged();
  r.format=pref.format;
  try{localStorage.setItem(key,JSON.stringify(pref));put('skillSaved','本房间设置已保存')}
  catch{put('skillSaved','保存失败，仅本次有效')}
  if(restart)reset();
  update()
 }
 function prepare(){
  const f=formatFor(r.format),bank=director.bankName;
  const greetings=pref.custom?[]:live.welcomeLines;
  const k=JSON.stringify([f.id,bank,director.windowsAllowed,pref.custom,r.actor.id,r.story.id,greetings]);
  if(signature===k)return;
  signature=k;
  all=pref.custom?extra.lines:f.lines;
  const available=selectLines(all,s=>director.hasRecording(s),director.windowsAllowed,bank);
  // Keep the host asking questions when the same recording also appears in the timed rotation.
  const topics=available.filter(s=>!greetings.includes(s));
  lines=topics.length?topics:available;
  const hook=bank&&f.id==='story'&&!pref.custom&&director.bank.cues?.[r.story.title];
  titleLine=hook&&director.hasRecording(hook)?hook:'';
  put('skillGuide',f.note+' '+f.guide);
  put('skillFileStatus',extra?extra.name+' · '+extra.lines.length+' 句 · '+(pref.custom?'已启用':'未启用')+'\n'+extra.lines.join('\n'):'没有导入短句。');
  put('cueCount',(pref.custom?extra.name:f.name)+' · 可用 '+(lines.length+Number(!!titleLine))+' 句 · '+(bank?bank+'录音':director.windowsAllowed?'Windows 慧慧':'语音已关'));
  $('skillLines').replaceChildren(...[titleLine,...all].filter(Boolean).map(line=>{
    const row=document.createElement('li');
    row.textContent=(line===titleLine?'本篇引子 · ':lines.includes(line)?'':available.includes(line)?'已用于定时欢迎 · ':'无匹配录音 · ')+line;return row
  }));
  custom.disabled=$('skillDelete').disabled=!extra
 }
 function inShow(s){
  return !studio.audition&&(document.body.dataset.mode==='live'||s.window||s.reading||studio.feed.bridgeActive||away)
 }
 function startAway(){
  if(away)return finishAway('已交回控制',false);
  if(!r.busy||r.muted||live.pendingHuman||live.manualHold||studio.audition||!relay())return notify('请先播放节目、恢复互动并处理提醒。');
  const s=live.state;
  if(s.mode==='review')return notify('当前只看留言。托管不会擅自打开自动回应。');
  if(!pref.enabled&&!s.reading)return notify('请先开启主动主持，或接入弹幕回应。');
  if(!s.reading&&!lines.length&&!titleLine)return notify('当前没有可用的主持录音。请先选择有声音的栏目。');
  away={end:r.now()+pref.minutes*60000,connected:s.connected,window:s.window,stats:s.stats,count:spoken,
    answers:s.stats.answers,comments:s.stats.comments,greetings:s.stats.greetings};
  summary='已开启临时托管，沿用当前额度和设备。';notify(summary);update()
 }
 function finishAway(reason,hold){
  if(!away)return;
  const a=away;away=null;
  summary=reason+' · 留言 '+(a.stats.comments-a.comments)+' · 接话 '+(a.stats.answers-a.answers)+' · 欢迎 '+(a.stats.greetings-a.greetings)+' · 主持 '+(spoken-a.count)+' 次';
  if(hold)live.holdAutomation(true);
  notify(summary);put('awaySummary',summary)
 }
 function checkAway(s,now){
  if(!away)return;
  if(now>=away.end)return finishAway('托管到时，自动互动已暂停',true);
  if(s.hold||live.manualHold||r.muted||!relay()||away.connected&&!s.connected||away.window&&!s.window)
    finishAway('现场状态变化，托管已结束',true)
 }
 function block(s){
  if(!pref.enabled)return '主动主持已关';
  if(studio.audition)return '彩排期间暂停';
  if(s.hold)return '求助待处理';
  if(live.manualHold)return '自动互动暂停';
  if(s.mode==='review')return '仅看留言';
  if(s.cropping)return '正在选弹幕区域';
  if(!inShow(s))return '进入直播模式后开始';
  if(!r.busy)return '等待播放节目';
  if(r.muted)return '节目已静音';
  if(r.handover||r.swap)return '等待切换完成';
  if(!ready()||!relay())return '等待主控就绪';
  if(fault)return fault;
  if(!lines.length&&!titleLine)return '暂无匹配声音';
  if(r.phase==='reply')return '正在播出互动';
  if(r.canSkip||queued)return r.pending?.occasion==='host'?'已排到下一停顿':'有互动优先';
  if(director.block())return director.block();
  if(s.reading&&live.repliesPaused)return '已暂停回应';
  if(s.reading&&r.now()-s.stats.chat<90000)return '聊天优先，等安静后再说';
  if(!r.story.clips.slice(r.part).some(c=>c.canReply))return '本篇没有可用停顿';
  if(!live.canHost)return '等待合适的停顿';
  return ''
 }
 async function schedule(line){
  queued=true;
  try{await live.hostLine(line)}
  catch(e){fault='本机口播失败，重新启用可重试';notify(fault+'。'+e.message)}
  finally{queued=false}
 }
 function update(){
  if(key!=='nightdesk-skills-01/'+scope()){finishAway('已切换房间',true);restore()}
  prepare();
  const now=r.now(),s=live.state;
  checkAway(s,now);
  const reason=block(s);
  if(!reason&&last!==null)elapsed+=Math.max(0,now-last);
  last=reason?null:now;
  const timing=r.snapshot();
  const first=!titleDone&&titleLine&&titleLine!==previous&&timing.elapsed+timing.next<=45;
  const next=first?titleLine:nextCue({lines,previous,index});
  const wait=(started?pref.interval:8)*1000-elapsed;
  const reserved=live.welcomeSoon;
  const near=timing.next<=15;
  if(!reason&&!reserved&&next&&wait<=0&&near){
    // A pending host line is canceled by any newer viewer comment, before audio starts.
    elapsed=0;last=null;void schedule(next)
  }
  const label=reason||(!next?'暂无匹配声音':reserved?'定时欢迎优先':
    wait>0?'约 '+clock(wait)+' 后排入':near?'等下个停顿':'距停顿 '+clock(timing.next*1000));
  const toGo=away?clock(away.end-now):'';
  const f=formatFor(pref.format);
  put('airHostState',f.name+' · '+label);
  put('airAutoStat',away?'托管中 · '+toGo:'主动主持 '+spoken+' 次');
  put('airAway',away?'我回来了 '+toGo:'AI 托管 '+pref.minutes+' 分钟');
  $('airAway').setAttribute('aria-pressed',String(!!away));
  $('hostInfo').hidden=!!s.hold;
  if(!s.hold&&!reserved&&!r.canSkip&&!r.reply&&inShow(s)&&pref.enabled&&next&&!reason){
    put('lineKind','中控准备 · '+(next===titleLine?'本篇引子':'主动主持'));
    put('lineText',next);
    put('lineDetail',r.busy?'有新留言先接话，等节目自然停顿再说。':'开始播放后自动计时。')
  }
  if(!dialog.open)return;
  const selected=room.selectedOptions[0];
  put('skillRoom',(selected?.textContent||'当前房间')+' · 同一节目输出共用一条人声');
  put('skillClock',label);
  put('skillPreview',pref.enabled&&next?'候选口播　'+next:'首句在播放约 8 秒后排入，等自然停顿播出。');
  put('skillAway',away?'我回来了 '+toGo:'开始托管');
  minutes.disabled=!!away;put('awaySummary',summary);
  for(const [id,source] of Object.entries(mirrors)){
    $(id).setAttribute('aria-checked',String($(source).checked));$(id).disabled=$(source).disabled
  }
  $('skillWelcomeRow').hidden=!$('welcomeEnabled').checked;
  if(every.value!==welcomeEvery.value)every.value=welcomeEvery.value;
  every.disabled=welcomeEvery.disabled;
  put('skillWelcomeState',$('welcomeStatus').textContent)
 }
 function event(e){
  if(studio.audition)return;
  if(e.type==='REPLY_START'){
    if(r.reply?.occasion==='host'){
      previous=r.reply.line;spoken++;
      if(previous===titleLine)titleDone=true;
      else index=(lines.indexOf(previous)+1)%Math.max(1,lines.length)
    }
    // A short welcome interval must not starve the host. Keep the time earned,
    // but always leave at least 15 seconds of program after a scheduled greeting.
    if(r.reply?.welcome&&!r.reply.occasion){
      previous=r.reply.line;
      elapsed=Math.min(elapsed,(pref.interval-15)*1000)
    }else elapsed=0;
    started=true;last=null
  }
  if(e.type==='NEXT_STORY'){titleDone=false;signature=''}
  if(['PROGRAM_END','HARD_STOP','AUDIO_ERROR','HUMAN_TAKEOVER','CUE','ACTOR_SWITCH'].includes(e.type)){
    finishAway('托管已结束',false);reset()
  }
  if(e.type==='PAUSE'||e.type==='MUTE'&&r.muted){
    finishAway('托管已结束',false);last=null
  }
 }
 const open=()=>{dialog.showModal();update()};
 for(const id of ['skillDesk','airSkills','easySkills'])bind(id,open);
 for(const [id,source] of Object.entries(mirrors))bind(id,()=>{$(source).click();update()});
 bind('skillsClose',()=>dialog.close());bind('skillRules',()=>{dialog.close();live.openRules()});
 for(const [id,target] of [['skillGifts','giftSetup'],['skillScript','cueDesk'],['skillTrack','airMusic']])
  bind(id,()=>{dialog.close();$(target).click()});
 bind('skillSound',()=>{dialog.close();return audio.open()});
 bind('airAway',startAway);bind('skillAway',startAway);
 for(const field of [enabled,menu,interval,minutes,custom])field.onchange=()=>save(field!==minutes);
 bind('skillImport',()=>$('skillFile').click());
 $('skillFile').onchange=async()=>{
  const file=$('skillFile').files[0],original=key;$('skillFile').value='';
  if(!file)return;
  try{
    if(file.size>16384)throw Error('文件过大，请选择 16 KB 以内的纯文本。');
    const content=await file.text(),parsed=parseSkill(content);
    if(key!==original)throw Error('已切换房间，请重新选择文件。');
    extra=parsed;pref.markdown=content;custom.checked=false;save()
  }catch(e){put('skillFileStatus','导入失败，保留原设置。'+e.message)}
 };
 bind('skillDelete',()=>{extra=null;pref.markdown='';custom.checked=false;save()});
 restore();prepare();
 return {update,event,dispose:()=>live.cancelHost()}
}
