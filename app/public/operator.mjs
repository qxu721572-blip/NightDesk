// Desk-only helpers. Public stage views never receive a role menu, billing summary or draft.
const $=id=>document.getElementById(id);
const labels={name:'小满',cat:'小猫',rain:'雨声',night:'晚安',other:'陪伴'};
const origins={manual:0,ordinary:300,quiet:900,candidates:-1};
const paceLabel={manual:'默认节奏',ordinary:'普通夜话 · 五分钟',quiet:'安静故事 · 十五分钟',candidates:'深夜陪听 · 仅提词'};
const reason={
 'SKIP_REPLY':'主动跳过','DISCARD':'丢弃候选','CANCEL_REPLY':'撤销待播','ASSIST_CANCEL':'取消拟答','ASSIST_STALE':'错过有效期',
 'ASSIST_FAILED':'拟答或合成失败','ASSIST_MISSED':'未赶上本次停顿','ASSIST_INVALID':'状态变化已撤销','NOT_READY':'语音未就绪',
 'REPLY_EXPIRED':'排队到期','HUMAN_TAKEOVER':'真人接管','HARD_STOP':'急停','AUDIO_ERROR':'音频异常','FILTER':'本机过滤'
};
export function operator(opts){
 const {radio:r,director:d,actors,sets,bind,wrap,notify,choose,sceneChange,events}=opts;
 let pace='manual',edited=null,started=0,waited=0,prepared=0,peak=0;
 const tally=Object.create(null);
 function block(){
   const cooldown=origins[pace];
   if(cooldown<0)return '仅提词模式，先回评论队列更换节奏';
   const left=Math.ceil((cooldown*1000-(r.now()-r.lastReply))/1000);
   if(cooldown>0&&left>0)return '还需间隔 '+left+' 秒';
   return ''
 }
 d.block=block;
 function available(){
  const active=!['stopped','manual'].includes(r.phase);
  const local=active&&!r.canSkip&&r.phase!=='ended'&&d.status?.text?.mode==='local'&&d.status?.text.enabled&&!r.providers.failText;
  const roster=list=>active?list.slice(0,16).map(({name,id})=>({name,id})):[];
  return {cast:roster(actors),scene:roster(sets),select:local?r.groups.filter(g=>!g.done).map(g=>({id:g.id,name:labels[g.topic]||'陪伴'})):[]}
 }
 async function control(cmd,id){
  if(!['cast','scene','select'].includes(cmd)||!available()[cmd].some(x=>x.id===id))return;
  if(cmd==='cast')choose(actors.find(x=>x.id===id),'segment');
  if(cmd==='scene')sceneChange(sets.find(x=>x.id===id));
  if(cmd==='select'){
    const group=r.groups.find(g=>g.id===id);
    if(group&&d.status?.text?.mode==='local')await d.draft(group,true)
  }
 }
 const editor=$('reviseBox');
 function update(){
  const job=d.job,ready=job?.phase==='review'&&(d.status?.voice?.mode==='windows'||d.status?.voice?.online);
  editor.hidden=!ready;
  if(ready&&edited!==job.ticket){
    edited=job.ticket;$('reviseLine').value=job.group.line
  }else if(!ready){edited=null;$('reviseLine').value=''}
  $('paceHint').textContent=block()||'手动选评需确认。首页自动回应至少间隔一分钟，也遵守这里的更长间隔。';
  $('pace').disabled=!!(r.pending||r.reply||job?.phase==='synthesizing');
 }
 $('pace').onchange=()=>{
   if(!Object.hasOwn(origins,$('pace').value)||r.pending||r.reply||d.job?.phase==='synthesizing'){$('pace').value=pace;return}
   pace=$('pace').value;r.tell('PACE');update()
 };
 bind('saveRevision',async()=>{
  if(!d.job||edited!==d.job.ticket)throw Error('待审稿已变化');
  await d.revise($('reviseLine').value.trim())
 });
 function event(e){
   tally[e.type]=(tally[e.type]||0)+1;
   if(e.type==='ASSIST_CONFIRM')started=e.at;
   if(e.type==='REPLY_ARM'&&started){
    const elapsed=Math.max(0,e.at-started);prepared++;waited+=elapsed;peak=Math.max(peak,elapsed);started=0
   }
   if(['ASSIST_CANCEL','ASSIST_FAILED','ASSIST_MISSED','ASSIST_INVALID','HARD_STOP','HUMAN_TAKEOVER'].includes(e.type))started=0
 }
 function report(){
  const s=d.status;
  const cost=k=>{
    const p=s?.[k],p0=$(k+'Rate').value.trim(),rate=Number(p0);
    if(p0&&!/^(?:0|[1-9]\d{0,3})(?:\.\d{1,8})?$/.test(p0))throw Error('可选平均单价应为每次 0–9999.99999999 元，留空则不估算');
    if(!p)return {状态:'未知，未获取本机接口计数'};
    return {当前模式:p.mode,发起次数:p.attempted,完成次数:p.passed,...(k==='voice'?{已知字符:p.characters}:{已知总词元:p.tokens}),
     假定每次元:p0?rate:null,估算元:s.test?null:p.attempted===0?0:p0?Number((rate*p.attempted).toFixed(8)):null}
  };
  const data={版本:'0.4.2',说明:'本机试播。节目为本页累计，模型计数为服务进程本轮直播互动和配音累计，不含主控助手。估算按自填平均单价乘请求次数，空值未知，非账单。',
   生成时间:new Date().toISOString(),本地测试替身:s?.test??null,节奏:paceLabel[pace],复听关注:$('issue').value,
   节目:{篇数:r.queue.length,段数:r.queue.reduce((a,x)=>a+x.clips.length,0),实际开口:r.replies,合并:r.merged,拦截:r.blocked,预录排入:tally.RECORDED_ARM||0,
    确认到备妥:{样本:prepared,平均毫秒:prepared?Math.round(waited/prepared):null,最长毫秒:prepared?peak:null}},
   模型:{文字:cost('text'),语音:cost('voice')},
   原因:Object.fromEntries(Object.entries(reason).filter(([k])=>tally[k]).map(([k,v])=>[v,tally[k]])),
   最近事件:events.slice(0,120).map(({type,index,part,at})=>({type,index,part,at}))};
  const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.download='电台复盘-'+Date.now()+'.json';a.href=u;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);
  notify('已导出复盘，不含文字内容、录音、令牌与账户')
 }
 bind('saveReport',report);
 return {event,update,available,control}
}
