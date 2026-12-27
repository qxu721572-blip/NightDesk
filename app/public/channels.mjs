// The only stream this desk addresses is a short-lived, single-reader loopback source.
const $=id=>document.getElementById(id), put=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t};
export const targets={
 local:{label:'只在本机排练'},
 wechat:{label:'微信视频号',tool:'视频号助手',url:'https://channels.weixin.qq.com/',help:'https://cloud.tencent.com/document/product/1095/53789',note:'腾讯会议推流资格说明',
 step:'在微信电脑端或视频号助手核对本账号是否有直播采集入口。若支持添加窗口，选「NightDesk 节目画面」，声音来自主控。'},
 bilibili:{label:'B 站',tool:'B 站直播',url:'https://live.bilibili.com/',help:'https://live.bilibili.com/blackboard/era/u4EPvXpDYUMv7hYJ.html',note:'B 站官方开播指南',
 step:'在直播姬的场景里添加窗口捕获，选择「NightDesk 节目画面」。声音从主控采集一次，先录一段核对效果。'},
 douyin:{label:'抖音',tool:'抖音直播伴侣',url:'https://streamingtool.douyin.com/',help:'https://streamingtool.douyin.com/docs/guide_live',note:'直播伴侣场景与素材说明',
 step:'直接在下方选择和直播伴侣相同的比例。添加窗口素材时选「NightDesk 节目画面」。'}
};
export function channels({studio,radio:r,sound,playable,go,bind,notify,director:d,platform,change}){
 const feed=studio.feed;
 $('channelBody').innerHTML=`
 <label>你要接哪个平台？<select id="platformTarget"><option value="local">只在本机排练</option><option value="douyin">抖音</option><option value="bilibili">B 站</option><option value="wechat">微信视频号</option></select></label>
 <p class="note" id="platformStatus"></p>
 <div id="platformHelp" class="steps" hidden><div class="row wrap"><a target="_blank" rel="noopener noreferrer" id="officialTool"></a><a target="_blank" rel="noopener noreferrer" id="officialGuide"></a></div>
 <button id="wechatAddress" hidden>配置视频号推流地址</button>
 <label>把节目交给谁？<select id="channelRoute"><option value="window">官方工具 · 独立窗口画面与主控声音</option><option value="encoder">我的授权编码器 · 已有后台推流地址</option></select></label>
 <p class="note" id="channelStep"></p></div>
 <div id="windowGuide" class="steps"><div class="pageNotes"><b>本机接线检查</b><p id="checkStory"></p><p id="checkVideo"></p><p id="checkSound"></p><p id="checkReady" class="note"></p></div>
 <div class="row wrap windowActions"><select id="channelShape" aria-label="独立窗口分辨率"></select><button class="main" id="channelMonitor" disabled>打开独立窗口</button><button id="channelClose" hidden>关闭独立窗口</button><button id="channelReview">录一段检查</button></div>
 <p id="channelWindowStatus" class="note" role="status"></p></div>
 <section id="encoderGuide" tabindex="-1" class="steps" hidden>
 <h3>1　确认后台权限，先别发送</h3>
 <p class="note" id="pushGuidance"></p>
 <p class="note">请在可信编码器的原生设置面板操作。这里不接收真实地址或密钥，网页、备份、日志都没有推流凭据输入框。观看、预告或分享链接不能推流。</p>
 <h3>2　从电台接收节目</h3>
 <p class="note">若使用 OBS，请先在首页准备一篇故事。回到「专业控制 → 接入直播」并关闭独立节目窗，在 OBS 中添加「媒体源」，取消「本地文件」，把下方的临时本机地址填到「输入」。只保留这个来源的声音，关掉重复的桌面声和麦克风。没有 OBS？可以改走上面的官方工具接窗。</p>
 <label>编码器画幅<select id="encoderAspect"><option value="landscape">横屏 · 1280 × 720</option><option value="portrait">竖屏 · 720 × 1280</option></select></label>
 <p class="note">临时地址须在 2 分钟内接入。接入后单次限 2 小时，到时这一路音画会中断。请提前安排接续。</p>
 <strong id="relayClock" hidden></strong>
 <label class="check"><input type="checkbox" id="allowBridge">我同意仅把有权使用的节目交给这台电脑上的一个编码器。</label>
 <div class="row wrap"><button id="relayStart" class="main" disabled>生成临时本机地址</button><button id="relayStop" disabled>断开本机节目源</button></div>
 <div id="relayBox" hidden><label>只填到媒体源「输入」，不是推流地址<input id="relayURL" autocomplete="off" readonly></label><button id="relaySelect">选中地址，再按 Ctrl+C</button></div>
 <p id="relayState" class="note" role="status">未建立节目源。OBS 安装与配置未核验。</p>
 <h3>3　配置你自己的后台地址</h3>
 <p class="note">以 OBS 为例，打开「设置 → 直播（推流）→ 服务 → 自定义」。对应填写「服务器」与「推流码」。密钥只交给可信编码器的掩码框；编码器可能自行保存，请核对隐私设置。不要把本机媒体地址填进服务器。</p>
 <p class="note">在本地先检查预览和音量。只有官方明确将试推与公开分开、且你确认目的地和内容时，才由你本人在编码器发起后台试推。不能确认就不要发送。公开直播是另一次决定。电台急停会切断本机节目源，不能替你停止外部编码器或平台直播。</p>
 </section>
 <details id="loopTest"><summary>可选：检查本机能否发送和接收 RTMP</summary>
 <p class="note">只发送 3 秒合成测试图和测试音，地址固定 127.0.0.1。不会读取节目、麦克风或官方账号，不接触公网。</p>
 <button id="relayProbe">运行本机 RTMP 自检</button><p class="note" id="probeState" role="status"></p></details>
 <div class="row wrap"><button id="channelHome">返回排练</button><button id="jumpStop" hidden>断开节目源</button></div>
 <p class="note">请本人留在现场。首页先选来源房间，再选择可见的聊天窗口。一次只识别一个窗口，需能看到「昵称：留言」。也可手动录入。这里不登录账号、不自动开播。请自行核对素材、账号权限和 AI 标识。</p>`;
 let current='local',bridge=null,probing=false,starting=false,disposed=false;
 const max=120000;
 const forbidden=()=>['stopped','manual','ended','error'].includes(r.phase);
 const monitor=()=>!!(feed.window&&!feed.window.closed);
 async function api(op,data={},b=null,seq=0){
  const {owner,operator}=d.auth();
  const headers={'Content-Type':b?'application/octet-stream':'application/json','x-desk-token':owner,'x-operator-proof':operator};
  if(b){headers['x-program-id']=data.id;headers['x-program-seq']=String(seq)}
  const result=await fetch('/api/bridge/'+op,{method:'POST',headers,body:b||JSON.stringify(data),cache:'no-store',
     signal:AbortSignal.timeout(op==='probe'?16000:9000),keepalive:op==='stop'});
  const out=await result.json();if(!result.ok)throw Error(out.error||'本机节目源不可用。');return out
 }
 $('encoderAspect').onchange=()=>{
   const shape=$('liveShape');
   shape.value=shape.value.replace(/^(landscape|portrait)/,$('encoderAspect').value);
   shape.onchange()
 };
 function update(){
  $('encoderAspect').value=$('liveShape').value.split('-')[0];
  $('encoderAspect').disabled=starting||!!bridge||!!feed.native||!!feed.live;
  const live=feed.live,windowLive=monitor(),s=sound.mix;
  const have=playable(r.story),target=targets[current];
  const v=live?.getVideoTracks()||[],a=live?.getAudioTracks()||[];
  const video=v.length===1&&v[0].readyState==='live'&&v[0].enabled&&((feed.canvas.width===720&&feed.canvas.height===1280)||(feed.canvas.width===1280&&feed.canvas.height===720));
  const audio=a.length===1&&a[0].readyState==='live'&&a[0].enabled&&s.routed&&!r.muted;
  const run=(feed.native?.width&&!r.muted||windowLive&&video&&audio)&&have&&!forbidden();
  put('platformStatus',current==='local'?'仅本机 · 没有连接任何直播平台':target.label+' · 账号与直播权限未核验，未连接。只有你点击链接才会打开官网。');
  put('checkStory',have?'故事已就绪 · '+r.story.title:'故事未准备，先返回排练选故事。');
  const size=feed.native;
  put('checkVideo',size?.width?'独立窗口 · '+size.width+' × '+size.height:windowLive&&video?'备用网页 · '+feed.canvas.width+' × '+feed.canvas.height:'未打开独立窗口');
  put('checkSound',r.muted?'总静音中，请先核对声音。':s.delivery?'独立送声 · '+s.delivery+'。请在直播工具中核对音源电平。':s.monitorMuted?'本机监听已关。请确认直播接收的是独立音轨。':windowLive&&audio?'备用网页出声，主控不重复播放。':'声音从主控播放，只保留一份音源。');
  put('checkReady',run?'本机画面已就绪，请短录检查声音。未核验直播工具采集或平台接收。':'仅检查本机状态，未登录或检测平台。');
  $('relayProbe').disabled=probing||!!bridge||starting||forbidden();
  $('relayStart').disabled=probing||starting||!!bridge||!$('allowBridge').checked||forbidden()||!have||windowLive||!!feed.native;
  $('allowBridge').disabled=!!bridge||starting;$('relayStop').disabled=!bridge;
  $('jumpStop').hidden=!bridge;$('platformTarget').disabled=$('channelRoute').disabled=starting||!!bridge;
  $('wechatAddress').hidden=current!=='wechat'||$('channelRoute').value==='encoder';
  $('liveDisconnect').hidden=!bridge;
  if(!bridge&&!starting&&$('allowBridge').checked){
   if(windowLive||feed.native)put('relayState','独立节目窗已占用。请先关闭独立窗口，或在「节目输出 → 高级」收回备用网页，再生成本机地址。');
   else if(!have)put('relayState','先在排练首页准备故事，再生成本机地址。');
   else if(forbidden())put('relayState','请先恢复排练，或选一篇可播放的故事。');
   else if(/独立节目窗已占用|先在排练首页|请先恢复排练/.test($('relayState').textContent))put('relayState','节目已准备好。现在可以生成临时本机地址。OBS 安装与配置未核验。')
  }
 }
 function disconnect(note,local=false){
   const h=bridge;if(!h)return;
   bridge=null;clearTimeout(h.timer);if(h.rec&&h.rec.state!=='inactive')h.rec.stop();
   feed.bridgeActive=false;feed.encoder={state:'断开',note};$('relayClock').hidden=true;feed.cleanup();$('relayBox').hidden=true;$('relayURL').value='';$('allowBridge').checked=false;
   if(!disposed)r.tell('DELIVERY_CHANGE',{reason:'编码器断开'});
   if(!local)api('stop',{id:h.id}).catch(()=>{});
   put('relayState',note);if(!disposed){notify(note);update()}
 }
 function emit(h){
   if(h.rec||bridge!==h)return;
   feed.bridgeActive=true;feed.ensure();
   const rec=h.rec=new MediaRecorder(feed.live,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:2000000,audioBitsPerSecond:128000});
   let seq=0,sending=Promise.resolve(),backlog=0;
   const stop=()=>{if(bridge===h)disconnect('节目传输中断。地址已失效，请重新生成。')};
   rec.ondataavailable=e=>{
    if(bridge!==h||!e.data?.size)return;
    if(++backlog>12||e.data.size>1600000){stop();return}
    sending=sending.then(async()=>{if(bridge!==h)return;await api('chunk',{id:h.id},e.data,seq++);backlog--}).catch(stop)
   };
   rec.onerror=stop;rec.onstop=stop;rec.start(280)
 }
 async function poll(h){
   if(h!==bridge||disposed)return;
   try{
     const s=await api('status');
     if(h!==bridge)return;
     if(!s.active||s.id!==h.id)return disconnect(s.note||'本机地址已失效。',true);
     const remaining=s.linked?Math.max(0,Math.ceil((s.endsAt-Date.now())/1000)):s.expires;
     const clock=[Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(x=>String(x).padStart(2,'0')).join(':');
     const state=s.flowing?'传输中':s.linked?'已连接 · 正在检验音画':'等待读取端';
     if(s.flowing&&!feed.encoder?.flowing)r.tell('DELIVERY_CHANGE',{reason:'编码器传输中'});
     feed.encoder={state,clock,flowing:s.flowing,linked:s.linked,remaining};
     $('relayClock').hidden=false;
     put('relayClock',(s.linked?'本机节目源剩余 ':'接入剩余 ')+clock);
     if(s.linked&&remaining<=300&&!h.reminded){
       h.reminded=true;notify('本机编码器节目源剩余不足 5 分钟，请安排接续。')
     }
     if(s.linked){
       $('relayBox').hidden=true;$('relayURL').value='';
       emit(h);put('relayState',s.flowing?'已连接一个本机读取端 · '+feed.canvas.width+'×'+feed.canvas.height+'，H.264 + AAC。请在编码器查看画面和音量。未连接平台。':'一个本机读取端已连接。正在检查画音轨…')
     }else put('relayState','请在 '+s.expires+' 秒内添加媒体源。只能有一个本机读取端，暂停或急停后需重新生成。');
     h.timer=setTimeout(()=>poll(h),s.linked?1100:460)
   }catch{if(h===bridge)disconnect('本机编码或回环连接异常，已断开。')}
 }
 bind('relayStart',async()=>{
   if($('relayStart').disabled)return;
   starting=true;update();put('relayState','仅在本机准备…');
   try{
     if(!window.MediaRecorder||!MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'))throw Error('此浏览器无法提供本机编码源。请换新版 Edge 或 Chrome。');
     await sound.unlock();
     const s=await api('start',{confirmed:true});
     if(disposed||forbidden()||monitor()||feed.native||!s.active||!s.url?.startsWith(location.origin+'/program/')){if(s.id)api('stop',{id:s.id}).catch(()=>{});throw Error('现场已变化。')}
     bridge={id:s.id};$('relayURL').value=s.url;$('relayBox').hidden=false;poll(bridge)
   }catch(e){put('relayState',e.message)}finally{starting=false;update()}
 });
 bind('relaySelect',()=>{$('relayURL').focus();$('relayURL').select()});
 for(const id of ['relayStop','jumpStop','liveDisconnect'])bind(id,()=>disconnect('本机节目源已断开。请另行核对外部编码器。'));
 bind('relayProbe',async()=>{
   if($('relayProbe').disabled)return;
   probing=true;update();put('probeState','正在用合成信号自检，不发送真实节目…');
   try{const s=await api('probe',{confirmed:true});put('probeState','本机 RTMP 回环成功：收到 '+s.video+' 个视频包与 '+s.audio+' 个音频包，H.264 + AAC。未连接直播平台。')}
   catch(e){put('probeState',e.message)}
   finally{probing=false;update()}
 });
 function select(){
   current=$('platformTarget').value;const t=targets[current];
   $('platformHelp').hidden=current==='local';$('channelRoute').value='window';
   if(t.url){$('officialTool').href=t.url;$('officialGuide').href=t.help;put('officialTool','打开'+t.tool+'官网 ↗');put('officialGuide',t.note+' ↗')}
   else for(const id of ['officialTool','officialGuide'])$(id).removeAttribute('href');
   route()
 }
 function route(){
   const encoder=$('channelRoute').value==='encoder'&&current!=='local';
   $('encoderGuide').hidden=!encoder;$('windowGuide').hidden=encoder;
   put('channelStep',encoder?'目前仅接到本机编码器。后台地址是私密资料，请在编码器中填写。':targets[current].step||'');
   put('pushGuidance',current==='wechat'?'在视频号助手「直播管理」核对当前账号有没有推流直播资格。只使用平台为本场提供的推流地址和密钥。没有入口就改用官方工具，不要尝试猜地址。':current==='bilibili'?'在 B 站直播中心查看开播设置。只有账号能取得本场推流参数时才用编码器。也可以直接在直播姬采集独立窗口。':'以直播伴侣对当前账号实际开放的能力为准。没有官方推流参数，请改用官方工具接窗。');
   update()
 }
 if(Object.hasOwn(targets,platform))$('platformTarget').value=platform;
 $('platformTarget').onchange=()=>{select();change()};$('channelRoute').onchange=route;$('allowBridge').onchange=update;
 bind('wechatAddress',()=>{$('channelRoute').value='encoder';route();$('encoderGuide').focus({preventScroll:true});$('encoderGuide').scrollIntoView({block:'start'})});
 bind('channelReview',()=>go('output'));bind('channelHome',()=>go('home'));
 function event(e){if(['HARD_STOP','PAUSE','MISSING_STORY','HUMAN_TAKEOVER','AUDIO_ERROR','PROGRAM_END'].includes(e.type))disconnect('现场已暂停、结束或接管，编码器源已断开。')}
 select();return {update,event,dispose(){disposed=true;disconnect('主控结束')}}
}
