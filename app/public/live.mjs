import {interactions} from './interaction.mjs';
import {initialRegion,suggestedCrop,rememberCrop} from './crop.mjs';
import {forHost} from './providers.mjs';
import {hostAlerts} from './alerts.mjs';
import {welcomeDesk} from './welcome.mjs';
export {additions} from './providers.mjs';
const $=id=>document.getElementById(id);
const put=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
const blocked=r=>['manual','stopped','ended','error'].includes(r.phase);
const blob=(canvas,mime)=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('不能生成画面，请检查素材。')),mime,.9));
const stamp=()=>new Date().toTimeString().slice(0,8);
export function liveDesk({radio:r,sound,studio,director,auth,relay,bind,notify,playable,resume,ready,change}){
 const feed=studio.feed,preview=$('panelPreview'),pen=preview.getContext('2d');
 const still=document.createElement('canvas'),region=document.createElement('canvas'),video=document.createElement('video');
 video.muted=true;video.playsInline=true;
 let insight=null,factsChanging=false;
 let tools=null,host=null,source=null,choosing=false,anchor=null,box=null,closingReader=null,disposed=false;
 async function request(operation,payload={},signal){
   if(operation==='welcome'){
     director.requireLocal(payload.line);
     if(director.hasRecording(payload.line))operation='recording'
   }
   if(operation==='windowsSpeech'){director.requireWindows();operation='welcome'}
   if(operation==='sayName'){
     if(director.recordingNames)payload={...payload,recorded:true};
     else director.requireWindows()
   }
   const {owner,operator}=auth(),binary=payload instanceof Blob;
   if(!owner||!operator)throw Error('主控未连接，请等本机服务就绪。');
   const res=await fetch('/api/desktop/'+operation,{method:'POST',cache:'no-store',signal,
     headers:{'Content-Type':binary?'application/octet-stream':'application/json','x-desk-token':owner,'x-operator-proof':operator},
     body:binary?payload:JSON.stringify(payload)});
   const value=await res.json();
   if(!res.ok)throw Error(value.error||'本机连接失败。');
   return value
 }
 director.recording=(line,signal)=>request('recording',{line},signal);
 const linePicker=$('recordingLine');
 if(director.bank){
   for(const line of director.bank.lines)if(!director.bank.greetings.includes(line))linePicker.add(new Option(line,line));
   if(director.bank.lines.includes(director.example))linePicker.value=director.example
 }
 bind('recordingTry',()=>director.previewRecording(linePicker.value));
 const notices=hostAlerts({bind,request,radio:r,notify,relay,onResume(){
   r.handover=false;
   if(source){
     for(const row of source.rows.filter(row=>row.urgent))row.node.remove();
     source.rows=source.rows.filter(row=>!row.urgent);
     put('lastRead','已处理。继续识别新留言。')
   }
   update();change()
 }});
 // All three entry points drive the same Windows output. Only the advanced backup can open a browser.
 const windows=[
   ['liveShape','windowStart','windowEnd','windowStatus'],
   ['outputShape','openProgram','closeProgram','outputWindowStatus'],
   ['channelShape','channelMonitor','channelClose','channelWindowStatus']
 ];
 const shape=$('liveShape');
 let windowMessage='',closingWindow=null;
 for(const [ratio,open,close] of windows){
   const select=$(ratio);
   if(select!==shape){
     select.replaceChildren(...Array.from(shape.children,o=>o.cloneNode(true)));select.value=shape.value
   }
   select.onchange=()=>{
     for(const [id] of windows)$(id).value=select.value;
     const layout=shape.value.split('-')[0];
     $('preview').dataset.layout=layout;
     r.overlay=$('frameText').value=r.overlayByLayout[layout];
     windowMessage='';change()
   };
   bind(open,openWindow);bind(close,()=>stopWindow())
 }
 const roomShapes=$('roomAspect').querySelectorAll('[data-room-aspect]');
 for(const button of roomShapes)button.onclick=()=>{
   if(shape.disabled)return;
   const next=shape.value.replace(/^[^-]+/,button.dataset.roomAspect);
   if(shape.value===next)return;
   shape.value=next;shape.onchange()
 };
 $('preview').dataset.layout=shape.value.split('-')[0];
 function windowControls(locked){
   const web=feed.window&&!feed.window.closed,streaming=!!feed.bridgeActive;
   const message=streaming?'编码器节目源正在使用，断开后可打开独立窗口。':
     web&&!host?'备用网页已打开。切换独立窗口后声音回到主控。':
     windowMessage||(shape.value.includes('-')?'按所选像素开窗。窗口超出屏幕时，可按 Esc 关闭或改用自适应。':'无边框 · 采集「NightDesk 节目画面」。画布与节目画幅须一致。');
   for(const [ratio,open,close,status] of windows){
     $(ratio).disabled=!!host||!!feed.live;
     $(open).hidden=!!host;$(close).hidden=!host;
     $(open).disabled=locked||!!host||streaming||!!closingWindow;
     put(open,web?'切到独立窗口':'打开独立窗口');
     put(status,message)
   }
   for(const button of roomShapes){
     button.disabled=shape.disabled;
     button.setAttribute('aria-pressed',String(shape.value.startsWith(button.dataset.roomAspect)))
   }
   $('openWebProgram').disabled=!!host||streaming||locked;
   const open=!!host?.presented;
   if($('programWindow').dataset.open!==String(open))$('programWindow').dataset.open=String(open);
   put('windowLamp',open?'已打开':host?'正在打开':web?'备用网页':'未打开')
 }
 const voicePref=director.bank?'nightdesk-bank-windows':'nightdesk-windows-voice';
 try{
   const preference=localStorage.getItem(voicePref);
   director.windowsAllowed=director.bankError?false:director.bank?preference==='on':preference!=='off'
 }
 catch{director.windowsAllowed=false;notify('未能读取本机语音设置，慧慧已暂停。')}
 let manualHold=false;
 const pace=interactions({radio:r,director,request,notify,source:()=>source,relay,paused:()=>manualHold||notices.paused||!!studio.audition,autoCancel:cancelAuto});
 const welcome=welcomeDesk({radio:r,sound,bind,studio,director,relay,notify,request,
   held:()=>manualHold||notices.paused||!!studio.audition,quiet:()=>source?.mode!=='review'&&pace.quiet});
 pace.attach(welcome);
 const watch=$('watchFrame'),mode=$('listenMode'),limit=$('replyLimit');
 const names={local:'本机自动 · Windows 慧慧',review:'仅看留言',smart:'在线 AI'};
 let hint='',warning=false;
 const switches=[$('allowWindowsVoice'),$('interactionWindowsVoice')];
 function voicePolicy(){
   const allowed=director.windowsAllowed,host=director.bankName;
   $('recordingTools').hidden=!host||!linePicker.options.length;
   for(const toggle of switches)toggle.checked=allowed;
   $('voicePolicy').toggleAttribute('data-off',!allowed);
   if(host){
     put('voicePolicy',host+' · 已载入本机录音。'+(allowed?'没有对应录音时允许慧慧补读。':'未匹配的本机话术会跳过，慧慧已关。'));
     names.local='本机 · '+host+'录音';
     mode.querySelector('[value="local"]').textContent=names.local;
     return
   }
   put('voicePolicy',allowed?'文字话术、点名和本机接话会用慧慧。原声录音照常播放。':'慧慧已关。本机只播录音，文字话术、点名和闲聊暂停。已选的在线配音仍可用。');
   mode.querySelector('[value="local"]').textContent=allowed?'本机自动 · 免费':'本机 · 仅原声规则';
   names.local=allowed?'本机自动 · Windows 慧慧':'本机 · 仅原声规则'
 }
 voicePolicy();
 for(const toggle of switches)toggle.onchange=()=>{
   const allowed=toggle.checked;
   let saved=true;
   try{localStorage.setItem(voicePref,allowed?'on':'off')}catch{saved=false}
   director.windowsAllowed=allowed;voicePolicy();
   if(!allowed){
     if(director.job?.windows)director.cancel('慧慧已关，本句已取消。');
     if(r.pending?.windows||r.reply?.windows)r.skip();
     sound.cancelPreview();studio.trial.stopWindows()
   }
   if(!source)hint='';
   r.tell('WINDOWS_VOICE_CHANGE');
   notify((allowed?'已允许 Windows 慧慧。':'已关闭慧慧，不会自动换成其他声音。')+(saved?'已在本机保存。':'保存失败，仅本次生效。'))
 };
 function note(message,warn=false){hint=message;warning=warn;put('readerStatus',message);$('readerStatus').dataset.state=warn?'warn':''}
 function panelLabel(){
   const target=tools?.origin()?.platform;
   return target==='bilibili'?'B 站聊天窗口':target==='wechat'?'视频号评论窗口':'抖音「互动消息区」'
 }
 function canPlay(){
   return !r.busy&&playable(r.story)&&!r.muted&&mode.value!=='review'&&!r.canSkip&&!blocked(r)
 }
 function offer(){
   const s=director.status,t=s?.text,v=s?.voice;
   if(!t?.online||!t.enabled)return {error:'请先在「回复与配音」设置在线文字服务。'+(t?.reason||'')};
   if(!director.windowsAllowed&&!v.online)return {error:'慧慧已关。请配置在线配音，或切到「本机 · 仅原声规则」。'};
   if(v.mode==='off'||v.online&&!v.enabled)return {error:v.reason||'请先设置回复声音。'};
   const max=Math.min(5,t.budget-t.attempted,v.online?v.budget-v.attempted:5);
   if(max<1)return {error:'服务可用次数已用完，请调整上限或用本机自动。'};
   return {max,revision:s.revision,text:t.provider+(t.host?' · '+t.host:''),
     voice:v.online?v.provider+(v.host?' · '+v.host:''):'Windows 慧慧（本机免费）',onlineVoice:v.online}
 }
 function options(locked){
   const smart=mode.value==='smart',quote=smart?offer():null;
   $('onlineTerms').hidden=!smart||!!source;
   if(smart){
     const max=quote.max||0;
     if(max!==limit.length){
       const selected=Number(limit.dataset.preferred)||3;
       limit.replaceChildren(...Array.from({length:max},(_,i)=>new Option((i+1)+' 次',String(i+1))));
       limit.value=String(Math.min(max,selected))
     }
     limit.parentElement.hidden=!max;
     put('onlineHint',quote.error||(director.bankName?'优先播'+director.bankName+'录音，不占在线次数。':'本机能答就不问模型。')+'仅把其余选中的简短留言发给 '+quote.text+'。回复用 '+quote.voice+'。每轮最多一次文字'+(quote.onlineVoice?'、一次配音':'')+'请求，可能计费。取消、失败和不回应也占轮次，不上传画面。')
   }
   $('choosePanel').disabled=locked||choosing||!!closingReader||!ready()||!!quote?.error;
   mode.disabled=limit.disabled=choosing;
   const join=canPlay()?'播放故事并接入弹幕':mode.value==='review'?'接入弹幕':'接入弹幕并自动回应';
   put('choosePanel',choosing?'请在系统窗口里选择…':smart&&!quote.error?'同意 '+limit.value+' 次 · '+join:join);
   if(!hint)put('readerStatus',mode.value==='review'?'选'+panelLabel()+'。仅在本机识别，不自动出声。':
     '选'+panelLabel()+'，保留「昵称：留言」。'+(canPlay()?'接入后播放当前故事。':'')+(smart?'本次授权到停止接入为止。':'仅识别所选窗口，不登录账号。'))
 }
 function update(){
   const locked=disposed||!relay()||blocked(r);
   $('recordingTry').disabled=locked||r.busy||r.muted||r.canSkip||director.previewing;
   if(!disposed&&!relay()){
     if(source||host)notices.warn('connection','主控与本机服务断开，消息识别和节目画面已停止传送，请检查启动器。');
     if(source)stopReader('主控连接已断开，窗口共享已停止。',false);
     if(host)stopWindow('主控连接已断开，画面传送已停止。',false)
   }
   if(relay())notices.clear('connection');
   notices.update(source);
   windowControls(locked);
   $('joinRow').hidden=!!source;$('liveActions').hidden=!source;
   $('readBadge').dataset.state=source?.running&&!source.cropping?'on':warning?'warn':'';
   put('readBadge',source?.running&&!source.cropping?'正在读取':source?'选取范围':choosing?'正在连接':'未接入');
   if(source){
     $('onlineTerms').hidden=true;
     put('endReader',source.running?'停止接入':'取消选择');
     put('liveMode',notices.paused?'等你处理 · 已暂停回应':names[source.mode]+(source.mode==='smart'?' · 剩 '+source.remaining+' 轮在线':''));
     $('suspendReplies').hidden=notices.paused||source.cropping||!source.running||source.mode==='review'||!!source.off;
     put('suspendReplies',manualHold?'恢复回应':'暂停回应');
     if(source.running&&!source.cropping)display(source)
   }else if(!disposed)options(locked);
   $('chatRoom').disabled=!!source||choosing;
   if(!disposed){pace.update();welcome.update()}
 }
 mode.onchange=()=>{hint='';update();change()};
 limit.onchange=()=>{limit.dataset.preferred=limit.value;update();change()};
 function release(op){
   if(!disposed&&relay())request(op).catch(e=>notify('已停止本页传送。'+e.message))
 }
 function stopWindow(message='独立窗口已关闭。',releaseHost=true){
   if(!host)return;
   clearTimeout(host.timer);host=null;feed.native=null;
   if(releaseHost&&!disposed&&relay()){
     closingWindow=request('close').catch(e=>{windowMessage=e.message}).finally(()=>{closingWindow=null;update()})
   }
   windowMessage=message;update()
 }
 async function frame(current){
   const start=performance.now();
   try{
     const prepared=await feed.prepareWindow();
     if(host!==current)return;
     if(prepared===false){current.timer=setTimeout(()=>frame(current),50);return}
     const jpeg=await blob(feed.nativeCanvas(current.layout,current.shortSide),'image/jpeg');
     if(host!==current)return;
     await request('frame',jpeg);
     if(host!==current)return;
     if(!current.presented){
       current.presented=true;notices.clear('window');
       if(feed.window&&!feed.window.closed)feed.close();
       windowMessage='已打开 '+current.width+' × '+current.height+' · 采集「NightDesk 节目画面」。声音从主控播放，只保留一份。';
       update()
     }
     current.timer=setTimeout(()=>frame(current),Math.max(0,50-(performance.now()-start)))
   }catch(e){
     if(host===current){
       notices.warn('window',current.presented?'节目窗已关闭，请重新打开并核对采集画面。':'节目窗未能打开，请检查分辨率和窗口状态。');
       stopWindow(e.message)
     }
   }
 }
 async function openWindow(){
   if(host||closingWindow||blocked(r)||!relay()||feed.bridgeActive)return;
   const [layout,sizeHint]=shape.value.split('-');
   const current=host={layout,shortSide:sizeHint?Number(sizeHint):undefined};
   feed.native=current;windowMessage='正在打开独立窗口…';update();
   try{
     await feed.prepareWindow();
     if(host!==current)return;
     const size=await request('open',{layout,shortSide:current.shortSide});
     if(host!==current)return;
     Object.assign(current,size);
     frame(current)
   }catch(e){
     if(host===current){
       notices.warn('window',current.presented?'节目窗已关闭，请重新打开并核对采集画面。':'节目窗未能打开，请检查分辨率和窗口状态。');
       stopWindow(e.message)
     }
   }
 }
 function blocker(a){
   if(notices.paused)return '等你处理 · 自动回应已暂停';
   if(!pace.respond)return '已关闭弹幕接话';
   if(a.mode==='review')return '仅看留言，不自动回应';
   if(a.off)return a.off;
   if(manualHold)return '已暂停回应';
   if(r.muted)return '已静音';
   if(r.reply?.occasion==='host')return '正在播放主持口播';
   if(r.reply?.welcome)return '正在播放欢迎语';
   if(r.phase==='reply'||r.canSkip&&!r.pending?.welcome&&!r.pending?.atEnd)return '正在处理另一条互动';
   if(r.phase!=='story')return r.phase==='paused'?'故事暂停中':'等故事开始播放';
   if(director.configuring)return '正在设置服务';
   if(r.providers.failText||r.providers.failVoice)return '文字或声音不可用';
   const delay=director.block();
   if(delay)return delay;
   const left=Math.ceil((r.lastReply+60000-r.now())/1000);
   if(left>0)return '回应冷却中，剩 '+left+' 秒';
   const now=r.snapshot();
   if(!r.story.clips.slice(r.part).some(c=>c.canReply))return '余下片段没有互动停顿';
   if(now.next>=59)return '下个停顿超过一分钟';
   return ''
 }
 function display(a){
   const row=a.turn,g=row?.group;
   const preparing=g&&r.waiting===g,pending=g&&r.pending===g,speaking=g&&r.reply===g;
   const busy=!!(preparing||pending||speaking);
   const hold=blocker(a);
   let state=hold||'等待合适的新留言',answer='',why='',tone=hold?'warn':'';
   if(busy){
     const left=Math.max(1,Math.ceil(r.snapshot().next));
     state=preparing?'已选中 · 正在准备回应':pending?'等故事停顿 · 约 '+left+' 秒后回应':'正在回应';
     row.reason=state;row.state='selected';answer=pending||speaking?g.line:'';
     why=(row.topic||'自动选评')+' · '+row.text;tone='selected'
   }else if(row){
     if(g?.done&&!row.finished){row.reason=g.reason;row.state='';row.finished=true}
     if(row.spoken){
       state='已回应 · '+row.time;answer=row.line;why=hold||'继续讲故事，等待下一条新留言';tone='selected'
     }else if(row.finished){state='本条未播';why=row.reason;tone='warn'}
   }
   if(notices.paused){
     state='等你处理 · 自动回应已暂停';tone='warn';answer='';why='请查看顶部提醒。处理后只回应新留言。'
   }
   if(!busy&&!why){
     if(a.mode==='review')why='这里可直接查看每条留言，需要时再手动处理。';
     else if(!r.busy)why='播放故事后才会自动回应。现在仍能看到新留言。';
     else if(!a.total)why='接入后试发「你是机器人吗」。已有留言只显示，不补播。';
     else why='每批挑一条，等段末再说。自动回应至少间隔一分钟。'
   }
   put('replyState',state);put('answerLine',answer);put('replyWhy',why);
   $('responseNow').dataset.state=tone;
   $('dismissReply').hidden=!busy;
   put('liveTotals','新留言 '+a.total+' · 已回应 '+pace.stats.completed);
   a.rows=a.rows.filter(item=>{
     const expired=r.now()-item.at>=60000;
     if(expired&&a.turn===item&&!busy)a.turn=null;
     if(expired&&!item.visible){item.node.remove();return false}
     if(item.node.dataset.state!==item.state)item.node.dataset.state=item.state;
     const why=item.node.lastChild;
     const reason=expired&&!item.spoken&&!item.filtered?'仍在画面 · 已过回复时限':item.reason;
     if(why.textContent!==reason)why.textContent=reason;
     return true
   });
   if(!a.rows.length&&a.hadRows)put('lastRead','上一批留言已过期，继续等新留言。')
 }
 function append(a,row){
   const node=document.createElement('li'),body=document.createElement('b'),time=document.createElement('time');
   body.textContent=row.text;node.title=a.origin?.name||'选中窗口';time.textContent=row.time=stamp();
   node.append(body,time,document.createElement('small'));
   if(row.group){
     node.tabIndex=0;node.setAttribute('role','button');
     node.onclick=()=>{if(!r.groups.includes(row.group))return notify('这条留言已过期或处理完毕。');tools?.selected(row.group);change()};
     node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();node.click()}}
   }row.at=r.now();row.node=node;
   $('readList').prepend(node);a.rows.unshift(row);a.hadRows=true;
   if(a.rows.length>32){
     const oldest=a.rows.findLastIndex(item=>!item.visible&&item!==a.turn);
     a.rows.splice(oldest,1)[0].node.remove()
   }
 }
 function handToHost(hold,rows){
   const paused=notices.paused;
   notices.pause(hold,rows);
   if(!notices.paused||paused)return;
   change();
   welcome.yieldToViewer();tools?.yieldToViewer();tools?.cancelGiftVoice?.();
   if(director.job?.automatic||r.pending?.automatic)cancelAuto('等你处理，未播的回应已取消')
 }
 async function reviewMessage(text){
   const {hold}=await request('pauseReplies');
   handToHost(hold,[{urgent:true,text:forHost(text)}]);
   update()
 }
 function accept(a,result){
   pace.receive(result);
   if(result.slow){
     a.bands=[];
     put('watchCount','本帧已跳过，保留上次留言');
     note(result.notice||'识别较慢，仍在接入。正在自动再读…',true);
     return
   }
   const {first,rows,accepted,matched,lines,overflow}=result;
   if(first&&a.hadRows&&rows.length){
     a.rows=[];a.hadRows=false;
     $('readList').replaceChildren();put('lastRead','')
   }
   if(!first&&rows.length&&!result.hold)tools?.yieldToViewer();
   if(result.hold)handToHost(result.hold,rows);
   if(!first&&result.gifts?.length&&!result.hold)tools?.gifts?.(a.origin,result.gifts);
   if(matched||result.giftRows||result.joinRows){a.readable=true;notices.clear('reader')}
   else if(a.readable)notices.warn('reader','暂时读不到弹幕，请检查消息窗口是否最小化或被遮挡。');
   a.bands=result.bands||[];
   put('watchCount','识别 '+lines+' 行 · 留言 '+matched+' 条'+(result.giftRows?' · 礼物 '+result.giftRows+' 条':'')+(matched>accepted?' · 过滤 '+(matched-accepted)+' 条':'')+(overflow?' · 仅取最近 16 条':''));
   if(!matched&&result.joinRows)note(first?'已识别已有进场提示，只欢迎新进场。':'已识别进场提示，进场数不代表访客总数。');
   else if(!matched&&result.giftRows)note(first?'已识别已有礼物，接下来只响应新记录。':'识别到礼物行，按本机礼物规则处理。');
   else if(!matched)note(lines?'已识别到文字，暂未找到留言。请把选区缩到聊天气泡，保留昵称、冒号和正文，排除通知和输入框。':'暂未识别到文字。请确认互动消息窗口没有最小化，选区能看到留言。',true);
   else note('绿色框标出识别到的留言。画面只在这台电脑上处理。');
   let pick=null,matchedRule=null;
   for(const row of rows){
     row.state=row.urgent?'urgent':row.filtered?'filtered':first?'old':'';
     row.program=r.story;row.actor=r.actor;row.format=r.format;
     if(!row.filtered&&!result.hold&&!notices.paused){
       const previous=r.groups.find(g=>g.text===row.text&&!g.done&&g.origin?.key===a.origin?.key);
       row.group=r.receive(row.text,a.origin);
       if(!first&&a.mode!=='review'&&!row.fact&&!row.manual){
         const rule=tools?.match(row.group);
         if(rule&&(!matchedRule||rule.priority>=matchedRule.rule.priority))matchedRule={row,rule}
       }
       if(row.group&&!previous)row.group.fromPanel=true;
       if(!first)a.total++;
       if(row.ticket)pick=row
     }
     append(a,row)
   }
   const visible=[...result.visible];
   for(const row of a.rows){
     const index=visible.lastIndexOf(row.filtered?'':row.text);
     row.visible=index>=0;
     if(row.visible)visible.splice(index,1)
   }
   if(rows.length){
     const latest=rows.at(-1);
     put('lastRead',result.hold?'自动回应已暂停，请查看顶部提醒。':first?'已有 '+rows.length+' 条 · 最近一条「'+latest.text+'」':'最新「'+latest.text+'」');
     $('readList').scrollTop=0
   }else if(!a.rows.length&&!a.hadRows){
     put('lastRead',matched?'等待新留言。':'还没有读到留言。选区没问题的话，发一条新弹幕试试。')
   }
   if(pick?.fact)matchedRule=null;
   if(matchedRule){
     if(pick&&pick!==matchedRule.row)pick.reason='优先处理命中规则的留言';
     pick=matchedRule.row;pick.topic='关键词 · '+matchedRule.rule.words
   }
   if(!first)insight?.observe(rows,result);
   if(pick)routePick(a,pick,matchedRule);
   update()
 }
 function localAnswer(row){
   const a=source,g=row.group;
   if(!a?.running||a.cropping||!a.rows.includes(row)||a.origin.room!==$('chatRoom').value||
      row.program!==r.story||row.actor!==r.actor||row.format!==r.format)return {status:'来源或节目已变，请选择新留言'};
   const turn=a.turn?.group===g&&g?a.turn:row;
   if(turn.spoken)return {status:'已播完'};
   if(g&&g===r.reply)return {status:'正在播出 · '+g.label};
   if(g&&(g===r.pending||g===r.waiting))return {status:g===r.pending?'等停顿 · '+g.label:'准备中',cancel:true};
   if(turn.finished)return {status:turn.reason};
   if(row.filtered||row.urgent||row.state==='old'||!g)return {status:'仅供查阅，请选择新留言'};
   if(g.done||!r.groups.includes(g)||r.now()-g.since>=60000)return {status:'留言已失效'};
   if(factsChanging)return {status:'正在更新资料'};
   const entry=insight.lookup(row.text);
   if(!entry)return {status:'没有可用的本机答案'};
   const saved=studio.phrases.find(p=>director.acceptsPhrase(p)&&p.line===entry.reply);
   if(!saved&&!director.hasRecording(entry.reply))return {status:'当前角色缺少这句录音'};
   if(notices.paused||manualHold||r.handover||r.swap||studio.audition||a.off)return {status:'接管、暂停或切换中'};
   if(a.mode==='review'||!pace.respond)return {status:'仅看留言，未启用接话'};
   if(r.muted||!sound.lanes.reply.gain.value)return {status:'回复已静音'};
   if(r.phase!=='story'||r.canSkip)return {status:r.canSkip?'已有其他待播内容':'请先播放节目'};
   if(!r.story.clips.slice(r.part).some(c=>c.canReply)||r.now()-g.since+r.snapshot().next*1000>=60000)return {status:'有效期内没有互动停顿'};
   return {entry,saved,status:saved?r.actor.name+' · 原声短句':director.bankName+' · 本机录音'}
 }
 function sendAnswer(row,expected){
   const {entry,saved,status}=localAnswer(row);
   if(!entry||entry!==expected)throw Error(entry?'答案已变，请重新查资料':status);
   const g=row.group,previous=source.turn;
   source.turn=row;
   g.fact=entry.id;g.online=false;g.model='';
   try{
     tools.execute(g,{type:saved?'recording':'say',value:saved?saved.id:entry.reply,move:'nod',words:'资料库'})
   }catch(e){source.turn=previous;throw e}
   tools.selected(g);update()
 }
 function routePick(a,pick,matchedRule){
   const g=pick.group;
   const entry=pick.fact&&insight?.find(pick.fact);
   if(pick.fact&&(factsChanging||!entry)){
     pick.reason='资料已更新，请等新提问';return
   }
   if(entry){
     const saved=studio.phrases.find(p=>director.acceptsPhrase(p)&&p.line===entry.reply);
     if(saved)matchedRule={row:pick,rule:{type:'recording',value:saved.id,move:'nod',words:'资料库'}};
     if(g)g.fact=entry.id
   }
   const windows=!pick.recording&&(pick.localOnly||a.mode!=='smart'||!director.status?.voice?.online);
   const noVoice=windows&&(!director.windowsAllowed||entry&&director.bankName)&&!matchedRule;
   const skip=blocker(a)||(noVoice?(director.bankName?'语音包中没有这句录音':'慧慧已关，未匹配原声规则'):'')||(!g||!r.groups.includes(g)?'留言已退出队列':'');
   if(skip){pick.reason=skip;if(entry&&noVoice)pick.manual=true}
   else{
     welcome.yieldToViewer();tools?.yieldToViewer();
     a.turn=pick;tools?.selected(g);
     g.model=matchedRule?'':pick.model;g.online=!matchedRule&&!!pick.online;
     if(matchedRule){
       try{
         const outcome=tools.execute(g,matchedRule.rule);
         if(outcome){pick.reason=outcome;pick.finished=true;a.turn=null}
       }catch(e){pick.reason=e.message;pick.finished=true;a.turn=null}
       return
     }
     if(pick.online)a.remaining--;
     director.automatic(g,async(id,signal)=>{
       try{
         const reply=await request('answer',{id,ticket:pick.ticket},signal);
         if(a===source&&a.mode==='smart'){
           a.remaining=reply.remaining;
           if(reply.skipped)pick.reason=reply.skipped
         }
         return reply
       }catch(e){
         if(pick.online&&!signal.aborted&&!notices.paused)a.off='在线回应失败，已暂停计费请求。请检查服务后重新接入。';
         throw e
       }finally{
         if(a===source&&a.mode==='smart'&&!a.remaining&&!a.off&&!director.bankName&&director.status?.voice.online)a.off='本次在线轮次已用完，仅看留言'
       }
     },windows)
   }
 }
 function draw(a,changed){
   const paint=watch.getContext('2d');
   paint.drawImage(region,0,0);
   for(const [top,bottom] of a.bands||[]){
     const y=region.height*top/1000-3,h=(bottom-top)*region.height/1000+6;
     paint.fillStyle='#6bebbc16';paint.fillRect(0,y,region.width,h);
     paint.lineWidth=Math.max(1.5,region.width/235);paint.strokeStyle='#79dfbc';
     paint.strokeRect(2,y,region.width-4,h)
   }
   put('watchTime',stamp()+(changed?' · 画面已更新':' · 画面未变'))
 }
 function cancelAuto(why){
   tools?.cancelGiftVoice?.()
   if(director.job?.automatic)director.cancel(why);
   else if(r.pending?.automatic||r.reply?.automatic)r.skip()
 }
 async function synchronizeFacts(facts){
   const a=source;
   if(!a?.running)return;
   if(a.starting)throw Error('弹幕连接中，稍后再保存资料。');
   factsChanging=true;
   try{
     if(r.waiting?.fact||r.pending?.fact)cancelAuto('资料已更新，等下一条提问');
     await request('facts',{facts});
     if(a!==source)throw Error('弹幕来源已切换，请核对当前房间。')
   }finally{factsChanging=false}
 }
 function wipeRows(){
   $('readList').replaceChildren();
   for(const id of ['lastRead','answerLine','replyWhy','watchTime','watchCount','liveTotals'])put(id,'');
   watch.width=watch.height=1;
   if($('zoomPanel').getAttribute('aria-expanded')==='true')$('zoomPanel').click()
 }
 function stopReader(message='已停止接入，窗口共享已结束。',releaseHost=true){
   if(!source)return;
   const a=source;source=null;pace.stop();
   if(message.startsWith('已停止接入'))notices.clear('reader');
   clearTimeout(a.timer);
   for(const t of a.stream.getTracks())t.stop();
   video.srcObject=null;
   for(const canvas of [preview,still,region])canvas.width=canvas.height=1;
   anchor=box=null;
   if(a.running&&releaseHost&&!disposed&&relay()){
     closingReader=request('stopReader').catch(e=>notify(e.message)).finally(()=>{closingReader=null;update()})
   }
   cancelAuto('已停止接入');
   const keep=r.groups.filter(g=>!g.fromPanel||g===r.waiting||g===r.pending);
   if(keep.length!==r.groups.length){r.groups=keep;r.tell('READER_CLEAR')}
   wipeRows();
   $('cropBox').hidden=$('readerBox').hidden=true;
   // Keep only the preferred mode. The session's permission ended with the capture.
   note(message,!message.startsWith('已停止'));update();tools?.onActive()
 }
 async function scan(a){
   try{
     if(video.videoWidth!==still.width||video.videoHeight!==still.height){
       if(!video.videoWidth||!video.videoHeight)throw Error('消息窗口不可见，请恢复窗口后再接入。');
       restoreRegion();return
     }
     const {x,y,w,h}=box;
     region.getContext('2d').drawImage(video,x,y,w,h,0,0,region.width,region.height);
     const png=await blob(region,'image/png');
     const fingerprint=new Uint8Array(await crypto.subtle.digest('SHA-256',await png.arrayBuffer())).join(',');
     if(a!==source||a.cropping)return;
     const changed=fingerprint!==a.fingerprint;
     if(changed){
       a.reading=request('read',png);
       const answer=await a.reading;
       if(a!==source||a.cropping)return;
       if(!answer.slow)a.fingerprint=fingerprint;
       accept(a,answer)
     }
     if(source===a&&!a.cropping){
       draw(a,changed);
       a.timer=setTimeout(()=>scan(a),950)
     }
   }catch(e){if(a===source){notices.warn('reader','弹幕识别已中断，请检查选区并重新接入。');stopReader(e.message)}}
 }
 function sizeRegion(){
   const scale=Math.min(1,1250/box.w,1600/box.h);
   watch.width=region.width=Math.round(box.w*scale);watch.height=region.height=Math.round(box.h*scale)
 }
 function displayBox(){
   pen.drawImage(still,0,0);
   if(box){
     const {x,y,w,h}=box;
     pen.fillStyle='rgba(7,17,27,.72)';pen.fillRect(0,0,preview.width,preview.height);
     pen.drawImage(still,x,y,w,h,x,y,w,h);
     pen.strokeStyle='#7df9cb';pen.lineWidth=Math.max(2,preview.width/280);
     pen.strokeRect(x,y,w,h)
   }
   $('confirmPanel').disabled=!box||box.w<60||box.h<22;
   put('cropHint',box&&(box.w<60||box.h<22)?'太小了，请框住完整一行。':'保留昵称、冒号和留言，避开输入框和底部状态栏。')
 }
 function restoreRegion(){
   const a=source,dims={width:video.videoWidth,height:video.videoHeight};
   let suggestion;
   try{suggestion=suggestedCrop(a.origin?.platform,dims)}
   catch{suggestion=initialRegion(a.origin?.platform,dims.width,dims.height);notify('无法读取上次的选区，请确认聊天范围。')}
   if(suggestion.auto){
     still.width=dims.width;still.height=dims.height;
     box=suggestion.box;return begin()
   }
   adjust(suggestion)
 }
 function adjust(suggestion){
   const a=source;
   if(!a||a.starting)return;
   a.cropping=true;clearTimeout(a.timer);box=anchor=null;
   if(a.running){cancelAuto('正在重新框选');pace.stop()}
   if(suggestion?.box)box=suggestion.box;
   preview.width=still.width=video.videoWidth;
   preview.height=still.height=video.videoHeight;
   still.getContext('2d').drawImage(video,0,0);
   $('readerBox').hidden=true;$('cropBox').hidden=false;
   displayBox();note(suggestion?.note||'在预览中拖出互动消息区，再点确认范围。');update();
   $('cropBox').scrollIntoView({block:'nearest'})
 }
 async function begin(whole=false){
   const a=source;
   if(!a||a.starting||!whole&&(!box||box.w<60||box.h<22))return;
   a.starting=true;
   if(whole)box={x:0,y:0,w:still.width,h:still.height};
   sizeRegion();a.whole=whole;a.fingerprint='';
   $('cropBox').hidden=true;$('readerBox').hidden=false;
   pen.clearRect(0,0,preview.width,preview.height);
   still.getContext('2d').clearRect(0,0,still.width,still.height);
   note('正在检查当前留言…');
   try{
     if(a.running){
       await a.reading;
       if(source!==a)return;
       await request('reframe');
       a.rows=[];a.turn=null;a.hadRows=false;
       $('readList').replaceChildren();put('lastRead','')
     }else{
       a.running=true;
       const state=await request('startReader',{...a.settings,facts:insight.entries()});
       if(source!==a)return;
       pace.reset();
       put('engineNote',[state.engine,state.notice].filter(Boolean).join(' · '))
     }
     if(source!==a)return;
     try{rememberCrop(a.origin?.platform,still,box)}catch{notify('本次可正常识别，未能记住聊天范围。')}
     a.cropping=false;a.starting=false;
     if(a.play&&a.story===r.story&&canPlay())await resume();
     if(source!==a)return;
     a.play=false;
     update();scan(a);
     $('liveDesk').scrollIntoView({block:'nearest'})
   }catch(e){if(source===a){notices.warn('reader','无法启动弹幕识别，请检查选区和本机识别组件。');stopReader(e.message)}}
 }
 function pointer(e){
   const area=preview.getBoundingClientRect();
   const px=(p,size,total)=>Math.max(0,Math.min(total,Math.round(p*total/size)));
   return {x:px(e.clientX-area.left,area.width,preview.width),y:px(e.clientY-area.top,area.height,preview.height)}
 }
 preview.onpointerdown=e=>{
   if(!source?.cropping||source.starting||e.button!==0||!e.isPrimary)return;
   preview.setPointerCapture(e.pointerId);
   anchor=pointer(e);box=null;displayBox()
 };
 preview.onpointermove=e=>{
   if(!anchor||!e.isPrimary)return;
   const {x,y}=pointer(e);
   box={x:Math.min(x,anchor.x),y:Math.min(y,anchor.y),w:Math.abs(x-anchor.x),h:Math.abs(y-anchor.y)};
   displayBox()
 };
 preview.onpointerup=e=>{if(anchor){preview.onpointermove(e);anchor=null;displayBox()}};
 preview.onpointercancel=()=>{box=anchor=null;if(source?.cropping)displayBox()};
 bind('confirmPanel',()=>begin());
 bind('readPanel',()=>begin(true));
 bind('adjustCrop',adjust);
 bind('zoomPanel',()=>{
   const expanded=$('zoomPanel').closest('.readGrid').classList.toggle('expanded');
   $('zoomPanel').setAttribute('aria-expanded',String(expanded))
 });
 bind('choosePanel',async()=>{
   if(choosing||source||blocked(r)||$('choosePanel').disabled)return;
   if(!navigator.mediaDevices?.getDisplayMedia){note('请使用新版 Edge 或 Chrome 打开主控。',true);return}
   const smart=mode.value==='smart',play=canPlay(),story=r.story;
   const settings=smart?{mode:mode.value,revision:offer().revision,confirmed:true,limit:+limit.value}:{mode:mode.value};
   Object.assign(settings,pace.settings);
   choosing=true;hint='';update();const selectedOrigin=tools?.origin();note('在系统窗口列表中选'+panelLabel()+'。');
   let active;
   try{
     const stream=await navigator.mediaDevices.getDisplayMedia({
       video:{displaySurface:'window',frameRate:3},audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude'});
     const track=stream.getVideoTracks()[0];
     if(!track||track.getSettings().displaySurface!=='window'||blocked(r)||disposed||!relay()){
       for(const t of stream.getTracks())t.stop();
       throw Error('已停止共享。请在「窗口」中只选互动面板，不能选整个屏幕或浏览器标签页。')
     }
     active=source={stream,origin:selectedOrigin,running:false,mode:settings.mode,settings,remaining:settings.limit||0,rows:[],total:0,play,story};
     put('readerStatus','正在准备互动窗口预览。若持续无画面，请恢复该窗口后重选。');update();
     track.onended=()=>{if(source===active){
       notices.warn('reader','消息窗口共享已结束，弹幕识别已停止。请重新接入。');
       stopReader('窗口共享已结束，已停止识别。')
     }};
     video.srcObject=stream;await video.play();
     if(active!==source)return;
     if(!video.videoWidth||!video.videoHeight)throw Error('窗口没有可用画面，请恢复互动窗口后重新选择。');
     still.width=video.videoWidth;still.height=video.videoHeight;
     await restoreRegion()
   }catch(e){
     const msg=e.name==='NotAllowedError'||e.name==='AbortError'?'没有共享互动窗口。需要时重新选择。':e.name==='NotReadableError'?'窗口没有可用画面，请恢复互动窗口后再试。':e.message;
     if(active&&source===active)stopReader(msg);else if(!active)note(msg,true)
   }finally{choosing=false;update();tools?.onActive()}
 });
 bind('endReader',()=>stopReader());
 bind('goServices',()=>{
   const card=$('serviceCard').hidden?$('wizard'):$('serviceCard');
   card.scrollIntoView({block:'start'});
   card.querySelector('button:not([disabled])')?.focus({preventScroll:true})
 });
 bind('dismissReply',()=>cancelAuto('已跳过这句'));
 function holdAutomation(value){
   if(manualHold===value)return;
   manualHold=value;
   if(value){
     if(source)cancelAuto('已暂停自动回应');
     welcome.yieldToViewer();pace.stop();tools?.yieldToViewer();tools?.cancelGiftVoice?.()
   }
   update()
 }
 bind('suspendReplies',()=>holdAutomation(!manualHold));
 function event(e){
   if(e.type==='ASSIST_FAILED'||e.type==='SERVICE_FAILED')notices.warn('assist','回复或配音服务失败，请检查服务配置、网络和可用额度。');
   if(e.type==='WELCOME_FAILED')notices.warn('welcome','欢迎语准备失败，已暂停定时欢迎。请检查本机声音。');
   if(e.type==='WELCOME_ARM')notices.clear('welcome');
   if(e.type==='AUDIO_ERROR')notices.warn('sound','节目声音中断，请检查录音和播放设备。');
   if(e.type==='STORY_START')notices.clear('sound');
   if(['REPLY_START','ASSIST_REVIEW','MODEL_SWITCH','SERVICE_OK'].includes(e.type))notices.clear('assist');
   if(e.type==='ACTOR_SWITCH')voicePolicy();
   pace.event(e);welcome.event(e);
   const row=source?.turn;
   if(['HARD_STOP','HUMAN_TAKEOVER','AUDIO_ERROR','PROGRAM_END'].includes(e.type)){
     stopReader('节目已结束或接管，窗口共享已停止。');
     stopWindow('节目画面已关闭。')
   }
   if(source?.mode==='smart'&&e.type==='MODEL_SWITCH'){
     source.off='设置已变化，已停止在线回应。请重新接入。';cancelAuto('回复服务已变化')
   }
   if(source&&(e.type==='PAUSE'||e.type==='MISSING_STORY'||e.type==='MUTE'&&r.muted))cancelAuto('已暂停或静音');
   if(row&&!row.finished){
     if(e.type==='REPLY_START'&&r.reply===row.group){row.playing=true;row.line=r.reply.line}
     else if(e.type==='REPLY_FINISH'&&row.playing){
       pace.stats.completed++;row.reason='已回应 · 已播完';row.finished=row.spoken=true;row.time=stamp()
     }else if(![r.waiting,r.pending,r.reply].includes(row.group)&&['CANCEL_REPLY','SKIP_REPLY','REPLY_EXPIRED','REPLY_UNAVAILABLE','CLEAR_UNPLAYED','ACTOR_SWITCH','PAUSE','CUE','NOT_READY','AUDIO_ERROR','MISSING_STORY','NEXT_STORY','PROGRAM_END','HARD_STOP','HUMAN_TAKEOVER'].includes(e.type)){
       row.reason=e.type==='REPLY_EXPIRED'?'已过期':e.type==='AUDIO_ERROR'?'播出中断':'已取消';row.finished=true;row.state=''
     }
   }
   update()
 }
 function dispose(){disposed=true;stopReader(undefined,false);stopWindow(undefined,false);welcome.dispose()}
 update();return {event,update,dispose,reviewMessage,openRules:pace.open,synchronizeFacts,localAnswer,sendAnswer,
   attachInsight(callbacks){insight=callbacks},
   get modelVerified(){return pace.verified},
   formatChanged(){
     if(r.waiting?.fact||r.pending?.fact||director.job?.automatic||r.pending?.automatic)cancelAuto('栏目已切换，未播的自动回应已取消')
   },
   get state(){return {window:!!host?.presented,size:host?.presented?host.width+' × '+host.height:'',model:source?.settings.model,limit:source?.settings.limit,reading:!!source?.running&&!source.cropping,cropping:!!source?.cropping,
     origin:source?.origin,mode:source?.mode,rows:source?.rows||[],stats:pace.stats,remaining:source?.remaining,hold:notices.paused,
     auto:pace.respond,connected:!!source,engine:$('engineNote').textContent}},
   get pendingHuman(){return notices.paused},
   get captureMode(){return source?.cropping||source&&!source.running?'crop':source?.mode},
   get repliesPaused(){return !!(source?.off||manualHold)},get manualHold(){return manualHold},holdAutomation,
   get canHost(){return welcome.ready()&&pace.quiet&&!pace.stats.arrival},
   get welcomeSoon(){return welcome.dueSoon},
   get welcomeLines(){return welcome.rotation},
   hostLine:line=>welcome.insert('host','',line),cancelHost:welcome.cancelHost,
   connect(next){tools=next;update()},capture:()=>source?.origin,
   sourceChanged(){hint='';update()},importWelcome:welcome.importWelcome,speech:(line,signal,windows=false)=>request(windows?'windowsSpeech':'welcome',{line},signal),
   addWelcome:values=>welcome.append(values),clearDefaultWelcomes:welcome.clearDefaults}
}
