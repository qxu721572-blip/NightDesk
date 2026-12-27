// MediaPipe's first 468 points form the face surface. The last ten are iris markers.
const count=468,landmarks=478;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const distance=(p,i,j)=>Math.hypot(p[3*i]-p[3*j],p[3*i+1]-p[3*j+1]);
const top=[78,191,80,81,82,13,312,311,310,415,308];
const bottom=[78,95,88,178,87,14,317,402,318,324,308];
const eyes=[
 [[33,246,161,160,159,158,157,173,133],[33,7,163,144,145,153,154,155,133],468],
 [[362,398,384,385,386,387,388,466,263],[362,382,381,380,374,373,390,249,263],473]
];
function band(a,b){
 const triangles=[];
 for(let i=1;i<a.length;i++){
  if(a[i-1]!==b[i-1])triangles.push(a[i-1],b[i-1],a[i]);
  if(a[i]!==b[i])triangles.push(b[i-1],b[i],a[i])
 }
 return triangles
}
export function surface(triangles,outline){
 const irises=eyes.map(([upper,lower,pupil])=>{
  const ring=[...upper,...lower.slice(1,-1).reverse()];
  return new Uint16Array(ring.flatMap((n,i)=>[pupil,n,ring[(i+1)%ring.length]]))
 });
 return {outline,skin:new Uint16Array(triangles.map(e=>e.start)),irises,mouth:new Uint16Array(band(top,bottom))}
}
// Adjacent mesh rings can be just one pixel apart near the temples. Measure
// distance in the projected image so the blend has a consistent visible width.
export function edgeWeights(points,outline){
 const width=distance(points,234,454),radius=width*.105;
 const squared=new Float32Array(landmarks).fill(radius*radius);
 for(const {start,end} of outline){
  const x=points[3*start],y=points[3*start+1];
  const dx=points[3*end]-x,dy=points[3*end+1]-y,len=dx*dx+dy*dy;
  for(let i=0;i<count;i++){
   const u=points[3*i]-x,v=points[3*i+1]-y;
   const t=len?clamp((u*dx+v*dy)/len):0,a=u-dx*t,b=v-dy*t;
   squared[i]=Math.min(squared[i],a*a+b*b)
  }
 }
 return squared.map(d=>Math.min(1,Math.sqrt(d)/radius))
}
export function facePoints(faces,w,h,photo){
 if(faces.length!==1)return {issue:faces.length?'检测到多人，请使用单人素材':'未找到人脸，请用光线充足的正面素材'};
 const points=new Float32Array(landmarks*3),face=faces[0];
 for(let i=0;i<landmarks;i++){
  const p=face[i];
  points[3*i]=p.x*w;points[3*i+1]=p.y*h;points[3*i+2]=p.z*w
 }
 const span=distance(points,33,263);
 if(span<36)return {issue:'人脸太小，请选用近一些的镜头'};
 if([33,263,61,291,13,14].some(i=>face[i].x<.01||face[i].x>.99||face[i].y<.01||face[i].y>.99))
  return {issue:'五官超出画面，请保持整张脸可见'};
 const along=(i,j,k)=>((points[3*i]-points[3*j])*(points[3*k]-points[3*j])+
   (points[3*i+1]-points[3*j+1])*(points[3*k+1]-points[3*j+1]))/distance(points,j,k)**2;
 const yaw=Math.abs(along(1,33,263)-.5),pitch=along(1,10,152);
 if(yaw>(photo ? .16 : .48)||pitch<.32||pitch>.82)return {issue:photo?'请换一张正对镜头的照片':'转头幅度过大，等待正脸'};
 if(photo&&eyes.some(([a,b])=>distance(points,a[4],b[4])<.08*distance(points,a[0],a[8])))
  return {issue:'照片中眼睛被遮挡或闭合，请换一张睁眼照'};
 return {points}
}

