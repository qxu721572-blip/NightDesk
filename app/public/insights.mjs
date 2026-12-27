import {journal,manualMetrics,platformNumbers,makeSummary,nextFocus,issue} from './broadcast-log.mjs';
import {knowledge} from './knowledge.mjs';
import {formatFor} from './skill-plan.mjs';

const $=id=>document.getElementById(id);
const historyKey='nightdesk-run-history-01';
const time=n=>new Date(n).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const duration=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');
const download=(label,data)=>{
 const a=document.createElement('a');a.download=label+'-'+Date.now()+'.json';
 const url=a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
};
export function liveCenter(env,audio){
 const {radio:r,live,sound,studio,bind,action,el,put,notify,relay}=env;
 const center=$('liveCenter'),choice=$('runChoice'),sections={facts:'factPanel',watch:'watchPanel',review:'reportPanel'};
 let mode='',runs=[],failure='',selection='',before='',questionsChanged=false,revision='',lastCheck=0,lastHealth='';
 function tip(text,error=false){put('insightTip',text);$('insightTip').dataset.error=String(error)}
 const book=knowledge(env,tip,download);
 try{
   runs=JSON.parse(localStorage.getItem(historyKey)||'[]');
   if(!Array.isArray(runs)||runs.some(x=>x?.version!==1||!Number.isFinite(x.start)||!Array.isArray(x.minutes)||!Array.isArray(x.alerts)||!x.manualData))throw Error();
   for(const x of runs)if(!x.end){x.end=x.updated;issue(x,x.end,'上次主控中断，记录截至最后一次保存')}
 }catch{runs=[];failure='历史记录读取失败，旧资料未覆盖，本次仅在当前页面记录。';notify(failure)}
 function store(){
   if(failure)return;
   try{localStorage.setItem(historyKey,JSON.stringify(runs))}
   catch{failure='历史保存失败，关闭前请导出本场记录。';notify(failure)}
 }
 function save(run){
   if(!runs.includes(run)){runs.unshift(run);runs.length=Math.min(runs.length,10)}
   store()
 }
 const log=journal({save,library:()=>runs,format:()=>r.format});
 live.attachInsight({entries:book.entries,find:book.find,lookup:book.lookup,observe(rows,result){
   log.observe(rows,result);questionsChanged=true
 }});
 const meter=sound.ctx.createAnalyser();meter.fftSize=4096;
 const samples=new Float32Array(meter.fftSize);
 // Monitor the same program track as the recorder, including the microphone only when already authorized.
 const input=sound.ctx.createMediaStreamSource(sound.mix.output.stream);input.connect(meter);
 let db=null;
 function levels(){
   if((!r.busy&&!sound.mix.input)||studio.audition||sound.ctx.state!=='running'){db=null;return}
   meter.getFloatTimeDomainData(samples);let peak=0;
   for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));
   db=peak?20*Math.log10(peak):-Infinity
 }
 const bins=(id,rows)=>{
   const root=$(id),signature=JSON.stringify(rows);
   if(root.dataset.values===signature)return;
   root.dataset.values=signature;root.replaceChildren();
   for(const [title,value] of rows){
     const item=el('div');item.append(el('span',title),el('strong',String(value)));root.append(item)
   }
 };
 function timeList(id,items=[]){
   const list=$(id),signature=JSON.stringify(items);
   if(list.dataset.values===signature)return;
   list.dataset.values=signature;list.replaceChildren();
   if(!items.length){list.append(el('li','暂无提醒。'));return}
   for(const event of items.slice(id==='watchAlerts'?-4:-60).reverse()){
     const li=el('li');li.append(el('time',duration(event.at)),el('span',(event.category?event.category+' · ':'')+event.message));list.append(li)
   }
 }
 const actualOutput=()=>{
   const {native,encoder,rec,finalizing}=studio.feed;
   return [audio.devices.camera&&'虚拟摄像头',audio.devices.mic&&'虚拟麦克风',native?.presented&&'独立节目窗',encoder?.clock&&'编码器'+encoder.state+' '+encoder.clock,rec&&(finalizing?'录制收尾':'正在本机录制'),sound.mix.routed&&'网页节目轨'].filter(Boolean).join(' · ')||'预览中'
 };
 function watch(){
   const s=live.state,feed=studio.feed,run=log.current;
   put('watchTitle',r.story.title);
   put('watchState',(run?'本场播放 '+duration(run.seconds)+' · ':'当前没有播放记录 · ')+r.snapshot().status+' · '+actualOutput());
   put('signalPill',lastHealth||'本机监看');
   $('signalPill').dataset.alert=String(!!lastHealth);
   showLevels('monitorDb','programPeak');
   put('monitorFrame',s.window?s.size:feed.live?(feed.fps?feed.fps+' 帧/秒':'采样中'):'未输出');
   put('frameHint',s.window?'本机独立窗口尺寸':feed.live?'本机绘制帧率':'仅看主控预览');
   put('monitorChat',s.hold?'待处理':s.cropping?'正在选区':!s.reading?'未接入':s.mode==='review'?'只看留言':live.repliesPaused?'已暂停回复':'识别中');
   put('chatHint',s.reading?s.engine||'已接入窗口':'接入后显示识别状态');
   put('monitorWait',r.reply?'播出中':r.pending?'等停顿':r.waiting?'正在准备':'空闲');
   put('monitorReady',s.hold?'自动回应已暂停':live.manualHold?'互动已暂停':'节目内一次只播一句');
   const num=k=>run?.[k]??'—';
   bins('sessionNumbers',[['新增留言 / 进场提示',num('messages')+' / '+num('arrivals')],['资料命中 / 答疑播完',num('hits')+' / '+num('facts')],['接话播完（含答疑）',num('answers')],['主动主持 / 欢迎',num('hosts')+' / '+num('welcomes')],['待核实 / 礼物记录',num('manual')+' / '+num('gifts')]]);
   const picture=feed.pictureStatus();
   const shot=feed.shots?.state;
   if(shot)put('monitorShot',[shot.name,shot.reason,shot.background.reason,shot.background.next&&'下一景 · '+shot.background.next].filter(Boolean).join('　'));
   bins('localStatus',[['画幅与调色',picture.aspect+' · '+picture.tone],['主持画面',picture.issue||picture.motion],['抠像',picture.cut],['节目人声',r.muted?'节目静音':r.busy?sound.mouth()>.01?'有信号':'停顿或低电平':'未播放'],['本机监听',sound.mix.monitorMuted?'已关':'已开'],['单独送声',audio.connected?'已连接':'未连接'],['屏幕保护',$('airAwake').textContent],['AI 标识',feed.marked?'画面已显示':'纯画面 · 需核对']]);
   timeList('watchAlerts',run?.alerts)
 }
 for(const [key,label] of manualMetrics){
   const box=el('label',label),input=el('input');
   input.id='metric-'+key;input.inputMode='numeric';input.maxLength=9;input.placeholder='未知';
   box.append(input);$('platformValues').append(box)
 }
 const selected=()=>runs.find(x=>String(x.start)===selection);
 function list(preferred){
   choice.replaceChildren(...runs.map(x=>new Option((x===log.current?'本场 · ':'')+time(x.start)+' · '+formatFor(x.format).name,String(x.start))));
   selection=preferred&&runs.some(x=>String(x.start)===preferred)?preferred:choice.value;
   choice.value=selection;choice.disabled=!runs.length;
   review(true)
 }
 function review(reset=false){
   const run=selected(),isCurrent=!!run&&run===log.current;
   $('runDetails').hidden=!run;
   $('exportRun').disabled=!run;$('dropRun').disabled=!run||isCurrent;
   $('endRun').hidden=!isCurrent;$('endRun').disabled=r.busy;
   put('reportScope',failure||(run?(isCurrent?'本场进行中，暂停后可结束记录。':'本机记录至 '+time(run.end)+'。')+' 保留最近 10 场。只统计本机节目，30 秒彩排不计入。':'正常播放节目后会在这里看到场次。30 秒彩排不计入。'));
   if(!run)return;
   if(reset){
     $('metricPlatform').value=run.platform;
     for(const [k] of manualMetrics)$('metric-'+k).value=run.manualData[k]??'';
     $('runChange').value=run.change;revision=''
   }
   bins('runTotals',[['实际播放',duration(run.seconds)],['循环回首',run.wraps+' 次'],['接话 / 其中答疑',run.answers+' / '+run.facts],['欢迎 / 主动主持',run.welcomes+' / '+run.hosts]]);
   $('runVisual').hidden=!run.picture;
   if(run.picture){
     const matches=run.welcomes&&run.timedWelcomes!=null?'　配套动作欢迎 '+run.timedWelcomes+' / '+run.welcomes:'';
     put('runVisual','最近本机画面 · '+run.picture+(run.switches?'　调色或画面类型变化 '+run.switches+' 次':'')+matches)
   }
   $('lookHistory').hidden=!run.looks?.length;
   $('cueHistory').hidden=!run.cues;
   if(run.cues){
     put('cueTotals','自动 '+run.automatic+'　手动 '+run.operated+'　礼物 '+run.giftCuts+'　未执行 '+run.skipped);
     timeList('runCues',run.cues)
   }
   if(run.looks?.length)timeList('lookRows',run.looks);
   const last=runs.find(x=>x.start<run.start&&x.platform===run.platform&&x.manualData.watch!==null);
   const v=run.manualData.watch;
   const diff=last&&v!==null?v-last.manualData.watch:null;
   put('metricDelta',run.platform!=='未填写'&&diff!==null?'与同平台上次手填记录相比，平均观看 '+last.manualData.watch+' 秒 → '+v+' 秒（'+(diff>0?'+':'')+diff+' 秒）。仅供对照，不能据此判断原因。':'数据照平台口径填写。留空代表未知，零代表平台显示为零。');
   const signature=[run.start,run.minutes.length,run.messages,run.facts,run.hits,run.manual,run.hosts,run.automatic,run.operated,run.giftCuts,Math.floor(run.quiet),Math.floor(run.muted)].join('/');
   if(signature!==revision){
     revision=signature;
     $('minuteRows').replaceChildren(...[...run.minutes].reverse().map(m=>{
       const tr=el('tr');
       for(const x of [m.index+1,m.messages,m.hits,m.facts,m.manual,m.hosts,Math.round(m.muted),Math.round(m.quiet),m.automatic===undefined?'—':m.automatic+m.operated+m.giftCuts])tr.append(el('td',String(x)));
       return tr
     }))
   }
   timeList('reportAlerts',run.alerts);put('runFocus',nextFocus(run))
 }
 choice.onchange=()=>{selection=choice.value;tip('');review(true)};
 bind('saveRun',()=>{
   const run=selected();if(!run)return;
   try{
     run.manualData=platformNumbers(Object.fromEntries(manualMetrics.map(([k])=>[k,$('metric-'+k).value])));
     run.platform=$('metricPlatform').value;run.change=$('runChange').value.trim();
     store();review(true);tip(failure||'手填数据已保存在本机。',!!failure)
   }catch(e){tip(e.message,true)}
 });
 bind('endRun',()=>{
   if(r.busy||selected()!==log.current)return;
   log.close();list();tip('已结束本场记录，下次播放另起一场。平台开播状态不受影响。')
 });
 bind('dropRun',()=>{
   const run=selected();
   if(!run||run===log.current||!confirm('删除这次本机复盘记录？音视频和资料库不受影响。'))return;
   runs=runs.filter(x=>x!==run);store();list();tip(failure||'本机记录已删除。',!!failure)
 });
 bind('exportRun',()=>{
   const run=selected();if(!run)return;
   download('NightDesk-复盘',makeSummary(run));tip('已导出本机统计、提醒和已保存的手填项。没有导出弹幕、账号或音视频。')
 });
 function show(view){
   mode=view;tip('');
   if(!center.open)center.showModal();
   for(const [k,id] of Object.entries(sections))$(id).hidden=view!==k;
   for(const b of center.querySelectorAll('[data-center]'))b.setAttribute('aria-pressed',String(view===b.dataset.center));
   if(view==='facts')book.open();else if(view==='watch')watch();else list();
   $(sections[view]).scrollTop=0;tick()
 }
 for(const id of ['airFacts','proCenter','easyCenter'])bind(id,()=>show('facts'));
 bind('airWatch',()=>show('watch'));bind('skillsBook',()=>{$('skillCenter').close();show('facts')});
 bind('studioReview',()=>show('review'));
 bind('centerClose',()=>center.close());bind('centerStop',()=>action('stop'));
 for(const b of center.querySelectorAll('[data-center]'))b.onclick=()=>{if(b.dataset.center!==mode)show(b.dataset.center)};
 function event(e){
   if(studio.audition)return;
   log.event(e.type,r.reply,e.wrapped,e);
   if(e.type==='MUTE'&&log.current)issue(log.current,Date.now(),r.muted?'节目已静音':'已恢复节目声');
   if(center.open&&mode==='review'&&(log.current&&!selection||['PROGRAM_END','HARD_STOP'].includes(e.type)))list()
 }
 function showLevels(textId,meterId){
   put(textId,db===null?'未采样':db<=-60?'低于 −60 dB':db.toFixed(1)+' dB');
   $(meterId).value=db===null?0:Math.max(0,Math.min(60,60+db))
 }
 function tick(){
   const s=live.state;
   levels();
   if($('soundDelivery').open)showLevels('sendDb','sendPeak');
   if(document.body.dataset.mode==='live'&&document.body.matches('[data-studio],[data-control]'))showLevels('studioDb','studioPeak');
   const picture=r.busy?studio.feed.pictureStatus():null;
   if(!studio.audition)log.sample({muted:r.muted,quiet:db!==null&&db<-58,picture});
   const reason=!relay()?'主控断开':s.hold?'求助需处理':r.phase==='error'?'节目中断':r.story.source==='missing'?'缺少录音':
     !r.busy?'':r.muted?'节目静音':sound.ctx.state!=='running'?'音频暂停':
     sound.mix.monitorMuted&&!audio.connected&&!studio.feed.rec?'未接独立送声':picture?.issue?'画面处理异常':log.low>=8?'持续低电平':'';
   if(reason!==lastHealth){
     if(reason&&log.current&&!['缺少录音','持续低电平','节目中断','节目静音','求助需处理','画面处理异常'].includes(reason))issue(log.current,Date.now(),reason);
     lastHealth=reason;$('airWatch').dataset.warn=String(!!reason);
     put('airWatch',reason?'监看 · 注意':'播出监看');$('airWatch').title=reason||'查看本机信号与场次复盘'
   }
   if(!center.open)return;
   const room=$('chatRoom');
   put('centerRoom',(room.selectedOptions[0]?.textContent||'当前房间')+' · '+formatFor(r.format).name);
   $('centerStop').hidden=!r.busy;
   if(mode==='watch')watch();
   else if(mode==='facts'){
     const id=[room.value,r.actor.id,r.story.id,r.format,studio.phrases.length].join('/');
     if(before!==id){before=id;book.changed()}
     if(questionsChanged){book.pending();questionsChanged=false}
   }else if(performance.now()-lastCheck>950){lastCheck=performance.now();review()}
 }
 return {tick,event,get run(){return log.current},get latest(){return log.latest},dispose(){input.disconnect();meter.disconnect();log.close()}}
}
