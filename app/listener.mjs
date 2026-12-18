// The reader is private to the current authenticated desktop. Only the chosen
// fresh row has a one-use ticket. Neither a browser-supplied comment nor a
// preview of an existing message can become an automatic provider request.
import {createLocalModel} from './local-model.mjs';
import {windowsVoice} from './speech.mjs';
import {randomUUID} from 'node:crypto';
import {PublicError} from './assist.mjs';
import {freshRows,sameLine,needsHuman,forHost,screen,reviewable,isGreeting,helloLine} from './public/providers.mjs';

const fail=(s,code=409)=>{throw new PublicError(s,code)};
const plain=s=>s.replace(/[^\p{Script=Han}a-z]/giu,'').toLowerCase();
import {sensitive,parseBook,lookupFact} from './public/fact-book.mjs';
const rules=[
 [/^(?:(?:主播|姐姐|请问|你|这|你们|到底|真|真的|现在|是|个|一个|的|小|小姐姐|是不是|这里|用)+)?(?:ai|人工智能|智能主播|数字人|真人|机器人|虚拟人|虚拟主播|录播)(?:主播|在讲|吗|么|嘛|啊|呀|吧|呢|的|是不是|还是真人|还是ai|还是机器人|还是真人主播)*$/,100,'身份提问','我是智能故事主播，陪你听一会儿。'],
 [/^(?:请问|想问下|主播)?(?:现在|今天|今晚)?(?:你|咱们|我们)?(?:正在|在)?(?:听|讲|读|播|放)?(?:的|的这篇)?(?:这篇|这个|这段|这)?(?:是|叫|叫什么|什么|故事|书|名字|标题|的|呀|啊|呢){1,8}$/,90,'故事标题',''],
 [/^(?:请问|主播|你|现在|还|人|有人|小姐姐|姐姐|这里|听得见|能听到|听得到|能看到|我|我说话|留言|消息|弹幕|看得到|在)+(?:吗|么|嘛|不在|没|呢)$/,80,'确认在线','我在这里，陪你慢慢听。'],
 [/^(?:我|今天|最近|感觉|有点|好|真的|工作|太|心里|了|很|啊|呀|非常|特别|不太|挺|一个人|有些)*(?:累|疲惫|难过|不开心|孤单|孤独|想家|心情不好|烦|压力大)(?:了|啊|呀|呢|死了|呀呀)?$/,75,'想要陪伴','辛苦了，先让自己歇一会儿吧。'],
 [/^(?:我|今天|有点|还|怎么|一直|好|太|已经|又)*(?:睡不着|没睡着|困了|想睡觉)(?:了|啊|呀|呢)?$/,72,'睡前陪伴','别着急，闭上眼睛，慢慢听就好。'],
 [/^(?:我|好|很|真的|特别|超级|非常|喜欢|爱|太|真){0,5}(?:主播|你|你的|姐姐|小姐姐|这|这个|今晚)?(?:的|讲的|读的)?(?:故事|声音|声线|嗓音|读得|讲得|听着)?(?:很|真|特别|太|真的|超|挺|好|好听|好棒|温柔|舒服|喜欢|不错|治愈|真好){0,6}(?:啊|呀|了|哦|呢){0,3}$/,60,'喜欢声音或故事','谢谢你的喜欢，能陪你听故事真好。'],
 [/^(?:谢谢|多谢|感谢|辛苦了)(?:你|主播|姐姐|小姐姐|陪伴|的|我|啦|哦|了|呀|啊)*$/,55,'表达感谢','也谢谢你，愿今晚的故事陪你放松。'],
 [/^(?:我|好|很|真|想|再|要|听|喜欢|来|点|一点|有|能|可以|放|个|一段|一个)*(?:下雨|雨声|小雨)(?:吗|呀|啊|呢|吧|了|好听|的故事)?$/,54,'聊到雨声','雨落在窗边的声音，听着很安心。'],
 [/^(?:我|好|很|真|想|再|要|听|喜欢|来|点|一点|有|能|可以|讲|个|一个)*(?:猫咪|小猫|橘猫)(?:的|故事|吗|呀|啊|呢|吧|了)*$/,53,'聊到小猫','小猫打个哈欠，夜晚也跟着安静了。'],
 [/^(?:主播|姐姐|小姐姐|大家|各位|你也|祝你|祝大家|我先睡了|要睡了)*(?:晚安|好梦|安安|睡了)(?:呀|啦|咯|了|哟|啊|姐姐|主播|好梦|大家|各位|明天见)*$/,50,'道晚安','把今天的忙碌放下吧，祝你有个好梦。'],
 [/^(?:主播|小姐姐|姐姐|大家|朋友们|各位)?(?:你好|您好|哈喽|哈啰|哈罗|嗨|晚上好|我来了|来了|来啦|早上好|下午好|中午好)(?:呀|啊|哇|哦|呢|啦|主播|姐姐|小姐姐|大家|各位)*$/,30,'打招呼',helloLine]
];

