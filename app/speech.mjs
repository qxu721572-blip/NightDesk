import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
// No browser-provided command, script, file path, key, SSML, URL or shell argument.
export async function windowsVoice(text,signal){
 if(process.platform!=='win32'||signal.aborted)throw Error('unavailable');
 const path=fileURLToPath(new URL('./LocalVoice.exe',import.meta.url));
 const digest=createHash('sha256').update(readFileSync(path)).digest('hex');
 if(digest!=='591b33f5733a5be9d9b1736b772f8d8cdff90e5210af79716827103828be7e47')throw Error('unexpected helper');
 const env={};for(const k of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramFiles','ProgramData','COMSPEC','SystemDrive','ProgramFiles(x86)'])if(process.env[k])env[k]=process.env[k];
 const data=await new Promise((resolve,reject)=>{
   const child=spawn(path,[],{stdio:['pipe','pipe','ignore'],windowsHide:true,env,signal,timeout:8000});
   let size=0;const chunks=[];
   child.on('error',reject);child.stdin.on('error',reject);
   child.stdout.on('data',b=>{size+=b.length;if(size>480800){child.kill();reject(Error('over budget'));return}chunks.push(b)});
   child.on('close',code=>{if(code!==0||signal.aborted)reject(Error('not available'));else resolve(Buffer.concat(chunks))});
   child.stdin.end(Buffer.from(text,'utf8').toString('base64')+'\n','ascii')
 });
 if(data.length<44||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WAVE')throw Error('not wav');
 let at=12,rate=0,bytes=0;
 while(at+8<=data.length){
   const id=data.toString('ascii',at,at+4),length=data.readUInt32LE(at+4);at+=8;
   if(at+length>data.length)throw Error('truncated');
   if(id==='fmt '&&length>=16){if(data.readUInt16LE(at)!==1||data.readUInt16LE(at+2)!==1||data.readUInt16LE(at+14)!==16)throw Error('not PCM');rate=data.readUInt32LE(at+8)}
   if(id==='data')bytes=length;
   at+=length+(length%2)
 }
 if(rate<16000||rate>48000||bytes<rate*.12||bytes>10*rate)throw Error('unsupported voice data');
 return {audio:data.toString('base64'),seconds:bytes/rate}
}