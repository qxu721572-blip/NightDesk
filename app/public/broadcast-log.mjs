// Per-program output observations only. Never retain a message, a room name, voice data or credentials.
const metrics=['messages','arrivals','gifts','manual','hits','answers','facts','welcomes','hosts','thanks','insertions'];
const counts=()=>Object.fromEntries(metrics.map(k=>[k,0]));
export const manualMetrics=[
 ['viewers','观众总数'],['peak','最高在线'],['watch','平均观看（秒）'],['likes','点赞数'],['follows','新增关注']
];
export function platformNumbers(values){
 const out={};
 for(const [key,label] of manualMetrics){
   const v=String(values[key]??'').trim();
   if(!v){out[key]=null;continue}
   if(!/^\d{1,9}$/.test(v))throw Error(label+'请填非负整数，不清楚请留空。');
   out[key]=Number(v)
 }
 return out
}
export function newRun(now,format){
 return {version:1,start:now,updated:now,end:null,format,seconds:0,programs:0,wraps:0,interruptions:0,
  muted:0,quiet:0,...counts(),minutes:[],alerts:[],platform:'未填写',manualData:platformNumbers({}),change:''}
}
export function minute(run,now){
 const index=Math.floor(Math.max(0,now-run.start)/60000);
 let item=run.minutes.at(-1);
 if(!item||item.index!==index){
   item={index,...counts(),seconds:0,quiet:0,muted:0};
   run.minutes.push(item)
 }
 return item
}
export function bump(run,now,field,n=1){
 if(!n)return;
 run[field]+=n;minute(run,now)[field]+=n
}
export function issue(run,now,message){
 run.alerts.push({at:Math.max(0,Math.floor((now-run.start)/1000)),message});
 if(run.alerts.length>60)run.alerts.shift()
}
export function nextFocus(run){
 if(!run)return '先播放一段节目，再查看本机记录。';
 if(run.interruptions)return '先处理节目声音中断，按告警时间复听同一段。';
 if(run.quiet>=8)return '先检查安静片段是否为有意留白，再核对人声增益。';
 if(run.muted>=8)return '本场有较长的节目静音，核对静音时段是否符合安排。';
 if(run.manual)return '下次先补一条现场没答上的常见问题，用同样的问法试问。';
 if(run.hits>run.facts)return '有资料命中未播完。检查匹配录音、静音、答疑开关和冷却时间。';
 if(!run.messages)return '先用另一台设备发一条新留言，核对识别是否生效，再比较互动量。';
 if(!run.answers)return '有留言但未播完回复。检查是否仅看留言、音色不可用或没有可插话的停顿。';
 if(run.manualData.watch===null)return '填入平台的平均观看秒数，下一场只更换开头，其他条件尽量保持相同。';
 return '保持平台、时段和素材一致，下一场只换开头，比较平均观看秒数。'
}
export function makeSummary(run){
 const totals=x=>Object.fromEntries(metrics.map(k=>[k,x[k]]));
 const rounds=x=>({播放秒数:Math.round(x.seconds),节目静音秒数:Math.round(x.muted),持续低电平秒数:Math.round(x.quiet)});
 const labels={messages:'新增留言',arrivals:'进场提示',gifts:'礼物记录',manual:'待核实',hits:'资料命中',answers:'接话播完',facts:'其中资料答疑',welcomes:'欢迎播完',hosts:'主动主持播完',thanks:'致谢播完',insertions:'其他插播播完'};
 const cleanCounts=x=>Object.fromEntries(Object.entries(totals(x)).map(([k,v])=>[labels[k],v]));
 return {版本:1,说明:'本机节目观测。平台数据为手填，空值表示未知。分钟按本机开始播放后的自然经过时间分段，含暂停间隔，只列有记录的分钟。进场提示不等于访客。低电平为连续八秒起的采样估计。答疑属于接话。',
   本机开始:new Date(run.start).toISOString(),本机结束:run.end?new Date(run.end).toISOString():null,
   平台:run.platform,本场改动:run.change,平台手填:Object.fromEntries(manualMetrics.map(([k,label])=>[label,run.manualData[k]])),
   本机统计:{...rounds(run),...cleanCounts(run),节目段次:run.programs,循环回首:run.wraps,音频中断:run.interruptions},
   分钟记录:run.minutes.map(m=>({第几分钟:m.index+1,...rounds(m),...cleanCounts(m)})),
   提醒:run.alerts.map(x=>({经过秒数:x.at,事件:x.message})),下场先看:nextFocus(run)}
}
const incidents={AUDIO_ERROR:'节目声音中断',HUMAN_TAKEOVER:'真人接管',HARD_STOP:'急停',WELCOME_FAILED:'欢迎语未就绪',
 SERVICE_FAILED:'声音或回复服务失败',ASSIST_FAILED:'自动回复准备失败',REPLY_EXPIRED:'排队回应过期',NOT_READY:'停顿时回应未准备完'};
