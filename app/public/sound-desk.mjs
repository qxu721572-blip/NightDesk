// 监听只控制本页扬声器，不改 Windows 总音量或节目轨。
const $=id=>document.getElementById(id);
const savedSink='nightdesk-output-device';
import {virtualDevices} from './virtual-devices.mjs';
export function soundDesk(env){
 const {radio:r,sound,studio,bind,notify,put}=env;
 const virtual=virtualDevices(env,update);
 const mix=sound.mix,feed=studio.feed,devices=navigator.mediaDevices;
 const dialog=$('soundDelivery'),picker=$('broadcastDevice'),select=$('broadcastChoose');
 const canPick=!!devices?.selectAudioOutput;
 const deliveryTitle=$('deliveryTitle').textContent;
 let launchState=null;
 if(document.body.hasAttribute('data-console-edition')){
  $('virtualStrip').insertAdjacentHTML('beforebegin',`<section id="ndLaunchInfo" hidden>
   <canvas id="ndLaunchImage" aria-label="待发送的节目画面"></canvas>
   <div><small>本次节目</small><h3 id="ndLaunchName"></h3><p id="ndLaunchPicture"></p><p id="ndLaunchSound"></p></div>
  </section>`);
  $('virtualStrip').insertAdjacentHTML('afterend',`<footer id="ndLaunchFoot" hidden>
   <p id="ndLaunchIssue" role="status"></p>
   <p>只发送到本机设备。请在直播软件核对画面、电平和 AI 声明，再公开开播。</p>
   <div><button id="ndLaunchMore">更多输出设置</button><button id="ndLaunchSend" disabled>播放并发送</button></div>
  </footer>`);
  bind('ndLaunchSend',sendProgram);
  bind('ndLaunchMore',()=>{leaveLaunch();return refresh()})
 }
 let route=null,revision=0,starting=false,closeMonitor=false;
 const connected=()=>!!(virtual.audio||route||feed.encoder?.flowing||mix.routed);
 function outputs(off){
  const enc=feed.encoder,win=feed.native,clock=$('encoderLeft');
  clock.hidden=!enc?.clock;
  put('encoderLeft',enc?.clock?(enc.linked?'剩余 ':'接入 ')+enc.clock:'');
  $('airDelivery').dataset.warn=String(!!(enc?.linked&&enc.remaining<=300)||off&&!connected());
  if(!dialog.open)return;
  if(launchState){paintLaunch();return}
  const size=feed.canvas.width+'×'+feed.canvas.height;
  const voice=r.muted?'已静音':mix.input?'真人麦克风接入':!r.busy?'未播放':sound.mouth()>.01?'有信号':'停顿或低电平';
  put('sendProgram',r.muted?'节目静音':'节目混音');
  put('sendVoice',voice);
  put('sendListen',mix.routed?'备用网页出声':off?'已关闭':'已开启');
  put('sendWindow',win?.presented?win.width+'×'+win.height+' · 仅画面':win?'正在打开':'未打开');
  put('sendMaterial',feed.materialSize());
  put('sendRecord',feed.rec?(feed.finalizing?'正在保存':'录制中')+' · '+size:'未录制');
  put('sendEncoder',enc?.clock?enc.state+' · '+(enc.linked?size+' · 剩余 ':'接入剩余 ')+enc.clock:enc?.note||'未连接');
  put('sendAdvice',r.muted?'节目已静音。恢复监听不会解除节目静音。':
    off&&!connected()?(feed.rec?'仅本机录制，未接独立送声。':'本机监听已关，未接独立送声。')+'请连接设备或恢复监听。':
    connected()?'在接收端看音源电平。保留一路节目声，避免重复采集桌面声。':
    (win?'独立节目窗只传画面。':'')+'若直播工具只采集桌面声，请先接通独立音轨再关监听。');
  $('broadcastRestore').hidden=!off
 }
 function setNote(s){put('deviceNote',s)}
 function update(){
  const off=mix.monitorMuted;
  put('airMonitor',off&&!connected()&&!feed.rec?'未送声 · 恢复监听':off?'恢复监听':'本机静音');
  $('airMonitor').setAttribute('aria-pressed',String(off));
  const detached=off&&!connected();
  $('airMonitor').classList.toggle('warn',detached);
  $('airMonitor').title=detached?'本机监听已关，'+(feed.rec?'仅录制节目轨':'未接独立送声')+'。点击恢复监听。':off?'只恢复本页扬声器和试听，不改变节目音量':'仅关闭 NightDesk 在这台电脑上的监听，保留独立节目声';
  const where=[virtual.audio&&'NightDesk Microphone',mix.delivery&&'独立设备 · '+mix.delivery,feed.encoder?.flowing&&'本机编码器',mix.routed&&'备用网页'].filter(Boolean).join(' / ')||'未接独立送声';
  put('deviceSummary',(off?'监听已关':'监听已开')+' · '+where+(r.muted?' · 节目静音':''));
  put('deviceHeading',where);
  $('broadcastDrop').hidden=!route;
  $('broadcastConnect').disabled=starting||!picker.value;
  $('broadcastChoose').hidden=!canPick;
  $('broadcastMute').hidden=off||!(connected()||feed.rec);
  put('broadcastConnect',closeMonitor?'连接并关闭本机监听':'连接独立送声');
  outputs(off)
 }
 function monitor(flag){
  mix.setMonitorMuted(flag);update();r.tell('DELIVERY_CHANGE',{reason:flag?'关闭本机监听':'恢复本机监听'});
  notify(flag?'本页监听已关。请在接收端核对节目电平。':'已恢复本页监听，节目静音设置不变。')
 }
 function disconnect(reason=''){
  revision++;starting=false;
  if(route){route.onerror=null;route.pause();route.srcObject=null;route=null;r.tell('DELIVERY_CHANGE',{reason:'独立设备断开'})}
  mix.delivery='';update();setNote(reason||'已断开独立设备。');
  if(reason)notify(reason)
 }
 // 不把主扬声器或其别名当成第二路。
 async function list(){
  if(!devices?.enumerateDevices||!HTMLMediaElement.prototype.setSinkId){setNote('浏览器不支持独立设备，可用本机编码器送声。');return []}
  const outputs=(await devices.enumerateDevices()).filter(x=>x.kind==='audiooutput');
  const primary=outputs.find(x=>x.deviceId==='default');
  return outputs.filter(x=>x.deviceId&&x.label&&!['default','communications'].includes(x.deviceId)&&(!primary?.groupId||primary.groupId!==x.groupId))
 }
 async function refresh(chosen=''){
  let items;
  try{items=await list()}catch{setNote('无法列出音频输出。请检查系统设备和网站权限。');return}
  if(route&&!items.some(x=>x.deviceId===route.sinkId))disconnect('独立输出设备已变更，送声已断开。请检查接收端。');
  if(!dialog.open)return;
  let previous=chosen||route?.sinkId||picker.value;
  if(!previous)try{previous=localStorage.getItem(savedSink)}catch{setNote('无法读取上次选择，请重新选择输出。')}
  picker.replaceChildren(new Option(items.length?'选择直播工具能收到的音频设备':'未找到可单独使用的设备',''),...items.map(x=>new Option(x.label,x.deviceId)));
  if(items.some(x=>x.deviceId===previous))picker.value=previous;
  if(chosen&&picker.value!==chosen)setNote('请选择不同于默认扬声器的设备。');
  else if(!items.length)setNote(canPick?'点「选择设备」授权一个独立音频输出，或使用本机编码器。':'系统未提供第二路输出。可先在直播工具用本机编码器（OBS 媒体源），或在浏览器中允许访问音频设备。');
  update()
 }
 function open(mute=false){
  if(studio.audition)throw Error('请先结束本机彩排。');
  leaveLaunch();
  closeMonitor=mute;update();setNote(mute?'当前可能只采集了桌面声。请先接通第二路，避免观众也听不到。':'连接前先核对声音接收端。');
  dialog.showModal();dialog.scrollTop=0;virtual.refresh();update();return refresh()
 }
 function launchIssue(state){
  if(!env.ready()||studio.audition||!['paused','idle'].includes(r.phase)||!env.playable(r.story)||r.canSkip||r.story!==state.story)
   return '节目状态已改变，请回到控制台重新确认。';
  if(state.performer!==feed.performer||feed.cache.performer&&!feed.performer)return '人脸跟踪已中断，请检查主持人画面。';
  if(r.muted||!sound.levels().story)return '节目已静音或人声音量为零，请先回到控制台恢复声音。';
  if(!$('virtualCamera').checked&&!$('virtualMic').checked)return '请至少选择一个本机设备。';
  return ''
 }
 function paintLaunch(){
  const issue=launchIssue(launchState),sending=launchState.sending;
  put('ndLaunchIssue',issue);
  put('ndLaunchSound','节目音量 '+Math.round(sound.levels().story*100)+'% · '+(mix.monitorMuted?'本机监听已关':'本机监听已开'));
  put('ndLaunchSend',sending?'正在连接…':'播放并发送');
  $('ndLaunchSend').disabled=sending||!!issue||$('virtualToggle').disabled;
  $('ndLaunchMore').disabled=sending
 }
 function launch(){
  if(dialog.open||feed.virtualActive||virtual.state.starting)return;
  const layout=$('liveShape').value.split('-')[0],picture=feed.pictureStatus();
  const canvas=$('ndLaunchImage'),frame=feed.nativeCanvas(layout,180);
  canvas.width=frame.width;canvas.height=frame.height;
  canvas.getContext('2d').drawImage(frame,0,0);
  launchState={story:r.story,performer:feed.performer,sending:false};
  dialog.setAttribute('data-launch','');closeMonitor=false;
  $('ndLaunchInfo').hidden=$('ndLaunchFoot').hidden=false;
  put('deliveryTitle','开播确认');put('ndLaunchName',r.story.title);
  put('ndLaunchPicture',picture.summary+(feed.marked?' · 已显示 AI 标识':'')+(picture.issue?' · '+picture.issue:''));
  dialog.showModal();dialog.scrollTop=0;virtual.refresh();paintLaunch()
 }
 function leaveLaunch(){
  if(!launchState)return;
  if(launchState.sending)virtual.stop('已取消开播。');
  launchState=null;dialog.removeAttribute('data-launch');
  $('ndLaunchInfo').hidden=$('ndLaunchFoot').hidden=true;
  $('ndLaunchImage').width=0;
  put('deliveryTitle',deliveryTitle);update()
 }
 async function sendProgram(){
  const state=launchState;
  if(!state||state.sending||launchIssue(state)||$('virtualToggle').disabled)return;
  state.sending=true;paintLaunch();
  const current=()=>dialog.open&&launchState===state&&!launchIssue(state);
  try{
   if(!await virtual.start(current))return;
   if(!current())return virtual.stop('节目状态已改变，发送已取消。');
   await env.action('resume');
   if(!r.busy)return virtual.stop('未能播放节目，已停止发送。请检查节目录音。');
   state.sending=false;dialog.close();
   notify('节目已播放并发送到本机设备，请在直播软件核对接收。')
  }catch(e){
   virtual.stop('发送已取消 · '+e.message);throw e
  }finally{
   state.sending=false;if(launchState===state)paintLaunch()
  }
 }
 async function connect(){
  const id=picker.value;if(!id||starting)return;
  const seq=++revision;
  starting=true;update();setNote('正在核对所选设备…');
  const next=new Audio();
  try{
   await sound.unlock();
   const item=(await list()).find(x=>x.deviceId===id);
   if(!item)throw Error();
   await next.setSinkId(id);
   if(seq!==revision||!dialog.open)return;
   next.srcObject=mix.output.stream;
   await next.play();
   if(seq!==revision||!dialog.open)return;
   if(route){route.onerror=null;route.pause();route.srcObject=null}
   route=next;mix.delivery=item.label;r.tell('DELIVERY_CHANGE',{reason:'独立设备接通'});
   next.onerror=()=>disconnect('独立送声中断，请检查设备与直播工具。');
   setNote('节目已送往所选设备。请在直播工具检查该音源的电平，并用手机确认。');
   try{localStorage.setItem(savedSink,id)}catch{setNote('已连接，设备选择未能保存在本机。')}
   if(closeMonitor){monitor(true);dialog.close()}
  }catch{if(seq===revision)setNote('未接通。请确认设备可用并允许浏览器访问，原有监听状态保留。')}
  finally{if(route!==next){next.pause();next.srcObject=null}if(seq===revision){starting=false;update()}}
 }
 bind('airMonitor',()=>{
  if(mix.monitorMuted)return monitor(false);
  if(connected()||feed.rec)return monitor(true);
  return open(true)
 });
 bind('broadcastSettings',()=>open());
 bind('airDelivery',()=>open());bind('broadcastRestore',()=>monitor(false));
 bind('broadcastClose',()=>dialog.close());bind('broadcastConnect',connect);
 bind('broadcastDrop',()=>disconnect(mix.monitorMuted?'独立设备已断开，本机仍静音。需要时请恢复监听。':''));
 bind('broadcastMute',()=>{monitor(true);dialog.close()});
 bind('broadcastRefresh',()=>refresh());picker.onchange=update;
 bind('broadcastChoose',async()=>{
  try{const x=await devices.selectAudioOutput();await refresh(x.deviceId)}
  catch(e){setNote(e.name==='NotAllowedError'?'未授权音频设备。':'没有选中可用的独立音频输出。')}
 });
 const changed=()=>{if(route||dialog.open)refresh()};
 devices?.addEventListener('devicechange',changed);
 dialog.onclose=()=>{revision++;starting=false;leaveLaunch()};
 update();
 return {update,open,launch,event:virtual.event,get devices(){return virtual.state},get connected(){return connected()},dispose(){virtual.stop();devices?.removeEventListener('devicechange',changed);disconnect()}}
}
