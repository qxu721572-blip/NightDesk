// Per-program output observations only. Never retain a message, a room name, voice data or credentials.
const metrics=['messages','arrivals','gifts','manual','hits','answers','facts','welcomes','hosts','thanks','insertions'];
const counts=()=>Object.fromEntries(metrics.map(k=>[k,0]));
const cutLabels={automatic:'自动切镜',operated:'手动切镜',giftCuts:'礼物换景',skipped:'未执行切镜'};
const cutFields=x=>Object.fromEntries(Object.entries(cutLabels).map(([k,label])=>[label,x[k]??null]));
const cutCounts=()=>({automatic:0,operated:0,giftCuts:0,skipped:0});
const messages={
 SCENE_ROTATE:{manual:'手动下一景',timer:'图片停留结束',video:'视频播完'},
 SHOT_CHANGE:['篇首开场','按段落编排','进入主讲','回应发声','欢迎发声','主持提问','恢复主讲','手动应用布局'],
 SHOT_BLOCKED:['回复静音','镜头锁定','原片优先','已固定背景','保留纯景','人物图层已锁定','人物靠近画边，保持原构图','保护商品图层，保持原构图','保护商品图层 · 可手动保存讲解构图','人物已旋转，沿用原构图','快切隐藏了人物，保留当前构图','已隐藏主持人','快切不可用，保留当前构图'],
 DELIVERY_CHANGE:['关闭本机监听','恢复本机监听','独立设备接通','独立设备断开','编码器断开','编码器传输中'],
 SHOT_LOCK:['锁定镜头','解除锁定'],SHOT_MODE:['关闭导播','故事陪伴','聊天互动','好物讲解']
};
const occasions={REPLY_ARM:'答复已排队',RECORDED_ARM:'短句已排队',WELCOME_ARM:'主持或欢迎已排队',CANCEL_REPLY:'撤销待播',SKIP_REPLY:'中断插话',REPLY_EXPIRED:'回复过期'};
function recordEvent(run,t,category,message,field){
 if(field)bump(run,t,field);
 run.cues.push({at:Math.max(0,Math.floor((t-run.start)/1000)),category,message});
 if(run.cues.length>300)run.cues.shift()
}
// Only fixed vocabulary is allowed into the event export. Don't serialize event payloads.
function pictureEvent(run,t,type,{reason,kind,muted}){
 const label=Array.isArray(messages[type])&&messages[type].includes(reason)?reason:null;
 const note=(category,message,field)=>recordEvent(run,t,category,message,field);
 if(type==='SHOT_CHANGE')note(kind==='manual'?'手动':'自动',label||'调整构图',kind==='manual'?'operated':'automatic');
 if(type==='SHOT_BLOCKED')note('未执行',label||'保留原构图','skipped');
 if(type==='SCENE_ROTATE')note(reason==='manual'?'手动':'自动',messages.SCENE_ROTATE[reason]||'切换背景',reason==='manual'?'operated':'automatic');
 if(type==='SCENE_TEMPORARY'||type==='SCENE_RETURN')note('礼物',type==='SCENE_TEMPORARY'?'切临时背景':'回到主景','giftCuts');
 if(type==='SCENE'||type==='GROUP_SWITCH')note('手动',type==='SCENE'?'选择主景':'选择画面组','operated');
 if(label&&['SHOT_LOCK','SHOT_MODE'].includes(type))note('设置',label);
 if(type==='DELIVERY_CHANGE'&&label)note('送声',label);
 if(type==='MUTE')note('送声',muted?'节目静音':'恢复节目声音');
 if(Object.hasOwn(occasions,type))note('人声',occasions[type])
}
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
  muted:0,quiet:0,...counts(),...cutCounts(),cues:[],timedWelcomes:0,looks:[],minutes:[],alerts:[],platform:'未填写',manualData:platformNumbers({}),change:''}
}
export function minute(run,now){
 const index=Math.floor(Math.max(0,now-run.start)/60000);
 let item=run.minutes.at(-1);
 if(!item||item.index!==index){
   item={index,...counts(),...cutCounts(),seconds:0,quiet:0,muted:0};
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
   最近画面:run.picture||null,画面配置切换次数:run.switches??null,有配套动作的欢迎播完:run.timedWelcomes??null,
   画面记录:run.looks?.map(x=>({经过秒数:x.at,设置:x.message}))??null,
   平台:run.platform,本场改动:run.change,平台手填:Object.fromEntries(manualMetrics.map(([k,label])=>[label,run.manualData[k]])),
   画面记录说明:'只记最近 30 次本机采样到的画幅、角色类型、调色和抠像配置。调色顺序为亮度、对比度、饱和度、色温。色键为颜色、容差、柔边、去溢色。人像为保留范围、柔边。配套动作需在欢迎语播完前采样到。',
   本机统计:{...rounds(run),...cleanCounts(run),节目段次:run.programs,循环回首:run.wraps,音频中断:run.interruptions},
   镜头统计:cutFields(run),播出时间线:run.cues?.map(e=>({经过秒数:e.at,类别:e.category,事件:e.message}))??null,
   分钟记录:run.minutes.map(m=>({第几分钟:m.index+1,...rounds(m),...cleanCounts(m),...cutFields(m)})),
   提醒:run.alerts.map(x=>({经过秒数:x.at,事件:x.message})),下场先看:nextFocus(run)}
}
const incidents={AUDIO_ERROR:'节目声音中断',MISSING_STORY:'缺少录音，节目暂停',HUMAN_TAKEOVER:'真人接管',HARD_STOP:'急停',WELCOME_FAILED:'欢迎语未就绪',
 SERVICE_FAILED:'声音或回复服务失败',ASSIST_FAILED:'自动回复准备失败',REPLY_EXPIRED:'排队回应过期',NOT_READY:'停顿时回应未准备完'};
