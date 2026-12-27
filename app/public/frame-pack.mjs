import {basicLayers,imageArt,layer} from './framing.mjs';

// Header and attachments are deliberately separate. Never include the current host, show, background or API settings.
import {readPicture} from './picture.mjs';
const headerTag='NightDesk.Layout/1',gradedTag='NightDesk.Layout/2';
export function packFrame(layout,items){
 const attachments=[];
 const data=items.map(l=>{
   const {kind,x,y,scale,alpha,hidden,locked,color,text,angle,flip}=l;
   const record={kind,x,y,scale,alpha,hidden,locked,color,text,angle,flip,tone:l.tone,cut:l.cut};
   if(kind==='image'){
     attachments.push(l.file);
     record.size=l.file.size;record.mime=l.file.type;
   }
   return record
 });
 const type=items.some(l=>l.tone||l.cut)?gradedTag:headerTag;
 const meta=new TextEncoder().encode(JSON.stringify({type,layout,data}));
 const size=new DataView(new ArrayBuffer(4));size.setUint32(0,meta.length);
 return new File([size,meta,...attachments],'NightDesk-'+(layout==='landscape'?'16x9':'9x16')+'.ndlayout',{type:'application/octet-stream'})
}
export async function unpackFrame(file,layout,{geometryOnly=false}={}){
 const invalid=()=>{throw Error('布局文件不完整或版本不支持。')};
 if(file.size<4)invalid();
 const size=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
 if(size<1||size>1048576||size>file.size-4)invalid();
 let info;
 try{info=JSON.parse(await file.slice(4,size+4).text())}catch{invalid()}
 if(!info||![headerTag,gradedTag].includes(info.type)||!Array.isArray(info.data)||!['landscape','portrait'].includes(info.layout))invalid();
 if(layout!==info.layout)throw Error('请切到'+(info.layout==='landscape'?'横屏 16∶9':'竖屏 9∶16')+'再载入。');
 const required=new Map(basicLayers().map(l=>[l.kind,l.name]));
 const between=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
 let pos=size+4,count=0;
 const result=info.data.map((item,i)=>{
   if(!item||typeof item!=='object')invalid();
   const {kind,x,y,scale,alpha,hidden,locked,color,text,mime,size,angle,flip}=item;
   if(!i&&kind!=='back'||!between(x,0,1)||!(kind==='host'&&y===null)&&!between(y,0,1)||
      !between(scale,kind==='back'?1:.15,3)||!between(alpha,.05,1)||typeof locked!=='boolean'||typeof hidden!=='boolean')invalid();
   const l=layer(kind,required.get(kind),x,y);
   Object.assign(l,{scale,alpha,hidden,locked});
   if(info.type===gradedTag)readPicture(l,item);
   if(color!==undefined){
     if(typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))invalid();
     l.color=color
   }
   if(angle!==undefined){
     if(kind==='back'||!between(angle,-180,180))invalid();
     l.angle=angle
   }
   if(flip!==undefined){
     if(typeof flip!=='boolean'||!['image','back','host'].includes(kind))invalid();
     l.flip=flip
   }
   if(kind==='image'){
     if(!Number.isSafeInteger(size)||size<=0||pos+size>file.size||typeof mime!=='string'||!/^image\/(?:jpeg|png|webp)$/.test(mime))invalid();
     l.name='贴图 '+(++count);
     l.file=new File([file.slice(pos,pos+size)],l.name,{type:mime});
     pos+=size
   }else if(kind==='text'){
     if(typeof text!=='string'||!text.trim()||text.length>60)invalid();
     l.name='文字';l.text=text
   }else if(!required.delete(kind))invalid();
   return l
 });
 if(pos!==file.size||required.size)invalid();
 if(geometryOnly)return result.filter(l=>l.kind==='host'||l.kind==='back');
 for(const l of result)if(l.file)l.art=await imageArt(l.file);
 return result
}
export function localLayout(file){
 const a=document.createElement('a'),url=URL.createObjectURL(file);
 a.download=file.name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