// Fit the donor's 3D features into the moving head's two projected axes.
// A stable skull fit leaves the jaw, lips and eyelids free to articulate.
const anchors=[10,67,297,109,338,127,356,234,454,93,323,132,361,172,397,152,168,6,1,33,263];
function projection(src,dst){
 const mean=[0,0,0,0,0],n=anchors.length;
 for(const i of anchors){
  const k=3*i;
  for(let c=0;c<3;c++)mean[c]+=src[k+c]/n;
  mean[3]+=dst[k]/n;mean[4]+=dst[k+1]/n
 }
 const rows=[new Float64Array(5),new Float64Array(5),new Float64Array(5)];
 for(const i of anchors){
  const k=3*i,s=[src[k],src[k+1],src[k+2],dst[k],dst[k+1]].map((x,j)=>x-mean[j]);
  for(let r=0;r<3;r++)for(let c=0;c<5;c++)rows[r][c]+=s[r]*s[c]
 }
 for(let c=0;c<3;c++){
  const row=rows[c],pivot=row[c];
  for(let j=c;j<5;j++)row[j]/=pivot;
  for(let i=0;i<3;i++)if(c!==i){
   const scale=rows[i][c];
   for(let j=c;j<5;j++)rows[i][j]-=scale*row[j]
  }
 }
 return (k,c)=>mean[c]+(src[k]-mean[0])*rows[0][c]+(src[k+1]-mean[1])*rows[1][c]+(src[k+2]-mean[2])*rows[2][c]
}
function matchGap(out,track,upper,lower,weight){
 for(let i=1;i<upper.length-1;i++)for(let c=0;c<2;c++){
  const a=3*upper[i]+c,b=3*lower[i]+c,offset=((out[b]-out[a])-(track[b]-track[a]))*.5*weight;
  out[a]+=offset;out[b]-=offset
 }
}
function eyeMotion(track,upper,lower,pupil){
 const a=upper[0],b=upper[8],u=upper[4],v=lower[4],width=distance(track,a,b);
 const x=(track[3*b]-track[3*a])/width,y=(track[3*b+1]-track[3*a+1])/width;
 const dx=track[3*pupil]-(track[3*a]+track[3*b])*.5;
 const dy=track[3*pupil+1]-(track[3*a+1]+track[3*b+1])*.5;
 const gap=((track[3*v+1]-track[3*u+1])*x-(track[3*v]-track[3*u])*y)/width;
 const open=clamp((gap-.12)/.23);
 const height=((track[3*pupil+1]-(track[3*u+1]+track[3*v+1])*.5)*x-
  (track[3*pupil]-(track[3*u]+track[3*v])*.5)*y)/width;
 return {side:clamp((dx*x+dy*y)/width,-.17,.17),height:clamp(height,-.08,.08),open}
}
function followEyes(out,track){
 // Both irises look at the same target. Share their direction in eye-local
 // coordinates so one noisy pupil or blinking lid cannot pull the eyes apart.
 const samples=eyes.map(eye=>eyeMotion(track,...eye));
 const mean=k=>samples.reduce((s,v)=>s+v[k]*v.open,0)/Math.max(1,samples[0].open+samples[1].open);
 const side=mean('side'),height=mean('height');
 for(const [i,[upper,lower,pupil]] of eyes.entries()){
  const {open}=samples[i],a=3*upper[0],b=3*upper[8],u=3*upper[4],v=3*lower[4],k=3*pupil;
  matchGap(out,track,upper,lower,1-.78*open*open);
  // At a blink the tracker can still leave a narrow gap. Close the eyelid
  // contours together and stop drawing the eye interior instead of squeezing
  // the entire white of the photographed eye into a bright one-pixel line.
  const reveal=clamp(open*2);
  if(reveal<1)for(let j=1;j<upper.length-1;j++)for(let c=0;c<2;c++){
   const top=3*upper[j]+c,bottom=3*lower[j]+c;
   const line=(out[top]+out[bottom])*.5;
   out[top]=line+(out[top]-line)*reveal;
   out[bottom]=line+(out[bottom]-line)*reveal
  }
  const w=out[b]-out[a],h=out[b+1]-out[a+1];
  const cx=(out[u]+out[v])*.5,cy=(out[u+1]+out[v+1])*.5;
  const shift=(((out[a]+out[b])*.5-cx)*w+((out[a+1]+out[b+1])*.5-cy)*h)/(w*w+h*h);
  const dx=(shift+.85*side+(i?-.01:.01))*open,dy=height*open;
  out[k]=cx+w*dx-h*dy;
  out[k+1]=cy+h*dx+w*dy
 }
 return samples.map(s=>s.open>0)
}
export function retarget(photo,track,opacity){
 if(!photo)return {points:track,visible:[true,true]};
 const project=projection(photo,track),out=track.slice();
 for(let i=0;i<count;i++){
  const k=3*i,t=.68*opacity[i]**2;
  out[k]+=t*(project(k,3)-track[k]);
  out[k+1]+=t*(project(k,4)-track[k+1])
 }
 const visible=followEyes(out,track);
 matchGap(out,track,top,bottom,1);
 return {points:out,visible}
}

