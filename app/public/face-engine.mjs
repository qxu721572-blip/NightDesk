import {FaceRender} from './face-render.mjs';
import {sceneLight} from './face-light.mjs';

function fit(w,h,limit){
 const s=Math.min(1,limit/Math.max(w,h));
 return [Math.round(w*s),Math.round(h*s)]
}

export class FaceEngine {
 constructor({video,photo,drive,amount,light,voice,change,finished=false}){
  this.settings={drive,amount,light};this.voice=voice;this.change=change;
  this.photo=photo;this.label=finished?'成片 · 本机口型':photo?drive?'换脸 · 随声口型':'预录换脸':'随声口型';
  this.url=URL.createObjectURL(video);
  const clip=this.video=document.createElement('video');
  clip.loop=true;clip.playsInline=true;clip.muted=clip.defaultMuted=true;clip.volume=0;
  clip.disablePictureInPicture=clip.disableRemotePlayback=true;
  this.canvas=document.createElement('canvas');
  this.relight=sceneLight(this);
  this.canvas.setAttribute('aria-label','本机合成预览');
  this.canvas.addEventListener('webglcontextlost',()=>this.fail('图形加速已中断，请重新预览。'));
  this.frames=0;this.fps=0;this.lastFrame=-1;
 }
 state(message,ready=false){
  if(this.message===message&&this.ready===ready)return;
  this.ready=ready;this.message=message;this.change(this)
 }
 start(){
  this.state('正在加载本机人脸模型…');
  const worker=this.worker=new Worker('/face-worker.mjs',{type:'module'});
  worker.onerror=e=>this.fail(e.message||'本机人脸模型未能启动。');
  worker.onmessage=e=>this.receive(e.data).catch(error=>this.fail(error.message));
  worker.postMessage({init:true})
 }
 async receive(result){
  const {frame,points,mesh,issue,photo,error}=result;
  if(this.closed){frame?.close();return}
  if(error)throw Error(error);
  if(mesh){
   this.mesh=mesh;
   if(this.photo){
    this.state('检查照片中的人脸…');
    const image=await createImageBitmap(this.photo).catch(()=>{throw Error('无法解码照片，请使用 JPG、PNG 或 WebP。')});
    const [w,h]=fit(image.width,image.height,1600);
    let bitmap=image;
    if(image.width!==w||image.height!==h){
     bitmap=await createImageBitmap(image,{resizeWidth:w,resizeHeight:h,resizeQuality:'high'});
     image.close()
    }
    if(this.closed){bitmap.close();return}
    this.worker.postMessage({frame:bitmap,photo:true},[bitmap]);return
   }
  }
  if(photo&&issue)throw Error('照片 · '+issue);
  if(mesh||photo){
   const video=this.video;
   this.state('读取静音动作视频…');
   video.onerror=()=>this.fail('无法播放动作视频，请选用 H.264 MP4 或 WebM。');
   video.src=this.url;
   try{await video.play()}catch{frame?.close();throw Error('无法播放动作视频，请选用 H.264 MP4 或 WebM。')}
   if(this.closed){frame?.close();return}
   if(!video.videoWidth||!video.videoHeight){frame?.close();throw Error('动作素材中没有可用的视频画面。')}
   const [w,h]=fit(video.videoWidth,video.videoHeight,1280);
   this.canvas.width=w;this.canvas.height=h;
   try{
    this.render=new FaceRender(this.canvas,this.mesh);
    if(photo)this.render.upload({frame,points,photo})
   }finally{frame?.close()}
   this.state('定位视频中的人脸…');
   this.since=performance.now();
   this.timer=setInterval(()=>this.step().catch(e=>this.fail(e.message)),1000/30);
   return
  }
  this.pending=false;
  if(issue){
   this.confirm=3;this.state('视频 · '+issue);return
  }
  // A turn at the visibility boundary can oscillate between accepted and rejected.
  // Drop the first unsafe frame, then require three good frames before cutting back.
  if(this.confirm>0&&--this.confirm>0){
   frame.close();this.state('视频 · 正在重新确认人脸');return
  }
  try{this.render.upload(result)}finally{frame.close()}
  this.paint();
  this.frames++;
  const now=performance.now();
  if(now-this.since>=1000){
   this.fps=Math.round(this.frames*1000/(now-this.since));this.frames=0;this.since=now
  }
  this.state('人脸跟踪中',true)
 }
 paint(voice=this.voice()){
  this.render.render(voice,this.settings);
  this.pose=voice?.pose||0;this.opening=this.settings.drive?(voice?.open||0):0
 }
 async step(){
  if(this.ready&&this.settings.drive){
   const voice=this.voice();
   if(this.pose!==(voice?.pose||0))this.paint(voice)
  }
  const video=this.video;
  if(this.pending||video.readyState<2)return;
  // Decoded-frame counters update in batches for a hidden video. Read its actual media timestamp.
  const decoded=new VideoFrame(video);
  let frame;
  try{
   if(decoded.timestamp===this.lastFrame)return;
   this.lastFrame=decoded.timestamp;this.pending=true;
   frame=await createImageBitmap(decoded,{resizeWidth:this.canvas.width,resizeHeight:this.canvas.height})
  }finally{decoded.close()}
  if(this.closed){frame.close();return}
  this.worker.postMessage({frame,photo:false},[frame])
 }
 fail(reason){
  if(this.closed)return;
  this.close();this.state(reason)
 }
 close(){
  if(this.closed)return;
  this.closed=true;this.ready=false;clearInterval(this.timer);
  this.worker?.terminate();
  this.video.onerror=null;this.video.pause();this.video.removeAttribute('src');this.video.load();
  URL.revokeObjectURL(this.url);
  this.render?.close();this.video.remove();this.canvas.remove()
 }
}
