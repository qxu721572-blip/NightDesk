import {FilesetResolver,FaceLandmarker} from '/cutout/vision_bundle.mjs';
import {surface,facePoints} from './face-mesh.mjs';

let model,small,ctx,meter,original,ratio,tick=0;
// Compare the same eye-to-nose region at the same scale. A soft webcam clip
// should not get the same microcontrast as a sharply focused close-up.
function detail(frame,p){
 const span=Math.hypot(p[3*263]-p[3*33],p[3*263+1]-p[3*33+1]);
 const x=(p[3*33]+p[3*263])*.5,y=(p[3*33+1]+p[3*263+1])*.5;
 meter??=new OffscreenCanvas(128,80).getContext('2d',{alpha:false,willReadFrequently:true});
 meter.drawImage(frame,x-span*.5,y-span*.19,span,span*.625,0,0,128,80);
 const data=meter.getImageData(0,0,128,80).data;
 let energy=0;
 for(let j=1;j<80;j++)for(let i=1;i<128;i++){
  const k=4*(128*j+i)+1;
  energy+=Math.abs(data[k]-data[k-4])+Math.abs(data[k]-data[k-512])
 }
 return energy
}
function definition(frame,points,photo){
 if(photo){original=detail(frame,points);return}
 if(!original)return;
 if(tick++%6===0){
  const next=Math.min(1,detail(frame,points)/original);
  ratio=ratio===undefined?next:ratio*.88+next*.12
 }
 return ratio
}
async function init(){
 const root=new URL('/cutout',self.location).href;
 const files=await FilesetResolver.forVisionTasks(root,true);
 model=await FaceLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetPath:root+'/face_landmarker.task',delegate:'CPU'},
  runningMode:'IMAGE',numFaces:2,minFaceDetectionConfidence:.52,minFacePresenceConfidence:.55
 });
 const mesh=surface(FaceLandmarker.FACE_LANDMARKS_TESSELATION,FaceLandmarker.FACE_LANDMARKS_FACE_OVAL);
 self.postMessage({mesh})
}
self.onmessage=async({data})=>{
 const {frame,photo}=data;
 try{
  if(!frame){await init();return}
  const w=frame.width,h=frame.height,scale=640/Math.max(w,h);
  let input=frame;
  if(scale<1){
   const a=Math.round(w*scale),b=Math.round(h*scale);
   if(!small||small.width!==a||small.height!==b){
    small=new OffscreenCanvas(a,b);ctx=small.getContext('2d',{alpha:false})
   }
   ctx.drawImage(frame,0,0,a,b);input=small
  }
  const result=facePoints(model.detect(input).faceLandmarks,w,h,photo);
  // Return the exact decoded frame we measured. Never draw new video under stale landmarks.
  if(result.issue)self.postMessage({photo,issue:result.issue});
  else self.postMessage({frame,photo,points:result.points,definition:definition(frame,result.points,photo)},[frame,result.points.buffer])
 }catch(e){self.postMessage({error:e.message||'人脸定位失败。'})}
 finally{frame?.close()}
};
