import {characters} from './packs.mjs';
import {followPose,roomMotion,followsVoice,presenterRoom} from './room-motion.mjs';
import {slots,mime,MAX_PREFIX,CHUNK,parseHeader,motionSlot,formatSize,resolveMotion,requestedMotion} from './rolepack.mjs';

const $=id=>document.getElementById(id);
const keys=Object.keys(slots),catalog=new Map(),surfaces=new WeakMap();
const suffix=name=>name.toLowerCase().split('.').pop();
const makeId=()=>'v-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>b.toString(16).padStart(2,'0')).join('');
function stop(video){
 if(!video)return;
 video.onloadeddata=video.onerror=null;
 video.pause();video.removeAttribute('src');video.load()
}
function player(){
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.loop=true;v.preload='auto';
 v.disablePictureInPicture=true;v.disableRemotePlayback=true;return v
}
function add(item,token){
 const {id,name,clips,size}=item,available=clips.map(c=>c.slot);
 catalog.set(id,{url:'/video/'+token+'/'+id+'/',available,size,setSlots:item.setSlots,greetings:item.greetings});
 return {...characters[0],id,name,movie:true,builtin:!!item.builtin,version:2,author:'本机视频',license:item.builtin?'随包示例':'自行确认素材授权',
   persona:'安静讲故事，简短回应观众。'}
}
export function describeMovie(id){
 const item=catalog.get(id);
 return item?item.available.map(k=>slots[k]).join('、')+' · '+formatSize(item.size)+'。视频静音循环，沿用故事和回复配音。':'当前主控没有加载这条视频。'
}
export function clipURL(id,slot){
 const item=catalog.get(id);
 if(item?.available.includes(slot))return item.url+slot
}
export function movieActions(id){return catalog.get(id)?.available||[]}
export function playbackHint(root,v){
 if(v.film)return v.phase==='story'?'画面和声音来自原片 · 插话时切到角色':'原声故事视频 · 插话时用「'+v.actor.name+'」';
 if(!v.actor.movie)return '';
 const key=requestedMotion(v),available=movieActions(v.actor.id);
 const current=movieFrame(root,v.actor.id);
 const active=current?.dataset.slot;
 if(key==='welcome'&&v.greeting?.silent)return active==='idle'?'欢迎语已静音 · 待机':'欢迎语已静音 · 闭口';
 if(key==='welcome'&&current?.dataset.timed==='true')return '欢迎 · 录音配套动作';
 if(!active)return '等待角色画面 · '+slots[key];
 if(followsVoice(presenterRoom(v.actor,v.hostScene||v.scene),current))return '画面 · '+slots[key]+' · 随声口型';
 if(active!==resolveMotion(key,available))return '正在切换 · '+slots[active]+' → '+slots[key];
 if(active!==key)return '缺少「'+slots[key]+'」 · 当前用「'+slots[active]+'」';
 if(v.phase==='story'&&v.mode==='listen')return '陪听模式 · 当前用「待机」';
 return '画面 · '+slots[active]+'　视频静音，口型沿用原片'
}
export function releaseMovie(root){
 const state=surfaces.get(root);
 if(!state)return;
 surfaces.delete(root);state.resolve?.();stop(state.loading);stop(state.current);
 state.current?.remove();state.message.textContent='';delete root.dataset.movie;delete root.dataset.lili;delete root.dataset.wide
}
export function movieFrame(root,id){
 const state=surfaces.get(root);
 return state?.id===id&&state.current?.readyState>=2?state.current:null
}
export function movieFailed(root,id){
 const state=surfaces.get(root);
 return state?.id===id&&state.failed
}
export async function waitMovie(root,id){
 const s=surfaces.get(root);
 if(s?.id!==id)return false;
 if(!s.current&&s.loading)await s.ready;
 if(surfaces.get(root)!==s)return false;
 if(!s.current&&!s.loading)throw Error(s.message.textContent||'视频播放失败，请检查文件和编码。');
 // At a loop boundary the decoder can temporarily drop below HAVE_CURRENT_DATA.
 // Keep the last displayed frame until a new frame is available.
 return !!movieFrame(root,id)
}
// The recording is the clock. Recover short decoder startup delays smoothly without
// seeking on every redraw or changing anything on the program audio bus.
function syncGreeting(video,{at,rate}){
 if(video.seeking||video.ended||video.readyState<2)return;
 const delta=at-video.currentTime;
 if(Math.abs(delta)>.24){
   video.currentTime=Math.min(at,video.duration);
   video.playbackRate=rate;
   return
 }
 // Resuming a muted take can cost several frames of decoding. Only the silent
 // video catches up, then it settles back to the recording's playback rate.
 const correction=Math.abs(delta)<.008?0:Math.max(-.15,Math.min(.35,delta*6));
 const target=rate+correction;
 if(Math.abs(video.playbackRate-target)>.004)video.playbackRate=target
}
export function paintMovie(root,v){
 const id=v.actor.id,row=catalog.get(id);
 let state=surfaces.get(root);
 if(state?.id!==id){
   releaseMovie(root);root.dataset.movie='true';
   const message=$(root.id+'Problem')||document.createElement('span');
   state={id,message};surfaces.set(root,state)
 }
 if(!row){state.message.textContent='请在主控查看视频画面';return}
 let slot=v.movieSlot||motionSlot(v,row.available);
 const room=presenterRoom(v.actor,v.hostScene||v.scene);
 const paired=room&&row.setSlots?.includes(slot);
 // With a closed-mouth track, keep the silent gesture decoding through mute.
 if(paired&&slot==='welcome'&&v.greeting?.silent&&!roomMotion(room)?.bitmap&&row.setSlots.includes('idle'))slot='idle';
 // Only match an actual recording. Changing rotation order or reusing its caption cannot select a different take.
 const timed=paired&&slot==='welcome'&&row.greetings?.[v.welcomeId];
 // For a new greeting without a matched take, use the responsive gesture, not another greeting's lip track.
 if(paired&&slot==='welcome'&&!timed&&row.setSlots.includes('reply')&&roomMotion(room)?.bitmap)slot='reply';
 const src=row.url+(paired?'set-':'')+(timed||slot);
 const greeting=timed?v.greeting:null;
 if(state.src===src&&state.ticket===greeting?.ticket){
   if(greeting&&state.current&&!state.loading)syncGreeting(state.current,greeting);
   return
 }
 state.src=src;state.ticket=greeting?.ticket;state.failed=false;stop(state.loading);state.resolve?.();
 state.ready=new Promise(done=>{state.resolve=done});
 const next=player();state.loading=next;
 if(paired)next.dataset.paired='true';
 if(timed){next.dataset.timed='true';next.dataset.take=timed;next.loop=false;next.defaultPlaybackRate=greeting.rate}
 next.className='movieVisual';next.dataset.slot=slot;next.setAttribute('aria-label',slots[slot]+' · 预录视频');
 state.message.textContent='';
 const fault=()=>{
   if(surfaces.get(root)!==state||state.src!==src)return;
   state.failed=true;state.message.textContent=slots[slot]+'视频播放失败，请检查文件和编码。';
   if(state.current!==next){stop(state.current);state.current?.remove()}
   stop(next);next.remove();state.current=state.loading=null;state.resolve()
 };
 next.onerror=fault;
 next.onloadeddata=()=>{
   next.onloadeddata=null;
   if(surfaces.get(root)!==state||state.src!==src)return;
   const old=state.current;state.current=next;state.loading=null;
   root.prepend(next);root.dataset.wide=String(next.videoWidth>next.videoHeight);state.message.textContent='';
   if(old){stop(old);old.remove()}
   if(paired&&(slot==='story'||slot==='reply'||timed))followPose(next);
   if(greeting)syncGreeting(next,greeting);
   next.play().catch(fault);state.resolve()
 };
 next.src=src
}
export function hasAudioTrack(video){
 const stream=video.captureStream();
 const present=stream.getAudioTracks().length>0;
 for(const track of stream.getTracks())track.stop();
 return present
}
export function inspectFilm(file,checkAudio=false,poster=false){
 return new Promise((resolve,reject)=>{
   const v=player(),url=URL.createObjectURL(file);
   const end=()=>{
     clearTimeout(timer);
     try{
       if(!(v.videoWidth&&v.videoHeight&&v.readyState>=2&&Number.isFinite(v.duration)&&v.duration>0))
         throw Error('视频无法解码。请选择能在本机 Edge 播放的 H.264 MP4 或 VP9 WebM。');
       if(checkAudio&&!hasAudioTrack(v))
         throw Error(file.name+' 没有可播放的音轨。请改选「角色动作」，或换带原声的故事视频。');
       const meta={width:v.videoWidth,height:v.videoHeight,duration:v.duration};
       if(poster){
         const c=document.createElement('canvas'),scale=Math.min(1,320/Math.max(meta.width,meta.height));
         c.width=Math.max(1,Math.round(meta.width*scale));c.height=Math.max(1,Math.round(meta.height*scale));
         c.getContext('2d').drawImage(v,0,0,c.width,c.height);
         meta.preview=c.toDataURL('image/jpeg',.84)
       }
       resolve(meta)
     }catch(e){reject(e)}
     finally{stop(v);URL.revokeObjectURL(url)}
   };
   const timer=setTimeout(end,15000);v.onloadeddata=v.onerror=end;v.src=url
 })
}
async function inspect(file,format,name){
 if(!Object.hasOwn(mime,format))throw Error('请选择 MP4、WebM、本机支持的 MOV / M4V，或单个 .ndrole 角色包。');
 try{return {file,name,format,...await inspectFilm(file)}}
 catch(e){throw Error(name+' · '+e.message)}
}
function byName(name){
 if(/欢迎|招手|welcome|greet/i.test(name))return 'welcome';
 if(/回复|回应|答复|回答|reply|answer/i.test(name))return 'reply';
 if(/待机|聆听|休息|陪听|idle|listen/i.test(name))return 'idle';
 if(/故事|朗读|读书|讲述|story|read|talk/i.test(name))return 'story'
}
async function draftFor(files){
 if(files.length>4)throw Error('一个角色可分配四个动作，请选一至四条视频。');
 const first=files[0],films={};
 if(files.some(f=>suffix(f.name)==='ndrole')){
   if(files.length!==1)throw Error('一次只导入一个 .ndrole，导入后可补充或替换视频。');
   const bytes=new Uint8Array(await first.slice(0,MAX_PREFIX).arrayBuffer());
   const {manifest,entries}=parseHeader(bytes,first.size);
   if(catalog.has(manifest.id))return {existing:manifest.id};
   for(const {start,size,format,slot} of entries)
     films[slot]=await inspect(first.slice(start,start+size,mime[format]),format,slots[slot]+'.'+format);
   return {id:manifest.id,name:manifest.name,films}
 }
 const other=[];
 for(const f of files){
   const key=byName(f.name);
   if(key&&!films[key])films[key]=f;
   else other.push(f)
 }
 for(const f of other)films[keys.find(k=>!films[k])]=f;
 for(const [slot,file] of Object.entries(films))films[slot]=await inspect(file,suffix(file.name),file.name);
 const name=first.name.replace(/\.[^.]+$/,'').replace(/[-_ ·]*(?:待机|讲故事|讲述|朗读|回复|回应|欢迎|idle|story|reply|welcome)$/i,'').replace(/[<>]/g,'').trim().slice(0,12);
 return {id:makeId(),name:name||'新主播',films}
}

