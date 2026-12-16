// Windows helpers only accept length-delimited images from the authenticated
// local main page. The helper processes have no access to API keys.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {PublicError} from './assist.mjs';
import {windowsVoice} from './speech.mjs';
import {helloLine,welcomeLine} from './public/providers.mjs';

const helpers={
 ProgramWindow:'a095f25b1c0a81cc2221c0a1735f1ebb253bfd8b377493c82b20b38066e103b4',
 MessageReader:'607c8d3959d9f2baebc51c789ba7e48b35c59905873f1bd6b5a90ffa94b5e112'
};
function fail(message,status=409){throw new PublicError(message,status)}
function imagePipe(name,args){
 if(process.platform!=='win32')fail('此功能需要 Windows 桌面版。');
 const path=fileURLToPath(new URL('./'+name+'.exe',import.meta.url));
 let digest;
 try{digest=createHash('sha256').update(readFileSync(path)).digest('hex')}catch{fail('缺少 '+name+'.exe，请重新完整解压软件包。')}
 if(digest!==helpers[name])fail('本机组件校验未通过，请重新完整解压软件包。');
 const env={};
 for(const k of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramFiles','ProgramData','SystemDrive','ProgramFiles(x86)'])if(process.env[k])env[k]=process.env[k];
 const child=spawn(path,args,{stdio:['pipe','pipe','ignore'],windowsHide:name!=='ProgramWindow',env});
 const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
 let pending=null,closed=false;
 const ended=name==='ProgramWindow'?'节目窗已关闭。需要时可以重新打开。':'识别组件已停止。请检查 Windows 简体中文的光学字符识别组件。';
 function close(message=ended){
   if(closed)return;
   closed=true;
   lines.close();
   if(pending){clearTimeout(pending.timer);pending.reject(new PublicError(message,503));pending=null}
   if(child.exitCode===null&&!child.killed)child.kill()
 }
 child.on('error',()=>close());child.on('close',()=>close());child.stdin.on('error',()=>close());
 lines.on('line',line=>{
   if(line==='NO_ZH')return close('请在 Windows 的语言选项中给简体中文安装光学字符识别，再重试。');
   if(!pending||line==='UNAVAILABLE')return close();
   const p=pending;pending=null;clearTimeout(p.timer);p.resolve(line)
 });
 function next(bytes){
   if(closed)fail(ended);
   if(pending)fail('上一次画面尚未处理完成。');
   return new Promise((resolve,reject)=>{
     pending={resolve,reject,timer:setTimeout(()=>close(name==='ProgramWindow'?'节目窗超过 8 秒没有响应，已关闭。':'本机识别超时，请缩小留言选区后再试。'),8000)};
     if(bytes){
       const header=Buffer.alloc(4);header.writeUInt32LE(bytes.length);
       child.stdin.write(header);child.stdin.write(bytes)
     }
   })
 }
 return {next,close,get closed(){return closed}}
}

export function createDesktop(){
 let output=null,reader=null,preparing=null,greeting=null;
 function stopWindow(){output?.close();output=null}
 function stopReader(){reader?.close();reader=null;preparing?.abort();preparing=null}
 function dispose(){stopWindow();stopReader();greeting?.abort();greeting=null}
 async function handle(op,data){
   switch(op){
    case 'open':{
     if(!['landscape','portrait'].includes(data.layout))fail('请选择横屏或竖屏。',400);
     if(output&&!output.closed)fail('已经打开了一个节目窗。');
     if(data.shortSide!==undefined&&![540,720,1080].includes(data.shortSide))fail('请选择列表中的分辨率。',400);
     const host=output=imagePipe('ProgramWindow',data.shortSide?[data.layout,String(data.shortSide)]:[data.layout]);
     const match=/^READY (\d+) (\d+)$/.exec(await host.next());
     if(host!==output||!match){host.close();fail('打开节目窗口失败。')}
     const width=Number(match[1]),height=Number(match[2]);
     const wide=data.layout==='landscape';
     if(data.shortSide&&(width!==data.shortSide*(wide?16/9:1)||height!==data.shortSide*(wide?1:16/9))){stopWindow();fail('系统未能建立所选尺寸，请切换到自适应。')}
     return {width,height}
    }
    case 'frame':{
     if(!output)fail('节目窗未打开。');
     if(data.length<4||data.readUInt16BE(0)!==0xffd8||data.readUInt16BE(data.length-2)!==0xffd9)fail('节目帧格式错误。',400);
     if(await output.next(data)!=='OK')fail('未能显示节目帧。');
     return {ok:true}
    }
    case 'close':stopWindow();return {ok:true};
    case 'startReader':{
     if(reader&&!reader.closed)fail('已在识别。');
     reader=imagePipe('MessageReader',[]);return {ok:true}
    }
    case 'read':{
     if(!reader)fail('请先选择互动消息区，再开始识别。');
     if(data.length<33||data.toString('hex',0,8)!=='89504e470d0a1a0a'||data.toString('ascii',12,16)!=='IHDR'||data.readUInt32BE(16)>1800||data.readUInt32BE(20)>2000)fail('留言区域太大或格式不对，请重新框选。',400);
     const result=await reader.next(data);
     const parts=/^OK (\d+) ([\w+/=]*)$/.exec(result);
     if(!parts)fail('本机识别出错，请重新选区。');
     const messages=[],bands=[];
     const rows=Buffer.from(parts[2],'base64').toString('utf8').split('\n').filter(Boolean);
     for(const row of rows.slice(-16)){
       const [region,text]=row.split('\t');
       if(!text)fail('识别数据不完整，请重新选择消息区。');
       bands.push(region.split(',').map(Number));messages.push(text)
     }
     return {messages,bands,lines:Number(parts[1]),overflow:Math.max(0,rows.length-16)}
    }
    case 'stopReader':stopReader();return {ok:true};
    case 'welcome':{
     if(!welcomeLine(data?.line))fail('欢迎语请用二至三十二个中文字和中文标点，避开联系方式。',400);
     if(greeting)fail('正在准备上一句欢迎语。');
     const work=greeting=new AbortController();
     try{return await windowsVoice(data.line,work.signal)}
     catch{fail('欢迎语未合成。请检查 Windows 慧慧是否可用，或缩短这一句。',503)}
     finally{if(greeting===work)greeting=null}
    }
    case 'hello':{
     if(!reader||reader.closed||preparing)fail('请在识别留言时开启本机问好。');
     const work=preparing=new AbortController();
     try{return await windowsVoice(helloLine,work.signal)}
     catch{fail('未能准备 Windows 慧慧的问候语。仍可识别留言和手动回复。',503)}
     finally{if(preparing===work)preparing=null}
    }
    default:fail('没有该桌面操作。',404)
   }
 }
 return {handle,dispose}
}
