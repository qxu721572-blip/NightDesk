import {articulate,retarget,edgeWeights,mouthUV} from './face-mesh.mjs';

const vertex=`#version 300 es
layout(location=0) in vec2 position;
layout(location=1) in vec2 sampleAt;
layout(location=2) in float opacity;
layout(location=3) in vec2 oral;
layout(location=4) in vec2 filmed;
uniform sampler2D driver,portrait;
uniform vec2 levels;
uniform float matchLight,contrast;
uniform int pass;
out vec2 uv,lip;
out float feather;
out vec3 lightOffset,black,white;
// Only transfer broad changes in light. Sampling corresponding original points
// before articulation keeps the driver's mouth out of the projected lip detail.
vec3 diffuse(sampler2D image,vec2 at,float level){
 vec2 d=.46*exp2(level)/vec2(textureSize(image,0));
 return .25*(textureLod(image,at+d,level).rgb+textureLod(image,at-d,level).rgb+
             textureLod(image,at+vec2(d.x,-d.y),level).rgb+textureLod(image,at+vec2(-d.x,d.y),level).rgb);
}
void main(){
 gl_Position=vec4(position.x*2.-1.,1.-position.y*2.,0.,1.);
 uv=sampleAt;lip=oral;feather=opacity;lightOffset=vec3(0.);
 black=white=vec3(0.);
 if(pass!=0){
  vec3 a=diffuse(portrait,uv,levels.x);
  vec3 b=diffuse(driver,filmed,levels.y);
  lightOffset=(b-a*contrast)*matchLight;
  if(pass==2){
   vec3 skin=mix(a,b,matchLight);
   black=skin*vec3(.34,.30,.34);
   white=mix(vec3(dot(skin,vec3(.30,.58,.12))),skin,.33)+.11;
  }
 }
}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
in vec2 uv,lip;
in float feather;
in vec3 lightOffset,black,white;
uniform sampler2D driver,portrait;
uniform int pass;
uniform float opening,roundness,matchLight,focus,contrast;
out vec4 pixel;
vec3 skinColor(){
 if(matchLight==0.)return texture(portrait,uv,.6).rgb;
 vec3 detail=textureLod(portrait,uv,focus).rgb;
 return detail*mix(1.,contrast,matchLight)+lightOffset;
}
vec3 insideMouth(){
 float x=abs(lip.x-.5)*2.,y=lip.y;
 // Light and contrast follow this face. Feather in screen pixels so the tongue and
 // enamel do not stay razor-sharp over softly focused footage.
 float edge=sin(y*3.14159)*(1.-x*x);
 float blur=clamp(1.65*fwidth(y),.065,.45);
 float line=.33-.13*x*x+.017*cos(lip.x*39.);
 float teeth=(1.-smoothstep(line-blur,line+blur,y))*smoothstep(.04,.48,opening);
 teeth*=smoothstep(-.08,.20,y)*(1.-smoothstep(.20,.92,x))*(1.-.74*roundness);
 float tip=smoothstep(.52,.98,y+.12*(1.-x));
 vec3 lipColor=skinColor();
 vec3 cavity=black+vec3(.058,.002,.014);
 vec3 tongue=mix(cavity,lipColor*vec3(1.05,.80,.86),.65);
 vec3 shade=mix(cavity,tongue,tip*edge);
 shade=mix(shade,white*(.93-.07*pow(abs(cos(lip.x*19.)),10.)),teeth);
 float softness=clamp(blur*3.8,.4,1.3);
 return mix(lipColor,shade,smoothstep(-.035,softness,edge)*.94);
}
void main(){
 if(pass==0)pixel=vec4(texture(driver,uv).rgb,1.);
 else if(pass==1)pixel=vec4(skinColor(),smoothstep(.12,1.,feather));
 else pixel=vec4(insideMouth(),1.);
}`;
function compile(gl,type,source){
 const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('人像着色器未通过编译。'+gl.getShaderInfoLog(shader));
 return shader
}
function texture(gl,slot){
 gl.activeTexture(gl.TEXTURE0+slot);
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
 return t
}
function coords(points,w,h){
 const uv=new Float32Array(2*points.length/3);
 for(let i=0;i<points.length/3;i++){uv[2*i]=points[3*i]/w;uv[2*i+1]=points[3*i+1]/h}
 return uv
}
const level=p=>Math.log2(.15*Math.hypot(p[3*33]-p[3*263],p[3*33+1]-p[3*263+1]));
const quad=new Float32Array([0,0,1,0,0,1,1,1]);

