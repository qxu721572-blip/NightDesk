import {inspectFilm} from './movies.mjs';
import {library,filmFile} from './storage.mjs';
import {characters,blankScene} from './packs.mjs';

// A still is local artwork. Only its opaque ID and the usual cast fields travel with a frame.
const originals=new Map();
export const scenery=s=>s?.kind==='scene-photo'||s?.kind==='scene-video';
// A paired set has a landscape still and a portrait movie under the same id.
export const playsBackdrop=(scene,layout)=>scene?.kind==='scene-video'&&!(scene.pairedHost&&layout==='landscape');
export const activeBackdrop=id=>current&&current.id===id?current.video:null;
let current=null;
function stopMotion(){
 if(!current)return;
 const {video,url}=current;current=null;
 video.onended=video.onerror=null;video.pause();video.removeAttribute('src');video.load();video.remove();
 URL.revokeObjectURL(url)
}
// Thumbnails never own a video tag. The active preview and canvas share one decoder.
export function paintMotion(root,view){
 if(root.id!=='preview')return;
 const scene=view.scene,problem=document.getElementById('previewProblem');
 const active=!view.film&&playsBackdrop(scene,root.dataset.layout)&&!['stopped','manual','error'].includes(view.phase);
 if(current&&(!active||current.id!==scene.id||current.video.parentNode!==root)){
   stopMotion();if(problem?.dataset.motion){problem.textContent='';delete problem.dataset.motion}
 }
 if(!active)return;
 const paused=view.phase==='paused',loop=!(view.grouped&&['story','reply'].includes(view.phase));
 if(current){
   const video=current.video;
   video.loop=loop;
   if(paused&&!video.paused)video.pause();
   else if(!paused&&(current.paused||loop&&video.ended))video.play().catch(video.onerror);
   current.paused=paused;return
 }
 const entry=originals.get(scene.id);
 if(!entry)return;
 const video=document.createElement('video'),url=URL.createObjectURL(entry.file);
 current={id:scene.id,video,url,paused};
 video.className='motionBackdrop';video.playsInline=true;video.loop=loop;video.muted=video.defaultMuted=true;
 const failure=()=>{
   if(current?.video!==video||!problem)return;
   problem.dataset.motion='true';problem.textContent='动态背景无法播放，当前显示封面。请检查原片。'
 };
 video.onerror=failure;root.prepend(video);video.src=url;if(!paused)video.play().catch(failure)
}
import {isStill,isBackdrop} from './rolepack.mjs';
export {isStill};
export function forgetStill(id){
 if(current?.id===id)stopMotion();
 const old=originals.get(id);if(old?.url)URL.revokeObjectURL(old.url);
 originals.delete(id)
}
export const wideArt=id=>originals.get(id)?.wide===true;
export function backdropImage(id,layout){
 const wide=originals.get(id)?.wideImage;
 if(wide&&layout==='landscape')return wide;
 if(current?.id===id&&current.video.readyState>=2)return current.video;
 return originals.get(id)?.img
}
export function stillFile(id){return originals.get(id)?.file}
export function stillURL(id){const entry=originals.get(id);return entry?.url||entry?.img.src}
export async function openStill(entry,landscape){
 const {file,id,name}=entry;
 const background=scenery(entry);
 if(!(background?isBackdrop(id):isStill(id))||typeof name!=='string'||!name.trim()||name.length>12||/[<>\u0000-\u001f]/.test(name)||!(file instanceof Blob))throw Error('图片资料不完整，请重新导入。');
 if(entry.kind==='scene-video'){
   if(!filmFile(file))throw Error('动态背景请使用 MP4、WebM、MOV 或 M4V。');
   if(!entry.meta)entry.meta=await inspectFilm(file,false,true);
   const {preview,width,height,duration}=entry.meta;
   if(!preview?.startsWith('data:image/jpeg;base64,')||!(width>0&&height>0&&Number.isFinite(duration)&&duration>0))throw Error('视频背景信息不完整，请重新导入。');
   const img=new Image();img.src=preview;await img.decode();
   let wideImage;
   if(landscape){
     wideImage=new Image();const src=URL.createObjectURL(landscape);
     try{wideImage.src=src;await wideImage.decode()}finally{URL.revokeObjectURL(src)}
   }
   forgetStill(id);originals.set(id,{file,img,wideImage,wide:width>height});
   return {...blankScene,id,name,kind:entry.kind,style:'picture',duration}
 }
 const type=await imageFormat(file);
 const img=new Image(),url=URL.createObjectURL(file.slice(0,file.size,type));
 img.src=url;
 try{await img.decode()}catch{URL.revokeObjectURL(url);throw Error('图片未能打开，请检查原文件。')}
 forgetStill(id);originals.set(id,{file,url,img,wide:img.naturalWidth>img.naturalHeight});
 if(background)return {...blankScene,id,name,kind:entry.kind,style:'picture'};
 return {...characters[0],id,name,photo:true,author:'本机图片',license:'自行确认素材授权',persona:'一张静态画面，安静陪伴原声故事。'}
}
async function imageFormat(file){
 const b=new Uint8Array(await file.slice(0,8).arrayBuffer());
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.join(',')==='137,80,78,71,13,10,26,10')return 'image/png';
 throw Error('请选择 JPG 或 PNG 原图。')
}
export function paintStill(root,id){
 const image=new Image();image.className='movieVisual stillVisual';image.alt='';
 root.prepend(image);
 const problem=document.getElementById(root.id+'Problem');
 const show=()=>{
   if(!root.contains(image))return;
   const origin=originals.get(id);root.dataset.wide=String(origin.wide);
   image.src=origin.url
 };
 if(originals.has(id)){show();return}
 library('get',id).then(entry=>openStill(entry)).then(show).catch(()=>{if(problem&&root.contains(image))problem.textContent='这张图片没有在本机加载。'})
}

export {startLights,activeLights,drawLights} from './lights.mjs';
