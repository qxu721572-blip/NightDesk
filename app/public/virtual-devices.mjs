const $=id=>document.getElementById(id);
export function virtualDevices({radio:r,studio,sound,director,bind,notify,put,ready},update){
 const feed=studio.feed,cam=$('virtualCamera'),mic=$('virtualMic'),button=$('virtualToggle');
 let session=null,registered=false,loaded=false;
 const note=s=>put('virtualStatus',s);
 const blocked=()=>!ready()||studio.audition||r.story.source==='missing'||['stopped','manual','error','ended'].includes(r.phase);
 async function request(op,body={},id=''){
  const {owner,operator}=director.auth(),media=op==='video'||op==='pcm';
  const res=await fetch('/api/devices/'+op,{method:'POST',cache:'no-store',keepalive:op==='stop',
    headers:{'Content-Type':media?'application/octet-stream':'application/json','x-desk-token':owner,'x-operator-proof':operator,'x-program-id':id},
    body:media?body:JSON.stringify(body),signal:AbortSignal.timeout(media?2000:5500)});
  const value=await res.json();
  if(!res.ok)throw Error(value.error||'设备连接失败。');
  return value
 }
 function controls(){
  const on=!!session?.id;
  cam.disabled=mic.disabled=!!session;
  button.disabled=session?!on:!registered||(!cam.checked&&!mic.checked);
  put('virtualToggle',on?'停止发送':session?'连接中…':'开始发送');
  button.classList.toggle('warn',on);button.classList.toggle('mint05',!on);
  $('virtualStrip').dataset.active=String(on);
  $('airDelivery').dataset.sending=String(on);
  put('virtualBadge',on?'发送中':registered?'已注册':'未连接')
 }
 async function refresh(){
  if(session)return;
  registered=false;controls();
  note('正在检查当前用户的注册状态…');
  try{
   const result=await request('status');
   if(session)return;
   registered=result.registered;
   note(registered?'发送后，请在接收软件中选择已勾选的设备。':result.reason)
  }catch(e){registered=false;note(e.message)}
  controls()
 }
 function stop(reason='已停止发送。接收端将显示黑屏并保持静音。'){
  const s=session;if(!s)return;
  session=null;clearTimeout(s.timer);clearInterval(s.stats);s.encoder?.terminate();
  if(s.node){s.node.port.onmessage=null;s.node.port.postMessage('stop');s.source.disconnect();s.node.disconnect()}
  if(s.id)request('stop',{},s.id).catch(()=>notify('停止指令未送达，发送程序将在数据超时后关闭。'));
  feed.virtualActive=false;feed.virtualCamera=false;if(s.camera)feed.cleanup();
  note(reason);controls();update();notify(reason);
  if(s.id)r.tell('VIRTUAL_STOP')
 }
 function fail(s,e){if(session===s)stop('设备发送已停止 · '+e.message)}
 function video(s){
  const encoder=s.encoder=new Worker('/device-video.mjs',{type:'module'});
  let pushing=false,next=performance.now(),source;
  // NightDesk Microphone reads 8 × 20 ms behind the bus. Capture and JPEG delivery
  // already cost one 40 ms tick. Hold only this camera's compressed frames for the rest.
  const delay=[];
  encoder.onerror=()=>fail(s,Error('画面编码器启动失败。'));
  encoder.onmessage=async({data:image})=>{
   schedule();
   if(session!==s||pushing)return;
   if(!image)return fail(s,Error('无法编码节目画面。'));
   const sync=s.mic&&!r.muted&&feed.performer?.settings.drive?feed.performer:null;
   if(sync!==source){source=sync;delay.length=0}
   if(sync){
    delay.push(image);
    image=delay.length>3?delay.shift():delay[0]
   }
   pushing=true;
   try{await request('video',image,s.id);s.frames++}
   catch(e){fail(s,e)}finally{pushing=false}
  };
  function schedule(){
   if(session===s)s.timer=setTimeout(tick,Math.max(0,next-performance.now()))
  }
  async function tick(){
   if(session!==s)return;
   next=Math.max(next+40,performance.now());
   try{
    const frame=await createImageBitmap(feed.canvas);
    if(session!==s){frame.close();return}
    encoder.postMessage(frame,[frame])
   }catch(e){fail(s,e)}
  }
  tick()
 }
 async function audio(s,buffer){
  if(session!==s)return;
  if(r.muted)new Uint8Array(buffer).fill(0);
  s.queue.push(buffer);
  if(s.queue.length>24)return fail(s,Error('音频发送积压。请检查本机负载。'));
  if(s.sending||s.queue.length<2)return;
  s.sending=true;
  try{
   while(session===s&&s.queue.length>=2){
    const batch=s.queue.splice(0,8);
    await request('pcm',new Blob(batch),s.id);s.blocks+=batch.length
   }
  }catch(e){fail(s,e)}finally{s.sending=false}
 }
 async function start(stillCurrent){
  if(session||!registered||!cam.checked&&!mic.checked)throw Error('请确认设备已注册并选择发送通道。');
  if(r.story.source==='missing')throw Error(r.problem||'请先补回「'+r.story.title+'」的录音。');
  if(blocked())throw Error('请先结束彩排或恢复主控节目。');
  const s=session={camera:cam.checked,mic:mic.checked,frames:0,blocks:0,queue:[]};
  controls();
  try{
   await sound.unlock();
   if(s.mic&&!loaded){await sound.ctx.audioWorklet.addModule('/device-pcm.mjs');loaded=true}
   if(session!==s)return;
   if(blocked()||stillCurrent&&!stillCurrent())throw Error('节目状态已改变。');
   if(s.camera)feed.ensure();
   feed.virtualActive=true;feed.virtualCamera=s.camera;
   const width=feed.canvas.width;
   const {id}=await request('start',{camera:s.camera,mic:s.mic,width:s.camera?width:1280});
   if(session!==s){await request('stop',{},id);return}
   s.id=id;
   if(blocked()||stillCurrent&&!stillCurrent())throw Error('节目状态已改变，请重新确认。');
   if(s.camera)video(s);
   if(s.mic){
    s.source=sound.ctx.createMediaStreamSource(sound.mix.output.stream);
    s.node=new AudioWorkletNode(sound.ctx,'nightdesk-device-pcm',{numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'});
    s.node.onprocessorerror=()=>fail(s,Error('节目混音读取失败。'));
    s.node.port.onmessage=e=>audio(s,e.data);s.source.connect(s.node)
   }
   controls();update();note('正在发送，请在接收端检查画面和电平。');
   r.tell('VIRTUAL_START',{camera:s.camera,mic:s.mic});
   let last=performance.now();
   s.stats=setInterval(()=>{
    const now=performance.now(),elapsed=now-last;last=now;
    if((s.camera&&!s.frames)||(s.mic&&!s.blocks))return fail(s,Error('未收到连续的节目数据，请检查主控窗口。'));
    const text=[];
    if(s.camera){
     s.fps=Math.round(s.frames*1000/elapsed);
     text.push(width+'×'+feed.canvas.height+' · '+s.fps+' 帧/秒')
    }
    if(s.mic)text.push(r.muted?'节目静音':'48 kHz 双声道');
    note(text.join('　')+'　接收端待核验');s.frames=0;s.blocks=0
   },1200)
   return session===s
  }catch(e){fail(s,e)}
 }
 bind('virtualToggle',()=>session?stop():start());
 cam.onchange=mic.onchange=controls;
 controls();
 return {refresh,start,stop,event(e){
   if(e.type==='MISSING_STORY')stop(r.problem+' 虚拟设备已停止发送。');
   else if(['HARD_STOP','HUMAN_TAKEOVER','AUDIO_ERROR','PROGRAM_END','PAUSE'].includes(e.type))stop('节目已暂停或结束，虚拟设备已停止发送。')
 },get audio(){return !!(session?.id&&session.mic)},
 get state(){return {starting:!!session&&!session.id,camera:!!(session?.id&&session.camera),mic:!!(session?.id&&session.mic),fps:session?.fps}}}
}
