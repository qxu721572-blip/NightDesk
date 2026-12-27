import {bounds} from './framing.mjs';

export const shotNames=['开场','主讲','互动'];
export const modes={off:'关闭导播',story:'故事陪伴',chat:'聊天互动',product:'好物讲解'};
export const shotPrefs='nightdesk-shots-01';

export function preferences(raw){
 const mode=Object.hasOwn(modes,raw?.mode)?raw.mode:'off';
 const pushes=Array.isArray(raw?.pushes)?raw.pushes.filter(x=>typeof x==='string'):[];
 return {mode,locked:raw?.locked===true,pushes}
}
export function clipKey(story,layout){
 return ['nightdesk-cuts-01',layout,story.id,story.clips.map(c=>[c.start,c.duration].join('/')).join(',')].join(':')
}
export function readCuts(raw,count){
 if(raw===null)return {};
 if(!raw||Array.isArray(raw)||typeof raw!=='object')throw Error('镜头表无法读取。');
 for(const [key,value] of Object.entries(raw)){
   if(!/^[1-9]\d*$/.test(key)||Number(key)>count||![0,1,2].includes(value))throw Error('段号或镜头无效，已保留原编排。')
 }
 return raw
}

// Only use the position and scale of a preset. A template cannot unhide a layer,
// replace an approved sticker, change a keying mask or change disclosure text.
export function shotGeometry({items,preset,index,host,paired,layout,zoom,product}){
 const subject=items.find(l=>l.kind==='host');
 if(subject.hidden||!subject.alpha)return {reason:'已隐藏主持人'};
 if(subject.locked)return {reason:'人物图层已锁定'};
 if(subject.angle&&!preset)return {reason:'人物已旋转，沿用原构图'};
 const selected=preset?.find(l=>l.kind==='host');
 if(selected?.hidden)return {reason:'快切隐藏了人物，保留当前构图'};
 const slides=items.filter(l=>!l.hidden&&['image','text'].includes(l.kind));
 const target={};
 if(index!==1||selected){
   if(!selected&&product&&slides.length)return {reason:'保护商品图层 · 可手动保存讲解构图'};
   if(!selected&&!paired&&index===0)return {reason:'沿用当前构图'};
   const wide=layout==='landscape',w=wide?16:9,h=wide?9:16;
   const sources={host,zoom},before=bounds(subject,sources,w,h);
   const factor=index===0?.92:product?1.03:wide?1.048:1.073;
   const {x,y,scale}=selected||{x:subject.x,y:subject.y,scale:subject.scale*factor};
   const rect=bounds({...subject,x,y,scale},sources,w,h);
   const safe=(box)=>{
     // Paired transparent takes include measured padding around the horns.
     const top=box.cy-box.h*(paired?.403:.5);
     const mouth=box.cy-box.h*.083;
     return top>=h*(paired?.022:0)-.00001&&mouth<h*.92&&box.cx-box.w*(paired?.12:.5)>=-.00001&&box.cx+box.w*(paired?.12:.5)<=w+.00001
   };
   if(scale>3||!safe(rect))return {reason:'人物靠近画边，保持原构图'};
   if(product&&slides.some(l=>{
     const a=bounds(l,sources,w,h);
     const area=b=>Math.max(0,Math.min(b.cx+b.w/2,a.cx+a.w/2)-Math.max(b.cx-b.w/2,a.cx-a.w/2))*
       Math.max(0,Math.min(b.cy+b.h/2,a.cy+a.h/2)-Math.max(b.cy-b.h/2,a.cy-a.h/2));
     return area(rect)>area(before)+.001
   }))return {reason:'保护商品图层，保持原构图'};
   if(x!==subject.x||y!==subject.y||scale!==subject.scale)target.host={x,y,scale}
 }
 const back=items.find(l=>l.kind==='back');
 const scene=preset?.find(l=>l.kind==='back');
 if(scene&&!scene.hidden&&!back.hidden&&!back.locked&&!product&&['x','y','scale'].some(k=>scene[k]!==back[k])){
   target.back={x:scene.x,y:scene.y,scale:scene.scale}
 }
 return {...target,reason:preset?'使用已存快切':index===1?'主讲构图':index===0?'开场全景':'人物近景'}
}
