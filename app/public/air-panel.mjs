import {stamp} from './portrait.mjs';
const $=id=>document.getElementById(id);

export function onAir({radio:r,studio,live,action,bind,el,button,put,director,notify,chat,go,prepare}){
 let rowKey='',clipKey='',change=false;
 const current=()=>r.reply||r.pending||r.waiting;
 function source(item){
   if(!item)return '';
   if(item.model)return '本机 Qwen '+item.model.toUpperCase();
   if(item.online)return '在线服务 · 本轮计入额度';
   if(item.recorded||item.label)return item.label||'原声短句';
   return '本机回答 · 不用在线额度'
 }
 function choose(phrase){
   if(r.phase!=='story'||r.muted||live.pendingHuman)throw Error('请先恢复故事和声音，处理完提醒再插话。');
   if(change&&r.canSkip&&!r.reply){if(!director.cancel())r.skip()}
   if(r.canSkip)throw Error('已有待播内容，请先跳过或选择换一句。');
   director.queueRecorded(phrase);change=false
 }
 function shortClips(held){
   const list=studio.phrases.filter(p=>director.acceptsPhrase(p));
   const disabled=r.phase!=='story'||r.muted||held||r.canSkip&&!change;
   const key=JSON.stringify([r.actor.id,disabled,r.busy,held,change,list.map(p=>p.id)]);
   if(key===clipKey)return;
   clipKey=key;
   const target=$('shortcuts05');target.replaceChildren();
   for(const p of list)target.append(button(p.line,()=>choose(p),disabled));
   if(!list.length)target.append(button('＋ 添加原声短句',()=>{go('library');$('phrasesPanel').open=true;$('phrasesPanel').scrollIntoView({block:'nearest'})},r.busy||held));
   if(!list.length&&r.busy)target.append(el('span','暂停后可添加'))
 }
 let filter='all',scope='',room,selected=null,answer=null;
 const resetAnswer=()=>{selected=answer=null;$('studioAnswer').hidden=true};
 $('studioAsk').addEventListener('input',resetAnswer);
 $('studioTry').addEventListener('click',resetAnswer);
 function lookup(row){
   $('studioAsk').value=row.text;$('studioTry').click();
   selected=row;showAnswer()
 }
 function showAnswer(){
   if(!selected)return;
   answer=live.localAnswer(selected);
   $('studioAnswer').hidden=false;
   put('answerStatus',answer.status);
   $('answerQueue').hidden=!answer.entry&&!answer.cancel;
   put('answerQueue',answer.cancel?'取消排队':'下个停顿播')
 }
 bind('answerQueue',()=>{
   if(answer.cancel){
     if(live.localAnswer(selected).cancel)action('skip')
   }else live.sendAnswer(selected,answer.entry);
   showAnswer()
 });
 const filters=document.querySelectorAll('[data-air-filter]');
 function selectFilter(value){
   filter=value;
   for(const tab of filters)tab.setAttribute('aria-pressed',String(tab.dataset.airFilter===value));
   $('airRows').scrollTop=0
 }
 for(const tab of filters)tab.onclick=()=>{selectFilter(tab.dataset.airFilter);messages(live.state)};
 function messages(state){
   const studioView=document.body.matches('[data-studio],[data-control]');
   const nextRoom=$('chatRoom').value,nextScope=JSON.stringify([r.format,r.story.id,r.actor.id]);
   if(room!==nextRoom||scope!==nextScope||selected&&!state.rows.includes(selected)){
     resetAnswer();rowKey='';
     scope=nextScope;
     if(room!==nextRoom){room=nextRoom;selectFilter('all');$('studioAsk').value=''}
     put('studioMatch','仅查本机资料，不发给模型，不播出。')
   }
   if(studioView)showAnswer();
   const rows=!studioView||filter==='all'?state.rows:state.rows.filter(row=>!!row.spoken===(filter==='spoken')),stats=state.stats;
   put('airNumbers','弹幕\u00a0'+stats.comments+'　进场\u00a0'+stats.entries+'　欢迎\u00a0'+stats.greetings+'　接话\u00a0'+stats.answers);
   put('airPanel',state.connected?'查看实时选区':'接入弹幕');
   put('airEngine',state.engine.split(' · ')[0]||'');
   const empty=state.rows.length?'本次筛选没有留言。':state.reading?'已连接。发一句新留言试试。':state.cropping?'请确认识别范围。':studioView?'点「接入弹幕」，选取互动消息窗口。':'还没接入聊天窗口。';
   const key=JSON.stringify([studioView,empty,rows.map(row=>[row.group?.id,row.at,row.text,row.reason,row.state,row.spoken,row.urgent,row.filtered])]);
   if(key!==rowKey){
     rowKey=key;const box=$('airRows'),position=box.scrollTop;box.replaceChildren();
     if(!rows.length)box.append(el('p',empty,'emptyFeed'));
     for(const row of rows){
       const n=el('div',null,'airRow');
       n.dataset.state=row.urgent?'urgent':row.spoken?'spoken':row.state||'';
       n.append(el('strong',row.text),el('span',row.reason||'仅显示'));
       if(studioView&&!row.urgent&&!row.filtered&&!row.spoken){
         n.append(button('查资料',()=>lookup(row),false,'lookupAir'))
       }
       box.append(n)
     }
     if(position>0)box.scrollTop=position
   }
   const online=state.mode==='smart',t=director.status?.text,v=director.status?.voice;
   const total=(t?.attempted||0)+(v?.attempted||0);
   $('airTokens').hidden=!t?.attempted;
   if(t?.attempted)put('airTokens',t.tokens?'文字接口已报告 '+t.tokens+' tokens':'文字接口暂未报告用量');
   put('roundLabel',online?'本次剩余在线回复':'本次启动在线请求');
   put('roundCount',online?state.remaining+' / '+state.limit+' 轮':total+' 次');
   $('roundGauge').max=online?state.limit:1;$('roundGauge').value=online?state.remaining:0;
   $('roundGauge').hidden=!online
 }
 function clock(v){
   put('airTime',v.duration?'第 '+v.part+' / '+v.count+' 段 · '+stamp(v.elapsed)+' / '+stamp(v.duration):'准备好录音后显示进度');
   $('airProgress').value=v.progress
 }
 function update(v){
   const state=live.state,item=current(),held=state.hold;
   if(!item||r.reply)change=false;
   const until=r.story.clips.slice(r.part).some(c=>c.canReply);
   put('airSequence',(r.busy?'正在讲':v.status)+' · '+(r.queue.length?'第 '+(r.index+1)+' 篇，共 '+r.queue.length+' 篇':'暂无节目'));
   put('airTitle',v.title);$('airTitle').title=v.title;
   clock(v);
   put('airSeconds',until&&v.duration?String(Math.ceil(v.next)):'—');
   $('line05').dataset.tone=held?'urgent':item?'active':'rest';
   $('lineActions').hidden=held||!item;$('helpActions').hidden=!held;
   $('lineReplace').hidden=!!r.reply;$('lineReplace').disabled=!studio.phrases.some(p=>director.acceptsPhrase(p));
   put('lineReplace',change?'取消换句':'换一句');
   const urgent=$('humanLines').textContent;
   if(held){
     put('lineKind',$('humanHeading').textContent);put('lineSource','已暂停自动回应');
     put('lineText',urgent);put('lineDetail','留言只在本机显示，不会传给模型或念出来。接管后由你决定是否开麦。');
     put('holdTake',r.handover?'取消预约接管':r.phase==='story'&&until?'停顿时由我接管':'立即接管');
     put('helpResume',$('resumeReplies').textContent);$('helpResume').disabled=$('resumeReplies').disabled;
     $('holdTake').hidden=['manual','stopped','ended','error'].includes(r.phase)
   }else{
     put('lineKind',r.reply?'正在播出':r.waiting?'正在准备':item?'停顿时说这句':'下一句');
     put('lineSource',source(item));
     put('lineText',item?(item.line||'正在准备一句回应…'):'等待合适的新留言');
     const detail=change?'选下方一条原声替换，不会重复调用模型。':item?.text?'回复「'+item.text+'」':
       item?.status||(!state.reading?'故事可以先播，随时接入弹幕。':live.repliesPaused?'已暂停回应，留言仍会显示。':'先讲完当前段落，再回应听众。');
     put('lineDetail',detail)
   }
   shortClips(held);messages(state);
   const needs=!r.busy&&!['stopped','manual'].includes(r.phase)&&$('play').hidden;
   put('airPlay',needs?$('quickLocal').hidden?'选择故事':$('quickLocal').textContent:r.phase==='stopped'?'解除急停':r.busy?'暂停':r.phase==='manual'?$('play').hidden?'结束接管':'关麦并继续':r.phase==='paused'?'继续':'播放');
   $('airPlay').disabled=needs?!$('quickLocal').hidden&&$('quickLocal').disabled:$('play').disabled;
   $('airTake').disabled=$('take').disabled||r.phase==='manual';
   put('airMute',r.muted?'恢复节目声':'节目静音');
   $('airMute').setAttribute('aria-pressed',String(r.muted));
   $('airMute').disabled=r.phase==='stopped';
   $('airMute').title=r.phase==='stopped'?'请先解除急停，再调节节目声音。':'控制接收端的节目声音';
   const left=r.queue.slice(r.index+1).reduce((s,item)=>s+item.clips.reduce((n,c)=>n+c.duration,0),Math.max(0,v.duration-v.elapsed));
   put('airLeft',left?'本轮剩 '+stamp(left):'');
   put('airSuspend',live.manualHold?'恢复互动':'暂停互动');
   $('airSuspend').disabled=held;
   const next=r.queue[r.nextIndex];
   put('airFollowing',next?(r.nextIndex===0?'循环回到　':'下一篇　')+next.title:'本篇结束后停止');
   put('airNext',r.nextIndex===0?'回到第一篇':'下一篇');
   $('airNext').disabled=!next||$('queueNext').disabled||held
 }
 bind('airPlay',()=>{
   if($('play').hidden&&!['stopped','manual'].includes(r.phase))return $('quickLocal').hidden?prepare():$('quickLocal').click();
   $('play').click()
 });
 bind('airTake',()=>action('take'));bind('airMute',()=>action('mute'));
 bind('airRules',live.openRules);bind('airOutput',()=>go('output'));
 bind('airSuspend',()=>live.holdAutomation(!live.manualHold));
 bind('airNext',()=>$('queueNext').click());
 bind('lineSkip',()=>action('skip'));
 bind('lineReplace',()=>{change=!change;shortClips(false);if(change)$('shortcuts05').querySelector('button:not(:disabled)')?.focus()});
 bind('holdTake',()=>{
   if(r.phase==='story'&&r.story.clips.slice(r.part).some(c=>c.canReply)){
     r.handover=!r.handover;notify(r.handover?'将在下一个停顿接管，麦克风仍关闭。':'已取消接管预约。')
   }else action('take')
 });
 bind('helpResume',()=>{r.handover=false;$('resumeReplies').click()});
 bind('airPanel',chat);
 return {update,clock,get filter(){return filter}}
}