// Keep two textures resident. Spoken vowels can change between two decoded frames.
export class FaceRender {
 constructor(canvas,mesh){
  const gl=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true,antialias:false,depth:false});
  if(!gl)throw Error('当前浏览器没有启用 WebGL 2，请开启图形加速后重试。');
  this.gl=gl;this.mesh=mesh;
  const program=gl.createProgram();
  gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('显卡未能创建人像合成程序。'+gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc=name=>gl.getUniformLocation(program,name);
  this.pass=loc('pass');this.light=loc('matchLight');this.opening=loc('opening');
  this.levels=loc('levels');this.roundness=loc('roundness');this.focus=loc('focus');
  this.contrast=loc('contrast');
  this.video=texture(gl,0);this.photo=texture(gl,1);
  gl.uniform1i(loc('driver'),0);gl.uniform1i(loc('portrait'),0);
  this.sampler=loc('portrait');
  const attribute=(index,size,data)=>{
   const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   if(data)gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,size,gl.FLOAT,false,0,0);return buf
  };
  this.xy=attribute(0,2);this.uv=attribute(1,2);
  this.opacity=attribute(2,1,new Float32Array(478).fill(1));attribute(3,2,mouthUV());
  this.filmed=attribute(4,2);
  const elements=data=>{
   const buf=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buf);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data,gl.STATIC_DRAW);return buf
  };
  this.surface=elements(mesh.skin);this.mouth=elements(mesh.mouth);
  this.irises=mesh.irises.map(elements);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0,0,canvas.width,canvas.height)
 }
 upload({frame,photo,points,definition}){
  const gl=this.gl,w=frame.width,h=frame.height;
  gl.activeTexture(photo?gl.TEXTURE1:gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,photo?this.photo:this.video);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame);
  const uv=coords(points,w,h);
  if(photo||this.source){
   gl.generateMipmap(gl.TEXTURE_2D);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }
  if(photo){
   this.photoWeights=edgeWeights(points,this.mesh.outline);
   this.source=points;this.sourceUV=uv;
   gl.uniform1i(this.sampler,1)
  }else{
   this.videoUV=uv;
   gl.bindBuffer(gl.ARRAY_BUFFER,this.filmed);gl.bufferData(gl.ARRAY_BUFFER,uv,gl.DYNAMIC_DRAW);
   if(this.source){
    this.weights=edgeWeights(points,this.mesh.outline).map((w,i)=>Math.min(w,this.photoWeights[i]));
    gl.bindBuffer(gl.ARRAY_BUFFER,this.opacity);gl.bufferData(gl.ARRAY_BUFFER,this.weights,gl.DYNAMIC_DRAW);
    gl.uniform2f(this.levels,level(this.source),level(points));
    this.scale=level(this.source)-level(points);
    this.definition=definition;
    gl.uniform1f(this.contrast,.41+.59*definition)
   }
   const fit=retarget(this.source,points,this.weights);
   this.base=fit.points;this.eyeVisible=fit.visible
  }
 }
 render(voice,{drive,amount,light}){
  const gl=this.gl,{canvas}=gl;
  if(gl.isContextLost())throw Error('显卡中断了人像合成，请重新预览。');
  const write=(buf,data)=>{
   gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)
  };
  const {points,open}=drive?articulate(this.base,voice,amount):{points:this.base};
  write(this.xy,quad);write(this.uv,quad);
  gl.uniform1i(this.pass,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  write(this.xy,coords(points,canvas.width,canvas.height));write(this.uv,this.sourceUV||this.videoUV);
  gl.uniform1i(this.pass,1);gl.uniform1f(this.light,this.source?light:0);
  if(this.source)gl.uniform1f(this.focus,this.scale+.6+1.43*(1-this.definition)*light);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.surface);
  gl.drawElements(gl.TRIANGLES,this.mesh.skin.length,gl.UNSIGNED_SHORT,0);
  for(let i=0;i<this.irises.length;i++)if(this.eyeVisible[i]){
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.irises[i]);
   gl.drawElements(gl.TRIANGLES,this.mesh.irises[i].length,gl.UNSIGNED_SHORT,0)
  }
  if(!drive||open>0){
   gl.uniform1i(this.pass,drive?2:0);
   if(!drive)write(this.uv,this.videoUV);
   else{
    gl.uniform1f(this.opening,open);
    gl.uniform1f(this.roundness,voice.pose>=11 ? 1 : voice.pose>=9 ? .55 : 0)
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.mouth);
   gl.drawElements(gl.TRIANGLES,this.mesh.mouth.length,gl.UNSIGNED_SHORT,0)
  }
  if(gl.getError()!==gl.NO_ERROR)throw Error('显卡未能完成这一帧合成，请检查图形加速。');
  canvas.currentTime=(canvas.currentTime||0)+1
 }
 close(){this.gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