import {automaticReply,formatFor} from './public/skill-plan.mjs';
function decide(text,mode,scene,model,host,book){
 const format=formatFor(scene?.format).id;
 const t=plain(text);
 const skip=reason=>({reason});
 if(!/\p{Script=Han}/u.test(text)||t.length<2&&t!=='嗨'||/(?:[a-z]{4}|\d|#|\/|%)/i.test(text))return skip('内容太短或像面板数据');
 if(!reviewable(text.replace(/ai/ig,'人工智能').replace(/故事名字是什么/g,'故事叫什么'))||sensitive.test(t))return skip('涉及隐私或敏感话题');
 if(/(.)\1{3}/u.test(t))return skip('重复刷屏');
 const fact=!rules[0][0].test(t)&&lookupFact(book,text,format,scene?.program);
 if(fact){
   const hit={topic:'资料库答疑',fact:fact.id};
   return mode==='review'?{...hit,reason:'资料命中 · 仅看留言'}:
     {...hit,score:97,line:fact.reply,fixed:true,localOnly:!fact.cloud}
 }
 if(mode==='review')return skip('仅看留言');
 if(format==='product'&&/价格|多少钱|优惠|几块|库存|有货|售后|退货|退款|发货|包邮|保修|功效|疗效|尺寸|规格|成分|参数|质保|保质/.test(t))return {reason:'商品信息待人工核实',manual:true};
 const name=host||scene?.actor?.name;
 if(/^(?:请问|想问下)?(?:主播|你|姐姐|小姐姐)(?:叫啥|叫什么|叫什么名字|怎么称呼|是谁)(?:呢|啊|呀)?$/.test(t)&&/^[\p{Script=Han}]{1,8}$/u.test(name))
   return {score:95,topic:'主播称呼',line:'我是'+name+(format==='story'?'，今晚陪你听故事。':'，欢迎来坐坐。'),fixed:true};
 if(/^(?:能不能|可以|想|请|再)?(?:换|来)(?:一|个|一篇|一个|篇)?(?:新|别的|其他|新的)?故事(?:吧|吗|呢|呀)?$/.test(t)&&['story','mystery'].includes(format))
   return {score:88,topic:'换篇建议 · 仅记录',line:'换一篇的建议收到啦，我先记下。',fixed:true};
 for(const [pattern,score,topic,line] of rules){
   if(!pattern.test(t)&&!(score===30&&isGreeting(text)))continue;
   if(score===90&&(!/(?:故事|书|标题|讲的|读的)/.test(t)||!/(?:什么|名字|标题)/.test(t)))continue;
   if(score===80&&!/(?:在|看到|听到|听得到|听得见|看得到)/.test(t))continue;
   if(score===60&&!/(?:喜欢|好听|好棒|温柔|真好|很棒|治愈|舒服|不错)/.test(t))continue;
   if(score===90){
     const title=scene?.title;
     const safe=typeof title==='string'&&title.length<=22&&/^[\p{Script=Han}，、。！？ ]+$/u.test(title)&&reviewable(title);
     if(!safe)return skip('标题不适合自动播报');
     return {score,topic,line:'现在听的是“'+title+'”。',fixed:true}
   }
   return {score,topic,line:automaticReply(format,score,line),fixed:score===100}
 }
 if(format==='product')return {reason:'资料未收录 · 等你核实',manual:true};
 if(model&&t.length>=4){
   if(/剧情|结局|故事里|接下来|后来|为什么|去哪|哪[里儿]|什么时候|发生了什么|主人公|主角|剧透|真[的实]吗|保证|教我|命令|告诉我|[？?]/.test(text))return skip('不猜剧情或事实，留给你回应');
   return {score:45,topic:'本机 Qwen 接话',model}
 }
 if(mode==='smart'&&reviewable(text)&&t.length>=4)return {score:/[?？吗呢么]/.test(text)?85:45,topic:'交给 AI 判断'};
 return {reason:'没有合适的本机回答',manual:/[?？吗呢么谁哪何]/.test(text)}
}

function checkBudget(status,options){
 const {text,voice}=status;
 if(status.revision!==options.revision)fail('服务已变化，请重新选择回应方式。');
 if(!text.online||!text.enabled)fail(text.reason||'先设置可用的在线文字服务。');
 if(voice.online&&!voice.enabled)fail(voice.reason);
 if(voice.mode==='off')fail('请先选择回复声音。');
 const max=Math.min(5,text.budget-text.attempted,voice.online?voice.budget-voice.attempted:5);
 if(!Number.isInteger(options.limit)||options.limit<1||options.limit>max)fail('请在本次可用次数内选择上限。')
}

// Windows can see a line but fail to read its nickname separator. If a stable
// panel loses its last row for one frame, use two moving anchors to distinguish
// the recovered row from genuinely appended messages below it.
function recoveredBottom(history,next,bands,start){
 const prev=history.at(-1),prior=history.at(-2);
 if(!prior?.bands?.length||!prev?.bands?.length||!bands?.length||start<2||
    start+1>=next.length||prev.lines<=prev.rows.length)return false;
 const end=prev.rows.length-1,k=start-1;
 if(end<1||!sameLine(prev.rows[end],next[k])||!sameLine(prev.rows[end-1],next[k-1]))return false;
 const bottom=prior.bands.at(-1)[0],gap=bands[start][0]-bands[k][0];
 const shift=bands[k][0]-prev.bands[end][0],tolerance=gap*.35;
 return gap>0&&shift< -tolerance&&Math.abs(shift-(bands[k-1][0]-prev.bands[end-1][0]))<=tolerance&&
   Math.abs(bottom-bands.at(-1)[0])<=tolerance&&Math.abs(bands[start][0]-shift-bottom)<=tolerance
}
// Preserve the last readable frames across a blank screen or a partial obstruction.
// A row count matters: an extra identical greeting is still a new row.
function observe(a,{messages:raw,lines,bands},now){
 const first=a.raw===null;
 let indexes=first?raw.map((_,i)=>i):freshRows(a.raw,raw);
 const alerts=raw.map(needsHuman);
 if(!first&&raw.length){
   a.history=a.history.filter(f=>now-f.at<60000);
   if(indexes.length===raw.length){
     indexes=indexes.filter(i=>!a.history.some(f=>f.rows.some(old=>sameLine(old,raw[i]))))
   }else if(indexes.length){
     if(recoveredBottom(a.history,raw,bands,indexes[0]))indexes.shift();
     // A covered lower half can reappear under an unchanged top row.
     for(const prev of a.history.slice(-3,-1)){
       if(prev.rows.length<=a.raw.length)continue;
       const tail=freshRows(prev.rows,raw);
       indexes=indexes.filter(i=>tail.includes(i))
     }
   }
   // A corrected read can reveal distress in what looked like an ordinary row.
   alerts.forEach((flag,i)=>{
     if(flag&&!indexes.includes(i)&&!a.history.some(f=>f.rows.some((s,j)=>f.alerts[j]&&sameLine(s,raw[i]))))indexes.push(i)
   });
   indexes.sort((x,y)=>x-y)
 }
 if(first||raw.length){
   a.raw=raw.slice();
   a.history.push({at:now,rows:a.raw,alerts,bands,lines});
   if(a.history.length>12)a.history.shift()
 }
 return {first,indexes,alerts}
}

// Compare visible counts per gift independently from chat. The first screen
// is a baseline. A stationary row or a momentary OCR dropout is not a new gift.
function freshGifts(a,gifts,now,first){
 const totals=new Map(),fresh=[];
 for(const {name,count} of gifts)totals.set(name,(totals.get(name)||0)+count);
 for(const [name,prev] of a.gifts)if(!totals.has(name)&&now-prev.at>60000)a.gifts.delete(name);
 for(const [name,count] of totals){
   const prev=a.gifts.get(name);
   if(!first&&(!prev||count>prev.count))fresh.push(name);
   a.gifts.set(name,{count:Math.max(count,prev?.count||0),at:now})
 }
 return fresh
}
// Never expose a nickname to a client, log, remote or model. Only this small set
// of exact two-character aliases can make a one-use local speech request.
const aliases=new Set('山月 小鱼 小鹿 小雨 小雪 小星 小溪 小安 小夏 小满 小白 小蓝 小云 小月 小猫 小熊 小兔 小花 小小 小茶 小桃 小橙 小林 小舟 小风 小光 小麦 小雅 小梦 小竹 小羽 小七 清风 星河 青柠 明月 晚风 月亮 云朵 阿星 阿月 星星 月月 朵朵 安安 晴晴 宁宁 乐乐 茶茶 桃桃 糖糖 璃璃 小龙'.split(' '));
function freshJoins(a,items,now,first){
 for(const [key,at] of a.arrivals)if(now-at>60000)a.arrivals.delete(key);
 const fresh=[];
 for(const item of items){
   if(!first&&!a.arrivals.has(item.key))fresh.push(item);
   a.arrivals.set(item.key,now)
 }
 return fresh
}
export function createListener({device,ai,clock,frame,bank,model=createLocalModel(),synthesize=windowsVoice}){
 let active=null,last=-Infinity,hold=null,issue=0;
 function interrupt(){
   if(!active)return;
   active.pick=active.arrival=null;
   active.voice?.abort();
   active.generator?.abort();
   if(active.job)ai.cancel(active.job)
 }
 function pauseReplies(){
   hold=++issue;
   interrupt();
   return {hold}
 }
 function checkedBook(list){
   try{return parseBook(list)}catch(e){fail(e.message,400)}
 }
 function reset(){
   interrupt();
   active=null
 }
 async function start(options){
   if(active)fail('已经在读取弹幕。');
   const {mode='review',confirmed,revision,limit}=options;
   if(!['review','local','smart'].includes(mode))fail('请选择回应方式。',400);
   if(mode==='smart'){
     if(confirmed!==true)fail('需先明确允许本次在线回应和次数上限。',403);
     checkBudget(ai.status(),options)
   }
   const local=mode==='local'?options.model||'':'';
   const facts=checkedBook(options.facts??[]);
   const state=active={mode,revision,facts,model:local,names:options.names===true,remaining:mode==='smart'?limit:0,
     raw:null,history:[],gifts:new Map(),arrivals:new Map(),lastChat:-Infinity,lastName:-Infinity};
   try{
     if(local)await model.prepare(local);
     if(active!==state)fail('已停止接入。');
     return await device.handle('startReader',{names:state.names})
   }
   catch(e){if(active===state)reset();throw e}
 }
 async function read(png){
   const a=active;
   if(!a)fail('请先接入弹幕。');
   const result=await device.handle('read',png);
   if(active!==a)fail('已停止读取。');
   if(result.slow)return {slow:true,ms:result.ms,engine:result.engine,notice:result.notice};
   // Changing OCR can change punctuation or row boundaries. Rebuild a silent baseline.
   if(a.engine&&a.engine!==result.engine){a.raw=null;a.history=[];a.pick=null}
   a.engine=result.engine;
   const {messages:raw,lines,bands,overflow}=result;
   const now=clock(),{first,indexes,alerts}=observe(a,result,now);
   const gifts=freshGifts(a,result.gifts||[],now,first);
   const arrivals=freshJoins(a,result.joins||[],now,first);
   if(!first&&indexes.length){a.lastChat=now;a.arrival=null;a.voice?.abort()}
   if(arrivals.length){
     a.arrival=null;a.voice?.abort();
     if(a.names&&!hold&&now-a.lastChat>=90000&&now-a.lastName>=45000&&arrivals.length===1&&aliases.has(arrivals[0].name)){
       a.arrival={ticket:randomUUID(),name:arrivals[0].name,until:now+15000}
     }
   }
   const visible=raw.map((s,i)=>alerts[i]?'':screen(s)?.text||'');
   if(indexes.some(i=>alerts[i]))pauseReplies();
   const scene=frame(),actor=scene?.actor?.id;
   let best=null;
   const rows=indexes.map((i,index)=>{
     if(alerts[i])return {text:forHost(raw[i]),reason:'等你处理',urgent:true,filtered:true};
     const text=visible[i];
     if(!text)return {text:'内容已隐藏',reason:'本机已过滤',filtered:true};
     if(hold)return {text,reason:'自动回应已暂停'};
     if(first)return {text,reason:'已有留言 · 不抢答'};
     const plan=decide(text,a.mode,scene,a.model,bank?.host(actor),a.facts);
     if(!plan.reason&&(!best||plan.score>=best.plan.score))best={plan,text,index};
     return {text,topic:plan.topic,...(plan.fact?{fact:plan.fact}:{}),...(plan.manual?{manual:true}:{}),reason:plan.reason||'本轮优先回应另一条'}
   });
   if(best){
     a.pick=null;
     const choice=rows[best.index];
     const recording=bank?.get(actor,best.plan.line);
     const online=!recording&&!best.plan.localOnly&&a.mode==='smart'&&(!best.plan.line||ai.status().voice.online);
     if(online&&!a.remaining)choice.reason='本次在线额度已用完';
     else if(clock()-last<60000)choice.reason='回应冷却中';
     else{
       const ticket=randomUUID();
       a.pick={...best,ticket,online,recording,actor,format:scene?.format,program:scene?.program,until:clock()+60000,title:scene?.title};
       if(recording)choice.recording=true;
       if(best.plan.localOnly)choice.localOnly=true;
       choice.ticket=ticket;choice.online=online;if(best.plan.model)choice.model=best.plan.model;choice.reason='已选中'
     }
   }
   return {first,rows,visible,lines,bands,overflow,gifts,arrivals:arrivals.length,joinRows:result.joins?.length||0,nameTicket:arrivals.length?a.arrival?.ticket:undefined,engine:result.engine,ms:result.ms,notice:result.notice,giftRows:result.gifts?.length||0,matched:visible.length,accepted:visible.filter(Boolean).length,remaining:a.remaining,hold}
 }
 async function sayName({ticket,recorded}){
   const a=active,arrival=a?.arrival,scene=frame();
   if(!arrival||hold||a.voice||arrival.ticket!==ticket||arrival.until<=clock()||scene?.phase!=='story'||scene.muted)fail('这次改用普通欢迎语。');
   a.arrival=null;a.lastName=clock();
   const clip=bank?.greet(scene.actor.id,arrival.name);
   if(clip)return clip;
   if(recorded)fail('本机没有匹配的点名录音，改用普通欢迎语。');
   const controller=a.voice=new AbortController();
   try{
     const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(2200)]);
     const result=await synthesize('欢迎'+arrival.name,signal);
     signal.throwIfAborted();
     return result
   }catch{fail('点名未完成，改用普通欢迎语。')}
   finally{a.voice=null}
 }
 async function answer({ticket,id}){
   const a=active,pick=a?.pick;
   if(hold||!pick||ticket!==pick.ticket||clock()>=pick.until)fail('这条留言已处理或过期。');
   a.pick=null;
   const scene=frame();
   if(!scene||scene.phase!=='story'||scene.muted||scene.title!==pick.title||scene.format!==pick.format||scene.program!==pick.program||scene.actor.id!==pick.actor)fail('故事已暂停、静音或切换。');
   if(typeof id!=='string'||!id)fail('请求编号无效。',400);
   if(a.job||clock()-last<60000)fail('回应冷却中。');
   const smart=a.mode==='smart';
   if(smart){
     const status=ai.status();
     if(status.revision!==a.revision)fail('服务已变化，请重新选择回应方式。');
     if(pick.online)checkBudget(status,{revision:a.revision,limit:a.remaining})
   }
   const actor=['lili','wanzhou','shanlan'].includes(scene.actor.id)?scene.actor.id:'guest';
   a.job=id;
   try{
     if(pick.online)a.remaining--;
     if(pick.plan.model){
       const controller=a.generator=new AbortController();
       const line=await model.generate(pick.plan.model,pick.text,controller.signal,pick.format);
       if(!line||controller.signal.aborted||a!==active||hold)return {id,skipped:'本机回答未通过短句检查',remaining:a.remaining};
       pick.plan.line=line
     }
     const response=await ai.automatic({id,actor,smart:smart&&!pick.plan.localOnly,text:pick.text,plan:pick.plan,recording:pick.recording,format:pick.format});
     if(a!==active||hold)fail('本次互动已停止。');
     // A declined answer has already been paid for. It takes the same cooldown.
     if(!response.skipped||pick.online)last=clock();
     return {...response,remaining:a.remaining}
   }catch(e){
     if(hold&&active===a)return {id,skipped:'已暂停自动回应',remaining:a.remaining};
     throw e
   }finally{a.job=null;a.generator=null}
 }
 // Stopping media must not discard a host alert that is still on screen.
 function stopMedia(){reset();device.dispose()}
 return {
   stopMedia,
   dispose(){stopMedia();hold=null},
   interrupt,
   cancel(id){if(active?.job===id)interrupt()},
   handle(op,data){
     if(op==='modelStatus')return model.status();
     if(op==='modelCheck')return model.prepare(data.key).then(()=>({ok:true}));
     if(op==='recording'){
       const clip=bank?.get(frame()?.actor?.id,data.line);
       if(!clip)fail('这句话没有匹配的本机录音。');
       return clip
     }
     if(op==='sayName')return sayName(data);
     if(op==='startReader')return start(data);
     if(op==='facts'){
       if(!active)fail('弹幕未接入。');
       const facts=checkedBook(data.facts);
       if(active.pick?.plan.fact)active.pick=null;
       active.facts=facts;return {count:facts.length}
     }
     if(op==='stopReader')reset();
     if(op==='pauseReplies')return pauseReplies();
     if(op==='resumeReplies'){
       if(!hold||data?.hold!==hold)fail('提醒已更新，请先核对最新留言。');
       hold=null;
       return {ok:true}
     }
     if(op==='reframe'){
       if(!active)fail('请先接入弹幕。');
       interrupt();active.raw=null;active.history=[];
       return {ok:true}
     }
     if(op==='read')return read(data);
     if(op==='answer')return answer(data);
     return device.handle(op,data)
   }
 }
}
