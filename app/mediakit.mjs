// MediaKit REST. Never send the API key with a signed file transfer or return a signed URL to a page.
import {stat} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {dispatch} from './network.mjs';
import {PublicError} from './assist.mjs';
import {maxFile} from './face-media.mjs';

const origin='https://mediakit.cn-beijing.volces.com/api/v1';
const failure=(message,status=502)=>{throw new PublicError(message,status)};
export const faceTask=id=>typeof id==='string'&&/^amk-tool-face-swap-video-[a-zA-Z0-9_-]{1,120}$/.test(id);
function signed(value){
 let url;
 try{url=new URL(value)}catch{failure('火山引擎没有返回有效的文件地址。')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||
   !/\.(?:volces\.com|volcvod\.com|volcvideo\.com)$/.test(url.hostname))failure('文件地址不在已核对的火山引擎域名内，已停止传输。');
 return url.href
}
function apiFailure(status){
 if(status===401||status===403)failure('请检查 AI MediaKit 密钥、服务开通状态和权限。');
 if(status===429)failure('火山引擎请求过于频繁，请稍后再操作。');
 failure('火山引擎未接受请求，请核对服务状态、用量和素材。')
}
export function mediaKit({transport,resolver}={}){
 const network={provider:'mediakit',cap:256*1024,transport,resolver};
 async function request(path,key,payload,signal){
  const headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'};
  const response=await dispatch(origin+path,{method:payload?'POST':'GET',headers,body:JSON.stringify(payload),
   signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])},network);
  if(!response.ok)apiFailure(response.status);
  const body=await response.json();
  if(body?.success!==true)apiFailure(response.status);
  return body
 }
 async function upload(file,type,key,signal){
  const {result}=await request('/tools-sync/request-media-upload-url',key,{},signal);
  if(result?.method!=='PUT'||typeof result.file_id!=='string'||!/^mediakit:\/\/\S+$/.test(result.file_id)||
    !Array.isArray(result.upload_headers))failure('未取得可用的上传凭证。');
  const headers={'content-type':type};
  for(const {key:name,value} of result.upload_headers){
   if(typeof name!=='string'||typeof value!=='string'||!/^[\w-]+$/.test(name)||
    /^(?:host|authorization|cookie|proxy-authorization|connection|content-length|transfer-encoding|upgrade)$/i.test(name)||/[\r\n]/.test(value))
     failure('上传地址要求的请求头不受支持。');
   headers[name.toLowerCase()]=value
  }
  const {size}=await stat(file);
  const res=await dispatch(signed(result.upload_url),{method:'PUT',headers,upload:{file,size},
   signal:AbortSignal.any([signal,AbortSignal.timeout(30*60000)])},network);
  if(!res.ok)failure('云端文件上传未完成，尚未创建换脸任务。');
  return result.file_id
 }
 async function submit(files,key,token,signal,mark){
  const video_url=await upload(files.clip,'video/mp4',key,signal);
  const target_face_url=await upload(files.portrait,'image/png',key,signal);
  signal.throwIfAborted();
  mark();
  const result=await request('/tools/face-swap-video',key,{video_url,face_mappings:[{target_face_url}],client_token:token},signal);
  if(!faceTask(result.task_id))failure('未取得有效任务号，请先在火山引擎核对记录，避免重复计费。');
  return result.task_id
 }
 async function query(task,key,file,signal){
  const result=await request('/tasks/'+task,key,undefined,signal);
  if(result.task_id!==task||result.task_type&&result.task_type!=='face-swap-video')failure('回传的任务与本次换脸不符。');
  if(result.status==='running')return false;
  if(result.status==='failed')failure('云端任务失败，请在火山引擎按任务号查看原因。');
  if(result.status!=='completed')failure('任务状态暂时无法确认，请按任务号查询。');
  if(result.expires_at&&result.expires_at*1000<=Date.now())failure('成片下载链接已过期，请在火山引擎核对任务。');
  const timeout=AbortSignal.any([signal,AbortSignal.timeout(30*60000)]);
  const res=await dispatch(signed(result.result?.video_url),{method:'GET',headers:{},download:true,signal:timeout},network);
  const length=Number(res.headers.get('content-length'));
  if(!res.ok||!res.body||length>maxFile||!['identity',null].includes(res.headers.get('content-encoding'))){
   await res.body?.cancel();failure('成片下载失败，请检查链接有效期和文件大小。')
  }
  let size=0;
  await pipeline(res.body,async function*(stream){
   for await(const chunk of stream){
    if((size+=chunk.length)>maxFile)failure('云端成片超出 5 GB。');
    yield chunk
   }
  },createWriteStream(file,{flags:'wx'}),{signal:timeout});
  if(!size||length&&length!==size)failure('未完整收到成片，请按任务号重新取回。');
  return true
 }
 return {submit,query}
}
