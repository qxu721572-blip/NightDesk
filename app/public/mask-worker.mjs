// One isolated, lazy CPU segmenter. Only this worker may compile the local WebAssembly bundle.
import {FilesetResolver,ImageSegmenter} from '/cutout/vision_bundle.mjs';

let model;
self.onmessage=async({data})=>{
 const {frame,seq}=data;
 try{
   if(!model){
     const root=new URL('/cutout',self.location).href;
     const files=await FilesetResolver.forVisionTasks(root,true);
     model=await ImageSegmenter.createFromOptions(files,{
       baseOptions:{modelAssetPath:root+'/selfie_segmenter.tflite',delegate:'CPU'},
       runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false
     })
   }
   model.segment(frame,result=>{
     // A one-channel selfie model reports the foreground directly.
     const masks=result.confidenceMasks,person=masks.length===1?masks[0]:masks[1];
     const values=person.getAsFloat32Array(),alpha=new Uint8ClampedArray(values.length);
     for(let i=0;i<alpha.length;i++)alpha[i]=values[i]*255;
     self.postMessage({seq,alpha,width:person.width,height:person.height},[alpha.buffer])
   })
 }catch(e){self.postMessage({seq,error:e.message||'未能分离人物。'})}
 finally{frame.close()}
};
