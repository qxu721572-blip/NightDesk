// Sample the exact prepared files, using the same on-device tracking model as playout.
function cheekDifference(frame,p,ctx){
 const span=Math.hypot(p[3*33]-p[3*263],p[3*33+1]-p[3*263+1]);
 const side=span*.11;
 function luma(id){
  ctx.drawImage(frame,p[id*3]-side/2,p[id*3+1]-side/2,side,side,0,0,16,16);
  const {data}=ctx.getImageData(0,0,16,16);
  let sum=0;
  for(let i=0;i<data.length;i+=4)sum+=.213*data[i]+.715*data[i+1]+.072*data[i+2];
  return sum/256
 }
 return (luma(50)+luma(118)-luma(280)-luma(347))*.5
}
function waitFor(target,type,signal){
 signal.throwIfAborted();
 return new Promise((resolve,reject)=>{
  function end(event){
   signal.removeEventListener('abort',end);
   target.removeEventListener('error',end);target.removeEventListener(type,end);
   if(event.type===type)resolve(event.data);
   else reject(signal.aborted?signal.reason:Error('本机无法抽检人脸，请确认视频和人脸模型能正常读取。'))
  }
  signal.addEventListener('abort',end);target.addEventListener('error',end);target.addEventListener(type,end)
 })
}
function summary(source,frames){
 const values=frames.filter(Number.isFinite).sort((a,b)=>a-b);
 if(!values.length)throw Error('抽检画面都无法跟踪单人脸，请用正面、光线充足的单人视频。');
 const median=values[Math.floor(values.length/2)];
 const describe=v=>Math.abs(v)<8?'两侧接近':v>0?'左侧较亮':'右侧较亮';
 const opposite=source*median<0&&Math.min(Math.abs(source),Math.abs(median))>=8;
 const note=values.length<frames.length?'部分帧无法跟踪，建议换稳定近景。':opposite?'建议换一张受光方向相近的照片。':'按画面两侧的脸颊亮度估算。';
 return {summary:'单人脸抽检 '+values.length+'/'+frames.length+' · 照片'+describe(source)+'，视频'+describe(median),note,
  warn:opposite||values.length<frames.length}
}
export async function checkFaces(url,portrait,signal){
 const worker=new Worker('/face-worker.mjs',{type:'module'});
 const video=document.createElement('video');video.muted=true;video.playsInline=true;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 async function detect(data){
  const response=waitFor(worker,'message',signal);
  worker.postMessage(data,data.frame?[data.frame]:[]);
  const {frame,points,error,issue}=await response;
  if(error)throw Error('本机人脸检测失败 · '+error);
  if(issue){
   if(data.photo||issue.includes('多人'))throw Error((data.photo?'照片':'视频抽检')+' · '+issue);
   return null
  }
  if(frame)try{return cheekDifference(frame,points,ctx)}finally{frame.close()}
 }
 try{
  await detect({init:true});
  const source=await detect({frame:await createImageBitmap(portrait),photo:true});
  const loaded=waitFor(video,'loadeddata',signal);
  video.src=url;await loaded;
  const frames=[];
  for(const position of [.08,.28,.50,.72,.92]){
   const seek=waitFor(video,'seeked',signal);video.currentTime=video.duration*position;await seek;
   frames.push(await detect({frame:await createImageBitmap(video),photo:false}))
  }
  return summary(source,frames)
 }finally{worker.terminate();video.removeAttribute('src');video.load()}
}
