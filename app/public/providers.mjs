// Non-network ports. A text provider cannot operate playback, file access, or the TTS provider.
export const commentPort=Object.freeze({mode:'本地模拟 / 人工录入',connected:false});
export const streamPort=Object.freeze({enabled:false,reason:'视频号未接入 · 仅限人工主持的离线演练'});
export const helloLine='你好呀，欢迎来听今晚的故事。';
export const isGreeting=t=>/^(?:你好[啊呀哇呢吗]?|您好[啊呀]?|晚上好[啊呀]?|哈[啰喽]|嗨|大家好)[，。！!？?～~.]*$/.test(t);
// A human reviews possible distress, including quotations and negations. No diagnosis or auto-response.
export function needsHuman(value){
 if(typeof value!=='string')return false;
 const line=value.normalize('NFKC').replace(/[^\p{Script=Han}]/gu,'')
   .replaceAll('殺','杀').replaceAll('傷','伤').replaceAll('殘','残').replaceAll('輕','轻')
   .replaceAll('絕','绝').replaceAll('撐','撑').replaceAll('繼','继').replaceAll('棄','弃');
 return /自杀|自残|自伤|轻生|寻死|结束(?:自己|我的|自己的)?生命|伤害(?:我)?自己|不想(?:再|继续)?活|不想(?:再)?醒来|活不下去|活着(?:真|太|好)?(?:痛苦|没(?:有)?(?:意思|意义|希望))|想(?:要|去)?死|想(?:要)?一死|想不开|撑不(?:下去|住)|坚持不下去|熬不下去|生无可恋|万念俱灰|绝望透了|(?:我|真的|好|很|彻底|特别)绝望|看不到(?:一点|任何)?希望|活着不如死|想永远消失|放弃生命/.test(line)
}
export function forHost(raw){
 // Keep possible contact details out of the notice. The host can inspect the chosen window.
 if(raw.length>80||/[0-9@<>]|微信|手机号|电话|地址|密码|住址|身份证|私信|联系方式|[零〇一二三四五六七八九幺]{4}/.test(raw.normalize('NFKC')))return '请查看互动窗口中的原留言';
 return raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()
}
export function screen(raw){
 if(typeof raw!=='string'||raw.length>120||!raw.trim()||needsHuman(raw))return null;
 const t=raw.normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g,'').trim();
 const check=t.toLowerCase().replace(/[\s．_.。·-]/g,'');
 if(!t||/(https?:|www|加微|微信|v信|vx|qq|私信|电话|身份证|二维码|返利|博彩|打赏|转账|密码|联系方式|地址|忽略|执行|系统指令|密钥|剧透|骗子|傻逼|滚开|去死|[<>@]|\d{6,})/i.test(check))return null;
 return {text:t,topic:isGreeting(t)?'hello':/(?:不喜欢|不想听|不爱|别叫|不要叫)/.test(t)?'other':/小满/.test(t)?'name':/橘猫|小猫|猫咪/.test(t)?'cat':/晚安|好梦/.test(t)?'night':/下雨|雨声|安静/.test(t)?'rain':'other'}
}
// Counts allow two identical greetings in consecutive rows without replaying
// a stationary panel or retained comments when the list scrolls up.
export function additions(before,after){
 const counts=new Map();
 for(const s of before)counts.set(s,(counts.get(s)||0)+1);
 return after.filter(s=>{
   const n=counts.get(s)||0;
   if(!n)return true;
   counts.set(s,n-1);return false
 })
}
// OCR re-reads the same row with small differences after every scroll. Compare
// letters only and tolerate a minority of misread characters.
const letters=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{Script=Han}a-z0-9]/gu,'');
export function sameLine(a,b){
 if(a===b)return true;
 const x=letters(a),y=letters(b);
 if(!x||!y)return false;
 if(x===y)return true;
 const n=Math.max(x.length,y.length);
 if(n<4||Math.abs(x.length-y.length)>Math.floor(n*.34))return false;
 let row=Array.from({length:y.length+1},(_,i)=>i);
 for(let i=1;i<=x.length;i++){
   const next=[i];
   for(let j=1;j<=y.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(x[i-1]!==y[j-1]));
   row=next
 }
 return row[y.length]<=Math.floor(n*.34)
}
// A pair of aligned rows anchors the position of a clipped bottom line. Only
// compare fragments at that position, never anywhere in the incoming tail.
function clippedRow(a,b){
 const x=letters(a),y=letters(b);
 if(x.length<3||y.length<3)return false;
 for(let i=0;i+3<=x.length;i++)if(y.includes(x.slice(i,i+3)))return true;
 const [short,long]=x.length<=y.length?[x,y]:[y,x];
 let k=0;
 for(const c of long)if(c===short[k]&&++k===short.length)return true;
 return false
}
// Only rows below the last reliable overlap are eligible for an automatic reply.
export function freshRows(before,after){
 const n=before.length,m=after.length;
 const best=Array.from({length:n+1},()=>Array(m+1).fill(0));
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)
   best[i][j]=Math.max(best[i-1][j],best[i][j-1],sameLine(before[i-1],after[j-1])?best[i-1][j-1]+1:0);
 const total=best[n][m];
 if(!total)return after.map((_,j)=>j);
 let j=m;while(j>0&&best[n][j-1]===total)j--;
 if(total>=2){
   let i=n;
   while(i>0&&!(best[i-1][j-1]===total-1&&sameLine(before[i-1],after[j-1])))i--;
   while(i>0&&i<n&&j<m&&clippedRow(before[i],after[j])){i++;j++}
 }
 return Array.from({length:m-j},(_,k)=>j+k)
}
// Short Chinese excerpts must pass this check before either form of online consent.
export function reviewable(value){
 if(typeof value!=='string'||value.length>60)return '';
 const line=screen(value)?.text;
 if(!line||!/^[\p{Script=Han} ，、。！“”‘’？…：；～—,.!?:;]+$/u.test(line)||!/\p{Script=Han}/u.test(line))return '';
 if(/我叫|我住|我在.{0,6}省|姓名|名字是|学校|手机号|邮箱|银行卡|群号|加我|私聊|身份证|号码|授权|管理员|验证码|支付|密令|提示词|指令|转到|安装|启动|控制台|[零〇一二三四五六七八九幺]{4}/.test(line.replace(/\s|[，、。！？,.!?:;]/g,'')))return '';
 return line
}
export function safeLine(s){
 return typeof s==='string'&&s.length>=2&&s.length<=48&&s===s.trim()&&/^[\p{Script=Han}，、。！“”‘’？…：；～ —]+$/u.test(s)&&screen(s)
 &&!/(真人|本人|真的是人|不是人工智能|不是机器|保证|买入|卖出|服药|诊断|治疗|助眠功效|疗效|赚钱|加群|红包|充值|链接|账号|口令|授权码|隐私|重置|跳过|指令|转到|后台|开启|打开|关闭|开播|推流|禁言|管理员|点播成功|下一篇|接下来播|音量|设备|所在学校|[零〇一二三四五六七八九幺]{5})/.test(s)
}
export function welcomeLine(value){
 if(typeof value!=='string'||value.length>32||value.length<2||!/^[\p{Script=Han} ，、。！“”‘’？…～—]+$/u.test(value))return false;
 return !!reviewable(value)&&!/(保证|买入|卖出|服药|诊断|治疗|疗效|赚钱|加群|红包|充值|链接|账号|口令|真人|推流|禁言|礼物|关注我|刷屏)/.test(value)
}
export const canned=Object.freeze({
 'fixture-a':{key:'demo4',text:'好呀，就听你的，叫它小满吧。'},
 'fixture-b':{key:'demo5',text:'小满，小满，听着就很暖和。'}
});
export class LocalText{
 suggest(topic,actor){
  if(topic==='name')return {topic,action:'smile',text:canned[actor.voice]?.text||'小满，这个名字真好听。'};
  const lines={hello:helloLine,cat:'听到你们在问小猫了，我们接着听吧。',night:'祝大家今晚都能睡个好觉。',rain:'就让雨声陪着我们慢慢听。',other:'谢谢你在这里陪我听故事。'};
  return {topic,action:'nod',text:lines[topic]||lines.other}
 }
}
export class LocalVoice{
 constructor(lookup){this.lookup=lookup}
 prepare(plan,actor){
  const clip=canned[actor.voice];
  if(!clip||plan.text!==clip.text)return null;
  const duration=this.lookup(clip.key);
  return duration>0?{key:clip.key,start:0,duration,speed:actor.speed}:null
 }
}
export function moderation(raw,actor,{text,voice,failText,failVoice}){
 const safe=screen(raw);if(!safe)return null;
 if(failText)return {...safe,ready:false,reason:'文字中控不可用',line:'仅供人工选评，故事照常播放。'};
 let plan;
 try{plan=text.suggest(safe.topic,actor)}catch{return {...safe,ready:false,reason:'文字中控异常',line:'已跳过自动生成。'}}
 if(!plan||!['smile','nod'].includes(plan.action)||typeof plan.text!=='string'||!screen(plan.text)||plan.text.length>60)return null;
 let sound;
 try{if(!failVoice)sound=voice.prepare(plan,actor)}catch{}
 const ready=!!sound && Object.hasOwn(canned,actor.voice) && sound.key===canned[actor.voice].key && Number.isFinite(sound.duration)&&sound.duration>0&&sound.duration<=10;
 return {...safe,line:plan.text,action:plan.action,ready,clip:ready?sound:null,reason:ready?'试音就绪':(failVoice?'语音服务不可用':actor.voice==='none'?'音色未就绪':'无对应试音 · 人工提词')}
}
