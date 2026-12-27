import {randomBytes} from 'node:crypto';
import {appendFile,writeFile,readFile,copyFile,constants,readdir,lstat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {join} from 'node:path';
import {PublicError} from './assist.mjs';
import {workspace,maxFile,prepareFiles,releaseFiles,prepareResult} from './face-media.mjs';
import {mediaKit,faceTask} from './mediakit.mjs';

const fail=(message,status=409)=>{throw new PublicError(message,status)};
const sizeOK=n=>Number.isSafeInteger(n)&&n>0&&n<=maxFile;
export function cloudStudio(folder,options){
 const provider=mediaKit(options),receipt=join(folder,'最近任务.txt');
 let active;
 async function clear(){
  const job=active;
  if(!job)return;
  active=null;job.key=null;job.stop.abort();
  if(job.work)await job.work.catch(()=>{}); // Operation errors go to the original caller.
  await releaseFiles(job.paths)
 }
 function reset(){
  if(!active)return;
  clear().catch(()=>console.error('云端预制临时文件未清完，请检查 E 盘云端换脸目录。'))
 }
 function status(job){
  return {id:job.id,phase:job.phase,task:job.task,plan:job.plan,saved:job.saved}
 }
 async function operate(job,action,data,ctx){
  const {signal}=job.stop;
  const {headers,valid,unlock}=ctx;
  function guard(){
   if(!valid()||job!==active||signal.aborted)fail('主控已改变或预制已停止，请检查已有任务。')
  }
  const key=()=>{
   const {sealed,...settings}=data;
   try{return unlock(sealed,'face-'+action,settings).media}
   catch{fail('无法读取本次 AI MediaKit 密钥，请重新输入。',403)}
  };
  if(action==='begin'||action==='recover'){
   if(action==='begin'){
    if(!sizeOK(data.video)||!sizeOK(data.photo)||typeof data.short!=='boolean')fail('请选择 MP4 和 JPG 或 PNG，单个文件不能超过 5 GB。',422);
    job.limits={video:data.video,photo:data.photo};job.written={video:0,photo:0};
    job.short=data.short;job.phase='input'
   }else{
    if(!faceTask(data.task))fail('请填写完整的火山引擎视频人脸融合任务号。',422);
    job.key=key();job.task=data.task;job.phase='running'
   }
   job.paths=await workspace(folder);
   return
  }
  const {paths}=job;
  if(action==='chunk'&&job.phase==='input'){
   const part=headers['x-face-part'];
   if(!['photo','video'].includes(part)||String(job.written[part])!==headers['x-face-offset']||
      !data.length||job.written[part]+data.length>job.limits[part])fail('文件分段顺序或长度不符，请重新选择素材。',422);
   await appendFile(paths[part],data,{flag:job.written[part]?'a':'wx'});
   job.written[part]+=data.length;return
  }
  if(action==='prepare'&&job.phase==='input'){
   if(['video','photo'].some(k=>job.written[k]!==job.limits[k]))fail('本机素材尚未接收完整。');
   job.phase='checking';
   job.plan=await prepareFiles(paths,job.short,signal);
   job.phase='ready';return
  }
  if(['preview','portrait'].includes(action)&&job.plan||action==='result'&&job.saved){
   const file=action==='result'?job.saved:action==='portrait'?paths.portrait:paths.clip;
   ctx.res.writeHead(200,{'Content-Type':action==='portrait'?'image/png':'video/mp4'});
   await pipeline(createReadStream(file),ctx.res,{signal});return
  }
  if(action==='submit'&&job.phase==='ready'){
   if(headers['x-cost-confirmed']!=='face-swap-video'||data.consent!==true||data.authorized!==true||
      data.estimate!==job.plan.estimate)fail('请核对本次预估费用，并确认素材授权和上传计费。',403);
   const secret=key();
   job.phase='uploading';
   try{
    job.task=await provider.submit(paths,secret,job.id,signal,()=>{guard();job.phase='submitting'});
    await writeFile(receipt,job.task+'\n',{encoding:'utf8',flush:true});
    guard();job.key=secret;job.phase='running'
   }catch(e){
    if(job.task)fail('任务已提交，请记下 '+job.task+' 并用任务号取回，勿重复付费。');
    if(job.phase==='submitting')fail('提交结果未确认。请到火山引擎检查任务记录，勿直接重提。',502);
    if(e instanceof PublicError)throw e;
    fail('上传中断，未发起换脸任务，素材可能已部分上传。请核对网络和服务权限。',502)
   }
   return
  }
  if(action==='query'&&job.phase==='running'){
   try{
    if(!await provider.query(job.task,job.key,paths.result,signal))return;
    job.key=null;
    await prepareResult(paths,signal);
    guard();
    const dest=join(folder,job.task+'.mp4');
    await copyFile(paths.finished,dest,constants.COPYFILE_EXCL);
    job.saved=dest;job.phase='done'
   }catch(e){
    job.key=null;job.phase='interrupted';
    if(e instanceof PublicError)throw e;
    if(e.code==='EEXIST')fail('已有同任务成片，请从 E 盘云端换脸目录载入，不会覆盖。');
    fail('取回中断。请检查网络和 E 盘空间，用原任务号继续取回。',502)
   }
   return
  }
  fail('本次步骤已完成或已失效，请检查当前任务。')
 }
 async function run(action,data,ctx){
  if(action==='last'){
   let latest;
   try{
    for(const name of await readdir(folder)){
     if(!name.endsWith('.mp4')||!faceTask(name.slice(0,-4)))continue;
     const path=join(folder,name),file=await lstat(path);
     if(file.isFile()&&sizeOK(file.size)&&(!latest||file.mtimeMs>latest.time))latest={path,time:file.mtimeMs}
    }
   }catch(e){if(e.code!=='ENOENT')throw e}
   if(!latest)fail('还没有已取回的成片。也可以直接选择本机视频。',404);
   if(!ctx.valid())fail('请回到暂停的直播主控。');
   ctx.res.writeHead(200,{'Content-Type':'video/mp4'});
   return pipeline(createReadStream(latest.path),ctx.res)
  }
  if(action==='recent'){
   let task='';
   try{task=(await readFile(receipt,'utf8')).trim()}catch(e){if(e.code!=='ENOENT')throw e}
   return {task:faceTask(task)?task:'',folder}
  }
  if(action==='begin'||action==='recover'){
   if(active)fail('已有预制操作，请先结束当前操作。');
   active={id:randomBytes(18).toString('base64url'),stop:new AbortController()}
  }else if(!active||active.id!==(action==='chunk'?ctx.headers['x-face-id']:data.id))fail('本机预制会话已结束。');
  if(action==='release'){await clear();return {ok:true}}
  const job=active;
  if(job.work)fail('正在处理，请勿重复操作。');
  job.work=operate(job,action,data,ctx);
  try{
   await job.work;
   if(job!==active||!ctx.valid())fail('预制已停止，已提交的任务可按任务号取回。');
   return status(job)
  }catch(e){
   if(job===active&&['begin','recover','prepare'].includes(action))reset();
   if(e instanceof PublicError)throw e;
   fail('本机预制中断，请检查文件、E 盘工作目录和主控状态。',503)
  }finally{job.work=null}
 }
 return {run,reset}
}
