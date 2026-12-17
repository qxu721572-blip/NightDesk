// A portable .ndrole contains one small JSON header followed by untouched movie bytes.
export const sampleId='v-4566b6daee23447e4c38';
export const slots={idle:'待机',story:'讲故事',reply:'回应',welcome:'欢迎'};
export const mime={mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime'};
export const MAX_PREFIX=4108;
export const CHUNK=4*1024*1024;
export const videoId=id=>typeof id==='string'&&/^v-[a-f0-9]{20}$/.test(id);
export const isBackdrop=id=>/^bg-[a-f0-9]{20}$/.test(id);
export const isStill=id=>/^pic-[a-f0-9]{20}$/.test(id);
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),magic='NDRV0001';
function bad(){throw Error('视频角色包格式有误，请选择原始视频或重新导出的 .ndrole 文件。')}
const only=(v,names)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>names.includes(k));
export function checkManifest(data){
 if(!only(data,['id','name','clips'])||!videoId(data.id)||typeof data.name!=='string'||!data.name.trim()||data.name.length>12||/[<>\x00-\x1f]/.test(data.name))bad();
 if(!Array.isArray(data.clips)||!data.clips.length||data.clips.length>4)bad();
 const seen=new Set();
 const clips=data.clips.map(c=>{
   if(!only(c,['slot','format','size'])||typeof c.slot!=='string'||typeof c.format!=='string'||!Object.hasOwn(slots,c.slot)||!Object.hasOwn(mime,c.format)||
     seen.has(c.slot)||!Number.isSafeInteger(c.size)||c.size<16)bad();
   seen.add(c.slot);return {slot:c.slot,format:c.format,size:c.size}
 });
 const bytes=clips.reduce((total,c)=>total+c.size,MAX_PREFIX);
 if(!Number.isSafeInteger(bytes))bad();
 return {id:data.id,name:data.name.trim(),clips}
}
export function prefix(manifest){
 const bytes=enc.encode(JSON.stringify(manifest));
 if(bytes.length>MAX_PREFIX-12)bad();
 const header=new Uint8Array(bytes.length+12);
 header.set(enc.encode(magic));new DataView(header.buffer).setUint32(8,bytes.length);header.set(bytes,12);
 return header
}
export function parseHeader(bytes,total){
 if(bytes.length<12||!enc.encode(magic).every((b,i)=>bytes[i]===b))bad();
 const size=new DataView(bytes.buffer,bytes.byteOffset,12).getUint32(8);
 if(size>MAX_PREFIX-12||bytes.byteLength<12+size)bad();
 let data;
 try{data=JSON.parse(dec.decode(bytes.subarray(12,12+size)))}catch{bad()}
 const manifest=checkManifest(data);
 let offset=size+12;
 const entries=manifest.clips.map(c=>{const start=offset;offset+=c.size;return {...c,start}});
 if(total!==offset)bad();
 return {manifest,entries}
}
export function formatSize(n){
 return n>=1073741824?(n/1073741824).toFixed(2)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB'
}
export function requestedMotion(v){
 return v.phase==='reply'?(v.welcome?'welcome':'reply'):v.phase==='story'&&v.mode!=='listen'?'story':'idle'
}
export function motionSlot(v,available){
 return resolveMotion(requestedMotion(v),available)
}
export function resolveMotion(pick,available){
 if(available.includes(pick))return pick;
 if(pick==='welcome'&&available.includes('reply'))return 'reply';
 if(pick!=='idle'&&available.includes('story'))return 'story';
 return available.includes('idle')?'idle':available[0]
}
