// A single inference can be in flight. The editor, main monitor and recorder share the same mask per source.
export function makePersonMatte(notify){
 const entries=new WeakMap(),sample=document.createElement('canvas'),draw=sample.getContext('2d',{alpha:false});
 let worker,job,sequence=0,release,version=0;
 function stop(){
   clearTimeout(release);worker?.terminate();worker=null;
   if(job)job.entry.at=-Infinity;
   job=null;sample.width=sample.height=1
 }
 window.addEventListener('pagehide',stop);
 function fail(){
   if(!job)return;
   job.entry.error='自动抠像未完成，已隐藏该人物。请检查本机组件或关闭抠像。';
   notify(job.entry.error);stop()
 }
 function queue(src,entry){
   const iw=src.videoWidth||src.naturalWidth||src.width,ih=src.videoHeight||src.naturalHeight||src.height;
   if(!iw||!ih||job||entry.error)return;
   const t=performance.now();
   if(entry.alpha&&(typeof src.currentTime!=='number'||src.currentTime===entry.time||t-entry.at<62))return;
   clearTimeout(release);
   const seq=++sequence;
   job={entry,seq};entry.at=t;entry.time=src.currentTime;
   try{
     if(!worker){
       worker=new Worker('/mask-worker.mjs',{type:'module'});
       worker.onerror=fail;
       worker.onmessage=({data})=>{
         if(!job||job.seq!==data.seq)return;
         if(data.error)return fail();
         const target=job.entry;
         target.alpha=data.alpha;target.detected=data.alpha.some(n=>n>128);target.w=data.width;target.h=data.height;target.version=++version;
         job=null;release=setTimeout(stop,1400)
       }
     }
     const scale=Math.min(1,320/Math.max(iw,ih));
     const w=Math.max(1,Math.round(iw*scale)),h=Math.max(1,Math.round(ih*scale));
     if(sample.width!==w||sample.height!==h){sample.width=w;sample.height=h}
     draw.drawImage(src,0,0,w,h);
     createImageBitmap(sample).then(frame=>{
       if(job?.seq!==seq){frame.close();return}
       worker.postMessage({seq,frame},[frame])
     }).catch(fail)
   }catch{fail()}
 }
 function mask(src,cut,trim=0){
   if(!entries.has(src))entries.set(src,{at:-Infinity});
   const entry=entries.get(src);
   queue(src,entry);
   if(!entry.alpha||entry.error)return null;
   const stamp=entry.version+'/'+cut.level+'/'+cut.soft+'/'+trim;
   if(entry.stamp!==stamp){
     const {alpha,w,h}=entry;
     const c=entry.ctx??=document.createElement('canvas').getContext('2d');
     if(c.canvas.width!==w||c.canvas.height!==h){c.canvas.width=w;c.canvas.height=h;entry.img=null}
     const img=entry.img??=c.createImageData(w,h);
     const mid=(100-cut.level)*2.55,range=Math.max(2,cut.soft*2.55),lo=mid-range*.5;
     for(let i=0;i<alpha.length;i++){
       let coverage=alpha[i];
       // Keep the original room's bright border out of a dark set. Only inset
       // the matte used for scene lighting, never the ungraded preview.
       if(trim&&i>=w&&i<alpha.length-w&&i%w!==0&&i%w!==w-1){
         const inside=Math.min(coverage,alpha[i-1],alpha[i+1],alpha[i-w],alpha[i+w]);
         coverage+=trim*(inside-coverage)
       }
       const k=Math.min(1,Math.max(0,(coverage-lo)/range));
       img.data[4*i+3]=k*k*(3-2*k)*255
     }
     c.putImageData(img,0,0);entry.stamp=stamp;entry.output={canvas:c.canvas,serial:stamp}
   }
   return entry.output
 }
 function ready(src){
   const item=entries.get(src);
   return !!item?.alpha&&!item.error&&item.detected
 }
 function problem(src){
   const item=entries.get(src);
   return item?.error||(item?.alpha&&!item.detected?'未识别到人物，请换正面照片或视频。':'')
 }
 function state(src){
   return problem(src)||(ready(src)?'已分离人物 · 本机处理':'正在本机分离人物…')
 }
 return {mask,state,ready,problem,retry(src){if(entries.get(src)?.error)entries.delete(src)}}
}
