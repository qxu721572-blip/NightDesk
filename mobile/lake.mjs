// Built-in, entirely local stage. Cache the landscape and redraw only the reflected light.
export function nightLake(width,height){
 const land=document.createElement('canvas');land.width=width;land.height=height;
 const c=land.getContext('2d'),w=width,h=height,n=Math.min(w,h),mx=w*.64,my=h*.29;
 let seed=1436;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function gradient(y,end,stops){
   const g=c.createLinearGradient(0,y,0,end);
   for(const [p,color] of stops)g.addColorStop(p,color);
   return g
 }
 function disk(x,y,r,color){
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
 }
 function bloom(x,y,r,color){
   const g=c.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,color);g.addColorStop(1,'transparent');disk(x,y,r,g)
 }
 c.fillStyle=gradient(0,h*.72,[[0,'#0c1732'],[.49,'#244479'],[.75,'#8487b3'],[.89,'#f2a98f'],[1,'#ffd7af']]);c.fillRect(0,0,w,h);
 for(let i=0;i<260;i++)disk(w*random(),h*.48*random(),n*(.0004+random()*.0013),'rgba(254,243,229,'+(.28+random()*.72)+')');
 bloom(mx,my,n*.32,'#ffe8bc6e');bloom(mx,my,n*.128,'#fff2c4bd');disk(mx,my,n*.068,'#fff5d9');
 for(let i=0;i<46;i++){
   c.fillStyle=random()>.45?'#ffe2dd19':'#40609919';c.beginPath();
   c.ellipse(w*random(),h*(.33+.25*random()),n*(.09+random()*.22),n*(.001+.009*random()),-.023,0,Math.PI*2);c.fill()
 }
 function ridge(level,size,color,phase,slant){
   c.beginPath();c.moveTo(0,h);
   for(let x=0;x<=w+2;x+=2){
     const a=x/n;
     const y=level+slant*(x/w-.5)+size*(.52*Math.sin(6*a+phase)+.25*Math.cos(17*a+phase)+.08*Math.cos(68*a)+.04*random());
     c.lineTo(x,y*h)
   }
   c.lineTo(w,h);c.fillStyle=color;c.fill()
 }
 ridge(.53,.098,'#916e87',1,.04);ridge(.565,.094,'#57587a',3,-.035);ridge(.602,.065,'#343f60',2.7,.05);
 const water=h*.637;
 c.fillStyle=gradient(water,h,[[0,'#96758d'],[.16,'#586889'],[.47,'#254262'],[1,'#101f39']]);c.fillRect(0,water,w,h-water);
 for(let i=0;i<780;i++){
   const y=random();c.fillStyle=i%2?'#fff3cb13':'#07182e30';c.fillRect(w*random(),water+y*(h-water),1+n*(.005+random()*.06),.5+y*1.7)
 }
 const left=w*.27;
 c.fillStyle='#182844';c.beginPath();c.moveTo(0,water-n*.18);c.lineTo(left,water);c.lineTo(left+n*.15,water+n*.008);c.lineTo(0,water+n*.018);c.fill();
 for(let i=0;i<36;i++){
   const x=random()*w*.225,y=water-n*(1-x/(w*.25))*(.07+.18*random());
   c.fillStyle=i%3?'#192a42':'#14233d';c.beginPath();c.moveTo(x,y);
   for(let j=1;j<=6;j++){
     const ay=y+(water-y)*j/6;
     c.lineTo(x+n*.006*j,ay);c.lineTo(x+n*.002*j,ay-n*.005)
   }
   c.lineTo(x-n*.03,water);c.closePath();c.fill()
 }
 c.save();c.translate(left,water);c.scale(n,n);
 c.fillStyle='#15203a';c.fillRect(-.067,-.054,.134,.054);
 c.beginPath();c.moveTo(-.09,-.05);c.lineTo(-.055,-.087);c.lineTo(.048,-.087);c.lineTo(.086,-.052);c.closePath();c.fill();
 c.fillRect(-.045,-.102,.012,.026);
 for(let i=0;i<6;i++){
   const x=-.055+.018*i;
   c.fillStyle='#ffcc84';c.fillRect(x,-.042,.013,.023);bloom(x,-.03,.047,'#ff8f3060')
 }
 c.fillStyle='#0a1c36';c.fillRect(.065,-.006,.137,.006);c.fillRect(.182,-.009,.005,.034);
 c.fillRect(.124,-.052,.004,.052);bloom(.126,-.05,.058,'#ffb251cc');disk(.126,-.05,.0057,'#fff4c4');c.restore();
 const ripples=Array.from({length:125},(_,i)=>{
   const y=random(),x=i<90?mx:left;
   return [x+(random()-.5)*(y+.18)*n*.27,water+(h-water)*y*(i<90?.91:.39),random()*n*.047+3,random()*6,i<90?'#fff2ce':'#ffaf66']
 });
 return {width,height,paint(ctx,outW,outH){
   ctx.scale(outW/w,outH/h);ctx.drawImage(land,0,0);
   const t=performance.now()/1000,baseAlpha=ctx.globalAlpha;
   for(const [x,y,length,p,color] of ripples){
     ctx.fillStyle=color;
     ctx.globalAlpha=baseAlpha*(.32+.25*Math.sin(p+1.3*t+y));
     ctx.fillRect(x+5*Math.sin(p+t),y,length*(.77+.21*Math.sin(p+t)),n*.0024)
   }
 }}
}
