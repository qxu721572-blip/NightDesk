// Preserve fractional phase across render quanta, including 44.1 kHz Windows endpoints.
class DevicePcm extends AudioWorkletProcessor{
 constructor(){
  super();this.block=new Int16Array(1920);this.used=0;this.phase=0;
  this.left=this.right=0;this.running=true;
  this.port.onmessage=()=>{this.running=false}
 }
 process([channels]){
  if(!this.running)return false;
  const left=channels[0],right=channels[1]||left;
  if(!left)return true;
  for(let i=0;i<left.length;i++){
   const l=left[i],r=right[i];
   while(this.phase<48000){
    const t=this.phase/48000;
    this.block[this.used++]=Math.round(Math.min(1,Math.max(-1,this.left+(l-this.left)*t))*32767);
    this.block[this.used++]=Math.round(Math.min(1,Math.max(-1,this.right+(r-this.right)*t))*32767);
    if(this.used===this.block.length){
     this.port.postMessage(this.block.buffer,[this.block.buffer]);
     this.block=new Int16Array(1920);this.used=0
    }
    this.phase+=sampleRate
   }
   this.phase-=48000;this.left=l;this.right=r
  }
  return true
 }
}
registerProcessor('nightdesk-device-pcm',DevicePcm);