export function journal({now=Date.now,save,library,format}){
 let current=null,before=0,low=0,active=false,kind='',isFact=false,timed=false,visualIssue='',minuteSaved=-1;
 const flush=()=>{if(current){current.updated=now();save(current)}};
 function start(){
   if(current)return;
   const at=now();current=newRun(at,format());minuteSaved=-1;before=at;low=0;kind='';visualIssue='';flush()
 }
 function close(message=''){
   if(!current)return;
   if(message)issue(current,now(),message);
   active=false;current.end=now();flush();current=null;low=0;kind=''
 }
 function event(type,reply,wrapped,details={}){
   const t=now();
   if(type==='STORY_START'||type==='REPLY_START'){
     start();if(!active)before=t;active=true;
     if(type==='STORY_START')current.programs++;
     if(type==='REPLY_START'){
       isFact=!!reply?.fact;timed=false;
       const occasion=reply?.occasion;
       kind=occasion==='host'||occasion==='idle'?'hosts':occasion==='gift'?'thanks':
        reply?.welcome?'welcomes':isFact||reply?.origin||reply?.automatic?'answers':'insertions'
     }
   }
   if(!current)return;
   pictureEvent(current,t,type,details);
   if(type==='REPLY_START')recordEvent(current,t,'人声',isFact?'正在播答疑':kind==='hosts'?'主持发言':kind==='welcomes'?'正在欢迎':'正在接话');
   if(type==='NEXT_STORY'&&wrapped)current.wraps++;
   if(type==='REPLY_FINISH'&&kind){
     if(kind==='welcomes'&&timed)current.timedWelcomes++;
     recordEvent(current,t,'人声',isFact?'答疑已播完':kind==='hosts'?'主持发言结束':kind==='welcomes'?'欢迎已播完':'接话已播完');
     bump(current,t,kind);if(isFact)bump(current,t,'facts');kind=''
   }
   if(type==='SKIP_REPLY')kind='';
   if(incidents[type])issue(current,t,incidents[type]);
   if(type==='AUDIO_ERROR')current.interruptions++;
   if(['PAUSE','MISSING_STORY','HUMAN_TAKEOVER','AUDIO_ERROR','CUE'].includes(type)){active=false;low=0;kind='';flush()}
   if(type==='PROGRAM_END'||type==='HARD_STOP')close()
 }
 function observe(rows,result){
   if(!current)return;
   const t=now();
   bump(current,t,'messages',rows.length);
   if(rows.length)recordEvent(current,t,'留言','收到 '+rows.length+' 条新留言');
   bump(current,t,'arrivals',result.arrivals||0);bump(current,t,'gifts',result.gifts?.length||0);
   bump(current,t,'manual',rows.filter(x=>x.manual).length);bump(current,t,'hits',rows.filter(x=>x.fact).length);
   if(result.hold)issue(current,t,'自动回应暂停，需人工处理')
 }
 function sample({muted,quiet,picture}){
   const t=now();
   if(!current||!active){before=t;return}
   const diff=(t-before)/1000;before=t;
   if(diff<=0)return;
   if(picture){
     if(kind==='welcomes'&&picture.timed)timed=true;
     const message=[picture.summary,picture.tuning].filter(Boolean).join('　');
     if(message!==current.looks.at(-1)?.message){
       current.switches=current.picture?current.switches+1:0;
       current.picture=picture.summary;
       current.looks.push({at:Math.floor((t-current.start)/1000),message});
       if(current.looks.length>30)current.looks.shift()
     }
     const fault=picture.issue||'';
     if(fault!==visualIssue){
       issue(current,t,fault||'画面处理已恢复');visualIssue=fault
     }
   }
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
