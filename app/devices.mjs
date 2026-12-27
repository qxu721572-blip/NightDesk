import {spawn,execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {PublicError} from './assist.mjs';

export function captureDevices(root){
 const publisher=join(root,'virtual','NightDeskPublisher.exe');
 const setup=join(root,'..','..','注册虚拟设备.exe');
 let current;
 function check(){
  if(!existsSync(publisher)||!existsSync(setup))return Promise.resolve({registered:false,reason:'请使用完整的虚拟设备预览版。'});
  return new Promise(resolve=>execFile(setup,['--check'],{windowsHide:true,timeout:3000},error=>{
   resolve({registered:!error,reason:error?(error.code===2?'请运行预览目录中的「注册虚拟设备」。':'无法确认设备注册，请检查原安装目录。'):''})
  }))
 }
 function stop(id){
  const s=current;
  if(!s||id!==undefined&&s.id!==id)return;
  current=null;clearInterval(s.timer);s.child.stdin.end();
 }
 async function start({camera,mic,width},valid){
  if(typeof camera!=='boolean'||typeof mic!=='boolean'||(!camera&&!mic)||![1280,720].includes(width))
   throw new PublicError('请选择设备和支持的画幅。',400);
  const state=await check();
  if(!state.registered)throw new PublicError(state.reason,409);
  if(current||!valid())throw new PublicError('请检查主控状态或先停止已有输出。',409);
  const flags=Number(camera)+2*Number(mic);
  const child=spawn(publisher,[String(flags),String(width)],{windowsHide:true,stdio:['pipe','pipe','ignore']});
  const s=current={child,id:randomUUID(),camera,mic,pending:0,at:Date.now()};
  child.stdin.on('error',()=>stop(s.id));
  child.on('exit',()=>stop(s.id));
  s.timer=setInterval(()=>{if(Date.now()-s.at>3000)stop(s.id)},500);
  s.timer.unref();
  await new Promise((resolve,reject)=>{
   const failure=code=>{
    stop(s.id);
    reject(new PublicError(code===3?'另一窗口正在发送，请先停止该路输出。':'本机设备发送程序未能启动。',503))
   };
   child.once('error',failure);
   child.once('exit',failure);
   child.stdout.once('data',bytes=>{
    if(!bytes.toString().startsWith('READY'))return failure();
    child.off('exit',failure);
    resolve()
   })
  });
  if(current!==s||!valid()){stop(s.id);throw new PublicError('主控状态已改变。',409)}
  return {id:s.id}
 }
 async function push(id,kind,bytes){
  const s=current;
  if(!s||s.id!==id)throw new PublicError('虚拟设备已断开，请检查主控与设备状态。',409);
  const video=kind==='video';
  if(video?(!s.camera||bytes.length<4||bytes.readUInt16BE(0)!==0xffd8):(!s.mic||!bytes.length||bytes.length%3840))
   throw new PublicError('设备数据格式不正确。',400);
  if(s.pending>=5)throw new PublicError('本机发送速度不足，已停止输出。',429);
  s.pending++;s.at=Date.now();
  const header=Buffer.alloc(8);
  header.writeUInt32LE(video?1:2);header.writeUInt32LE(video?bytes.length:3840,4);
  const parts=[];
  if(video)parts.push(header,bytes);
  else for(let i=0;i<bytes.length;i+=3840)parts.push(header,bytes.subarray(i,i+3840));
  try{
   await new Promise((resolve,reject)=>{
    s.child.stdin.write(Buffer.concat(parts),e=>e?reject(e):resolve())
   })
  }catch{stop(id);throw new PublicError('本机设备发送程序已退出。',503)}
  finally{s.pending--}
  return {ok:true}
 }
 return {check,start,stop,push}
}
