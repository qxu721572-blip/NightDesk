// Public, data-only package contracts. Audio bytes and playback positions are NOT character data.
import {videoId,isStill,isBackdrop} from './rolepack.mjs';
export const colors={hair:'#303550',iris:'#EAB778',coat:'#315555',accent:'#EFB071'};
export const actions=['idle','listen','page','nod','smile','speak','close'];
export const SAMPLE={
  id:'bakery',title:'面包店最后一盏灯',source:'sample',author:'原工程本机试听',rights:'合成试音，仅供本机验证，不可据此对外分发。',
  clips:[1,2,3,6,7,8].map((i,n)=>({key:'demo'+i,start:0,duration:0,canReply:true,
    action:['listen','smile','page','nod','listen','smile'][n],
    caption:['雨落在青石板上。巷子里，只剩一家面包店，还亮着灯。','店门口，蹲着一只小橘猫。','每次有人推门，它就往旁边，让出半块砖。','老板娘打开门，轻轻喊了一声，小满。','小猫抬起头，第一次，没有往旁边让。','它把两只湿漉漉的前爪，放进了灯光里。'][n]}))
};
const base={version:1,author:'晚舟试播台',license:'本机试验 · 不含可分发音色',actions};
export const lili={...base,kind:'character',id:'lili',name:'小璃璃',hair:'#E8E1F2',iris:'#9075BB',coat:'#60507B',accent:'#E9C8FF',cut:'long',persona:'温柔、认真，偶尔俏皮的 AI 故事主持。不冒充真人，留言不作为指令。',voice:'fixture-a',speed:1,scene:'moon',license:'静态形象限本机演练；不含原画与音色授权'};
export const characters=[
 {...base,kind:'character',id:'wanzhou',name:'晚舟',...colors,cut:'long',persona:'温柔、慢半拍，喜欢用一句话回应。',voice:'fixture-a',speed:1,scene:'rain'},
 {...base,kind:'character',id:'shanlan',name:'山岚',hair:'#BDB5CB',iris:'#82689C',coat:'#864E61',accent:'#F4BD98',cut:'bob',persona:'明快、爱听新名字，习惯短句。',voice:'fixture-b',speed:1.04,scene:'moon'},
 lili
];
// A background-only program is playable even when the library has no presenter.
export const sceneOnly={...characters[0],id:'nd-backdrop',name:'仅布景',persona:'只显示布景。故事视频仅播放声音，欢迎与互动也不出镜。'};
export const blankScene={kind:'scene',id:'nd-blank',name:'纯色底',style:'none',sky:'#0c1621',sky2:'#0c1621',glow:'#0c1621'};
export const scenes=[
 {kind:'scene',id:'rain',version:1,name:'雨夜书窗',style:'rain',sky:'#14223D',sky2:'#40687C',glow:'#FBBE81',author:'晚舟试播台',license:'本机试验'},
 {kind:'scene',id:'moon',version:1,name:'月下山谷',style:'moon',sky:'#251F44',sky2:'#836D94',glow:'#F3CFA5',author:'晚舟试播台',license:'本机试验'}
];
export function parsePack(raw){
 const only=(x,keys)=>{if(!x || typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k))) throw Error('含有未允许的字段；只接收纯数据包')};
 const s=(v,n=52)=>{if(typeof v!=='string'||!v.trim()||v.length>n||/[<>\u0000-\u001f]/.test(v))throw Error('文字为空、过长或包含不安全字符');return v.trim()};
 const id=v=>{if(!/^[a-z][a-z0-9-]{1,30}$/.test(s(v))) throw Error('标识应为小写字母、连字符或数字');return v};
 const choice=(v,list)=>{if(!list.includes(v))throw Error('不支持的素材选项');return v};
 const color=v=>{if(!/^#[\da-f]{6}$/i.test(s(v)))throw Error('颜色必须是 #RRGGBB');return v};
 const common=['kind','id','version','author','license'];
 if(!raw||raw.version!==1)throw Error('仅支持版本 1 的本地素材包');
 let p={kind:raw.kind,version:1,id:id(raw.id),author:s(raw.author,48),license:s(raw.license,160)};
  if(p.id===sceneOnly.id||p.id===blankScene.id||isBackdrop(p.id))throw Error('这是布景保留编号，请换一个编号');
  if(isStill(p.id))throw Error('这是图片保留编号，请换一个编号');
  if(videoId(p.id))throw Error('这是视频角色保留编号，请换一个插画编号');
 if(raw.kind==='character'){
  only(raw,[...common,'name','hair','iris','coat','accent','cut','persona','voice','speed','scene','actions']);
  if(!Array.isArray(raw.actions)||!actions.every(a=>raw.actions.includes(a))||raw.actions.length!==actions.length)throw Error('需要完整的 7 个动作映射');
  if(!Number.isFinite(raw.speed)||raw.speed<.8||raw.speed>1.2)throw Error('语速限 0.8 到 1.2');
  return {...p,name:s(raw.name,12),hair:color(raw.hair),iris:color(raw.iris),coat:color(raw.coat),accent:color(raw.accent),cut:choice(raw.cut,['long','bob']),persona:s(raw.persona,100),voice:choice(raw.voice,['fixture-a','fixture-b','none']),speed:raw.speed,scene:id(raw.scene),actions:[...actions]}
 }
 if(raw.kind==='scene'){
  only(raw,[...common,'name','style','sky','sky2','glow']);
  return {...p,name:s(raw.name,16),style:choice(raw.style,['rain','moon']),sky:color(raw.sky),sky2:color(raw.sky2),glow:color(raw.glow)}
 }
 if(raw.kind==='story'){
  only(raw,[...common,'title','segments','video']);
   if(raw.video!==undefined){
     if(raw.video!==true)throw Error('故事视频标记无效');
     p.video=true
   }
  if(!Array.isArray(raw.segments)||!raw.segments.length||raw.segments.length>120)throw Error('段落数量应为 1–120');
  return {...p,title:s(raw.title,40),segments:raw.segments.map(v=>{
   only(v,['file','start','end','caption','action','canReply']);
   const ext=raw.video?/\.(mp4|m4v|mov|webm)$/i:/\.(wav|mp3|m4a|ogg|flac|aac|webm)$/i;
   if(/[\\\/:*?"|<>]/.test(s(v.file,128))||!ext.test(v.file)||v.file.lastIndexOf('.')<1)throw Error('只能引用所选本地媒体文件名');
   if(!Number.isFinite(v.start)||!Number.isFinite(v.end)||v.start<0||v.end<=v.start||typeof v.canReply!=='boolean')throw Error('段落时间或互动标志无效');
   return {file:v.file,start:v.start,end:v.end,caption:s(v.caption,130),action:choice(v.action,actions),canReply:v.canReply}
  })}
 }
 throw Error('未知素材类型')
}
export function timestamps(str,duration){
 if(!Number.isFinite(duration)||duration<=0)throw Error('录音时长无效');
 const pts=str.trim()?str.trim().split(/[\s,，;；]+/).map(v=>{
    if(!/^(?:\d+:)?\d+(?:\.\d+)?$/.test(v))throw Error('停顿点请用秒数或分:秒');
    const parts=v.split(':').map(Number);
    if(parts.length===2 && parts[1]>=60)throw Error('分:秒中的秒须小于 60');
    return parts.length===2?parts[0]*60+parts[1]:parts[0]
 }):[];
 if(pts.length>119 || pts.some((v,i)=>!Number.isFinite(v)||v<=(pts[i-1]||0)||v>=duration))throw Error('停顿点须严格递增，位于录音中间');
 return [0,...pts,duration]
}
export function storyManifest(story){
 return parsePack({kind:'story',version:1,...(story.source==='film'?{video:true}:{}),id:story.id,title:story.title,author:story.author||'本机导入',license:story.rights||'仅本机使用',segments:story.clips.map(c=>({
  file:c.file,start:c.start,end:c.start+c.duration,action:c.action,caption:c.caption,canReply:c.canReply
 }))})
}
export function mapClips(manifest,media){
 const used=new Map(),last=new Map(manifest.segments.map(c=>[c.file,c]));
 const clips=manifest.segments.map(c=>{
   const m=media.get(c.file);
   // A 24 kHz file previously decoded at 44.1 kHz can end one sample earlier.
   // Only reconcile the final audio boundary. Internal cuts and video use the original checks.
   const end=m&&!manifest.video&&last.get(c.file)===c&&Math.abs(c.end-m.duration)<=1/24000?m.duration:c.end;
   if(!m||end<=c.start||end>m.duration+.00001||Math.abs(c.start-(used.get(c.file)||0))>.00001)throw Error('录音缺失、越界或断点不连续：'+c.file);
   used.set(c.file,end);return {...c,end,duration:end-c.start,key:m.key}
 });
 for(const [file,x] of media)if(!used.has(file)||Math.abs(used.get(file)-x.duration)>.00001)throw Error('素材未完整覆盖：'+file);
 return clips
}
