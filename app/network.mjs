// One resolution per explicitly approved request. No registration, discovery, redirects,
// proxy inheritance, IP literals, alternative ports, unverified certificates or stream playback.
import {request} from 'node:https';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {BlockList,isIP} from 'node:net';
import {lookup} from 'node:dns/promises';
import {networkInterfaces} from 'node:os';
import {AZURE_REGIONS,BREEZE_HOST,BEIJING_HOST,beijingSpace,beijingHost} from './public/routes.mjs';
const deny4=new BlockList(),deny6=new BlockList(),public6=new BlockList();
for(const [address,n] of [
 ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
 ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.31.196.0',24],
 ['192.52.193.0',24],['192.88.99.0',24],['192.168.0.0',16],['192.175.48.0',24],
 ['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]
])deny4.addSubnet(address,n);
public6.addSubnet('2000::',3,'ipv6');
for(const [address,n] of [['2001::',23],['2001:db8::',32],['2002::',16],['3ffe::',16],['3fff::',20]])
  deny6.addSubnet(address,n,'ipv6');
export class AddressError extends Error{constructor(){super('网络地址未通过公开地址检查')}}
// A local tunnel can assign a single synthetic IPv4 to an official hostname.
// The preset comes from the server, never from a supplied base URL. Keep SNI and
// hostname verification on the original host. Mixed and on-device answers still fail.
const OFFICIAL={breeze:BREEZE_HOST,deepseek:'api.deepseek.com',openai:'api.openai.com',gemini:'generativelanguage.googleapis.com',eleven:'api.elevenlabs.io',mediakit:'mediakit.cn-beijing.volces.com'};
function supportsTunnel(provider,host){
 if(Object.hasOwn(OFFICIAL,provider||''))return host===OFFICIAL[provider];
 if(provider==='azure')return Object.keys(AZURE_REGIONS).some(r=>host===r+'.tts.speech.microsoft.com');
 if(provider!=='bailian'||typeof host!=='string')return false;
 if(host===BEIJING_HOST)return true;
 const id=beijingSpace(host);
 return !!id&&beijingHost(id)===host
}
export function chooseAddress(rows,interfaces=networkInterfaces(),{host,provider}={}){
 if(!Array.isArray(rows)||!rows.length||rows.length>64)throw new AddressError();
 const mine=new BlockList();
 for(const nic of Object.values(interfaces).flat()){
   const address=nic?.address?.split('%')[0];const f=address&&isIP(address);
   if(f)mine.addAddress(address,f===4?'ipv4':'ipv6')
 }
 for(const row of rows){
   const a=row?.address,f=row?.family;
   if(typeof a!=='string'||a.includes('%')||![4,6].includes(f)||isIP(a)!==f||
      mine.check(a,f===4?'ipv4':'ipv6'))throw new AddressError();
   if(f===4&&rows.length===1&&a.startsWith('198.18.')&&supportsTunnel(provider,host))continue;
   if(f===4?deny4.check(a):!public6.check(a,'ipv6')||deny6.check(a,'ipv6'))throw new AddressError()
 }
 const {address,family}=rows.find(r=>r.family===4)||rows[0];return {address,family}
}
export function pinOptions(host,row){
 const {address,family}=row;
 return {agent:false,family,autoSelectFamily:false,servername:host,rejectUnauthorized:true,
   minVersion:'TLSv1.2',maxHeaderSize:16384,
   lookup(name,options,callback){
     if(name!==host)return callback(new AddressError());
     if(options?.all)return callback(null,[{address,family}]);
     callback(null,address,family)
   }}
}
export function secureTransport(){
 return process.env.NODE_TLS_REJECT_UNAUTHORIZED!=='0'&&process.env.NODE_USE_ENV_PROXY!=='1'&&
  !process.env.NODE_DEBUG?.split(/[\s,]+/).some(s=>/^(?:\*|http\*?|https|tls|net)$/i.test(s))
}
// Discard non-success bodies only after preserving the HTTP status. On Node 24,
// destroying an unread IncomingMessage can emit "aborted" synchronously.
export function readProviderResponse(res,cap,signal){
 return new Promise((resolve,reject)=>{
   res.once('error',reject);
   const status=res.statusCode;
   if(status!==200){
     if(status>=200&&status<600)resolve(new Response(null,{status}));
     else reject(new Error('bad status'));
     res.destroy();return
   }
   const fail=()=>{reject(new Error('incomplete response'));res.destroy()};
   res.once('aborted',()=>reject(new Error('aborted')));
   if((res.headers['content-encoding']||'identity')!=='identity'||Number(res.headers['content-length'])>cap)return fail();
   const pieces=[];let size=0;
   res.on('data',b=>{if((size+=b.length)>cap)return fail();pieces.push(b)});
   res.once('end',()=>{
     if(!res.complete||signal.aborted)return fail();
     try{resolve(new Response(Buffer.concat(pieces),{status:200,headers:{'Content-Type':res.headers['content-type']||''}}))}
     catch{fail()}
   })
 })
}
export async function dispatch(url,options,{transport,resolver,checkHost,cap,provider}){
 const parsed=new URL(url),host=parsed.hostname;
 if(parsed.protocol!=='https:'||parsed.port||parsed.username||parsed.password||parsed.hash||isIP(host)||!host.includes('.'))throw new AddressError();
 const route={host,provider:checkHost?'custom':provider};
 const {signal,body,headers,upload,download}=options;
 signal.throwIfAborted();
 // An in-process testing adapter has no production fallback. Even a missing fake resolver
 // cannot cause a genuine DNS lookup for a simulated custom endpoint.
 if(typeof transport==='function'){
   if(checkHost||resolver){
    if(typeof resolver!=='function')throw new AddressError();
    const row=chooseAddress(await resolver(host),{},route);signal.throwIfAborted();return transport(url,options,row)
   }
   return transport(url,options)
 }
 if(!secureTransport())throw new AddressError();
 const row=chooseAddress(await lookup(host,{all:true,verbatim:true}),networkInterfaces(),route);
 signal.throwIfAborted();
 return new Promise((resolve,reject)=>{
   const req=request(parsed,{...pinOptions(host,row),method:options.method,headers:{...headers,
    ...(upload?{'Content-Length':upload.size}:body===undefined?{}:{'Content-Length':Buffer.byteLength(body)}),'Accept-Encoding':'identity',Connection:'close'},signal},res=>{
     if(download&&res.statusCode===200){
       resolve(new Response(res,{headers:res.headers}));return
     }
     resolve(readProviderResponse(res,cap,signal))
   });
   req.on('error',reject);
   // The hostname still controls TLS SNI, the certificate check and HTTP Host.
   // The socket always dials the single checked address returned by pinOptions.
   if(upload)pipeline(createReadStream(upload.file),req,{signal}).catch(reject);
   else req.end(body)
 })
}
