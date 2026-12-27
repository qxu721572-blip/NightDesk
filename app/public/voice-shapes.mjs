// One tile per rendered expression. The mouth tracks the audio clock, even when
// the preview, recorder and output window sample it at different rates.
const aperture=[0,.108,.253,.412,.55,.687,.136,.249,.373,.176,.376,.218,.426,.584];
export const expressionCount=aperture.length;
const rest={pose:0,open:0};
const clamp=n=>Math.max(0,Math.min(1,n));
const frames=40;

export class VoiceShapes {
 constructor(buffer,start,end){
   this.buffer=buffer;
   const rate=this.rate=buffer.sampleRate;
   this.first=Math.round(start*rate);
   this.last=Math.min(buffer.length,Math.round(end*rate));
   const size=Math.round(.035*rate);
   this.samples=new Float32Array(size);
   this.window=Float32Array.from(this.samples,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1)));
   // Goertzel power in the lower vowel, upper vowel and consonant bands.
   this.bins=Float32Array.from({length:Math.floor(Math.min(4050,rate*.48)/45)},(_,i)=>2*Math.cos(2*Math.PI*45*(i+1)/rate));
   this.recent=Array(7)
 }
 read(frame){
   const index=(frame+this.recent.length)%this.recent.length;
   if(this.recent[index]?.frame===frame)return this.recent[index];
   const value={frame,energy:0,round:0};
   this.recent[index]=value;
   const {samples,window,buffer,bins,rate}=this;
   const first=Math.round(frame*rate/frames)-Math.floor(samples.length/2);
   const from=Math.max(first,this.first),to=Math.min(first+samples.length,this.last);
   if(from>=to)return value;
   let lower=0,body=0,upper=0,air=0,power=0;
   for(let channel=0;channel<buffer.numberOfChannels;channel++){
     buffer.copyFromChannel(samples,channel,from);
     let energy=0;
     for(let i=0;i<to-from;i++){
       const v=samples[i];
       energy+=v*v;samples[i]=v*window[i+from-first]
     }
     power+=energy;
     if(energy<samples.length*.00001)continue;
     for(let k=3;k<bins.length;k++){
       let a=0,b=0;
       const coeff=bins[k];
       for(let i=0;i<to-from;i++){
         const next=samples[i]+coeff*a-b;b=a;a=next
       }
       const p=a*a+b*b-coeff*a*b;
       if(k<10)lower+=p;
       else if(k<33)body+=p;
       else if(k<45)upper+=p;
       else air+=p
     }
   }
   const db=10*Math.log10(1e-10+power/(samples.length*buffer.numberOfChannels));
   if(db<=-46)return value;
   const total=lower+body+upper+air+1e-9;
   const hiss=clamp((air/total-.28)*2);
   const balance=10*Math.log10((body+.0015*total)/(air+.28*upper+.0015*total));
   value.round=Math.max(-1,Math.min(1,(balance-3)/11));
   value.energy=clamp((db+46)/30)**1.32*(1-.69*hiss)*(1-.30*clamp(-value.round));
   return value
 }
 at(seconds){
   const frame=Math.round(seconds*frames);
   if(this.frame===frame)return this.current;
   this.frame=frame;
   // Open slightly ahead of voiced sound. Soften width changes over neighbouring
   // syllables, using real samples on both sides, never a synthetic beat.
   const a=this.read(frame-1),b=this.read(frame),c=this.read(frame+1),d=this.read(frame+2),e=this.read(frame+3);
   const energy=.11*a.energy+.25*b.energy+.32*c.energy+.23*d.energy+.09*e.energy;
   if(energy<.066)return this.current=rest;
   // Lip width moves more slowly than the jaw. Keep an intermediate shape when
   // a round vowel leads directly into a wide one.
   const round=(this.read(frame-2).round+2*a.round+3*b.round+4*c.round+
               3*d.round+2*e.round+this.read(frame+4).round)/16;
   let pose;
   if(round>.60)pose=energy<.42?11:energy<.78?12:13;
   else if(round>.23)pose=energy<.4?9:10;
   else if(round<-.38)pose=energy<.27?6:energy<.48?7:8;
   else pose=energy<.23?1:energy<.44?2:energy<.66?3:energy<.86?4:5;
   return this.current={pose,open:aperture[pose]/aperture[5]}
 }
}
