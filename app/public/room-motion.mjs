import {isBackdrop} from './rolepack.mjs';

// Associate the local cast with imported backgrounds without attaching private data to saved scenes.
const presenters=new WeakMap();
export function bindPresenter(actor,room){
 if(actor)presenters.set(actor,room)
}
export function presenterRoom(actor,scene){
 return isBackdrop(scene.id)?presenters.get(actor):undefined
}
const rooms=new WeakMap();
const shown=new WeakMap();
export const roomMotion=scene=>rooms.get(scene);

export function installMotion(scene,profile,load,notify){
 const key='nightdesk-motion-01/'+scene.id;
 let saved;
 try{saved=JSON.parse(localStorage.getItem(key))}
 catch{notify('未能读取动效设置，请检查本机存储。')}
 const {voice,lake}=profile;
 // Generic poses have a full range of mouth shapes. The paired greetings
 // have speaking and closed tracks for the very same gestures.
 const offsets=new Map();
 const spoken=(voice.story.length+voice.reply.length)*voice.levels;
 let tiles=spoken;
 for(const [name,points] of Object.entries(voice.greetings)){
   offsets.set(name,tiles);tiles+=points.length
 }
 const closedOffset=tiles-spoken;
 const motion={
   voice,lake,offsets,closedOffset,talk:saved?.talk!==false,light:saved?.light!==false,
   change(talk,light){
     localStorage.setItem(key,JSON.stringify({talk,light}));
     this.talk=talk;this.light=light;
     this.issue='';
     this.select(this.active)
   },
   async select(on){
     this.active=on;
     if(!on||!this.talk){
       this.bitmap?.close();this.bitmap=null;this.level=0;
       return
     }
     if(this.bitmap||this.loading||this.issue)return;
     this.loading=true;
     try{
       const bitmap=await createImageBitmap(await load());
       const {cols,cell}=voice;
       const rows=Math.ceil((tiles+closedOffset)/cols);
       if(bitmap.width!==cols*cell[0]||bitmap.height!==rows*cell[1]){
         bitmap.close();throw Error('口型图尺寸与动作不符。')
       }
       if(this.active&&this.talk)this.bitmap=bitmap;
       else bitmap.close()
     }catch{
       this.issue='随声口型未能载入，当前使用预录动作。';
       notify(this.issue)
     }finally{this.loading=false}
   }
 };
 rooms.set(scene,motion);
 return motion
}

// Use the timestamp of the decoded pose. The media clock can already be one frame ahead.
export function followPose(video){
 if(!video.requestVideoFrameCallback)return;
 const observe=(_,frame)=>{
   if(!video.isConnected)return;
   shown.set(video,frame.mediaTime);
   video.requestVideoFrameCallback(observe)
 };
 video.requestVideoFrameCallback(observe)
}

export function followsVoice(scene,host){
 const fx=rooms.get(scene);
 return !!(fx?.bitmap&&host?.dataset?.paired==='true'&&
   (host.dataset.slot==='story'||host.dataset.slot==='reply'||fx.offsets.has(host.dataset.take))&&
   host.videoWidth===fx.voice.width&&host.videoHeight===fx.voice.height)
}

function mouthFrame(fx,host,speech){
 const {width,height,cell:[w,h],cols,levels,story,fps,greetings}=fx.voice;
 const {slot,take}=host.dataset,track=take?greetings[take]:fx.voice[slot];
 const time=shown.get(host)??host.currentTime;
 const index=Math.min(track.length-1,Math.round(time*fps));
 const [x,y]=track[index];
 fx.level=speech?.open||0;
 const tile=take?fx.offsets.get(take)+index+(speech?0:fx.closedOffset):
   ((slot==='reply'?story.length:0)+index)*levels+(speech?.pose||0);
 const sx=tile%cols*w,sy=Math.floor(tile/cols)*h;
 return {stamp:tile,draw(c,sw,sh){
   c.scale(sw/width,sh/height);
   c.drawImage(fx.bitmap,sx,sy,w,h,x,y,w,h)
 }}
}