export function articulate(base,voice,strength){
 const out=base.slice(),width=distance(base,61,291);
 // Measure in the mouth's own axes. The same aperture works on a tilted face.
 const x=base[3*61],y=base[3*61+1],u=(base[3*291]-x)/width,v=(base[3*291+1]-y)/width;
 const xy=i=>{
  const dx=(base[3*i]-x)/width,dy=(base[3*i+1]-y)/width;
  return [dx*u+dy*v,dy*u-dx*v]
 };
 const pose=voice?.pose||0,open=clamp((voice?.open||0)*strength,0,1.35);
 const stretch=pose>=11 ? -.16 : pose>=9 ? -.09 : pose>=6 ? .075 : 0;
 const upper=top.map(xy),lower=bottom.map(xy),curve=[];
 for(let i=0;i<top.length;i++){
  const [a,b]=upper[i],[c,d]=lower[i];
  const shape=Math.sin(Math.PI*i/(top.length-1))**(pose>=11?1.62:pose>=9?1.17:.84);
  const gap=.31*open*shape,dy=gap-(d-b);
  curve.push({x:(a+c)*.5,y:(b+d)*.5,up:-dy*.23,down:dy*.77})
 }
 for(let i=0;i<count;i++){
  const [a,b]=xy(i);
  if(a<-.42||a>1.42||b<-.61||b>1.55)continue;
  let j=1;
  while(j<curve.length-1&&a>curve[j].x)j++;
  const l=curve[j-1],r=curve[j],t=clamp((a-l.x)/Math.max(.001,r.x-l.x));
  const h=b-(l.y+(r.y-l.y)*t),side=h<0?'up':'down';
  const falloff=(h<0?3.8:1.24)*h;
  const dy=(l[side]+(r[side]-l[side])*t)*Math.exp(-falloff*falloff);
  const dx=(a-.5)*stretch*clamp(1-(Math.abs(a-.5)-.45)*2.4)*Math.exp(-6*h*h);
  out[3*i]+=width*(dx*u-dy*v);
  out[3*i+1]+=width*(dx*v+dy*u)
 }
 // Weld both edges at rest even when the original was recorded speaking.
 for(let j=0;j<curve.length;j++){
  const l=curve[j],a=l.x+(l.x-.5)*stretch;
  for(const [i,b] of [[top[j],upper[j][1]+l.up],[bottom[j],lower[j][1]+l.down]]){
   out[3*i]=x+width*(a*u-b*v);out[3*i+1]=y+width*(a*v+b*u)
  }
 }
 return {points:out,open}
}
export function mouthUV(){
 const uv=new Float32Array(landmarks*2);
 for(const [i,k] of top.entries()){
  const f=i/(top.length-1);
  uv[k*2]=uv[bottom[i]*2]=f;uv[k*2+1]=0;uv[bottom[i]*2+1]=1
 }
 return uv
}
