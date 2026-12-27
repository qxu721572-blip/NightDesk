// Optional on-device media source. No platform credentials, editable endpoints or network push.
import {createHash,randomBytes} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {PublicError} from './assist.mjs';
const fail=(code,t)=>{throw new PublicError(t,code)};
const binary=join(process.env.LOCALAPPDATA||'.','Microsoft','WinGet','Packages','Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe','ffmpeg-9.0.2-full_build','bin','ffmpeg.exe');
const HASH='589E50B766D251AFDF181DD664D40BD94407E200B019989FD7468C7D118A28D0';
const fixed=['-hide_banner','-nostdin','-loglevel','quiet','-nostats','-max_alloc','100000000','-filter_threads','2'];
const codec=['-map','0:v:0','-map','0:a:0','-threads','2','-c:v','libx264','-preset','ultrafast','-tune','zerolatency','-pix_fmt','yuv420p','-r','30','-g','60','-bf','0','-b:v','1800k','-maxrate','2400k','-bufsize','3600k','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-map_metadata','-1'];
const mux=['-f','flv','-flvflags','no_duration_filesize','-flush_packets','1'];
const expected=async()=>{
 try{
   if(process.platform!=='win32'||!/^[a-z]:[\\/]/i.test(binary))return false;
   const f=await stat(binary);if(!f.isFile()||f.size!==227823104)return false;
   const h=createHash('sha256');for await(const b of createReadStream(binary))h.update(b);
   return h.digest('hex').toUpperCase()===HASH
 }catch{return false}
};
const guarded=async()=>{if(!await expected())fail(503,'未找到已校验的本机 FFmpeg 9.0.2。当前不启动编码器，请用独立节目窗。')};
export async function mediaBinary(){
 if(!await expected())fail(503,'未找到已校验的 FFmpeg 9.0.2，无法准备云端素材。仍可使用本机合成。');
 return binary
}
const localEnv=()=>Object.fromEntries(['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','SystemDrive'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
function engine(args,options={}){
 const p=spawn(binary,[...fixed,...args],{windowsHide:true,env:localEnv(),stdio:['pipe','pipe','ignore'],...options});
 p.stdin.on('error',()=>{});p.stdout.on('error',()=>{});return p
}
function kill(p){if(p&&p.exitCode===null&&!p.killed)try{p.stdin.destroy();p.stdout.destroy();p.kill()}catch{}}
function measure(){
 let data=Buffer.alloc(0),started=false;
 const tags={audio:0,video:0,avc:false,aac:false};
 return {tags,push(b){
  data=Buffer.concat([data,b]);if(data.length>2600000)throw Error('size');
  if(!started){
   if(data.length<13)return;
   if(data.toString('ascii',0,3)!=='FLV'||data[4]!==5||data.readUInt32BE(5)!==9)throw Error('format');
   started=true;data=data.subarray(13)
  }
  while(data.length>=15){
   const n=data.readUIntBE(1,3);if(n>2200000||n<2)throw Error('size');if(data.length<15+n)break;
   if(data.readUInt32BE(11+n)!==11+n)throw Error('tag');
   if(data[0]===9){if((data[11]&15)!==7)throw Error('video');if(data[12]===0)tags.avc=true;if(data[12]===1)tags.video++}
   if(data[0]===8){if((data[11]>>4)!==10)throw Error('audio');if(data[12]===0)tags.aac=true;if(data[12]===1)tags.audio++}
   data=data.subarray(n+15)
  }
 }}
}
const ready=m=>m&&m.tags.aac&&m.tags.avc&&m.tags.audio>10&&m.tags.video>10;
const one=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,40}$/.test(id);
const ID=()=>randomBytes(18).toString('base64url');
const shortWait=ms=>new Promise(done=>setTimeout(done,ms));
const connectedLifetime=7200000;
export function createBridge(){
 let ref=null,last='未建立节目源',probe=null;
 const alive=h=>h===ref&&!!h;
 function close(reason='已断开本机节目源'){
  const h=ref;if(!h)return;
  ref=null;last=reason;clearTimeout(h.deadline);clearTimeout(h.stall);clearTimeout(h.max);
  kill(h.child);
  if(h.response&&!h.response.destroyed)h.response.destroy();
  h.url='';h.response=null
 }
 function interrupt(t){
   close(t);
   if(probe){probe.abort();probe=null}
 }
 const status=()=>{const h=ref;return h?{active:true,id:h.id,linked:!!h.response,flowing:!!ready(h.m),
   url:h.response?'':h.url,expires:h.response?0:Math.max(0,Math.ceil((h.until-Date.now())/1000)),endsAt:h.endsAt||null,...h.m.tags}:
   {active:false,note:last}};
 function touch(h,ms=6000){clearTimeout(h.stall);h.stall=setTimeout(()=>{if(alive(h))close('节目流长时间没有数据，已断开。')},ms);h.stall.unref()}
 async function start(origin,valid){
   if(ref||probe)fail(409,'已有本机节目源或自检，请先结束当前操作。');
   await guarded();
   if(!valid()||ref||probe)fail(409,'状态已改变，请重新生成本机地址。');
   const h=ref={id:ID(),url:origin+'/program/'+ID()+'.flv',seq:0,m:measure(),until:Date.now()+120000};
   h.deadline=setTimeout(()=>{if(alive(h))close('两分钟未取得连接，地址已作废。')},120000);h.deadline.unref();
   return status()
 }
 function connect(req,res,origin){
   const h=ref;
   if(!h||req.method!=='GET'||req.headers.origin||req.headers['sec-fetch-site']||req.headers.referer||
      req.headers.range&&req.headers.range!=='bytes=0-'||req.url!==h.url.slice(origin.length)||Date.now()>=h.until)return false;
   if(h.response){res.writeHead(409);res.end();return true}
   clearTimeout(h.deadline);h.response=res;const failed=()=>{if(alive(h))close('编码器离开或数据异常，请重新生成地址。')};
   res.on('close',failed);res.on('error',failed);
   res.writeHead(200,{'Content-Type':'video/x-flv','Accept-Ranges':'none','Connection':'close'});res.flushHeaders();touch(h,12000);
   h.endsAt=Date.now()+connectedLifetime;
   h.max=setTimeout(()=>{if(alive(h))close('本次本机节目源达到两小时安全上限。')},connectedLifetime);h.max.unref();
   return true
 }
 async function chunk(id,seq,buf,valid){
   const h=ref;
   if(!alive(h)||!h.response||id!==h.id||!one(id)||!valid())fail(409,'没有有效的本机节目源。');
   if(seq!==String(h.seq)||h.reading||buf.length<1||buf.length>1600000){close('节目数据次序异常，已断开。');fail(422,'节目数据次序异常。')}
   h.reading=true;
   try{
     if(h.seq++===0){
      if(buf.length<4||buf.readUInt32BE(0)!==0x1a45dfa3)throw Error();
      await guarded();if(!alive(h)||!valid())throw Error();
      const p=h.child=engine(['-protocol_whitelist','pipe','-threads','2','-probesize','1500000','-analyzeduration','380000','-f','webm','-i','pipe:0',
       '-vf',"scale='if(gt(iw,ih),1280,720)':'if(gt(iw,ih),720,1280)':flags=fast_bilinear,setsar=1",...codec,...mux,'pipe:1']);
      const failChild=()=>{if(alive(h))close('本机转码失败，节目源已断开。')};
      p.on('error',failChild);p.on('exit',failChild);p.stdin.on('error',failChild);p.stdout.on('error',failChild);
      p.stdout.on('data',b=>{
       if(!alive(h))return;
       try{
         h.m.push(b);if(h.response.writableLength>2400000)throw Error();
         h.response.write(b)
       }catch{failChild()}
      })
     }
     if(!alive(h)||!h.child?.stdin?.writable||h.child.stdin.writableLength>2000000)throw Error();
     h.child.stdin.write(buf);touch(h);return status()
   }catch{if(alive(h))close('未通过本机转码检查。');fail(409,'未通过本机转码检查，已断开。')}
   finally{h.reading=false}
 }
 // Synthetic test bars and a quiet sine tone, never the desk, microphone or user media.
 async function roundtrip(valid){
   if(ref||probe)fail(409,'请先停止上一项本机接线。');
   const job=probe=new AbortController(),state=()=>!job.signal.aborted&&valid()&&probe===job;
   let rx,tx,reserve;
   try{
     await guarded();if(!state())throw Error();
     reserve=createServer();reserve.listen(0,'127.0.0.1');await once(reserve,'listening');
     const port=reserve.address().port;await new Promise(ok=>reserve.close(ok));
     if(!state())throw Error();
     const dest='rtmp://127.0.0.1:'+port+'/live/test';
     const launch=args=>{
       const p=engine(args,{timeout:11500,signal:job.signal});p.on('error',()=>{});p.stdin.end();return p
     };
     const metrics=measure();let invalid=false;
     rx=launch(['-listen','1','-timeout','6','-protocol_whitelist','rtmp,tcp','-analyzeduration','380000','-i',dest,
       '-map','0:v:0','-map','0:a:0','-c','copy',...mux,'pipe:1']);
     const rxDone=new Promise(done=>rx.on('close',done));
     rx.stdout.on('data',b=>{try{metrics.push(b)}catch{invalid=true}});
     await shortWait(420);
     if(!state()||rx.exitCode!==null)throw Error();
     tx=launch(['-f','lavfi','-i','testsrc2=s=720x1280:r=30:d=3[out0];sine=f=512:r=48000:d=3[out1]',
       ...codec,...mux,'-protocol_whitelist','rtmp,tcp',dest]);
     const txDone=new Promise(done=>tx.on('close',done));
     const [code]=await Promise.all([txDone,rxDone]);
     if(!state()||code!==0||invalid||!ready(metrics)||metrics.tags.video<75||metrics.tags.audio<110)throw Error();
     return {ok:true,local:true,synthetic:true,...metrics.tags}
   }catch(e){
     if(e instanceof PublicError)throw e;
     fail(503,'本机 RTMP 自检未通过或已取消，没有向平台发送。请检查 FFmpeg 或用独立节目窗。')
   }finally{
     try{if(reserve?.listening)reserve.close()}catch{}
     kill(tx);kill(rx);if(probe===job)probe=null
   }
 }
 return {connect,status,interrupt,chunk,async handle(op,data,{origin,valid}){
   if(op==='status'&&!Object.keys(data).length)return status();
   if(op==='stop'&&Object.keys(data).length===1&&one(data.id)){
     if(ref&&data.id!==ref.id)fail(409,'当前节目源已更换。');
     close();return status()
   }
   if(!valid()||Object.keys(data).length!==1||data.confirmed!==true)fail(409,'请先确认仅在本机使用。');
   if(op==='probe')return roundtrip(valid);
   if(op==='start')return start(origin,valid);
   fail(422,'不支持这种本机操作。')
 }}
}
