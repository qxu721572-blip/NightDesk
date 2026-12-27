// Layout effects use the original, ungraded pixels for the key. Text, marks and gift layers never pass through this code.
export const looks={
 '原色':[100,100,100,0],'清透':[106,105,93,-3],'暖灯':[103,101,94,20],
 '月夜':[88,106,91,-16],'柔光':[106,91,92,6],'电影':[94,114,84,4]
};
export const chromaDefaults={mode:'key',color:'#00ff00',range:72,soft:44,spill:68};
export const peopleDefaults={mode:'person',level:50,soft:36};
export const defaultLight=80;
export const pictureLayer=l=>['back','host','image'].includes(l.kind);
export function readPicture(target,item){
 const inRange=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
 function fail(){throw Error('布局的抠像或调色参数不正确，请检查原文件。')}
 if(item.tone!==undefined){
   const t=item.tone;
   if(!pictureLayer(target)||!Array.isArray(t)||t.length!==4||!inRange(t[0],30,180)||!inRange(t[1],30,180)||!inRange(t[2],0,200)||!inRange(t[3],-100,100))fail();
   target.tone=t.slice()
 }
 if(item.cut!==undefined){
   const x=item.cut;
   if(!x||!['host','image'].includes(target.kind)||!inRange(x.soft,0,100))fail();
   if(x.mode==='key'&&typeof x.color==='string'&&/^#[a-f\d]{6}$/i.test(x.color)&&inRange(x.range,0,240)&&inRange(x.spill,0,100)){
     target.cut={mode:x.mode,color:x.color,range:x.range,soft:x.soft,spill:x.spill}
   }else if(x.mode==='person'&&target.kind==='host'&&inRange(x.level,10,90)){
     if(!personMatte)throw Error('这个布局使用本机人像抠像。请在装有人像组件的电脑上载入。');
     target.cut={mode:x.mode,soft:x.soft,level:x.level}
     if(x.light!==undefined){
       if(!inRange(x.light,0,100))fail();
       target.cut.light=x.light
     }
   }else fail()
 }
}
let personMatte=null;
export function offerPersonMatte(service){personMatte=service}
export function canSeparate(){return !!personMatte}
export const separationReady=src=>!!src&&!!personMatte?.ready(src);
export const retrySeparation=src=>personMatte?.retry(src);
export function separationIssue(src){
 if(!personMatte)return '本机未安装人像组件。';
 if(!src||src.paint)return '请先选择照片或动作视频。';
 return personMatte.problem(src)
}
export function separationState(src){
 return separationIssue(src)||personMatte.state(src)
}
export function keyPixels(pixels,cut){
 const key=parseInt(cut.color.slice(1),16),r=key>>16,g=(key>>8)&255,b=key&255;
 const sat=Math.max(r,g,b)-Math.min(r,g,b);
 const channel=g>r&&g>b?1:r>b&&r>g?0:b>r&&b>g?2:-1;
 const clean=channel<0?0:cut.spill/100*Math.min(1,sat/100);
 const a=cut.range,s=Math.max(1,cut.soft),lo=a*a,hi=(a+s)*(a+s);
 for(let i=0;i<pixels.length;i+=4){
   if(!pixels[i+3])continue;
   const dr=pixels[i]-r,dg=pixels[i+1]-g,db=pixels[i+2]-b;
   // Distinguish hues even in the shade. A neutral key also needs full luma distance.
   const lum=(dr+2*dg+db)*.25;
   const d=(dr-lum)*(dr-lum)+(dg-lum)*(dg-lum)+(db-lum)*(db-lum)+(sat<24?1:.075)*lum*lum;
   if(d<=lo){pixels[i+3]=0;continue}
   if(d<hi){
     const k=(Math.sqrt(d)-a)/s;
     pixels[i+3]*=k*k*(3-2*k)
   }
   if(clean&&d<hi*3){
     const edge=Math.max(pixels[i+(channel+1)%3],pixels[i+(channel+2)%3]);
     pixels[i+channel]-=Math.max(0,pixels[i+channel]-edge)*clean*Math.min(1,(hi*3-d)/(hi*2))
   }
 }
}
export function paintRaw(ctx,media,width,height){
 if(media.paint){
   ctx.save();media.paint(ctx,width,height);ctx.restore()
 }else ctx.drawImage(media,0,0,width,height)
}
const workspaces=new WeakMap();
function sheetFor(src,kind){
 if(!workspaces.has(src))workspaces.set(src,{});
 const set=workspaces.get(src);
 return set[kind]??=document.createElement('canvas').getContext('2d',{willReadFrequently:kind==='key'})
}
function clearSheet(ctx,w,h){
 const c=ctx.canvas;
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 else ctx.clearRect(0,0,w,h)
}
function colorPixels(px,tone){
 const [br,co,sa]=tone,k=br*co/10000,mid=127.5*(1-co/100),s=sa/100;
 for(let i=0;i<px.length;i+=4){
   const grey=(px[i]*.213+px[i+1]*.715+px[i+2]*.072)*(1-s);
   px[i]=k*(px[i]*s+grey)+mid;
   px[i+1]=k*(px[i+1]*s+grey)+mid;
   px[i+2]=k*(px[i+2]*s+grey)+mid
 }
}
export function paintPicture(ctx,l,src,w,h,effect){
 const cut=l.cut,tone=l.tone;
 if(!cut&&!tone&&!effect){paintRaw(ctx,src,w,h);return}
 if(cut?.mode==='person'&&(!personMatte||src.paint))return;
 const mask=cut?.mode==='person'?personMatte.mask(src,cut,effect?.trim):null;
 if(cut?.mode==='person'&&!mask)return;
 const key=cut?.mode==='key',nativeTone=tone&&'filter' in ctx;
 const temp=tone?.[3]||0;
 if(nativeTone)ctx.filter='brightness('+tone[0]+'%) contrast('+tone[1]+'%) saturate('+tone[2]+'%)';
 if(!cut&&!temp&&nativeTone&&!src.paint&&!effect){paintRaw(ctx,src,w,h);return}
 const iw=src.videoWidth||src.naturalWidth||src.width,ih=src.videoHeight||src.naturalHeight||src.height;
 const scale=Math.min(1,Math.max(w/iw,h/ih),(key?1280:1920)/Math.max(iw,ih));
 const sw=Math.max(1,Math.round(iw*scale)),sh=Math.max(1,Math.round(ih*scale));
 const plate=sheetFor(src.paint?ctx:src,key?'key':'tone');
 const stamp=src.paint?null:[src.currentTime,sw,sh,effect?.stamp,mask?.serial,tone,cut?.color,cut?.range,cut?.spill,cut?.soft,cut?.level].join('/');
 if(!stamp||stamp!==plate.stamp){
   clearSheet(plate,sw,sh);
   if(effect?.filter)plate.filter=effect.filter;
   paintRaw(plate,src,sw,sh);
   if(effect?.filter)plate.filter='none';
   if(effect){
     plate.save();effect.draw(plate,sw,sh,mask);plate.restore()
   }
   if(key||tone&&!nativeTone){
     const img=plate.getImageData(0,0,sw,sh);
     if(key)keyPixels(img.data,cut);
     if(tone&&!nativeTone)colorPixels(img.data,tone);
     plate.putImageData(img,0,0)
   }
   if(mask){
     plate.globalCompositeOperation='destination-in';
     plate.drawImage(mask.canvas,0,0,sw,sh);
     plate.globalCompositeOperation='source-over'
   }
   if(temp){
     plate.globalCompositeOperation='source-atop';
     plate.fillStyle='rgba('+(temp>0?'255,168,70,':'69,144,255,')+Math.abs(temp)*.0028+')';
     plate.fillRect(0,0,sw,sh);plate.globalCompositeOperation='source-over'
   }
   plate.stamp=stamp
 }
 ctx.drawImage(plate.canvas,0,0,w,h)
}