export function roomLayers(v,layout,host,sound){
 const room=presenterRoom(v.actor,v.hostScene||v.scene);
 const fx=rooms.get(v.scene),face=rooms.get(room);
 if(!fx&&!face)return;
 const speaking=v.phase==='story'&&v.mode==='host'||v.phase==='reply';
 const audible=speaking&&!v.muted&&(!host?.dataset?.take||v.welcome);
 const lips=followsVoice(room,host)?mouthFrame(face,host,audible?sound.articulation():null):null;
 let back=null;
 if(fx?.light&&layout==='landscape'){
   const now=performance.now(),hold=['paused','stopped','manual','error'].includes(v.phase);
   if(hold)fx.frozen??=now;
   else if(fx.frozen!==undefined){
     fx.delay=(fx.delay||0)+now-fx.frozen;
     delete fx.frozen
   }
   const frame=Math.floor(((fx.frozen??now)-(fx.delay||0))*.024);
   back={stamp:frame,draw:(c,w,h)=>lakeside(c,w,h,frame/24,fx.lake)}
 }
 return {host:lips,back}
}

const {sin,cos,PI}=Math;
function halo(c,x,y,size,color,opacity){
 const paint=c.createRadialGradient(x,y,0,x,y,size);
 paint.addColorStop(0,color);paint.addColorStop(1,'transparent');
 c.globalAlpha=opacity;c.fillStyle=paint;c.fillRect(x-size,y-size,size*2,size*2)
}
function reflection(c,[x,y,rise,depth],moon,t){
 // Distant wave crests appear closer together. Leave the boat's hull in front of the moon path.
 const count=moon?126:24;
 for(let i=0;i<count;i++){
   const seed=i*73.79+x,part=(i+.5)/count,p=part*(.55+.45*part);
   const wave=t*(1.26+p*.53)+seed;
   const dx=rise*(sin(seed*3.7)*.52+cos(wave*.72)*.14+sin(wave+part*3)*.21);
   const px=x+dx,py=y+depth*p+sin(wave*1.15)*(1+part);
   if(moon&&py>551&&py<638&&px>x+9)continue;
   const peak=sin(wave)+.33*sin(wave*1.83+seed);
   const span=(moon?4.7:2.2)*(1+part*1.7)*(1+.62*cos(seed+.7*t));
   c.globalAlpha=Math.min(1,Math.abs(peak))**2*(.24+.33*part)*sin(part*PI)**.42;
   c.fillStyle=peak>0?(moon?'#fffae7':'#ffd488'):'#0b2f47';
   c.fillRect(px-span,py,span*2,(peak>0?1.2:2.35)*(.63+part))
 }
}
function steam(c,[x,y],t){
 // A plume drifts as it rises and dissolves before reaching the sill.
 for(let band=0;band<2;band++){
   const start=band*2.62+t*.84;
   for(let i=0;i<39;i++){
     const p=i/39,a=start-6.4*p;
     const dx=sin(a)*(.6+8*p)+sin(2.4*p-start*.75)*10*p+21*p*p;
     const py=y-6-p*(96+12*sin(start*.48));
     const opacity=sin(p*PI)**.74*(1-p)*(.046+.03*cos(a*.9));
     halo(c,x+dx+band*7-5,py,5+12*p,'#ffe9cd',opacity)
   }
 }
}
function lakeside(c,w,h,t,{shores,lamp,cup,boat}){
 c.scale(w/1920,h/1080);
 for(let i=0;i<shores.length;i++)reflection(c,shores[i],!i,t);
 c.globalCompositeOperation='screen';
 const pulse=.5+.27*sin(t*1.74)+.15*sin(t*3.35)+.08*sin(t*5.6);
 halo(c,...lamp,229,'#ff993f',.065+.083*pulse);
 halo(c,...lamp,90,'#ffda83',.08+.13*pulse);
 halo(c,...boat,58,'#ff963a',.06+.085*(1+sin(t*1.65)));
 steam(c,cup,t);
 // Dust drifts in the light cone just above the table.
 for(let i=0;i<9;i++){
   const p=(i*.729+t*(.027+.005*(i%4)))%1;
   const x=lamp[0]+135*sin(29*i+.55*p)+28*sin(p*4-.17*t+i);
   const y=lamp[1]+23-179*p;
   if(y>lamp[1]-70&&Math.abs(x-lamp[0])<94)continue;
   halo(c,x,y,1.8+(i%3)*.65,'#ffdb99',sin(PI*p)**2*(.39+.22*cos(.77*t+i)))
 }
}