export function movieDesk({auth,go,used,notify}){
 let draft=null,token='',busy=false,previewUrl='',action='',abort=false;
 const message=t=>{$('movieMessage').textContent=t};
 async function request(op,data={},headers={}){
   const {owner,operator}=auth(),raw=op==='chunk';
   let r;
   try{r=await fetch('/api/roles/'+op,{method:'POST',headers:{
    'Content-Type':raw?'application/octet-stream':'application/json','x-desk-token':owner,'x-operator-proof':operator,...headers
   },body:raw?data:JSON.stringify(data)})}catch{throw Error('本机角色库连接失败，请检查主控是否在运行。')}
   const body=await r.json();
   if(!r.ok)throw Error(body.error||'视频操作未完成。');
   return body
 }
 async function load(){
   const result=await request('list');token=result.token;
   const issues=[];
   if(result.errors.length)issues.push('有 '+result.errors.length+' 个视频包不完整，请从原件或原始软件包重新导入。');
   if(result.partials)issues.push('有 '+result.partials+' 个中断导入的临时文件未能清理，请检查角色视频目录的占用和权限。');
   if(issues.length){message(issues.join(' '));notify($('movieMessage').textContent)}
   return result.items.map(row=>add(row,token))
 }
 function dismiss(){
   stop($('draftFilm'));if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=''
 }
 function clear(){
   dismiss();action='';draft=null;$('roleDraft').hidden=true;$('roleFiles').value='';
   $('videoRights').checked=false;$('roleTitle').value='';$('movieSlots').replaceChildren();message('')
 }
 function check(){
   $('applyMovie').disabled=busy||!draft||!$('videoRights').checked||!$('roleTitle').value.trim()||/[<>]/.test($('roleTitle').value);
 }
 function lock(value){
   busy=value;$('roleFiles').disabled=$('newVideoRole').disabled=busy;
   for(const n of $('roleDraft').querySelectorAll('input,button')){
     if(n.id!=='cancelMovie')n.disabled=busy||n.dataset.empty==='true'
   }
   check()
 }
 function preview(key){
   dismiss();action=key;
   const film=draft.films[key],video=$('draftFilm');
   previewUrl=URL.createObjectURL(film.file);video.muted=true;video.src=previewUrl;
   video.play().catch(e=>{if(e.name!=='AbortError')message('预览无法播放，请换一条本机支持的视频。')});
   for(const b of $('movieSlots').querySelectorAll('[data-slot]'))b.setAttribute('aria-pressed',String(b.dataset.slot===key));
   const bytes=Object.values(draft.films).reduce((n,f)=>n+f.file.size,0);
   $('draftMeta').textContent=slots[key]+' · '+film.width+' × '+film.height+' · '+film.duration.toFixed(1)+' 秒 · 合计 '+formatSize(bytes)
 }
 function draw(key){
   $('roleDraft').hidden=false;$('movieSlots').replaceChildren();
   const assigned=keys.filter(s=>draft.films[s]);
   for(const k of keys){
     const film=draft.films[k],row=document.createElement('div');row.className='movieSlot';
     const play=document.createElement('button');play.textContent=slots[k];play.dataset.slot=k;
     play.disabled=!film;play.dataset.empty=String(!film);play.onclick=()=>preview(k);
     const label=document.createElement('label');label.className='fileButton';
     label.textContent=film?'换 · '+film.name:'＋ 添加视频 · 当前借用'+slots[resolveMotion(k,assigned)];label.title=film?.name||'添加'+slots[k];
     const input=document.createElement('input');input.type='file';input.id='file-'+k;
     input.setAttribute('aria-label',(film?'替换':'添加')+slots[k]+'视频');input.accept='.mp4,.webm,.mov,.m4v';
     input.onchange=()=>{const file=input.files[0];if(file)select([file],k)};
     label.append(input);row.append(play,label);
     if(film&&assigned.length>1){
       const del=document.createElement('button');del.textContent='移除';del.setAttribute('aria-label','移除'+slots[k]+'片段');
       del.onclick=()=>{delete draft.films[k];draw(k===action?Object.keys(draft.films)[0]:action)};
       row.append(del)
     }
     $('movieSlots').append(row)
   }
   preview(key);check();message(assigned.length===1?'这一条会循环用于所有动作。':'点动作名预览，点文件名替换。角色视频静音，嘴型沿用原片。')
 }
 async function select(files,key){
   if(busy||!files.length)return;
   go('casts');lock(true);abort=false;message('正在本机检查视频…');
   try{
     if(key){
       const entry=await inspect(files[0],suffix(files[0].name),files[0].name);
       if(!abort){draft.films[key]=entry;$('videoRights').checked=false;draw(key)}
     }else{
       const next=await draftFor(files);if(abort)return;
       clear();if(next.existing){used({id:next.existing},true);return}
       draft=next;$('roleTitle').value=next.name;
       draw(keys.find(k=>draft.films[k]))
     }
   }catch(e){if(!abort)message(e.message)}
   finally{if(abort)clear();$('roleFiles').value='';lock(false)}
 }
 async function save(){
   if(!draft||$('applyMovie').disabled)return;
   const clips=keys.filter(k=>draft.films[k]).map(slot=>{
     const {format,file}=draft.films[slot];return {slot,format,size:file.size}
   });
   const manifest={id:draft.id,name:$('roleTitle').value.trim(),clips};
   const total=clips.reduce((n,c)=>n+c.size,0);
   let id,done=0;abort=false;lock(true);message('正在保存到本机…');
   try{
     ({id}=await request('begin',{manifest,rights:$('videoRights').checked}));
     for(const {slot,size} of clips){
       for(let offset=0;offset<size;offset+=CHUNK){
         if(abort)throw Error('已取消导入。');
         const part=draft.films[slot].file.slice(offset,offset+CHUNK,'application/octet-stream');
         await request('chunk',part,{'x-upload-id':id,'x-upload-offset':String(done)});
         done+=part.size;message('正在保存 · '+Math.floor(done/total*100)+'% · '+formatSize(done)+' / '+formatSize(total))
       }
     }
     if(abort)throw Error('已取消导入。');
     $('cancelMovie').disabled=true;
     const row=await request('finish',{id});id=null;
     clear();used(add(row,token))
   }catch(e){
     let reason=e.message;
     if(id)try{await request('cancel',{id})}catch(err){reason+=' '+err.message}
     if(abort)clear();message(reason)
   }finally{$('cancelMovie').disabled=false;lock(false)}
 }
 function bind(available){
   if(!available){lock(true);message('当前本机服务未提供视频库，请从新版启动器进入。');return}
   $('newVideoRole').onclick=()=>$('roleFiles').click();
   $('roleFiles').onchange=e=>select(Array.from(e.target.files));
   $('roleTitle').oninput=$('videoRights').onchange=check;
   $('cancelMovie').onclick=()=>{abort=true;if(!busy)clear();else message('正在取消…')};
   $('applyMovie').onclick=save
 }
 return {load,bind,select,dispose:dismiss,
   remove:async id=>{await request('remove',{id,confirmed:true});catalog.delete(id)},
   download(actor){
     const item=catalog.get(actor.id);if(!item)throw Error('请重新载入角色库。');
     const a=document.createElement('a');a.href=item.url+'pack';a.download=actor.name+'.ndrole';a.click();
     notify('已请求导出角色包，包含原始视频及其中的音轨。请查看浏览器下载记录。')
   }
 }
}
