import {inspectFilm} from './movies.mjs';
import {timestamps,mapClips,parsePack,storyManifest} from './packs.mjs';
// Stories, phrases and JSON packs stay in this browser. Video packs use the local role library.
const DB='evening-stories-01',PREF='evening-prefs-01';
// Disk protection is independent of the IndexedDB transaction. A browser
// refusal is visible in the library and does not discard a successful import.
let reportStorage=()=>{},requested=false;
export async function watchStorage(report){
 reportStorage=report;
 const storage=globalThis.navigator?.storage;
 if(!storage?.persisted){report('当前浏览器不支持长期保存');return}
 try{
   const held=await storage.persisted();
   if(!requested)report(held?'本机已获长期保存':'本机保存 · 请保留原件');
   if(held)requested=true
 }catch{if(!requested)report('无法确认长期保存 · 请备份')}
}
async function protectLibrary(){
 if(requested)return;
 requested=true;
 const storage=globalThis.navigator?.storage;
 if(!storage?.persist){reportStorage('不支持长期保存 · 请备份');return}
 try{reportStorage(await storage.persist()?'本机已获长期保存':'未获长期保存 · 请备份')}
 catch{reportStorage('长期保存申请失败 · 请备份')}
}
export function prefs(){try{return JSON.parse(localStorage.getItem(PREF))||{}}catch{return {}}}
export function remember(value){try{localStorage.setItem(PREF,JSON.stringify(value));return true}catch{return false}}
export async function library(method='getAll',value){
 if(method==='put')void protectLibrary();
 const db=await new Promise((ok,bad)=>{
   const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('assets',{keyPath:'id'});
   req.onsuccess=()=>ok(req.result);req.onerror=()=>bad(req.error)
 });
 try{return await new Promise((ok,bad)=>{
   const tx=db.transaction(['assets'],['getAll','get'].includes(method)?'readonly':'readwrite'),s=tx.objectStore('assets');
   const req=method==='getAll'?s.getAll():method==='get'?s.get(value):method==='delete'?s.delete(value):s.put(value);
   tx.oncomplete=()=>ok(req.result);tx.onabort=()=>bad(tx.error);tx.onerror=()=>bad(tx.error)
 })}finally{db.close()}
}
// A cue is metadata. No trimming, re-encoding or upload. Require quiet on all channels.
export function pausePoints(buffer){
 const step=Math.max(1,Math.round(buffer.sampleRate*.02)),duration=buffer.duration;
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
 const points=[0];
 let start=-1,heard=false;
 for(let i=0;i<buffer.length;i+=step){
   let quiet=true;const end=Math.min(i+step,buffer.length);
   for(const data of channels){
     let power=0;for(let j=i;j<end;j++)power+=data[j]*data[j];
     if(power>(end-i)*.00003162){quiet=false;break}
   }
   if(quiet){if(heard&&start<0)start=i;continue}
   heard=true;
   if(start<0)continue;
   const middle=Math.round((start+i)/2)/buffer.sampleRate;
   if((i-start)/buffer.sampleRate>=.5&&middle-points.at(-1)>=10&&duration-middle>=3&&points.length<120)points.push(middle);
   start=-1
 }
 points.push(duration);
 return points
}
// Film duration comes from the native media timeline. Decoded audio is used only to locate pauses.
export const filmFile=file=>/\.(mp4|m4v|mov|webm)$/i.test(file.name);
export const scanFilm=(file,seconds)=>file.size<=96*1024*1024&&seconds<=1200;
async function assembleFilm({list,id,title,manifest,cuts,lines,autoPauses},sound){
 if(list.length!==1||!filmFile(list[0]))throw Error('一篇原声故事视频需要一个 MP4、WebM、MOV 或 M4V 文件。');
 const file=list[0],key=id+':0';
 const {duration}=await inspectFilm(file,true);
 let clips;
 if(manifest){
   clips=mapClips(manifest,new Map([[file.name,{duration,key}]]))
 }else{
   let points=timestamps(cuts,duration);
   if(autoPauses&&!lines.length&&!cuts.trim()&&scanFilm(file,duration)){
     let audio;
     try{audio=await sound.decode(await file.arrayBuffer())}
     catch{throw Error('无法分析原片的声音。请关闭自动找停顿，或在「管理录音」手动填写停顿点。')}
     points=[0,...pausePoints(audio).slice(1,-1).filter(n=>n<duration),duration]
   }
   if(lines.length>=points.length)throw Error('字幕行数多于段数，请核对停顿点');
   clips=points.slice(0,-1).map((start,i)=>({key,file:file.name,start,duration:points[i+1]-start,
     caption:lines[i]?.trim()||'第 '+(i+1)+' 段',action:'listen',canReply:true}))
 }
 const story={id,title:(manifest?.title||title.trim()||file.name.replace(/\.[^.]+$/,'')).slice(0,40),
   source:'film',clips,author:manifest?.author||'本机导入',rights:manifest?.license||'本机原声视频 · 使用前请核实授权'};
 if(!manifest)storyManifest(story);
 return {entry:{id,kind:'local-story',story,files:list},buffers:[]}
}

