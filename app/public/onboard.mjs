// Editor fields are transient. Only the local service persists sealed credentials.
import {SAMPLE} from './packs.mjs';
import {canned} from './providers.mjs';
const $=id=>document.getElementById(id);
const put=(id,s)=>{const el=$(id);if(el.textContent!==s)el.textContent=s};
import {editor} from './wizard.mjs';
import {titleOf,ALI_VOICES} from './routes.mjs';
const online=s=>!!s&&(s.text.online||s.voice.online);
export function onboard({radio:r,director:d,sound,studio,bind,relay,notify,change,go,playable,ready,sync}){
 const panel=$('wizard'),trial=studio.trial;
 let session=null,quick=false,rev=0,live=true,keep='',first=false,entry='quickSetup';
 let probe=null,presetRevision;
 const tester=k=>$(k==='text'?'testTextAPI':'testVoiceAPI');
 const edit=editor({d,bind,refresh:update,apply,listVoices,abandon(){
    if(!session&&live)d.ask('abandon',{}).catch(()=>notify('未确认取消音色选择。关闭服务能释放临时选择。要删除保存的密钥，请点「停用并清除已存设置」。'))
 }});
 function state(k){
   const p=d.status?.[k];
   if(!relay())return '本机服务断开';
   if(!p)return '等待主控';
   if((k==='text'?r.providers.failText:r.providers.failVoice))return '模拟故障，请在混音与试音中解除';
   if(p.reason)return p.reason==='本轮限次已用完'?(p.verified==='ok'?(d.status.test?'假上游已响应':'上次请求成功')+' · ':p.verified==='failed'?'上次请求失败 · ':'')+(p.attempted>=20?'本轮 20 次已用完，请改用本机':'次数已满，可改上限'):p.reason;
   if(p.online){
     if(p.verified==='ok')return d.status.test?'假上游已响应':'上次请求成功';
     if(p.verified==='failed')return '上次请求失败，请查看下方提示';
     return '已设置，未实际连通'
   }
   if(k==='voice'&&d.bankName)return d.bankName+' · 固定短句用本机录音';
   if(k==='voice'&&!d.windowsAllowed&&!p.online)return '慧慧已关闭 · 本机仅播录音';
   if(p.mode==='windows')return p.verified==='ok'?'已在本机合成':p.verified==='unavailable'?'不可用，改用预录短句':'本机未实测';
   if(k==='voice'){
     const fixture=r.actor.id==='lili'?d.voiceChoice:r.actor.voice;
     return sound.length(canned[fixture]?.key)>0?'手动选评仅匹配已有试音':'手动选评仅提词，自动回应用慧慧'
   }
   return '已就绪'
 }
 function update(){
   const s=d.status,charge=online(s),count=s?s.text.attempted+s.voice.attempted:0;
   const valid=relay()&&!!s,active=r.busy,halt=r.phase==='stopped',has=playable(r.story),onSample=r.story===SAMPLE;
   const need=!has&&!active&&!halt;
   const blocked=!!probe||!!session||trial.active||quick;
   const locked=['manual','stopped'].includes(r.phase);
   $('phase').dataset.playing=String(active);
   const title=need?(trial.active?'正在本机准备':trial.problem?'示例暂不可用':'先选一个故事'):r.snapshot().status;
   put('phase',title+(r.muted?' · 已静音':''));
   $('firstLine').hidden=!need||!onSample;
   const preview=d.bankName&&d.example&&!d.windowsAllowed;
   put('firstLine',preview?'可先试听'+d.bankName+'的接话，再导入故事录音。':trial.problem?'可导入你的原声，不需要在线账号。':'点「准备免费示例」在本机生成故事，或导入原声视频、录音。');
   $('timeline').hidden=need;$('play').hidden=need;
   $('quickLocal').hidden=!need||!onSample||locked;
   $('quickLocal').disabled=(!d.windowsAllowed&&!preview)||blocked||!valid||!ready()||r.canSkip||!!preview&&(d.previewing||r.muted);
   put('quickLocal',preview?'试听'+d.bankName:!d.windowsAllowed?'慧慧已关，导入录音':quick||trial.active?'正在准备…':trial.problem?'重试免费示例':'准备免费示例');
   put('play',active?'暂停':halt?'解除急停':r.phase==='ended'?'重新排练':r.phase==='manual'?'关麦并继续':r.phase==='idle'||r.part===0&&!r.offset?'开始排练':'继续排练');
   $('pickStory').hidden=active||locked||r.canSkip;
   $('pickStory').disabled=blocked;
   put('pickStory',need?'选自己的故事':'换故事');
   $('take').hidden=need||locked||!has;
   $('skip').hidden=!r.canSkip;
   $('demoBox').hidden=!trial.active&&(!trial.problem||has);
   if(need)put('callout',!r.queue.length?'节目单为空。拖入录音，或在素材库选用故事。':r.story.source==='missing'?'录音待补。导入原录音和对应编排，或在「备份与恢复」中打开完整备份。':r.problem||(!relay()?'本机服务已断开，请检查启动窗口。':trial.problem||!onSample?'':''));
   else if(r.phase==='idle'&&!r.canSkip&&!r.problem)put('callout',onSample?'示例已就绪。点「开始排练」就能听到故事。':r.story.source==='film'?(r.actor.id==='nd-backdrop'?'纯景电台 · 只播放视频的声音。':'原片已就绪，插话时切到角色。'):'录音已就绪，直接播放原声。');
   else if(r.phase==='paused'&&!r.canSkip&&!r.problem)put('callout','已暂停，保留当前位置。');
   else if(r.phase==='manual')put('callout',sound.mix.input?'你的麦克风正在送出。继续排练会先关麦。':'真人接管中。麦克风尚未开启。');
   else if(halt)put('callout','声音已停。点「解除急停」后仍需手动继续。');
   else if(active&&r.phase==='story'&&!r.canSkip&&!r.problem&&!d.last)put('callout','正在本机排练。暂停可保留进度，Esc 立即停止。');
   if(!s){for(const k of ['text','voice'])put(k+'Brief',state(k))}
   else for(const k of ['text','voice']){
     const p=s[k],cloud=p.online,cost=cloud?' · '+p.attempted+'/'+p.budget+' 次':p.mode==='off'?'':' · 免费';
     const label=p.mode==='off'?'已关闭':cloud?p.provider+(p.host?' · '+p.host:'')+(p.voiceName?' · '+(p.mode==='bailian'?ALI_VOICES[p.voiceName]:p.voiceName):''):
        p.mode==='windows'?'Windows 慧慧':k==='text'?'本机规则':'本机样例';
     put(k+'Headline',(k==='text'?'文字中控':'回复语音')+' · '+(k==='voice'&&!cloud&&d.bankName?d.bankName+'录音':label));
     put(k+'Brief',state(k)+cost+(cloud?(s.memory?.active[k]?' · 本机已记住':' · 仅本次'):''));
     $(k+'Headline').title=cloud?p.model+(p.mode==='bailian'?p.dedicated?' · 北京专属地址':' · 北京默认地址':''):'';
     $(k+'Brief').classList.toggle('warn',p.verified==='failed'||p.mode==='windows'&&p.verified==='unavailable')
   }
   put('costBadge',!valid?'互动费用未知':charge?(s.test?'测试替身 · 模拟计费':'互动 · 可能计费'):count?'互动本机 · 此前 '+count+' 次':'互动免费 · 外部 0 次');
   $('costBadge').classList.toggle('warn',charge||!valid||!!count);
   const mem=s?.memory,stored=mem?.active?.text&&mem?.active?.voice;
   const label=!valid?'等待连接':mem?.error?'恢复失败':stored?
     (mem.restoredFrom==='本机'?'已自动恢复':mem.restoredFrom?'已从 '+mem.restoredFrom+' 恢复并保存':'已在本机保存'):
     charge?mem?.saved?'含仅本次设置':'仅本次使用':mem?.any?'已保留密钥':'本机免费';
   put('saveState',label);
   if(valid&&presetRevision!==s.revision){
     presetRevision=s.revision;$('servicePresets').open=!stored;
     const key=s.voice.mode==='breeze'?'quickBreeze':s.voice.mode!=='bailian'?'':s.text.mode==='deepseek'?'quickPair':s.text.mode==='bailian'?'quickBailian':'quickAliVoice';
     for(const btn of document.querySelectorAll('.shortcuts button'))btn.dataset.selected=String(btn.id===key)
   }
   const tip=mem?.error||(stored?'下次打开会自动恢复。不会自动联网或扣费。':charge?'仅本次的修改不会覆盖已存配置。':mem?.any?'已停用在线服务，本机仍有加密保存的密钥。':count?'此前发出的请求仍可能计费。':'首次配置后会在本机加密保存。');
   put('cloudNote',valid?tip:'本机服务暂不可用，不要提交在线请求。');
   $('quickPair').disabled=$('quickBailian').disabled=$('quickAliVoice').disabled=$('quickBreeze').disabled=$('setupTextAPI').disabled=$('setupVoiceAPI').disabled=$('quickSetup').disabled=$('moreSetup').disabled=blocked||!valid||!ready()||locked;
   $('offlineNow').hidden=!charge&&!session&&!mem?.saved&&!mem?.error&&!(!valid&&s);
   $('offlineNow').disabled=$('noCloud').disabled=!relay();
   for(const k of ['text','voice']){
     const btn=tester(k);
     btn.hidden=!s?.[k]?.online;
     const simulating=k==='text'?r.providers.failText:r.providers.failVoice;
     btn.disabled=blocked||!valid||!ready()||locked||r.canSkip||!s?.[k]?.enabled||!!simulating||['ended','error'].includes(r.phase);
     btn.title=!btn.disabled?'':simulating?'请先在混音与试音解除故障模拟。':r.canSkip?'请先播完或跳过当前互动。':
       ['ended','error'].includes(r.phase)?'请先选一篇可播放的故事。':s?.[k]?.reason||'等本次操作结束或解除接管与急停后再试。'
   }
   $('stopSample').hidden=!probe;
   $('monitorSample').hidden=!sound.buffers.has('paid-check');
   $('monitorSample').disabled=blocked||active||locked||!valid||r.muted;
   if(!panel.hidden){
     edit.update(blocked||!valid||r.canSkip||locked);
     if(r.canSkip&&!session)put('setupMessage','请先处理或跳过正在准备的互动，再更改设置。');
     else if(!session&&$('setupMessage').textContent.startsWith('请先处理或跳过正在准备'))put('setupMessage','')
   }
   if(!first&&valid&&need){first=true;change()}
 }
 function clearSample(){
   if(sound.buffers.has('paid-check')){
     if(sound.monitor?.buffer===sound.buffers.get('paid-check'))sound.cancelPreview();
     sound.buffers.delete('paid-check')
   }
 }
 function stopSample(){
   d.endConsent?.(false);
   if(!probe)return;
   const done=probe;probe=null;done.abort.abort();d.configuring=false;
   d.ask('cancel',{id:done.id}).catch(()=>{}).finally(()=>{if(live)d.refresh()});
   put('safeStatus','测试已取消。已发送的请求仍可能计费。');change()
 }
 async function runSample(kind){
   const guarded=()=>tester(kind).disabled||probe||r.canSkip||!d.status?.[kind]?.online||(kind==='text'?r.providers.failText:r.providers.failVoice);
   if(guarded())return;
   if(kind==='voice'&&!r.busy&&!r.muted)await sound.unlock();
   if(!(await d.payment(kind,true))){put('safeStatus','已取消测试，没有发出新请求。');return}
   if(!live||guarded()||session)return;
   const work=probe={id:crypto.randomUUID(),abort:new AbortController()};
   d.configuring=true;
   if(kind==='voice')clearSample();
   put('safeStatus','正在测试'+titleOf(kind)+'。本次不会进入节目。');change();update();
   try{
     await sync();
     if(!live||probe!==work)return;
     const res=await d.ask('test',{id:work.id,kind,confirmed:true},work.abort.signal,kind);
     if(!live||probe!==work)return;
     const prefix=d.status?.test?'隔离测试 · 假上游响应。':'本次测试成功。';
     if(kind==='text')put('safeStatus',prefix+'测试回复：「'+res.line+'」仅显示在这里。');
     else{
      const bytes=Uint8Array.from(atob(res.audio),c=>c.charCodeAt(0));
      const decoded=await sound.decode(bytes.buffer);
      if(!live||probe!==work)return;
      if(!res.seconds||decoded.duration>10.01||Math.abs(res.seconds-decoded.duration)>.02)throw Error('测试音格式不符，未播放。');
      sound.buffers.set('paid-check',decoded);
      const monitor=!r.busy&&!r.muted&&sound.ctx.state==='running'&&!['manual','stopped'].includes(r.phase);
       if(monitor)sound.preview('paid-check');
       put('safeStatus',prefix+'测试音 '+res.seconds.toFixed(1)+' 秒。'+(monitor?'已在本机播放，未送入节目。':'请暂停并解除静音后，在本机试听。'))
     }
     if(live&&probe===work)r.tell('SERVICE_OK')
   }catch(e){
     if(live&&probe===work)r.tell('SERVICE_FAILED');
     if(live&&probe===work)put('safeStatus',e.name==='TypeError'||e.name==='TimeoutError'?'没连上本机服务。请检查启动窗口和网络。':e.message||'测试未通过，请核对服务商。')
   }finally{
     if(live&&probe===work){
       await d.refresh();
       if(live&&probe===work){probe=null;d.configuring=false;change();update()}
     }
   }
 }
 bind('testTextAPI',()=>runSample('text'));bind('testVoiceAPI',()=>runSample('voice'));
 bind('monitorSample',async()=>{
   if($('monitorSample').disabled)return;
   await sound.unlock();if(!live||r.busy||r.muted||['manual','stopped'].includes(r.phase)||!sound.buffers.has('paid-check'))return;
   sound.preview('paid-check')
 });
 bind('stopSample',stopSample);
 function hide(){
   if(panel.hidden)return;
   panel.hidden=true;edit.wipe();$('serviceCard').hidden=false;
   if(session){rev++;session.abort();session=null;d.configuring=false;d.ask('abandon',{}).catch(()=>{}).finally(()=>{if(live)d.refresh()})}
   update()
 }
 async function show(single='',preset){
   if(r.canSkip){notify('请先处理或跳过待播互动。');return}
   if(!d.status||session||trial.active)return;
   entry=document.activeElement?.id||'quickSetup';
   let options={};
   if(d.status.memory?.any){
     const current=++rev,revision=d.status.revision;
     put('safeStatus','正在读取本机配置…');
     session=new AbortController();d.configuring=true;update();
     try{
       options=await d.ask('options',{revision},session.signal);
       if(!live||current!==rev||d.status?.revision!==revision||['manual','stopped'].includes(r.phase)||r.canSkip)return
     }catch(e){if(current===rev&&live)put('safeStatus',e.message);return}
     finally{if(current===rev){session=null;d.configuring=false;update()}}
   }
   keep=single==='text'?'voice':single==='voice'?'text':'';
   $('routeVoice').hidden=keep==='voice';$('routeText').hidden=keep==='text';
   put('setupTitle',single==='text'?'谁来写回复？':single==='voice'?'谁来读回复？':'设置互动回复');
   put('safeStatus','');panel.hidden=false;$('serviceCard').hidden=true;
   edit.show(keep,preset,options)
 }
 async function listVoices(data,fields){
   if(session||r.canSkip||!relay()||!ready())return;
   const current=++rev;session=new AbortController();d.configuring=true;
   put('setupMessage','正在读取 Breeze 音色…');
   update();change();
   try{
     await sync();if(current!==rev||!live||!session)return;
     const result=await d.ask('voices',data,session.signal,'voices',fields);
     if(!live||current!==rev)return;
     put('setupMessage','');return result
   }catch(e){
     if(current===rev&&live)put('setupMessage',e.name==='TimeoutError'?'等待超时，请重新读取。':e.message||'读取失败，请确认音色权限。')
   }finally{if(current===rev){session=null;d.configuring=false;change();update()}}
 }
 async function apply(cfg,listen='',fields){
   if(session||r.canSkip||!relay()||!ready())throw Error('请先结束本次互动或检查本机服务。');
   const current=++rev;session=new AbortController();d.configuring=true;d.seq++;
   put('setupMessage',cfg.remember?'正在本机加密保存…':'正在应用设置…');
   update();change();
   try{
     await sync();if(current!==rev||!live||!session)return;
    const s=await d.ask('configure',cfg,session.signal,'',fields);
     if(!live||current!==rev)return;
     d.seq++;d.status=s;d.fault='';session=null;d.configuring=false;
     if(cfg.keepRoute!=='voice')clearSample();hide();r.tell('MODEL_SWITCH');
     put('safeStatus',quick?'示例已在本机准备好，没有联网费用。':cfg.allowPaid?(cfg.remember?'已设置，已在本机加密保存。':'已设置，仅在本次使用。')+'尚未测试，点「试写一句」或「试听一句」检查连接。':online(s)?'此路已停用在线，另一路保留原设置。':'本次只用本机，不会产生新的在线费用。');
     if(!quick){const target=$(entry);(target?.getClientRects().length?target:$('quickSetup')).focus()}
     if(listen){
       update();
       if(tester(listen).disabled)put('safeStatus','已保存。'+tester(listen).title);
       else await runSample(listen)
     }
     return true
   }catch(e){
     if(current!==rev||!live)return;
     const info=e.name==='TimeoutError'?'等待超时，请检查当前配置。':e.name==='TypeError'?'主控与本机服务断开。请检查启动窗口，再重试设置。':e.message||'设置没有完成。';
     put('setupMessage',info);if(!panel.hidden)$('setupMessage').focus();else notify(info);
     await d.refresh()
   }finally{if(current===rev){session=null;d.configuring=false;change()}}
 }
 async function leaveOnline(){
   stopSample();clearSample();hide();trial.cancel();rev++;d.seq++;d.cancel('已停用在线，撤销当前拟答');
   if(r.pending&&!r.pending.recorded)r.skip();
   try{
    const result=await d.ask('forget',{});
    d.seq++;d.status=result;d.fault='';r.tell('MODEL_SWITCH');
    put('safeStatus','本次密钥已释放，已清除本机保存的回复与配音设置。旧版文件和原声故事不受影响。');notify('已切回本机。已发送的请求仍可能计费。')
   }catch(e){await d.refresh();change();put('safeStatus','未能确认清除。'+(e.message||'请检查启动窗口。'))}
 }
 bind('quickLocal',async()=>{
   if($('quickLocal').disabled||quick||session)return;
   if(d.bankName&&!d.windowsAllowed)return d.previewRecording();
   const autoRoute=d.status?.revision===1&&d.status.text.mode==='local'&&d.status.voice.mode==='local';
   quick=true;update();
   try{
     const ok=await trial.prepare(true);
     if(!ok){await d.refresh();return}
     if(autoRoute&&!r.canSkip&&!['manual','stopped'].includes(r.phase))await apply({text:'local',voice:'windows',systemVoice:'Serena',allowPaid:false});
     else await d.refresh();
     if(live){update();$('play').focus({preventScroll:true})}
   }finally{quick=false;change()}
 });
 bind('quickPair',()=>show('',{text:'deepseek',voice:'bailian'}));
  bind('quickBailian',()=>show('',{text:'bailian',voice:'bailian'}));
 bind('quickAliVoice',()=>show('voice',{voice:'bailian'}));
 bind('quickBreeze',()=>show('voice',{voice:'breeze'}));
 bind('quickSetup',()=>show());bind('moreSetup',()=>show());
 bind('setupTextAPI',()=>show('text'));bind('setupVoiceAPI',()=>show('voice'));
 bind('setupClose',()=>{hide();($(entry)||$('quickSetup')).focus()});
 bind('offlineNow',leaveOnline);bind('noCloud',leaveOnline);
 const observe=new IntersectionObserver(()=>update(),{rootMargin:'-72px 0px 0px 0px'});observe.observe($('play'));
 function event(e){
   if(['HARD_STOP','HUMAN_TAKEOVER','AUDIO_ERROR','PROGRAM_END'].includes(e.type)){stopSample();clearSample();hide()}
   else if(e.type==='PROVIDER_STATE')stopSample()
 }
 function dispose(){live=false;rev++;d.endConsent?.(false);probe?.abort.abort();session?.abort();observe.disconnect();edit.wipe();clearSample()}
 return {update,hide,state,event,dispose}
}