export function journal({now=Date.now,save,library,format}){
 let current=null,before=0,low=0,active=false,kind='',isFact=false,minuteSaved=-1;
 const flush=()=>{if(current){current.updated=now();save(current)}};
 function start(){
   if(current)return;
   const at=now();current=newRun(at,format());minuteSaved=-1;before=at;low=0;kind='';flush()
 }
 function close(message=''){
   if(!current)return;
   if(message)issue(current,now(),message);
   active=false;current.end=now();flush();current=null;low=0;kind=''
 }
 function event(type,reply,wrapped){
   const t=now();
   if(type==='STORY_START'||type==='REPLY_START'){
     start();if(!active)before=t;active=true;
     if(type==='STORY_START')current.programs++;
     if(type==='REPLY_START'){
       isFact=!!reply?.fact;
       const occasion=reply?.occasion;
       kind=occasion==='host'||occasion==='idle'?'hosts':occasion==='gift'?'thanks':
        reply?.welcome?'welcomes':isFact||reply?.origin||reply?.automatic?'answers':'insertions'
     }
   }
   if(!current)return;
   if(type==='NEXT_STORY'&&wrapped)current.wraps++;
   if(type==='REPLY_FINISH'&&kind){
     bump(current,t,kind);if(isFact)bump(current,t,'facts');kind=''
   }
   if(type==='SKIP_REPLY')kind='';
   if(incidents[type])issue(current,t,incidents[type]);
   if(type==='AUDIO_ERROR')current.interruptions++;
   if(['PAUSE','HUMAN_TAKEOVER','AUDIO_ERROR','CUE'].includes(type)){active=false;low=0;kind='';flush()}
   if(type==='PROGRAM_END'||type==='HARD_STOP')close()
 }
 function observe(rows,result){
   if(!current)return;
   const t=now();
   bump(current,t,'messages',rows.length);
   bump(current,t,'arrivals',result.arrivals||0);bump(current,t,'gifts',result.gifts?.length||0);
   bump(current,t,'manual',rows.filter(x=>x.manual).length);bump(current,t,'hits',rows.filter(x=>x.fact).length);
   if(result.hold)issue(current,t,'自动回应暂停，需人工处理')
 }
 function sample({muted,quiet}){
   const t=now();
   if(!current||!active){before=t;return}
   const diff=(t-before)/1000;before=t;
   if(diff<=0)return;
   bump(current,t,'seconds',diff);
   if(muted)bump(current,t,'muted',diff);
   // Do not call a browser scheduling gap a silent audio sample.
   if(diff>2||!quiet||muted)low=0;
   else{
     const old=low;low+=diff;
     if(low>=8&&old<8){bump(current,t,'quiet',low);issue(current,t,'节目轨连续八秒低电平，请复听这一段')}
     else if(old>=8)bump(current,t,'quiet',diff)
   }
   const index=current.minutes.at(-1).index;
   if(index!==minuteSaved){minuteSaved=index;flush()}
 }
 return {event,observe,sample,flush,close,get current(){return current},get low(){return low},get latest(){return current||library()[0]}}
}