export async function assemble({files,title,cuts,captions,manifest,autoPauses=false,video=false},sound){
 const list=Array.from(files).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}));
 const id=/^s-[0-9a-f]{20}$/.test(manifest?.id)?manifest.id:'s-'+crypto.randomUUID().replaceAll('-','').slice(0,20);
 const lines=captions.trim()?captions.trim().split(/\r?\n/):[];
 if(lines.some(l=>l.length>130))throw Error('单条字幕请控制在 130 字内');
 if(manifest?.video||(!manifest&&video))return assembleFilm({list,id,title,manifest,cuts,lines,autoPauses},sound);
 if(!list.length||list.length>60||list.reduce((a,b)=>a+b.size,0)>96*1024*1024)throw Error('请选择 1–60 条音频，总大小不超过 96 MB');
 if(list.length>1&&cuts.trim())throw Error('多文件按照每条一段，请清空手动停顿点');
 const media=new Map(),buffers=[];
 let bytes=0;
 for(const [i,item] of list.entries()){
   if(media.has(item.name)||!/\.(wav|mp3|ogg|flac|aac|m4a|webm)$/i.test(item.name))throw Error('请检查音频扩展名或重复文件名');
   const key=id+':'+i,b=await sound.decode(await item.arrayBuffer());
   bytes+=b.length*b.numberOfChannels*4;if(bytes>230*1024*1024)throw Error('解码后超过 230 MB，请按篇分组导入');
   media.set(item.name,{duration:b.duration,key});buffers.push([key,b])
 }
 let clips;
 if(manifest){clips=mapClips(parsePack(manifest),media)}
 else{
  clips=[];
  for(const [file,m] of media){
    const auto=autoPauses&&list.length===1&&!cuts.trim()&&!captions.trim();
    const points=auto?pausePoints(buffers[0][1]):timestamps(cuts,m.duration);
    for(let j=0;j<points.length-1;j++){
      clips.push({key:m.key,file,start:points[j],duration:points[j+1]-points[j],action:clips.length%3===1?'page':'listen',caption:lines[clips.length]?.trim()||('第 '+(clips.length+1)+' 段'),canReply:true})
    }
  }
  if(lines.length>clips.length)throw Error('字幕行数多于段数，请核对停顿点')
 }
 const story={id,title:(manifest?.title||title.trim()||list[0].name.replace(/\.[^.]+$/,'')).slice(0,40),source:'recording',clips,
  author:manifest?.author||'本机导入',rights:manifest?.license||'本机试播 · 使用前请核实授权'};
 if(!manifest)storyManifest(story);
 return {entry:{id,kind:'local-story',story,files:list},buffers}
}
export async function restoreAudio(entry,sound){
 if(entry.story.source==='film'){sound.films.register(entry);return entry.story}
 const items=entry.files;
 for(const [i,file] of items.entries()){
   const id=entry.id+':'+i;
   if(!sound.buffers.has(id))sound.buffers.set(id,await sound.decode(await file.arrayBuffer()))
 }
 return entry.story
}
// Add only; one transaction so a failed restore cannot partly replace a programme.
export async function putBatch(entries){
 if(!entries.length)return;
 void protectLibrary();
 const db=await new Promise((ok,bad)=>{
   const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('assets',{keyPath:'id'});
   req.onsuccess=()=>ok(req.result);req.onerror=()=>bad(req.error)
 });
 try{return await new Promise((ok,bad)=>{
   const tx=db.transaction(['assets'],'readwrite'),s=tx.objectStore('assets');
   tx.oncomplete=()=>ok();tx.onabort=()=>bad(tx.error||Error('恢复被取消'));tx.onerror=()=>bad(tx.error);
   try{for(const e of entries)s.add(e)}catch(e){tx.abort();bad(e)}
 })}finally{db.close()}
}
