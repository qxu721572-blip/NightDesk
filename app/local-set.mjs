// Optional, private two-aspect set. Media is never exposed as a static resource.
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,existsSync} from 'node:fs';
import {videoId,isBackdrop} from './public/rolepack.mjs';
import {expressionCount} from './public/voice-shapes.mjs';

function asset(path,limit=64*1024*1024){
 const details=lstatSync(path);
 if(!details.isFile()||details.size>limit)throw Error('布景文件不在支持范围内。');
 return readFileSync(path)
}
const sha=data=>createHash('sha256').update(data).digest('hex');

// The auxiliary sheet and the lake lights belong to specific rendered takes and a specific still.
function readMotion(folder,files,variant,id,actor,welcomes){
 const file=join(folder,'motion.json');
 if(!existsSync(file))return {};
 try{
   const m=JSON.parse(asset(file,65536).toString('utf8'));
   if(m.version!==3||m.actor!==actor||m.id!==id||m.cast!==sha(asset(variant))||m.wide!==sha(asset(files.wide))||
      !Array.isArray(m.welcomes)||m.welcomes.length!==welcomes.length||m.welcomes.some((key,i)=>key!==welcomes[i]))throw Error();
   const {width,height,cell,levels,cols,fps,story,reply,greetings}=m.voice;
   const slots=welcomes.map((_,i)=>i?'welcome-'+(i+1):'welcome');
   if(Object.keys(greetings).length!==slots.length||!Array.isArray(m.takes)||m.takes.length!==slots.slice(1).length||
      slots.slice(1).some((key,i)=>m.takes[i]!==sha(asset(join(folder,key+'.ndrole')))))throw Error();
   const takes=slots.map(key=>greetings[key]);
   const {lamp,cup,boat,shores}=m.lake;
   const int=(n,max)=>Number.isInteger(n)&&n>0&&n<=max;
   const rect=(p,x,y)=>Array.isArray(p)&&p.length===2&&int(p[0],x)&&int(p[1],y);
   if(!rect([width,height],4096,4096)||!rect(cell,256,256)||levels!==expressionCount||!int(cols,256)||!int(fps,60)||
      ![story,reply,...takes].every(list=>Array.isArray(list)&&int(list.length,1500)&&list.every(p=>rect(p,width-cell[0],height-cell[1])))||
      cols*cell[0]>4096||Math.ceil(((story.length+reply.length)*levels+2*takes.reduce((n,t)=>n+t.length,0))/cols)*cell[1]>4096||
      ![lamp,cup,boat].every(p=>rect(p,1920,1080))||!Array.isArray(shores)||shores.length>12||
      !shores.every(p=>Array.isArray(p)&&p.length===4&&rect(p.slice(0,2),1920,1080)&&int(p[2],400)&&int(p[3],1080-p[1])))throw Error();
   const sheet=asset(join(folder,'speech.webp'),12*1024*1024);
   if(sha(sheet)!==m.sheet)throw Error();
   return {motion:{voice:{width,height,cell,levels,cols,fps,story,reply,greetings:Object.fromEntries(slots.map((key,i)=>[key,takes[i]]))},lake:{lamp,cup,boat,shores}},sheet}
 }catch{return {error:'布景动效与原件不匹配或不完整，已保留原画面与预录动作。'}}
}

export function localSet(folder){
 const file=join(folder,'room.json');
 let data;
 try{
   if(!lstatSync(file).isFile())throw Error();
   data=JSON.parse(readFileSync(file,'utf8'))
 }catch(e){return e.code==='ENOENT'?null:{error:'本机布景配置未能读取。'}}
 const {name,id,actor}=data||{};
 if(!videoId(actor)||typeof id!=='string'||!isBackdrop(id)||typeof name!=='string'||!name.trim()||name.length>12||/[<>\u0000-\u001f]/.test(name))
   return {error:'请核对本机布景的名称、编号和出镜角色。'};
 const welcomes=data.welcomes??[];
 if(!Array.isArray(welcomes)||welcomes.length>10||new Set(welcomes).size!==welcomes.length||
    welcomes.some(key=>typeof key!=='string'||!/^r-[0-9a-f]{20}$/.test(key)))return {error:'本机布景的欢迎录音配对有误。'};
 const variant=join(folder,'cast.ndrole');
 const files={wide:join(folder,'wide.png'),tall:join(folder,'tall.mp4')};
 const {motion,sheet,error}=readMotion(folder,files,variant,id,actor,welcomes);
 return {
   info:{name,id,actor,motion},error,
   cast:existsSync(variant)?{id:actor,file:variant,welcomes}:null,
   read(shape){
     if(shape==='speech'&&sheet)return sheet;
     return asset(files[shape])
   }
 }
}
