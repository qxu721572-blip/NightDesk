import {library,assemble,putBatch} from './storage.mjs';
import {parsePack,storyManifest,characters,scenes,sceneOnly,blankScene} from './packs.mjs';
import {sampleId,isBackdrop} from './rolepack.mjs';
import {screen} from './providers.mjs';
import {openStill,forgetStill,isStill,scenery} from './stills.mjs';
const track=record=>record.kind==='local-story'||record.kind==='background-audio';
const allowed=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const idOK=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{1,30}$/.test(v);
const MiB=1024*1024,MAX_MEMORY=512*MiB;
const bufferSize=b=>b.length*b.numberOfChannels*4;
function checkDecoded(bytes){requireValue(bytes<=MAX_MEMORY,'录音解码后超过 512 MB。请导出节目单、各篇编排，并保留原声文件。')}
function requireValue(flag,m='恢复包数据无效'){if(!flag)throw Error(m)}
function lineText(v){
 const safe=screen(v);requireValue(safe&&v.length<=52&&safe.text===v.normalize('NFKC')&&!/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(v),'短句字幕须为 1–52 字，不含隐私、网址、指令或联系方式');return v
}
async function fileData(blob){
 const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
 for(let start=0;start<bytes.length;start+=24576)binary+=String.fromCharCode(...bytes.subarray(start,start+24576));
 return {name:blob.name,bytes:btoa(binary)}
}
function readAudio(e){return readFileData(e,false)}
function readFileData(e,photo,video=false){
 requireValue(allowed(e,['name','bytes'])&&typeof e.name==='string'&&/^[^\\/:*?"<>|\u0000-\u001f]{1,255}$/.test(e.name)&&(photo?/\.(jpe?g|png)$/i:video?/\.(mp4|m4v|mov|webm)$/i:/\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i).test(e.name)&&typeof e.bytes==='string'&&e.bytes.length<=66000000,'素材文件名或长度不合法');
 const data=atob(e.bytes);requireValue(btoa(data)===e.bytes&&data.length>0);
 const bytes=new Uint8Array(data.length);
 for(let i=0;i<bytes.length;i++)bytes[i]=data.charCodeAt(i);
 return new File([bytes],e.name,{type:'application/octet-stream'})
}
export async function loadPhrase({file,actor,line,id},sound){
 requireValue(idOK(actor)&&/^r-[0-9a-f]{20}$/.test(id),'短句标识无效');
 lineText(line);requireValue(file&&file.size>0&&file.size<=6*1024*1024&&/\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i.test(file.name),'请选择不超过 6 MB 的短录音');
 const buffer=await sound.decode(await file.arrayBuffer());
 requireValue(buffer.duration>=.12&&buffer.duration<=10,'请使用 0.12–10 秒的单句录音');
 return {entry:{id,kind:'recorded-line',key:id,actor,line,file},buffer}
}
async function phraseId(actor,line,bytes){
 const content=new TextEncoder().encode(JSON.stringify([actor,line,bytes]));
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',content));
 return 'r-'+Array.from(hash.slice(0,10),v=>v.toString(16).padStart(2,'0')).join('')
}
// Keep personal recordings and keyword bindings intact. Only substitute an
// old take when its actual file and caption match the supplied fingerprint.
export async function mountWelcomes(bank,sound,phrases,hidden,auth){
 if(!bank.previous.length)return;
 const response=await fetch('/api/desktop/bankWelcome',{method:'POST',cache:'no-store',
   headers:{'Content-Type':'application/json','x-desk-token':auth.owner,'x-operator-proof':auth.operator},body:'{}'});
 if(!response.ok)throw Error('本机欢迎语读取失败。');
 const clips=await loadWelcomePack(await response.blob(),sound);
 bank.welcomeId=clips.keys().next().value;
 const mounted=[];
 for(const [i,{entry,buffer}] of Array.from(clips.values()).entries()){
   const key=entry.id;
   const existing=phrases.find(p=>p.id===key);
   if(hidden.has(key)&&!existing)continue;
   const older=phrases.find(p=>p.id===bank.previous[i]&&p.actor===entry.actor&&p.line===entry.line);
   const before=older&&await phraseId(older.actor,older.line,(await fileData(older.file)).bytes)===older.id?older:null;
   const clip=existing||before||entry;
   mounted.push({clip,buffer,key,virtual:clip===entry})
 }
 for(const {clip,buffer,key,virtual} of mounted){
   clip.bankId=key;
   if(virtual)phrases.push(clip);
   sound.buffers.set(clip.key,buffer)
 }
}
export async function loadWelcomePack(file,sound){
 requireValue(file&&file.size>0&&file.size<=45*MiB,'请选择不超过 45 MB 的 .ndwelcome 原声包。');
 let data;
 try{data=JSON.parse(await file.text())}catch{throw Error('欢迎语包无法读取，请重新选择 .ndwelcome 文件。')}
 requireValue(allowed(data,['type','version','lines'])&&data.type==='nightdesk-welcome'&&data.version===1&&Array.isArray(data.lines)&&data.lines.length>=1&&data.lines.length<=10,'欢迎语包格式有误，请选择含 1–10 句的原声包。');
 const clips=new Map(),actor=sceneOnly.id;
 for(const [i,item] of data.lines.entries()){
   try{
     requireValue(allowed(item,['line','file'])&&typeof item.line==='string','缺少字幕或录音');
     const file=readAudio(item.file);
     const id=await phraseId(actor,item.line,item.file.bytes);
     if(!clips.has(id))clips.set(id,await loadPhrase({id,file,actor,line:item.line},sound))
   }catch(e){throw Error('欢迎语第 '+(i+1)+' 句无法导入。'+e.message)}
 }
 return clips
}
export async function backup(radio,withMedia){
 const raw=await library(),media=raw.filter(a=>track(a)||a.kind==='recorded-line');
 const pictures=raw.filter(a=>a.kind==='still-photo'||scenery(a));
 const files=media.flatMap(a=>track(a)?a.files:[a.file]).concat(pictures.map(x=>x.file));
 requireValue(radio.queue.length<=150,'节目单最多可备份 150 篇。');
 if(withMedia){
   requireValue(!radio.queue.some(s=>s.source==='missing'),'仍有故事缺少录音。请补齐后再做完整备份，或先导出节目单。');
   requireValue(media.length<=100&&raw.filter(a=>['scene','character','still-photo','scene-photo','scene-video'].includes(a.kind)).length<=90,'完整备份最多容纳 100 条录音和 90 个角色或场景包。');
   requireValue(files.reduce((v,f)=>v+f.size,0)<=45*MiB,'完整备份中的录音、视频和图片合计最多 45 MB。请导出节目单和编排，并保留原件。');
   let decoded=0;
   for(const item of media){
     const keys=track(item)?item.files.map((_,i)=>item.id+':'+i):[item.id];
     for(const key of keys){
       if(item.story?.source==='film'){
          requireValue(radio.port.films.items.has(key),'故事视频未载入。');continue
        }
        const b=radio.port.buffers.get(key);
       requireValue(b,'录音未就绪，请先在故事库检查缺失的文件。');
       decoded+=bufferSize(b)
     }
   }
   checkDecoded(decoded)
 }
 const program={type:'night-radio',version:2,actor:radio.actor.id,scene:radio.scene.id,mode:radio.mode,queue:radio.queue.map(s=>s.id),
  point:{index:radio.index,part:radio.part,offset:radio.active?.kind==='story'?radio.position():radio.offset},levels:radio.port.levels(),
  packs:[],recordings:[],includesAudio:withMedia};
 if(withMedia)for(const a of raw){
  if(track(a))program.recordings.push({kind:a.kind,id:a.id,story:storyManifest(a.story),files:await Promise.all(a.files.map(fileData))});
  else if(a.kind==='recorded-line')program.recordings.push({kind:a.kind,id:a.id,line:a.line,actor:a.actor,file:await fileData(a.file)});
  else if(a.kind==='still-photo'||scenery(a))(program.photos??=[]).push({id:a.id,name:a.name,...(a.kind==='scene-video'?{motion:true}:{}),file:await fileData(a.file)});
   else if(['scene','character'].includes(a.kind))program.packs.push(parsePack(a))
 }
 const payload=new Blob([JSON.stringify(program)],{type:'application/json'});
 requireValue(payload.size<68*MiB,'备份文件超过 68 MB，请改用节目单并保留原件。');
 const href=URL.createObjectURL(payload);
 const a=document.createElement('a');a.download=(withMedia?'本机故事备份-':'节目单-')+new Date().toISOString().slice(0,10)+'.json';a.href=href;a.click();
 setTimeout(()=>URL.revokeObjectURL(href),6000)
}
export async function restore(file,{radio,sound,actors,sets,stories,imports,phrases}){
 requireValue(file&&file.size<68*1024*1024,'请选择 68 MB 以内的本机 JSON 备份或节目单');
 let p;try{p=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{throw Error('无效 JSON')}
 requireValue(allowed(p,['type','version','actor','scene','mode','queue','point','levels','packs','recordings','photos','includesAudio'])&&p.type==='night-radio'&&p.version===2&&idOK(p.actor)&&idOK(p.scene)&&['host','listen'].includes(p.mode),'不支持的备份格式');
 requireValue(Array.isArray(p.queue)&&p.queue.length<=150&&p.queue.every(idOK)&&new Set(p.queue).size===p.queue.length);
 const photos=p.photos===undefined?[]:p.photos;
 requireValue(Array.isArray(p.packs)&&Array.isArray(p.recordings)&&Array.isArray(photos)&&p.packs.length+photos.length<=90&&p.recordings.length<=100&&typeof p.includesAudio==='boolean'&&(p.includesAudio||!(p.packs.length+p.recordings.length+photos.length)));
 requireValue(allowed(p.point,['index','part','offset'])&&Number.isSafeInteger(p.point.index)&&Number.isSafeInteger(p.point.part)&&Number.isFinite(p.point.offset)&&p.point.index>=0&&p.point.index<Math.max(1,p.queue.length)&&p.point.part>=0&&p.point.offset>=0&&(p.queue.length>0||!p.point.part&&!p.point.offset));
 requireValue(allowed(p.levels,Object.keys(sound.levels()))&&Object.values(p.levels).every(n=>Number.isFinite(n)&&n>=0&&n<=1),'音量数据无效');
 if(!confirm('将核对本机素材并恢复节目单、角色、进度与音量。保留本机已有同编号素材。不会恢复账户、外部接口或麦克风，也不会自动开始播放。是否继续？'))return false;
 const entries=[],buffers=[],cast=[...actors],backdrops=[...sets],list=[...stories],lines=[...phrases],seen=new Set();
 const used=new Map([...actors,...sets,...stories,...phrases,...imports.values()].map(x=>[x.id,x]));
 const newId=(a)=>{requireValue(idOK(a.id)&&!seen.has(a.id),'恢复包有重复或无效编号');seen.add(a.id)};
 for(const raw of p.packs){
   const a=parsePack(raw);requireValue(a.kind==='character'||a.kind==='scene');newId(a);
   requireValue(!characters.some(v=>v.id===a.id)&&!scenes.some(v=>v.id===a.id),'内置角色和场景不可替换');
   if(used.has(a.id)){requireValue(used.get(a.id).kind===a.kind,'同编号素材类型不一致');continue}
   entries.push(a);(a.kind==='character'?cast:backdrops).push(a)
 }
 const pictures=[];
 for(const photo of photos){
   const backdrop=isBackdrop(photo?.id);
   const motion=photo?.motion===true;
   requireValue(allowed(photo,['id','name','file','motion'])&&(backdrop||!motion&&isStill(photo.id)),'图片素材编号无效');newId(photo);
   if(used.has(photo.id)){requireValue(backdrop?used.get(photo.id).kind===(motion?'scene-video':'scene-photo'):used.get(photo.id).photo,'图片编号冲突');continue}
   const item={kind:motion?'scene-video':backdrop?'scene-photo':'still-photo',id:photo.id,name:photo.name,file:readFileData(photo.file,!motion,motion)};
   pictures.push(item);entries.push(item)
 }
 let decoded=0;
 for(const raw of p.recordings){
  requireValue(raw&&(track(raw)||raw.kind==='recorded-line'));newId(raw);
  if(used.has(raw.id)){requireValue(track(raw)?imports.get(raw.id)?.kind===raw.kind:phrases.some(x=>x.id===raw.id),'素材编号冲突');continue}
  if(track(raw)){
   requireValue(allowed(raw,['kind','id','story','files'])&&/^s-[0-9a-f]{20}$/.test(raw.id)&&raw.story?.id===raw.id&&Array.isArray(raw.files)&&raw.files.length<=60);
   const manifest=parsePack(raw.story);requireValue(manifest.kind==='story');
   if(raw.kind==='background-audio')requireValue(!manifest.video&&raw.files.length===1&&manifest.segments.length===1,'背景音乐应为一条录音。');
   const {entry,buffers:temp}=await assemble({files:raw.files.map(f=>readFileData(f,false,manifest.video)),title:'',cuts:'',captions:'',manifest},sound);
   for(const pair of temp){buffers.push(pair);decoded+=bufferSize(pair[1])}
   entry.kind=raw.kind;
   if(raw.kind==='local-story')list.push(entry.story);
   entries.push(entry)
  }else{
   requireValue(allowed(raw,['kind','id','actor','line','file'])&&(cast.some(a=>a.id===raw.actor)||pictures.some(a=>a.kind==='still-photo'&&a.id===raw.actor)||raw.actor===sceneOnly.id||characters.some(a=>a.id===raw.actor)||raw.actor===sampleId),'短句缺少所属角色');
   const {entry,buffer}=await loadPhrase({...raw,file:readAudio(raw.file)},sound);decoded+=bufferSize(buffer);
   buffers.push([entry.id,buffer]);lines.push(entry);entries.push(entry)
  }
  checkDecoded(decoded)
 }
 let actor=p.actor===sceneOnly.id?sceneOnly:cast.find(v=>v.id===p.actor)||pictures.find(v=>v.kind==='still-photo'&&v.id===p.actor);
 if(!actor&&(p.actor===sampleId||characters.some(a=>a.id===p.actor&&a.id!=='lili')))throw Error('备份使用已移除的内置形象，请在「数字人形象 → 管理」恢复后再导入。');
 if(!actor&&p.actor==='lili'){
   if(!confirm('此备份使用小璃璃，当前电脑没有她的原画。要用晚舟恢复吗？原角色的短句会保留，导入原画后可再切换。'))return false;
   actor=cast.find(v=>v.id==='wanzhou')
 }
 let scene=p.scene===blankScene.id?blankScene:backdrops.find(v=>v.id===p.scene)||pictures.find(v=>scenery(v)&&v.id===p.scene);
 const queue=p.queue.map(id=>list.find(x=>x.id===id));
 requireValue(actor&&scene&&queue.every(Boolean),'缺少角色、场景或录音，请先导入对应素材或完整备份');
 requireValue(!queue.length||p.point.part<=queue[p.point.index].clips.length,'段号超出故事范围');
 if(radio.busy||radio.canSkip||['stopped','manual'].includes(radio.phase))throw Error('请先暂停并处理剩余互动');
 const installed=[];
 try{
   for(const picture of pictures){
     const active=await openStill(picture);
     installed.push(active);
     if(scenery(active)){
       backdrops.push(active);if(scene.id===active.id)scene=active
     }else cast.push(active);
     if(actor.id===active.id)actor=active
   }
   await putBatch(entries)
 }catch(e){for(const a of installed)forgetStill(a.id);throw e}
 for(const [key,b] of buffers)sound.buffers.set(key,b);
 for(const a of entries)if(track(a)){
   if(a.story.source==='film')sound.films.register(a);
   imports.set(a.id,a)
 }
 actors.splice(0,actors.length,...cast);sets.splice(0,sets.length,...backdrops);stories.splice(0,stories.length,...list);phrases.splice(0,phrases.length,...lines);
 if(radio.busy||radio.canSkip||['stopped','manual'].includes(radio.phase))throw Error('素材已存，主控状态变化，未替换当前节目单');
 radio.actor=actor;radio.scene=scene;radio.mode=p.mode;radio.queue=queue;radio.swap=null;radio.auto=false;
 let {index,part,offset}=p.point;
 if(queue.length&&part===queue[index].clips.length){index=(index+1)%queue.length;part=0;offset=0}
 for(const [k,v] of Object.entries(p.levels))sound.level(k,v);
 if(queue.length)radio.cue(index,part,offset);
 else{radio.clearComments();radio.index=radio.part=radio.offset=0;radio.phase='idle';radio.problem=''}
 radio.tell('RESTORED');return true
}
