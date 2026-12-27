// Encoding off the UI thread keeps live camera pacing independent of panel rendering.
let surface,context;
self.onmessage=async({data:frame})=>{
 try{
  if(!surface){
   surface=new OffscreenCanvas(frame.width,frame.height);
   context=surface.getContext('2d',{alpha:false});
  }
  context.drawImage(frame,0,0);
  const image=await surface.convertToBlob({type:'image/jpeg',quality:.9});
  self.postMessage(image)
 }catch{self.postMessage(null)}
 finally{frame.close()}
};
