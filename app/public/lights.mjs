// One transient layer for both the desk preview and the programme feed.
// The output also advances it when a hidden tab's animation frames are suspended.
const lightPlanes=new WeakMap();
const pi=Math.PI;
function glow(c,x,y,size,alpha,warm,star){
 const radius=size*(star?5:8);
 const halo=c.createRadialGradient(x,y,0,x,y,radius);
 halo.addColorStop(0,warm?'#fff4bc':'#f4ffff');
 halo.addColorStop(.16,warm?'#ffde7688':'#a5dbff9c');
 halo.addColorStop(1,warm?'#ffb03200':'#75a9ff00');
 c.globalAlpha=alpha;c.fillStyle=halo;c.fillRect(x-radius,y-radius,radius*2,radius*2);
 c.fillStyle=warm?'#fff9d6':'#ffffff';c.beginPath();
 if(star){
   const a=size*2.2,b=size*3.5;
   c.moveTo(x,y-b);
   c.quadraticCurveTo(x+.12*size,y-.2*size,x+a,y);
   c.quadraticCurveTo(x+.12*size,y+.2*size,x,y+b);
   c.quadraticCurveTo(x-.12*size,y+.2*size,x-a,y);
   c.quadraticCurveTo(x-.12*size,y-.2*size,x,y-b)
 }else c.arc(x,y,size,0,pi*2);
 c.fill()
}
function meteors(c,t){
 // Slightly staggered, parallel arcs with the tail falling away behind each head.
 for(const [start,x0,y0,reach,size] of [[.2,312,28,204,2],[1.1,390,112,160,1.3],[2.1,184,52,156,1.4],[3.4,344,74,295,3.1],[4.3,215,113,190,1.7],[5.6,405,45,216,2.1],[6.6,206,25,136,1.3]]){
   const u=(t-start)/2.65;if(u<=0||u>=1)continue;
   const x=x0-reach*u,y=y0+reach*(.5*u+.12*u*u),tail=reach*Math.min(.44,u);
   const tx=x+tail,ty=y-tail*(.5+.24*u-.12*tail/reach);
   const streak=c.createLinearGradient(tx,ty,x,y);
   streak.addColorStop(0,'#c6dcff00');streak.addColorStop(.8,'#e2eeff9a');streak.addColorStop(1,'#ffebbd');
   c.globalAlpha=Math.sin(pi*u);c.strokeStyle=streak;c.lineWidth=size*.65;
   c.beginPath();c.moveTo(tx,ty);c.quadraticCurveTo(x+tail/2,y-tail*(.25+.12*u),x,y);c.stroke();
   glow(c,x,y,size,c.globalAlpha,true,true)
 }
}
function paint(c,kind,t,length){
 c.clearRect(0,0,360,640);
 if(t>=length)return;
 const firefly=kind==='firefly',shower=kind==='shower';
 const fade=Math.min(1,t/1.1,(length-t)/1.35);
 for(let i=0;i<(firefly?25:34);i++){
   const depth=.3+.7*((i*29)%41)/40,phase=i*2.4;
   const pulse=.5+.5*Math.sin(phase+t*(1.15+depth*1.7));
   const x=12+(i*127)%336,y=(i*73)%239;
   if(firefly){
     glow(c,x+11*Math.sin(phase+t*.9)+3*Math.sin(i+t*2),326+y-11*t*depth+9*Math.cos(phase+t*.75),
       .6+1.35*depth,fade*(.12+.85*pulse)*depth,true,false)
   }else{
     glow(c,x+1.4*t,36+y,1+depth*(1+pulse*1.9),fade*(.1+.86*pulse*pulse)*depth,i%4===0,true)
   }
 }
 if(shower)meteors(c,t*10/length);
 c.globalAlpha=1
}
export function startLights(root,kind,seconds){
 const layer=document.createElement('canvas');layer.width=720;layer.height=1280;
 layer.className='giftLights';layer.setAttribute('aria-hidden','true');
 const c=layer.getContext('2d');c.scale(2,2);
 const start=performance.now();
 let frame,last=-Infinity;
 function update(){
   const now=performance.now();
   if(now-last<30)return;
   paint(c,kind,(now-start)/1000,seconds);last=now
 }
 function loop(){update();frame=requestAnimationFrame(loop)}
 lightPlanes.set(root,{layer,update});root.append(layer);loop();
 return ()=>{cancelAnimationFrame(frame);lightPlanes.delete(root);layer.remove()}
}
export function activeLights(root){
 const active=lightPlanes.get(root);if(!active)return null;
 active.update();return active.layer
}
export function drawLights(c,root){
 const lights=activeLights(root);if(lights)c.drawImage(lights,0,0,c.canvas.width,c.canvas.height)
}
