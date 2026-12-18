// One short turn per process. No service, model cache, chat history or provider keys.
import {stripVTControlCharacters} from 'node:util';
import {spawn} from 'node:child_process';
import {readdir,stat} from 'node:fs/promises';
import {freemem} from 'node:os';
import {fileURLToPath} from 'node:url';
import {PublicError} from './assist.mjs';
import {cpuFiles,desktopEnv,verifyFiles,models} from './local-components.mjs';
import {welcomeLine,needsHuman,reviewable} from './public/providers.mjs';

import {formatFor} from './public/skill-plan.mjs';
const instruction='对听众说一句简短的中文回应，限二十字。不许复述，不猜剧情，不编信息，不许诺。只输出回应，不合适就写略过。';
const runFlags=['--offline','-c','512','-n','42','-t','4','-b','64','-ub','64','--no-warmup','--no-repack','--no-display-prompt','--simple-io','--no-escape','--conversation','--single-turn','--temp','0','-sys'];
const unsupported='本机模型未能完成，检查组件和可用内存。没有转到在线服务。';

export function createLocalModel(root=new URL('../本机模型/',import.meta.url)){
 const exe=new URL('llama-completion.exe',root);
 let busy=false;
 async function status(){
   const available=[];
   if(process.platform==='win32'){
     try{
       const names=await readdir(root);
       if(Object.keys(cpuFiles).every(file=>names.includes(file))){
         for(const [key,m] of Object.entries(models)){
           if(names.includes(m.file)&&(await stat(new URL(m.file,root))).size===m.bytes)available.push(key)
         }
       }
     }catch(err){if(err.code!=='ENOENT')throw new PublicError('无法读取本机模型目录，请检查访问权限。',503)}
   }
   return {available,busy,freeMiB:Math.floor(freemem()/1048576)}
 }
 async function prepare(key,signal){
   if(!Object.hasOwn(models,key))throw new PublicError('请选择省内存或标准档。',400);
   const m=models[key];
   await verifyFiles(root,{...cpuFiles,[m.file]:m.sha},signal);
   // llama.cpp enumerates processor plugins alongside the executable.
   if((await readdir(root)).some(n=>/^ggml-.*\.dll$/i.test(n)&&!Object.hasOwn(cpuFiles,n)))
     throw new PublicError('本机模型目录混入其他运行库，请用独立的完整组件。',503);
   return m
 }
 async function generate(key,text,signal,format){
   if(busy)throw new PublicError('本机模型正在生成上一句。',409);
   if(!reviewable(text)||needsHuman(text))return '';
   busy=true;
   try{
     const m=await prepare(key,signal);
     signal.throwIfAborted();
     const result=await new Promise((resolve,reject)=>{
       const show=formatFor(format);
       const child=spawn(fileURLToPath(exe),['-m',m.file,...runFlags,'你是'+show.name+'主持。'+show.guide+instruction],{
         cwd:root,stdio:['pipe','pipe','ignore'],windowsHide:true,env:desktopEnv(),signal,timeout:8000
       });
       let content='';
       child.stdout.setEncoding('utf8');
       child.stdout.on('data',part=>{content+=part;if(content.length>1024)child.kill()});
       child.on('error',reject);child.stdin.on('error',reject);
       child.on('close',code=>code===0?resolve(content):reject(Error('local inference')));
       child.stdin.end(text+'\n')
     });
     const line=stripVTControlCharacters(result).replace(/^\s*>\s*/,'').replace(/\s*\[end of text\]\s*$/,'').trim();
     if(!welcomeLine(line)||needsHuman(line)||/略过|暂不回应|故事里|结局|包治|安眠药|医生|主播说|给你讲|我是|一定会|我是人|给你播|你的昵称/.test(line))return '';
     return line
   }catch(e){
     if(signal.aborted)throw new PublicError('本机接话已取消。',409);
     if(e instanceof PublicError)throw e;
     throw new PublicError(unsupported,503)
   }finally{busy=false}
 }
 return {status,prepare,generate}
}
