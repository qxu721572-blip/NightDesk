import {stopTracks} from './audio.mjs';

// One complete offer. Session credentials never enter a saved profile or an external link.
export function ingestAddress(raw){
 if(/^rtmps?:/i.test(raw))throw Error('这是 RTMP 地址。请改用下方的手机推流工具。');
 let url;
 try{url=new URL(raw)}catch{throw Error('请填写服务商提供的 HTTPS WHIP 地址。')}
 if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('请输入无用户名和密码的 HTTPS 推流地址。');
 return url
}
function gather(pc,signal){
 if(pc.iceGatheringState==='complete')return;
 return new Promise((resolve,reject)=>{
   pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()};
   signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
 })
}
export function sendProgram(url,token,stream,state,done){
 const abort=new AbortController();
 let pc,session,finished=false,deadline,connected=false;
 const http={referrerPolicy:'no-referrer',cache:'no-store',credentials:'omit',redirect:'error'};
 const auth=token?{Authorization:'Bearer '+token}:{};
 async function stop(reason=''){
   if(finished)return;
   finished=true;clearTimeout(deadline);abort.abort();pc?.close();stopTracks(stream);
   if(session){
     state('本机已停止发送，正在关闭远端会话。');
     try{
       const r=await fetch(session,{...http,method:'DELETE',headers:auth,keepalive:true,signal:AbortSignal.timeout(5500)});
       if(!r.ok&&r.status!==404&&r.status!==410)throw Error()
     }catch{reason+=' 本机已停发，服务端未确认关闭，请到服务商处核对。'}
   }
   done(reason.trim())
 }
 async function start(){
   state('正在连接推流服务…');
   if(!window.RTCPeerConnection)return stop('当前环境未提供 WebRTC。');
   deadline=setTimeout(()=>stop('连接超时，请检查地址、网络和服务商的网页接入权限。'),22000);
   try{
     pc=new RTCPeerConnection({bundlePolicy:'max-bundle'});
     pc.onconnectionstatechange=()=>{
       if(finished)return;
       switch(pc.connectionState){
         case 'connected':clearTimeout(deadline);connected=true;state('正在向 WHIP 服务发送节目。平台播出状态请在平台确认。',true);break;
         case 'disconnected':state('网络中断，暂未确认画面送达。',false);break;
         case 'failed':stop(connected?'传输已断开。':'连接失败，未建立媒体传输。');break
       }
     };
     for(const track of stream.getTracks())pc.addTransceiver(track,{direction:'sendonly',streams:[stream]});
     await pc.setLocalDescription(await pc.createOffer());
     await gather(pc,abort.signal);
     const res=await fetch(url,{...http,method:'POST',headers:{...auth,'Content-Type':'application/sdp'},body:pc.localDescription.sdp,signal:abort.signal});
     if(res.status!==201)return stop(res.status===401||res.status===403?'推流服务拒绝授权，请确认令牌。':'推流服务未建立会话。HTTP '+res.status);
     const location=res.headers.get('Location');
     if(!location)return stop('未收到会话地址。请确认服务端允许网页读取 Location。');
     const link=new URL(location,url);
     if(link.origin!==url.origin||link.username||link.password)return stop('服务返回了不同主机的会话地址，已停止。');
     session=link;
     if(!res.headers.get('Content-Type')?.startsWith('application/sdp'))return stop('服务未返回有效的媒体协商信息。');
     await pc.setRemoteDescription({type:'answer',sdp:await res.text()})
   }catch{
     if(!finished)await stop('未能建立推流连接，请确认服务支持网页 WHIP、跨域请求和当前网络。')
   }
 }
 start();
 return ()=>stop()
}
