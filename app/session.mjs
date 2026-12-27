// No native prompt. The browser seals the key for this local process before its POST.
import {generateKeyPairSync,privateDecrypt,constants,createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFileSync,mkdirSync,renameSync,writeFileSync,unlinkSync,statSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {binding,validKey} from './public/keys.mjs';
const dir=dirname(fileURLToPath(import.meta.url));
const helper=join(dir,'LocalVault.exe'),digest='FCB2A509F8531B21B0FA7425B6BCC75A1F9BB124CF3C81604047BFFD51866677';
export function sessionChannel(){
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:3072});
 const publicSpki=publicKey.export({format:'der',type:'spki'}).toString('base64');
 function unlock(sealed,operator,rev,op,data){
   if(!sealed||typeof sealed!=='object'||Array.isArray(sealed))throw Error('invalid envelope');
   const entries=Object.entries(sealed);
   if(entries.length<1||entries.length>2)throw Error('invalid fields');
   const values={};
   for(const [field,blob] of entries){
     const allowed=op==='face-submit'||op==='face-recover'?['media']:op==='voices'?['voice']:['text','voice'];
     if(!allowed.includes(field)||typeof blob!=='string'||!/^[A-Za-z0-9+/]{512}$/.test(blob))throw Error('invalid field');
     const plain=privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256',
       oaepLabel:binding(operator,rev,op,data,field)},Buffer.from(blob,'base64'));
     try{
       const value=plain.toString('utf8');
       if(!validKey(value))throw Error('invalid key');
       values[field]=value
     }finally{plain.fill(0)}
   }
   return values
 }
 return {publicSpki,unlock}
}

function transform(mode,input){
 if(process.platform!=='win32'||createHash('sha256').update(readFileSync(helper)).digest('hex').toUpperCase()!==digest)
   throw Error('Windows helper unavailable');
 const result=spawnSync(helper,[mode],{input,windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:5000,maxBuffer:65536,
   env:{SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR,TEMP:process.env.TEMP,TMP:process.env.TMP}});
 if(result.status!==0||!result.stdout?.length)throw Error('Windows account encryption failed');
 return result.stdout
}
// Keep settings and clips outside versioned program files. DPAPI remains the key boundary.
export function dataFolder(parent=join(dir,'..','..')){
 const user=createHash('sha256').update([process.env.USERDOMAIN,process.env.USERNAME].join('\\').toLowerCase()).digest('hex').slice(0,20);
 return join(parent,'夜读电台本机数据',user)
}
export function installedVault(parent=join(dir,'..','..')){
 const places=[parent,join(parent,'夜读电台本机数据','旧版归档')];
 return windowsVault(dataFolder(parent),['0.3.3','0.3.2'].flatMap(version=>
   places.map(home=>({version,folder:join(home,'NightDesk-'+version,'本机设置')}))))
}
export function windowsVault(folder=dataFolder(),legacy=[]){
 const noted=join(folder,'已处理旧版设置');
 const file=join(folder,'services.dpapi');
 function read(){
   let stat;
   try{stat=statSync(file)}catch(e){if(e.code==='ENOENT')return null;throw e}
   if(!stat.isFile()||stat.size<1||stat.size>65536)throw Error('invalid settings');
   const bytes=transform('open',readFileSync(file));
   try{return JSON.parse(bytes.toString('utf8'))}finally{bytes.fill(0)}
 }
 function write(record,createOnly=false){
   const bytes=Buffer.from(JSON.stringify(record));
   let encrypted;
   try{encrypted=transform('seal',bytes)}finally{bytes.fill(0)}
   mkdirSync(folder,{recursive:true});
   if(createOnly)return writeFileSync(file,encrypted,{flag:'wx',mode:0o600,flush:true});
   const staging=join(folder,'.save-'+randomBytes(12).toString('hex')+'.tmp');
   try{
     writeFileSync(staging,encrypted,{flag:'wx',mode:0o600,flush:true});
     renameSync(staging,file)
   }catch(e){
     try{unlinkSync(staging)}catch(cleanup){if(cleanup.code!=='ENOENT')throw cleanup}
     throw e
   }
 }
 function erase(){
   // A deliberate clear must survive upgrades, even while old versions remain intact.
   if(legacy.length){
     mkdirSync(folder,{recursive:true});
     writeFileSync(noted,'1',{flush:true})
   }
   try{unlinkSync(file)}catch(e){if(e.code!=='ENOENT')throw e}
 }
 function previous(){
   if(existsSync(noted))return null;
   for(const old of legacy){
     const book=windowsVault(old.folder).read();
     if(book)return {version:old.version,book}
   }
   return null
 }
 return {read,write,erase,previous}
}
