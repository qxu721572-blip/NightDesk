import {backdropImage,scenery} from './stills.mjs';
import {programView} from './film.mjs';
import {drawLips} from './mouth.mjs';
import {stamp,paint,frameWords} from './portrait.mjs';
import {movieFrame,waitMovie} from './movies.mjs';
const W=720,H=1280,MAX_MEMORY=96*1024*1024;
const color=(v,d)=>/^#[\da-f]{6}$/i.test(v)?v:d;
function newCanvas(){
 const c=document.createElement('canvas');c.width=W;c.height=H;return c
}
// Cache cropped artwork once. Follow the preview's live transforms for each moving part.
function artLayers(root,v){
 const svg=root.querySelector('svg');if(!svg)return null;
 const colors={...v.actor,...v.scene},out={};
 for(const [name,x,y,w,h] of [
  ['skyLayer',0,0,360,452],['drops',0,0,360,350],['windowLayer',0,0,360,412],
  ['reader',40,175,280,300],['face',74,148,212,206],['blink',104,247,152,65],
  ['deskLayer',0,450,360,190],['book',36,365,288,132],['lampLayer',0,310,104,166]
 ]){
   if(name==='drops'&&v.scene.style!=='rain')continue;
   const el=svg.querySelector('.'+name),node=el.cloneNode(true),layer=svg.cloneNode(false);
   if(name==='reader'){
     node.querySelector('.face').remove();
     if(v.actor.cut==='bob')node.querySelector('.long').remove()
   }
   if(name==='face'){node.querySelector('.blink').remove();node.querySelector('.jaw').remove()}
   if(name==='drops')node.removeAttribute('opacity');
   layer.setAttribute('viewBox',[x,y,w,h].join(' '));layer.setAttribute('width',2*w);layer.setAttribute('height',2*h);layer.append(node);
   const xml=new XMLSerializer().serializeToString(layer).replace(/var\(--([a-z\d]+)\)/g,(_,k)=>color(colors[k],'#604E75'));
   const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
   out[name]={el,img,x,y,w,h}
 }
 return out
}
function readerLayers(root,v,cache){
 const key=v.actor.id+'-'+v.scene.id;
 if(cache.key!==key||!cache.layers?.face.el.isConnected){
   cache.key=key;cache.layers=artLayers(root,v)
 }
 return cache.layers
}
function drawReader(c,v,layers){
 if(!layers)return;
 const draw=({img,x,y,w,h})=>{if(img.complete&&img.naturalWidth)c.drawImage(img,x,y,w,h)};
 const move=(layer,inside)=>{
   const style=getComputedStyle(layer.el);
   c.save();
   if(style.transform!=='none'){
     const m=new DOMMatrixReadOnly(style.transform),[cx,cy]=style.transformOrigin.split(' ').map(parseFloat);
     c.translate(cx,cy);c.transform(m.a,m.b,m.c,m.d,m.e,m.f);c.translate(-cx,-cy)
   }
   c.globalAlpha*=Number(style.opacity);draw(layer);inside?.();c.restore()
 };
 c.save();c.scale(W/360,H/640);
 const supplied=scenery(v.scene)||v.scene.style==='none';
 if(!supplied){draw(layers.skyLayer);if(layers.drops)move(layers.drops);draw(layers.windowLayer)}
 if(v.actor.id!=='nd-backdrop')move(layers.reader,()=>move(layers.face,()=>{
   move(layers.blink);
   if(v.mouth>0){c.beginPath();c.ellipse(180,315,7,6*Math.min(1,v.mouth),0,0,2*Math.PI);c.fillStyle='#8f434e';c.fill()}
 }));
 if(!supplied){draw(layers.deskLayer);draw(layers.lampLayer)}
 if(v.actor.id!=='nd-backdrop')move(layers.book);
 c.restore()
}
function paintWords(c,v){
 const {mark,caption}=frameWords(v);
 if(!mark&&!caption)return;
 const wide=c.canvas.width>c.canvas.height,w=wide?H:W,h=wide?W:H,scale=c.canvas.width/w;
 c.save();c.scale(scale,scale);c.textAlign='center';c.textBaseline='middle';c.shadowColor='#050b15';c.shadowBlur=7*scale;c.shadowOffsetY=2*scale;
 if(mark){
   c.font='600 '+(wide?21:26)+'px "Microsoft YaHei", sans-serif';c.fillStyle='#FFF0C7';
   c.fillText(mark,w/2,wide?34:64)
 }
 if(caption){
   const a=Array.from(caption),n=Math.max(wide?33:15,Math.ceil(a.length/(wide?2:3)));
   const size=Math.min(wide?32:37,Math.floor(w*.9/n)),count=Math.ceil(a.length/n);
   c.font='500 '+size+'px "Microsoft YaHei", sans-serif';c.fillStyle='#FFF7F0';
   for(let i=0;i<count;i++)c.fillText(a.slice(i*n,(i+1)*n).join(''),w/2,h*(wide ? .83 : .85)+(i-(count-1)/2)*size*1.55,w*.9)
 }
 c.restore()
}
function visual(root,actor){
 if(root.dataset.film){
   const player=root.querySelector('video');
   return player?.readyState>=2?player:null
 }
 if(actor.movie)return movieFrame(root,actor.id);
 if(actor.photo){
   const img=root.querySelector('.stillVisual');
   return img?.naturalWidth?img:null
 }
 return null
}
function drawBackdrop(c,v,w,h){
 c.fillStyle='#0c1621';c.fillRect(0,0,w,h);
 const art=backdropImage(v.scene.id);
 if(!art)return;
 const vw=art.videoWidth||art.naturalWidth,vh=art.videoHeight||art.naturalHeight;
 const scale=Math.max(w/vw,h/vh),width=vw*scale,height=vh*scale;
 c.drawImage(art,(w-width)/2,(h-height)/2,width,height)
}
function renderVisual(c,v,video,film=false){
 const w=c.canvas.width,h=c.canvas.height;
 c.save();
 if(!film)drawBackdrop(c,v,w,h);
 else{c.fillStyle='#0c1621';c.fillRect(0,0,w,h)}
 if(video){
   const vw=video.videoWidth||video.naturalWidth,vh=video.videoHeight||video.naturalHeight;
   const scale=Math.min(w/vw,h/vh),fw=vw*scale,fh=vh*scale;
   c.drawImage(video,(w-fw)/2,(h-fh)/2,fw,fh)
 }
 c.restore();
 if(video)paintWords(c,v)
}
function paintFrame(c,v,root,cache){
 if(root.dataset.film||v.actor.movie||v.actor.photo)return renderVisual(c,v,visual(root,v.actor),!!root.dataset.film);
 const lili=v.actor.id==='lili';
 c.save();c.scale(c.canvas.width/W,c.canvas.height/H);const bg=c.createLinearGradient(0,0,W,H);
 bg.addColorStop(0,color(v.scene.sky,'#242344'));bg.addColorStop(.6,color(v.scene.sky2,'#676488'));bg.addColorStop(1,'#141629');c.fillStyle=bg;c.fillRect(0,0,W,H);
 if(scenery(v.scene)||v.scene.style==='none'){
   drawBackdrop(c,v,W,H);
   if(v.actor.id==='nd-backdrop'){c.restore();paintWords(c,v);return}
 }
 if(lili){
   const img=root.querySelector('.liliPortrait img');
   c.beginPath();c.moveTo(92,548);c.arc(360,548,268,Math.PI,Math.PI*2);c.lineTo(628,920);c.quadraticCurveTo(628,958,590,958);c.lineTo(130,958);c.quadraticCurveTo(92,958,92,920);c.closePath();
   c.lineWidth=12;c.strokeStyle='#34284C';c.stroke();c.lineWidth=5;c.strokeStyle='#DCC3F4';c.stroke();c.save();c.clip();
   if(img?.complete&&img.naturalWidth===1672&&img.naturalHeight===941){c.drawImage(img,0,5,388,491,92,280,536,678);drawLips(c,v.mouth)}
   c.restore()
 }else{
   drawReader(c,v,readerLayers(root,v,cache))
 }
 c.restore();paintWords(c,v)
}
export class StageFeed{
 constructor({radio,sound,preview,notify,update}){
  Object.assign(this,{radio,sound,preview,notify,update});
  this.live=null;this.window=null;this.rec=null;this.cache={};this.download='';this.frames=0;this.fps=0;this.last=0;this.writes=Promise.resolve();
  this.canvas=newCanvas();this.c=this.canvas.getContext('2d',{alpha:false});this.note='尚未录制';
  window.takeProgram=child=>this.lease(child)
 }
 // Match the native window's side fill without decoding the video a second time.
 previewSides(v){
  if(this.preview.dataset.layout!=='landscape'||this.preview.dataset.wide==='true')return;
  const time=performance.now();
  if(this.sideActor===v.actor.id&&time-this.sideAt<220)return;
  this.sideAt=time;this.sideActor=v.actor.id;
  if(!this.thumb){
   this.thumb=document.createElement('canvas');this.thumb.width=72;this.thumb.height=128;
   this.wash=document.getElementById('previewWash').getContext('2d',{alpha:false})
  }
  paintFrame(this.thumb.getContext('2d',{alpha:false}),v,this.preview,this.cache);
  this.wash.drawImage(this.thumb,0,38.5,72,40.5,0,0,32,18);
  this.wash.fillStyle='rgba(8,17,32,.36)';this.wash.fillRect(0,0,32,18)
 }
 async prepareWindow(){
  const v=programView(this.radio);
  paint(this.preview,v);
  if(v.film?.error)throw Error('原声故事视频无法加载，请检查原片或重新导入。');
  if(v.film)return v.film.readyState>=2;
  if(v.actor.id==='nd-backdrop'&&(scenery(v.scene)||v.scene.style==='none'))return true;
  if(v.actor.movie)return await waitMovie(this.preview,v.actor.id);
  const images=v.actor.photo?[this.preview.querySelector('.stillVisual')]:v.actor.id==='lili'?[this.preview.querySelector('.liliPortrait img')]:
   Object.values(readerLayers(this.preview,v,this.cache)||{}).map(layer=>layer.img);
  if(!images.length||images.some(img=>!img))throw Error('角色预览尚未就绪，请先选好主持人。');
  const loading=images.filter(img=>!img.complete||!img.naturalWidth);
  if(loading.length){
    try{await Promise.all(loading.map(img=>img.decode()))}
    catch{throw Error('角色画面没有加载完整，请重新选择主持人。')}
  }
 }
 nativeCanvas(layout,shortSide=W){
  const v=this.radio.snapshot(),video=visual(this.preview,v.actor);
  const wide=layout==='landscape'&&video&&(video.videoWidth||video.naturalWidth)>(video.videoHeight||video.naturalHeight);
  if(!wide&&shortSide===W){
   if(!this.live)this.draw();
   return this.canvas
  }
  const longSide=shortSide*16/9,w=wide?longSide:shortSide,h=wide?shortSide:longSide;
  const out=this.display??=document.createElement('canvas');
  if(out.width!==w||out.height!==h){out.width=w;out.height=h}
  const ctx=out.getContext('2d',{alpha:false});
  if(video)renderVisual(ctx,v,video,!!this.preview.dataset.film);
  else paintFrame(ctx,v,this.preview,this.cache);
  return out
 }
 draw(){
  const now=performance.now(),v=this.radio.snapshot();
  if(!this.preview.dataset.film&&v.actor.movie&&this.lastMovie===v.actor.id&&!movieFrame(this.preview,v.actor.id)&&this.preview.querySelector('video.movieVisual'))return;
  paintFrame(this.c,v,this.preview,this.cache);this.lastMovie=v.actor.movie?v.actor.id:null;
  this.frames++;if(now-this.last>=1000){this.fps=Math.round(1000*this.frames/(now-this.last));this.last=now;this.frames=0;this.update()}
  if(this.window?.closed){this.window=null;this.sound.mix.setRoute(false);this.cleanup()}
 }
 ensure(){
  if(this.live)return;
  if(!this.canvas.captureStream)throw Error('请用支持本机画布输出的新版 Chrome 或 Edge');
  this.draw();this.last=performance.now();const base=this.canvas.captureStream(30);
  this.live=new MediaStream([...base.getVideoTracks(),...this.sound.mix.output.stream.getAudioTracks().map(t=>t.clone())]);
  this.timer=setInterval(()=>this.draw(),1000/30)
 }
 cleanup(){
  if(this.window&&!this.window.closed||this.rec||this.bridgeActive||this.audition)return;
  clearInterval(this.timer);this.live?.getTracks().forEach(t=>t.stop());this.live=null;this.sound.mix.setRoute(false);this.update()
 }
 open(){
  if(this.native)throw Error('独立窗口正在使用。请先关闭独立窗口。');
  if(this.bridgeActive)throw Error('本机编码器已经占用独立节目源。请先断开，再改用节目窗。');
  if(this.window&&!this.window.closed){this.window.focus();return}
  this.ensure();this.window=window.open('/output','nightRadioOutput');if(!this.window){this.cleanup();throw Error('请允许此本机网站打开节目窗口，再重试')}
  this.update()
 }
 lease(child){
  if(!this.live||this.window!==child||child.location.origin!==location.origin)return null;
  const src=this.live;
  return {stream:src.clone(),isValid:()=>this.live===src&&this.window===child,
   claim:()=>{if(this.window!==child)throw Error();this.sound.mix.setRoute(true);this.update()},
   release:()=>{if(this.window===child){this.sound.mix.setRoute(false);this.update()}}}
 }
 close(){
  if(this.window&&!this.window.closed)this.window.close();
  this.window=null;this.sound.mix.setRoute(false);this.cleanup()
 }
 async begin(disk){
  if(this.rec||this.finalizing)throw Error('正在录制或收尾');
  if(!window.MediaRecorder)throw Error('浏览器未提供原生录制，请用新版 Chrome 或 Edge');
  const mime=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  if(!mime)throw Error('当前浏览器不支持 WebM 音画录制');
  let file=null;
  if(disk){
   if(!window.showSaveFilePicker)throw Error('此浏览器不能直接保存，请使用短录模式');
   file=await window.showSaveFilePicker({suggestedName:'夜读电台-本地排练-'+Date.now()+'.webm',types:[{description:'本机 WebM 录像',accept:{'video/webm':['.webm']}}]})
  }
  if(this.rec||this.finalizing||this.radio.phase==='stopped')throw Error('无法在急停或录制期间启动新录像');
  await this.sound.unlock();this.ensure();
  const rec=new MediaRecorder(this.live,{mimeType:mime,videoBitsPerSecond:1750000,audioBitsPerSecond:112000});
  const sink=file?await file.createWritable():null;
  if(this.rec||this.finalizing||this.radio.phase==='stopped'){if(sink)await sink.abort();this.cleanup();throw Error('录制条件已改变')}
  const chunks=[];let issue=false;
  this.writes=Promise.resolve();this.bytes=0;this.rec=rec;this.recordedAt=Date.now();this.note=sink?'直存本机':'短录模式';
  const fail=()=>{issue=true;this.note='录制失败，请检查存储空间和浏览器编码支持';this.stop()};
  rec.ondataavailable=e=>{
    if(!e.data?.size||issue)return;
    this.bytes+=e.data.size;
    if(sink){this.writes=this.writes.then(()=>sink.write(e.data)).catch(fail)}
    else {chunks.push(e.data);if(this.bytes>MAX_MEMORY||Date.now()-this.recordedAt>480000){this.note='短录已达限制';this.stop()}}
  };
  rec.onerror=fail;
  rec.onstop=async()=>{
    this.finalizing=true;
    try{
     await this.writes;
     if(issue||!this.bytes){if(sink)await sink.abort();throw Error('本条录制无效')}
     if(sink){await sink.close();this.note='录制已写入所选本机文件'}
     else{
       const old=this.download;
       this.download=URL.createObjectURL(new Blob(chunks,{type:mime}));this.downloadAt=this.recordedAt;
       if(old)URL.revokeObjectURL(old);
       this.note='本次短录已完成，请下载保留。'}
     this.notify(this.note)
    }catch{this.note='录制未成功保存，请检查本机文件和磁盘。';this.notify(this.note)}
    finally{this.rec=null;this.finalizing=false;this.cleanup();this.update()}
  };
  try{rec.start(1000);this.update()}
  catch(e){this.rec=null;if(sink)await sink.abort();this.cleanup();throw Error('编码器无法启动')}
 }
 stop(){if(this.rec&&this.rec.state!=='inactive'){this.rec.stop();this.finalizing=true;this.update()}}
 status(){
  return (this.window&&!this.window.closed?(this.sound.mix.routed?'备用网页出声':'网页待启用，主控出声'):'主控出声')+
   (this.live?' · 720×1280 · 目标 30 帧 · 当前绘制 '+this.fps+' 次/秒':'')+' · '+(this.finalizing?'正在保存':this.rec?this.note+' '+stamp((Date.now()-this.recordedAt)/1000)+' · '+(this.bytes/1048576).toFixed(1)+' MB':this.note)
 }
 dispose(){this.stop();this.close();if(this.download)URL.revokeObjectURL(this.download);delete window.takeProgram}
}
