import {library} from './storage.mjs';
import {characters} from './packs.mjs';

// A still is local artwork. Only its opaque ID and the usual cast fields travel with a frame.
const originals=new Map();
import {isStill} from './rolepack.mjs';
export {isStill};
export function forgetStill(id){
 const old=originals.get(id);if(old)URL.revokeObjectURL(old.url);
 originals.delete(id)
}
export function stillFile(id){return originals.get(id)?.file}
export function stillURL(id){return originals.get(id)?.url}
export async function openStill(entry){
 const {file,id,name}=entry;
 if(!isStill(id)||typeof name!=='string'||!name.trim()||name.length>12||/[<>\u0000-\u001f]/.test(name)||!(file instanceof Blob))throw Error('图片资料不完整，请重新导入。');
 const type=await imageFormat(file);
 const img=new Image(),url=URL.createObjectURL(file.slice(0,file.size,type));
 img.src=url;
 try{await img.decode()}catch{URL.revokeObjectURL(url);throw Error('图片未能打开，请检查原文件。')}
 forgetStill(id);originals.set(id,{file,url,wide:img.naturalWidth>img.naturalHeight});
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
