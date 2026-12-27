// Meter the painted backdrop before drawing the host. Measure the ungraded host
// separately, so the next frame cannot feed its own exposure back into the meter.
const size=40;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function sample(probe,src,visit,area=[0,0,src.width,src.height]){
 probe.drawImage(src,...area,0,0,size,size);
 const pixels=probe.getImageData(0,0,size,size).data;
 for(let i=0;i<size*size;i++){
  const k=i*4,r=pixels[k],g=pixels[k+1],b=pixels[k+2];
  visit((i%size+.5)/size,(Math.floor(i/size)+.5)/size,.213*r+.715*g+.072*b,r,g,b)
 }
}
function meter(probe,background,engine,rect,m){
 const {canvas,render}=engine,p=render.base;
 const x=p[3]/canvas.width,y=p[4]/canvas.height;
 const w=Math.hypot(p[3*234]-p[3*454],p[3*234+1]-p[3*454+1]);
 const cx=clamp((m.a*x*rect.w+m.c*y*rect.h+m.e)/background.width,.15,.85);
 const cy=clamp((m.b*x*rect.w+m.d*y*rect.h+m.f)/background.height,.2,.8);
 const lights=Array.from({length:4},()=>[0,0,0,0]);
 const ambient=[],shadows=[];
 let key=0,count=0;
 sample(probe,background,(u,v,l,r,g,b)=>{
  ambient.push(l);
  // A lamp should contribute more than a large patch of unlit wall.
  for(const i of [u<cx?0:1,v<cy?2:3]){
   const power=i<2?(.07+l/255)**3:(.15+l/255)**1.5;
   const s=lights[i];
   s[0]+=r*power;s[1]+=g*power;s[2]+=b*power;s[3]+=power
  }
 });
 const area=[Math.max(0,p[3]-w*.65),Math.max(0,p[4]-w*.85)];
 area.push(Math.min(canvas.width,p[3]+w*.65)-area[0],Math.min(canvas.height,p[4]+w*1.3)-area[1]);
 sample(probe,canvas,(u,v,l)=>{
  const dx=(area[0]+u*area[2]-p[3])/w,dy=(area[1]+v*area[3]-p[4])/w;
  if((dx/.36)**2+(dy/.49)**2<1){key+=l;count++}
  shadows.push(l)
 },area);
 const average=ambient.reduce((sum,n)=>sum+n,0)/ambient.length;
 const floor=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.10)];
 return {average,key:key/count,black:floor(shadows)-floor(ambient),
  lights:lights.map(s=>s.slice(0,3).map(n=>n/s[3]))}
}
function balance(data,strength){
 const k=strength/100;
 const contrast=clamp(data.black/160,0,.38);
 const target=clamp(106+.48*data.average,120,177);
 const gain=clamp((target+5)/(data.key+(data.key-127.5)*contrast),.76,1.12);
 const filter='contrast('+(1+contrast*k).toFixed(2)+') brightness('+(1+(gain-1)*k).toFixed(2)+') saturate('+(1-.43*contrast*k).toFixed(2)+')';
 const colors=data.lights.map((rgb,i)=>{
  const peak=Math.max(...rgb),other=Math.max(...data.lights[i^1]);
  const dim=clamp((other-peak)/710,0,.10);
  return rgb.map(v=>Math.round(255*(1-k*(dim+.25*(peak-v)/Math.max(50,peak)))))
 });
 const falloff=k*clamp((108-data.average)/220,0,.36);
 return {filter,colors,trim:k*.95,falloff}
}
export function sceneLight(engine){
 const outputs=new WeakMap();
 let probe,rim,outside;
 return (ctx,rect,strength,scene)=>{
  if(!probe){
   const c=document.createElement('canvas');c.width=c.height=size;
   probe=c.getContext('2d',{alpha:false,willReadFrequently:true});
   probe.imageSmoothingQuality='high'
  }
  const canvas=ctx.canvas,m=ctx.getTransform(),now=performance.now();
  let last=outputs.get(canvas);
  if(!last||last.scene!==scene||now-last.at>360){
   const data=meter(probe,canvas,engine,rect,m);
   if(last&&last.scene===scene){
    // Let a pan change the light gradually, without pumping on each syllable.
    const mix=(a,b)=>a*.72+b*.28;
    for(const key of ['key','average','black'])data[key]=mix(last.data[key],data[key]);
    data.lights=data.lights.map((rgb,i)=>rgb.map((v,j)=>mix(last.data.lights[i][j],v)))
   }
   last={at:now,data,scene};
   outputs.set(canvas,last)
  }
  const {colors,trim,filter,falloff}=balance(last.data,strength);
  const stamp=['host',trim,filter,...colors,m.a,m.b,m.e,m.f,falloff].join('/');
  return {stamp,trim,filter,draw(c,w,h,mask){
   // Project screen lighting onto the layer, including when it is mirrored.
   c.globalCompositeOperation='multiply';
   const p=engine.render.base,scale=w/engine.canvas.width;
   const x=(p[3*234]+p[3*454])*.5*scale,y=p[4]*scale;
   const r=scale*Math.hypot(p[3*234]-p[3*454],p[3*234+1]-p[3*454+1]);
   function wash(dx,dy,index){
    const reach=r*(index===0 ? .54 : .98);
    const gradient=c.createLinearGradient(x-reach*dx,y-reach*dy,x+reach*dx,y+reach*dy);
    for(const t of [0,1])gradient.addColorStop(t,'rgb('+colors[index+t]+')');
    c.fillStyle=gradient;c.fillRect(0,0,w,h)
   }
   wash(m.a,m.c,0);wash(m.b,m.d,2)
   if(falloff){
    const key=c.createRadialGradient(x,y,r*.32,x,y,r*1.18);
    key.addColorStop(0,'white');key.addColorStop(1,'hsl(0 0% '+(100*(1-falloff))+'%)');
    c.fillStyle=key;c.fillRect(0,0,w,h)
   }
   // Reflect nearby background colours only on the inside of the silhouette.
   // The low-resolution mask keeps the window and the lamp out of the face.
   rim??=document.createElement('canvas').getContext('2d');
   outside??=document.createElement('canvas').getContext('2d');
   const rw=Math.round(mask.canvas.width*.6),rh=Math.round(mask.canvas.height*.6);
   if(rim.canvas.width!==rw||rim.canvas.height!==rh){
    for(const layer of [rim,outside]){layer.canvas.width=rw;layer.canvas.height=rh}
   }
   rim.clearRect(0,0,rw,rh);
   rim.save();rim.scale(rw/rect.w,rh/rect.h);
   const inv=m.inverse();
   rim.transform(inv.a,inv.b,inv.c,inv.d,inv.e,inv.f);
   rim.filter='blur(3px)';rim.drawImage(canvas,0,0);rim.restore();
   // Invert before blurring. The bottom of a cropped torso isn't a silhouette.
   outside.fillRect(0,0,rw,rh);outside.save();
   outside.globalCompositeOperation='destination-out';outside.drawImage(mask.canvas,0,0,rw,rh);outside.restore();
   rim.save();rim.globalCompositeOperation='destination-in';rim.filter='blur(4px)';
   rim.drawImage(outside.canvas,0,0);rim.restore();
   c.globalCompositeOperation='screen';c.globalAlpha=trim*.55;
   c.drawImage(rim.canvas,0,0,w,h)
  }}
 }
}
