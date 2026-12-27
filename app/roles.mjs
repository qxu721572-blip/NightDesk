// Only the selected controller may add media. Readers are scoped to its current session.
import {createReadStream,readSync,openSync,closeSync,writeFileSync,appendFileSync,renameSync,unlinkSync,
        mkdirSync,readdirSync,statfsSync,existsSync,lstatSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {randomBytes} from 'node:crypto';
import {MAX_PREFIX,CHUNK,mime,videoId,checkManifest,prefix,parseHeader,sampleId} from './public/rolepack.mjs';
import {PublicError} from './assist.mjs';
const key=()=>randomBytes(20).toString('hex');
const fail=(reason,code=422)=>{throw new PublicError(reason,code)};
function inspect(file,id){
 const stat=lstatSync(file);
 if(!stat.isFile()||stat.isSymbolicLink())throw Error('not a local clip');
 const fd=openSync(file,'r');
 try{
   const buf=Buffer.alloc(MAX_PREFIX),count=readSync(fd,buf,0,buf.length,0);
   const result=parseHeader(buf.subarray(0,count),stat.size);
   if(result.manifest.id!==id)throw Error('invalid identifier');
   for(const {format,start} of result.entries){
     if(readSync(fd,buf,0,12,start)!==12||
       (format==='webm'?buf.readUInt32BE(0)!==0x1a45dfa3:!['ftyp','wide','mdat','moov','free'].includes(buf.toString('ascii',4,8))))throw Error('invalid media type')
   }
   return {...result,size:stat.size}
 }finally{closeSync(fd)}
}
function inspectSet(cast,errors){
 const {entries}=inspect(cast.file,cast.id);
 const takes=new Map(entries.map(clip=>[clip.slot,{file:cast.file,clip}]));
 const greetings={};
 for(const [i,key] of cast.welcomes.entries()){
   // The first greeting is the standard welcome slot. Other takes are independent single-slot packs.
   if(!i){
     if(takes.has('welcome'))greetings[key]='welcome';
     continue
   }
   const slot='welcome-'+(i+1),file=join(dirname(cast.file),slot+'.ndrole');
   try{
     const [clip]=inspect(file,cast.id).entries;
     if(clip.slot!=='welcome')throw Error('wrong take');
     takes.set(slot,{file,clip});greetings[key]=slot
   }catch{errors.push('本机布景的第 '+(i+1)+' 句欢迎动作')}
 }
 return {slots:entries.map(c=>c.slot),takes,greetings}
}
function serve(req,res,file,clip,download){
 const {size,start}=clip;
 let first=0,last=size-1;
 const range=req.headers.range;
 if(range!==undefined){
   const match=/^bytes=(\d*)-(\d*)$/.exec(range);
   if(match){
     first=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
     if(match[1]&&match[2])last=Math.min(last,Number(match[2]))
   }
   if(!match||(!match[1]&&!match[2])||!Number.isSafeInteger(first)||first>last){
     res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return
   }
   res.setHeader('Content-Range','bytes '+first+'-'+last+'/'+size)
 }
 res.setHeader('Content-Type',download?'application/octet-stream':mime[clip.format]);
 if(download)res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(download));
 res.setHeader('Accept-Ranges','bytes');res.setHeader('Content-Length',last-first+1);
 res.statusCode=range?206:200;
 const stream=createReadStream(file,{start:start+first,end:start+last});
 res.once('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
}
export function roleLibrary(folder,sample,cast){
 let token='',pending=null,pair=null;
 const catalog=new Map();
 // Run only once a controller opens the library. A second launcher can fail
 // to bind the port while the first instance is still importing a video.
 function clearPartials(files){
   let failed=0;
   for(const name of files){
     if(!/^\.[0-9a-f]{40}\.part$/.test(name))continue;
     const path=join(folder,name);
     try{if(lstatSync(path).isFile())unlinkSync(path)}
     catch(e){if(e.code!=='ENOENT')failed++}
   }
   return failed
 }
 const file=id=>sample&&id===sampleId?sample:join(folder,id+'.ndrole');
 function cancel(){
   if(pending){
     try{unlinkSync(pending.temp)}catch(e){if(e.code!=='ENOENT')throw e}
     pending=null
   }
 }
 function clear(){
   token='';catalog.clear();pair=null;
   try{cancel()}catch{console.error('角色临时文件未清理，请检查本机数据目录。')}
 }
 const item=info=>({...info.manifest,size:info.size,builtin:!!sample&&info.manifest.id===sampleId,
   setSlots:info.manifest.id===cast?.id?pair?.slots:undefined,
   greetings:info.manifest.id===cast?.id?pair?.greetings:undefined});
 function handle(op,data,req){
   if(op==='list'){
     const errors=[];
     if(sample&&!catalog.has(sampleId)){
       try{catalog.set(sampleId,inspect(sample,sampleId))}catch{errors.push('栖月·窗边夜读.ndrole')}
     }
     const files=existsSync(folder)?readdirSync(folder):[];
     const partials=token?0:clearPartials(files);
     if(!token)token=key();
     for(const name of files){
       if(!name.endsWith('.ndrole'))continue;
       const id=name.slice(0,-7);
       if(!videoId(id)||catalog.has(id))continue;
       try{catalog.set(id,inspect(file(id),id))}catch{errors.push(name)}
     }
     if(cast&&catalog.has(cast.id)&&!pair){
       try{pair=inspectSet(cast,errors)}catch{errors.push('本机布景的角色动作包')}
     }
     return {token,items:Array.from(catalog.values(),item),errors,partials}
   }
   if(!token)fail('请在原主控重新载入视频角色库。',403);
   if(op==='begin'){
     if(pending)fail('另一组视频仍在导入。',409);
     if(data.rights!==true)fail('请先确认视频使用权。');
     let manifest;
     try{manifest=checkManifest(data.manifest)}catch{fail('请核对角色名、视频格式和动作分配。')}
     if(sample&&manifest.id===sampleId||existsSync(file(manifest.id)))fail('这个视频角色已经在素材库里，请直接选择。',409);
     mkdirSync(folder,{recursive:true});
     const header=prefix(manifest),total=manifest.clips.reduce((n,c)=>n+c.size,0);
     const disk=statfsSync(folder);
     if(total+header.length>disk.bavail*disk.bsize)fail('本机素材盘可用空间不够，请释放空间后再导入。',507);
     const id=key(),temp=join(folder,'.'+id+'.part');
     writeFileSync(temp,header,{flag:'wx',mode:0o600});
     pending={id,temp,total,received:0,manifest};
     return {id}
   }
   if(op==='remove'){
     if(sample&&data.id===sampleId)fail('内置视频示例随软件保留。');
     if(!videoId(data.id)||!catalog.has(data.id)||data.confirmed!==true)fail('请先选择要移除的视频角色。');
     unlinkSync(file(data.id));catalog.delete(data.id);return {ok:true}
   }
   const chunk=op==='chunk';
   if(!pending||(chunk?req.headers['x-upload-id']:data.id)!==pending.id)fail('本次视频导入已结束。',409);
   if(op==='cancel'){cancel();return {ok:true}}
   const work=pending;
   if(chunk){
     if(req.headers['x-upload-offset']!==String(work.received)||!data.length||data.length>CHUNK||work.received+data.length>work.total)
       fail('视频分段不完整，请重新导入。',409);
     appendFileSync(work.temp,data);work.received+=data.length;return {ok:true}
   }
   if(op!=='finish')fail('没有该视频操作。',404);
   if(work.received!==work.total)fail('视频尚未保存完整。');
   let info;
   try{info=inspect(work.temp,work.manifest.id)}catch{fail('视频容器不匹配。请用能正常播放的 MP4 或 WebM 原件。')}
   if(existsSync(file(info.manifest.id)))fail('角色已经存在。',409);
   renameSync(work.temp,file(info.manifest.id));pending=null;
   catalog.set(info.manifest.id,info);return item(info)
 }
 function video(path,req,res){
   const parts=path.split('/');
   if(parts.length!==5||!token||parts[2]!==token)return false;
   const role=catalog.get(parts[3]);if(!role)return false;
   // A room-specific take keeps the original role identity and voice bank. Pack downloads always return the original.
   if(parts[4].startsWith('set-')&&cast?.id===parts[3]){
     const take=pair?.takes.get(parts[4].slice(4));
     if(!take)return false;
     serve(req,res,take.file,take.clip);return true
   }
   const download=parts[4]==='pack';
   const clip=download?{size:role.size,start:0}:role.entries.find(e=>e.slot===parts[4]);
   if(!clip)return false;
   const title=download?role.manifest.name.replace(/[:\\/"*?|]/g,'-')+'.ndrole':'';
   serve(req,res,file(role.manifest.id),clip,title);return true
 }
 return {handle,video,clear}
}
