// 监听只控制本页扬声器，不改 Windows 总音量或节目轨。
const $=id=>document.getElementById(id);
const savedSink='nightdesk-output-device';
export function soundDesk({radio:r,sound,studio,bind,notify,put}){
 const mix=sound.mix,feed=studio.feed,devices=navigator.mediaDevices;
 const dialog=$('soundDelivery'),picker=$('broadcastDevice'),select=$('broadcastChoose');
 const canPick=!!devices?.selectAudioOutput;
 let route=null,revision=0,starting=false,closeMonitor=false;
 const connected=()=>!!(route||feed.bridgeActive||mix.routed);
 function setNote(s){put('deviceNote',s)}
 function update(){
  const off=mix.monitorMuted;
  put('airMonitor',off&&!connected()&&!feed.rec?'未送声 · 恢复监听':off?'恢复监听':'本机静音');
  $('airMonitor').setAttribute('aria-pressed',String(off));
  const detached=off&&!connected();
  $('airMonitor').classList.toggle('warn',detached);
  $('airMonitor').title=detached?'本机监听已关，'+(feed.rec?'仅录制节目轨':'未接独立送声')+'。点击恢复监听。':off?'只恢复本页扬声器和试听，不改变节目音量':'仅关闭 NightDesk 在这台电脑上的监听，保留独立节目声';
  const where=mix.delivery?'独立送声 · '+mix.delivery:feed.bridgeActive?'本机编码器已连接':mix.routed?'备用网页出声':feed.rec?'录制节目轨':'未接独立设备';
  put('deviceSummary',(off?'监听已关':'监听已开')+' · '+where+(r.muted?' · 节目静音':''));
  put('deviceHeading',where);
  $('broadcastDrop').hidden=!route;
  $('broadcastConnect').disabled=starting||!picker.value;
  $('broadcastChoose').hidden=!canPick;
  $('broadcastMute').hidden=off||!(route||feed.bridgeActive||mix.routed||feed.rec);
  put('broadcastConnect',closeMonitor?'连接并关闭本机监听':'连接独立送声');
 }
 function monitor(flag){
  mix.setMonitorMuted(flag);update();
  notify(flag?'本页监听已关。请在接收端核对节目电平。':'已恢复本页监听，节目静音设置不变。')
 }
 function disconnect(reason=''){
  revision++;starting=false;
  if(route){route.onerror=null;route.pause();route.srcObject=null;route=null}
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
  closeMonitor=mute;update();setNote(mute?'当前可能只采集了桌面声。请先接通第二路，避免观众也听不到。':'连接前先核对声音接收端。');
  dialog.showModal();return refresh()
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
   route=next;mix.delivery=item.label;
   next.onerror=()=>disconnect('独立送声中断，请检查设备与直播工具。');
   setNote('节目已送往所选设备。请在直播工具检查该音源的电平，并用手机确认。');
   try{localStorage.setItem(savedSink,id)}catch{setNote('已连接，设备选择未能保存在本机。')}
   if(closeMonitor){monitor(true);dialog.close()}
  }catch{if(seq===revision)setNote('未接通。请确认设备可用并允许浏览器访问，原有监听状态保留。')}
  finally{if(route!==next){next.pause();next.srcObject=null}if(seq===revision){starting=false;update()}}
 }
 bind('airMonitor',()=>{
  if(mix.monitorMuted)return monitor(false);
  if(route||feed.bridgeActive||mix.routed||feed.rec)return monitor(true);
  return open(true)
 });
 bind('broadcastSettings',()=>open());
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
 dialog.onclose=()=>{revision++;starting=false};
 update();
 return {update,open,get connected(){return connected()},dispose(){devices?.removeEventListener('devicechange',changed);disconnect()}}
}
