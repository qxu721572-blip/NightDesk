import {welcomeLine} from './providers.mjs';

// The same curated formats are used by the desk, local reader and online director.
// Imported lines are playout material only. They are never used as model instructions.
export const formats=[
 {id:'studio',name:'综合主持',note:'衔接节目、邀请观众分享，不假装有人发言。',guide:'结合留言给出有细节的简短回应，不虚构现场。',
  lines:["刚来的朋友，今天你想听点什么？","如果换成你，你会怎么选？","先说一个你最想听的话题吧。","今天有什么事，值得你记上一笔？"]},
 {id:'story',name:'故事电台',note:'陪听时留出安静，只在段落间接话。',guide:'留意听众提到的细节，不补写情节，不猜结局。',
  lines:["刚进来的朋友，听到哪儿，就从哪儿开始吧。","刚才哪一句，让你脑子里有画面了？","先别急着猜结尾，听听后面。","要是给这段故事换个名字，你会怎么取？"]},
 {id:'mystery',name:'悬疑推理',note:'让观众猜线索，保留谜底。',guide:'自然接住猜测，指出另一种可能，不确认凶手、不制造真实恐慌。',
  lines:["你先猜，是有人撒了谎，还是有人记错了？","有没有哪句话，你想倒回去再听一遍？","先记住你怀疑的那个人，看看待会儿会不会改。","你更相信亲眼看见的，还是亲耳听见的？"]},
 {id:'chat',name:'轻松聊天',note:'主动抛出具体话题，接住日常分享。',guide:'回应具体的一件小事，可追问一个轻松的小问题，不打探身份。',
  lines:["要是明天不用上班，你今晚会几点睡？","小时候你偷偷攒钱，买的第一样东西是什么？","你吃西瓜，第一勺从中间挖，还是从边上挖？","今天有没有一件小事，让你偷偷乐了半天？"]},
 {id:'music',name:'音乐陪伴',note:'少说话，留给音乐更多空间。',guide:'回应心情或节奏，不猜曲名、歌手，不承诺点歌。',
  lines:["这段旋律，让你想起的是白天，还是晚上？","先听一会儿，把声音调到舒服的位置吧。","要给这段音乐配个画面，你会选海边还是公路？","有没有一首歌，你一听就想起某个人？"]},
 {id:'learn',name:'知识分享',note:'邀请提问，按观众疑点梳理重点。',guide:'仅回应明确的通用概念，信息不足时询问要点，不编事实与出处。',
  lines:["哪一步最容易卡住？可以把问题留下来。","刚才这一步，换你来讲，会怎么打比方？","你是想先听原理，还是先看例子？","今天这段，你最想拿去解决什么问题？"]},
 {id:'product',name:'好物讲解',note:'收集使用场景，价格与售后交给人工。',guide:'只澄清用途和偏好。禁止猜测参数、库存、价格、疗效、售后或催买。',
  lines:["挑东西的时候，你最先看的是哪一点？","你想先看细节，还是想先看怎么用？","说说你平时怎么用，我先听听你的需求。","买回来以后，你最担心哪儿不好用？"]}
];
export const formatFor=id=>formats.find(f=>f.id===id)||formats.find(f=>f.id==='story');
export const intervals=[45,75,120,180,300];
export const awayMinutes=[5,10,15,30];
export function parseSkill(source){
 if(typeof source!=='string'||source.length>4096)throw Error('请使用不超过 4096 字的技能文件。');
 const parts=source.replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const name=parts.shift()?.match(/^# (.{1,24})$/u)?.[1]?.trim();
 if(!name||!welcomeLine(name))throw Error('第一行请用「# 技能名称」，限 2 至 24 个中文字符。');
 const lines=parts.map((row,i)=>{
  const line=row.match(/^- (.*)$/u)?.[1]?.trim();
  if(!welcomeLine(line))throw Error('第 '+(i+1)+' 条口播格式不符。用「- 」开头，正文限 2 至 32 个字及中文标点。');
  return line
 });
 if(!lines.length||lines.length>32)throw Error('一个技能可放 1 至 32 句。');
 return {name,lines:[...new Set(lines)]}
}
export function readPreferences(value){
 const f=formatFor(value?.format);
 const interval=intervals.includes(value?.interval)?value.interval:75;
 const minutes=awayMinutes.includes(value?.minutes)?value.minutes:10;
 const enabled=value?.enabled!==false;
 const extra=value?.markdown?parseSkill(value.markdown):null;
 return {format:f.id,interval,minutes,enabled,markdown:extra?value.markdown:'',custom:!!extra&&value.custom===true}
}
export function selectLines(lines,hasRecording,windowsAllowed,bank){
 // A voice pack takes priority over any implicit switch to a different narrator.
 const takes=lines.filter(hasRecording);
 return takes.length||bank||!windowsAllowed?takes:lines
}
export function nextCue({lines,previous,index}){
 if(!lines.length)return '';
 const i=index%lines.length;
 return lines[i]===previous&&lines.length>1?lines[(i+1)%lines.length]:lines[i]
}
export function automaticReply(format,score,original){
 if(!format||format==='story')return original;
 const hello={studio:'你好呀，今天想聊点什么？',mystery:'欢迎来听，先猜猜看。',music:'欢迎来听歌，慢慢放松。',chat:'欢迎来坐坐，想聊什么都行。',learn:'欢迎来听，有问题可以直接问。',product:'你好呀，想看哪个细节？'};
 switch(score){
  case 100:return '我是智能主播，很高兴在这里遇见你。';
  case 80:return '我在，看到你的留言了。';
  case 60:return '谢谢你喜欢，欢迎一起聊聊。';
  case 55:return '谢谢你，咱们接着听。';
  case 30:return hello[format];
  default:return original
 }
}
