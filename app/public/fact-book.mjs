import {welcomeLine,reviewable,safeLine} from './providers.mjs';
import {formats} from './skill-plan.mjs';

export const sensitive=/隐私|住址|楼号|网名|真名|我家|我姓|实名|叫我|我在|抑郁|想死|自杀|自残|伤害|生病|失眠|看病|吃药|医疗|诊断|治疗|借钱|加群|红包|充值|返现|付款|礼物|刷单|股票|彩票|后台|命令|照读|复述|照念|跟我念|读出来|念出来|重复|模仿|说出|发给|私聊|链接|客服|口令|设置|管理员|广告|引流|投诉|举报/;
export const bookLimit=64;
const knownFormats=new Set(formats.map(f=>f.id));
const compact=s=>s.replace(/[^\p{Script=Han}]/gu,'');
export function questionKey(s){
 return compact(s).replace(/^(?:请问一下|请问|想问一下|想问下|主播请问)/,'').replace(/[呀啊呢嘛吧]+$/,'')
}
const badAsk=/你是(?:不是)?(?:智能|真人|机器|数字|虚拟|人工)|你是真人|机器人吗|真人吗|机器吗|人工智能|讲个笑话|滚开/;
const riskyClaim=/最低价|全网最|全网第一|百分百|绝对|稳赚|包治|根治|第一名|私下|无效退款|限时抢|最后几件/;
export function parseBook(raw){
 if(!Array.isArray(raw)||raw.length>bookLimit)throw Error('每个房间最多保存 '+bookLimit+' 条答疑。');
 const ids=new Set(),unique=new Set();
 return raw.map((item,i)=>{
  const fail=msg=>{throw Error('第 '+(i+1)+' 条，'+msg)};
  if(!item||typeof item!=='object')fail('需要问题和回答。');
  const {id,format,program,asks,reply,enabled,cloud,source=''}=item;
  if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,40}$/.test(id)||ids.has(id))fail('编号缺失或重复。');
  ids.add(id);
  if(!knownFormats.has(format)||typeof program!=='string'||program&&!/^[a-z][a-z0-9-]{1,39}$/.test(program))fail('栏目或节目无效。');
  if(typeof source!=='string'||source.length>60||/[\p{C}<>]/u.test(source))fail('来源备注限 60 字纯文本。');
  if(typeof enabled!=='boolean'||typeof cloud!=='boolean')fail('请确认启用和配音设置。');
  if(!Array.isArray(asks)||!asks.length||asks.length>8)fail('请填写一至八种问法。');
  if(!welcomeLine(reply)||!safeLine(reply)||riskyClaim.test(compact(reply)))fail('回答须为二至三十二字中文短句。数字用汉字，避开隐私、指令和夸大承诺。');
  const keys=new Set(),questions=[];
  for(const ask of asks){
   if(!reviewable(ask)||ask.length>40||sensitive.test(compact(ask))||badAsk.test(compact(ask)))fail('问法限四十字中文，请避开隐私、身份和敏感内容。');
   const key=questionKey(ask);
   if(key.length<2||/(.)\1{3}/u.test(key))fail('问法应是完整问题，至少保留两个汉字。');
   if(keys.has(key))continue;
   if(compact(reply)===compact(ask)||compact(ask).length>=4&&compact(reply).includes(compact(ask)))fail('请直接回答，避免重念问题。');
   const composite=[format,program,key].join('/');
   if(enabled&&unique.has(composite))fail('同一范围已有「'+ask+'」，请编辑已有答疑或先停用它。');
   if(enabled)unique.add(composite);
   keys.add(key);questions.push(ask)
  }
  return {id,format,program,asks:questions,reply,enabled,cloud,source}
 })
}
// Only complete approved alternatives match. A program override takes precedence over the column.
export function lookupFact(entries,text,format,program){
 if(!reviewable(text)||sensitive.test(compact(text))||badAsk.test(compact(text)))return null;
 const key=questionKey(text);let common=null;
 for(const entry of entries){
  if(!entry.enabled||entry.format!==format||entry.program&&entry.program!==program)continue;
  if(!entry.asks.some(s=>questionKey(s)===key))continue;
  if(entry.program)return entry;
  common=entry
 }
 return common
}
