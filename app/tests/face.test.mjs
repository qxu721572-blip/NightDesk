import test from 'node:test';
import assert from 'node:assert/strict';
import {articulate,facePoints,edgeWeights} from '../public/face-mesh.mjs';
import {readPicture,offerPersonMatte} from '../public/picture.mjs';

const distance=(p,i,j)=>Math.hypot(p[3*i]-p[3*j],p[3*i+1]-p[3*j+1]);
const top=[78,191,80,81,82,13,312,311,310,415,308];
const bottom=[78,95,88,178,87,14,317,402,318,324,308];
function mouth(angle){
 const points=new Float32Array(468*3),c=Math.cos(angle),s=Math.sin(angle);
 const place=(i,x,y)=>{
  points[3*i]=200+c*x-s*y;
  points[3*i+1]=300+s*x+c*y
 };
 place(61,-50,0);place(291,50,0);
 for(let i=0;i<=10;i++){
  const gap=12*Math.sin(Math.PI*i/10);
  place(top[i],8*i-40,-gap/3);place(bottom[i],8*i-40,gap*2/3)
 }
 return points
}

test('人脸 · 无脸、多人、五官出框都不交出可播坐标',()=>{
 assert.match(facePoints([],640,480,false).issue,/未找到/);
 assert.match(facePoints([[],[]],640,480,true).issue,/多人/);
 const face=Array.from({length:478},()=>({x:.5,y:.5,z:0}));
 face[33].x=.31;face[263].x=.69;face[10].y=.2;face[152].y=.8;
 assert.equal(facePoints([face],640,480,false).points.length,478*3);
 face[13].x=1.02;
 const invalid=facePoints([face],640,480,false);
 assert.match(invalid.issue,/超出/);assert(!invalid.points)
});
test('口型 · 静音时合拢原本张开的嘴，保留每帧原始坐标',()=>{
 const source=mouth(.57),copy=source.slice();
 const {points}=articulate(source,null,1);
 for(let i=0;i<top.length;i++)assert(distance(points,top[i],bottom[i])<.001);
 assert.deepEqual(source,copy)
});
test('口型 · 倾斜头部和正面张口幅度一致，宽音与圆唇有区别',()=>{
 for(const angle of [0,.8,-.43]){
  const source=mouth(angle);
  const wide=articulate(source,{pose:8,open:.5},1).points;
  const round=articulate(source,{pose:12,open:.5},1).points;
  assert(distance(wide,61,291)>distance(round,61,291));
  const gap=distance(wide,13,14);
  assert(Math.abs(gap-15.5)<.001);
  const quiet=articulate(source,{pose:8,open:.5},.6).points;
  assert(Math.abs(distance(quiet,13,14)/gap-.6)<.001)
 }
})

test('人脸 · 脸沿按到轮廓线段的距离渐变，不受关键点疏密和画面缩放影响',()=>{
 const profile=scale=>{
  const p=new Float32Array(478*3);
  const put=(i,x,y)=>{p[i*3]=x*scale;p[i*3+1]=y*scale};
  put(234,0,0);put(454,300,0);put(93,0,60);
  put(137,1,30);put(123,12,30);put(50,43,30);
  return edgeWeights(p,[{start:234,end:93}])
 };
 const m=profile(1);
 assert.equal(m[234],0);assert(m[137]<.05);assert(m[123]>.3&&m[123]<.5);
 assert.equal(m[50],1);assert.deepEqual(profile(2),m)
});

test('人脸 · 旧布局、停用匹配和自定义布景光强度可以区分，异常值拒绝导入',()=>{
 offerPersonMatte({});
 const read=fields=>{
  const layer={kind:'host'};
  readPicture(layer,{cut:{mode:'person',level:50,soft:36,...fields}});
  return layer.cut
 };
 try{
  assert.deepEqual(read({}),{mode:'person',level:50,soft:36});
  for(const light of [0,72,100])assert.equal(read({light}).light,light);
  for(const light of [-1,101,2.5,'80',null])assert.throws(()=>read({light}),/抠像或调色参数/)
 }finally{offerPersonMatte(null)}
})
