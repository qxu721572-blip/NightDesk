// The editor, desktop output and handheld player use the same bottom-to-top list.
// All centres are fractions of the output, never CSS pixels or source pixels.
import {defaultLight,paintPicture} from './picture.mjs';
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export function layer(kind,name,x=.5,y=.5){
 return {kind,name,x,y,scale:1,alpha:1,hidden:false,locked:false}
}
export function basicLayers(){
 return [layer('back','背景'),layer('host','主持人',.5,null),layer('glow','礼物光效'),layer('sub','节目字幕',.5,.855),layer('tag','AI 标识',.5,.055)]
}
export function orientation(width,height){return width>height?'landscape':'portrait'}
export function wordsMode(layers){
 const on=k=>!layers.find(l=>l.kind===k).hidden;
 return on('tag')?(on('sub')?'both':'mark'):(on('sub')?'caption':'clean')
}
export function matchMode(layers,mode){
 for(const l of layers){
   if(l.kind==='sub')l.hidden=mode!=='caption'&&mode!=='both';
   if(l.kind==='tag')l.hidden=mode!=='mark'&&mode!=='both'
 }
 return layers
}
export function bounds(l,sources,w,h){
 const {kind,scale}=l,main=kind==='back',host=kind==='host',decal=kind==='image';
 const src=decal?l.art:sources[kind];
 const iw=src?.videoWidth||src?.naturalWidth||src?.width,ih=src?.videoHeight||src?.naturalHeight||src?.height;
 let width=w,height=h;
 if(main||host||decal){
   const pw=iw||(main?w:9),ph=ih||(main?h:16);
   const ratio=main?Math.max(w/pw,h/ph):decal?Math.min(w*.28/pw,h*.28/ph):Math.min(w/pw,h/ph)*(sources.zoom||1);
   width=pw*ratio;height=ph*ratio
 }else if(kind==='tag'||kind==='sub'||kind==='text'){
   const n=Math.min(w,h),len=Array.from(l.text||'AI 辅助').length;
   const font=n*(kind==='tag'?.034:kind==='sub'?.045:.052);
   return {cx:l.x*w,cy:l.y*h,w:(kind==='sub'?w*.93:Math.min(w*.91,(len+1)*font))*scale,
    h:(kind==='sub'?font*4.1:font*1.65)*scale,font:font*scale}
 }
 width*=scale;height*=scale;
 const cx=main?clamp(l.x*w,w-width/2,width/2):l.x*w;
 const cy=main?clamp(l.y*h,h-height/2,height/2):l.y===null?h-height/2:l.y*h;
 return {cx,cy,w:width,h:height}
}
function caption(c,l,rect,value){
 const {w,font}=rect,rows=[];
 c.font='600 '+font+'px "PingFang SC","Microsoft YaHei",sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.shadowColor='#020914';c.shadowBlur=font*.26;c.shadowOffsetY=font*.07;
 c.fillStyle=l.color||(l.kind==='tag'?'#fff0c7':'#fffaf1');
 let line='';
 for(const ch of value){
   if(line&&c.measureText(line+ch).width>w&&l.kind==='sub'&&rows.length<2){rows.push(line);line=''}
   line+=ch
 }
 if(line)rows.push(line);
 for(let i=0;i<rows.length;i++)c.fillText(rows[i],0,(i-(rows.length-1)/2)*font*1.35,w)
}
export function compose(c,layers,sources,editing=false){
 const {width:w,height:h}=c.canvas;
 let backdrop=false;
 c.fillStyle='#0c1621';c.fillRect(0,0,w,h);
 for(const l of layers){
   if(l.hidden)continue;
   const src=l.kind==='image'?l.art:l.kind==='text'?l.text:sources[l.kind];
   if(!src&&!(editing&&l.kind==='sub'))continue;
   const rect=bounds(l,sources,w,h);
   c.save();c.globalAlpha=l.alpha;c.translate(rect.cx,rect.cy);
   if(l.angle)c.rotate(l.angle*Math.PI/180);
   if(l.flip)c.scale(-1,1);
   if(rect.font)caption(c,l,rect,src||'字幕位置预览');
   else{
     c.translate(-rect.w/2,-rect.h/2);
     let effect=sources.effects?.[l.kind];
     if(l.kind==='host'&&l.cut?.mode==='person'&&backdrop&&sources.relight){
       const light=l.cut.light??defaultLight;
       if(light)effect=sources.relight(c,rect,light)
     }
     paintPicture(c,l,src,rect.w,rect.h,effect);
     if(l.kind==='back')backdrop=l.alpha>0
   }
   c.restore()
 }
}
export async function imageArt(file){
 if(!/^image\/(png|jpeg|webp)$/i.test(file.type))throw Error('请选用 PNG、JPG 或 WebP 图片。');
 const picture=new Image(),url=URL.createObjectURL(file);
 try{picture.src=url;await picture.decode();return picture}
 catch{throw Error('无法打开图片，请检查原文件。')}
 finally{URL.revokeObjectURL(url)}
}
let cacheDB;
async function store(){
 if(!cacheDB)cacheDB=new Promise((resolve,reject)=>{
   const request=indexedDB.open('nightdesk-composition-01',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('local');
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error)
 });
 return cacheDB
}
export async function frameData(key,value){
 const db=await store();
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('local',value===undefined?'readonly':'readwrite'),bin=tx.objectStore('local');
   const request=value===undefined?bin.get(key):value===null?bin.delete(key):bin.put(value,key);
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error||Error('本机存储未完成'))
 })
}
export async function loadFrame(key){
 const layers=await frameData(key);
 if(!layers)return null;
 for(const l of layers)if(l.kind==='image')l.art=await imageArt(l.file);
 return layers
}
export const saveFrame=(key,layers)=>frameData(key,layers?layers.map(({art,...saved})=>saved):null);
