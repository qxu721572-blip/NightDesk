// UTC + 8 is fixed for all six programme slots, regardless of the system locale.
const slots=[
 ['morning','晨间轻聊','06–10',240,'新的一天，慢慢开始就好。','先喝口水，听听今天的故事吧。'],
 ['day','舞蹈互动','10–17',180,'听着这段节奏，肩膀可以放松一点。','愿你今天也有轻快的脚步。'],
 ['evening','下班陪伴','17–21',270,'忙了一天，先给自己留一会儿吧。','把今天的忙碌留在门外吧。'],
 ['music','音乐电台','21–23',300,'安静的夜晚，留点时间给喜欢的声音。','把音量调到你觉得舒服的位置吧。'],
 ['night','深夜陪聊','23–03',420,'夜深了，故事可以慢慢听。','不必急着赶到结尾，歇一会儿吧。'],
 ['quiet','静听陪伴','03–06',600,'天亮以前，留一点安静给自己。','我们再轻轻地听一小段。']
];
export function timeSlot(at,selected='auto'){
 const hour=(new Date(at).getUTCHours()+8)%24;
 const i=hour<3||hour>=23?4:hour<6?5:hour<10?0:hour<17?1:hour<21?2:3;
 return slots.find(s=>s[0]===selected)||slots[i]
}
export function newPace(now){
 return {chat:-Infinity,welcome:-Infinity,idle:now,arrival:null,comments:0,entries:0,greetings:0,answers:0,completed:0,generated:0,chats:0}
}
export function trackFrame(p,result,now){
 if(result.first)return;
 p.comments+=result.rows.length;
 p.entries+=result.arrivals||0;
 if(result.rows.length){p.chat=p.idle=now;p.arrival=null;return}
 if(!result.arrivals||now-p.chat<90000||now-p.welcome<45000)return;
 const multiple=result.arrivals>1||!!p.arrival;
 p.arrival={at:now,ticket:multiple?'':result.nameTicket||''}
}
const $=id=>document.getElementById(id);
const set=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t};
const PREF='nightdesk-interaction-v1';
const flags=['chatEnabled','entryEnabled','shortName','idleEnabled','useModel'];
export function interactions({radio:r,director,request,notify,source,relay,paused,autoCancel}){
 $('interactionDialog').innerHTML=`
 <div class="spread"><h2 id="interactionTitle">互动规则</h2><button id="closeInteraction">关闭</button></div>
 <p class="quietText">有人聊天就先接话。安静 90 秒后，再欢迎或闲聊。所有插话都等故事停顿。</p>
 <label class="toggleLabel"><input id="interactionWindowsVoice" type="checkbox" role="switch">允许 Windows 慧慧</label>
 <p class="quietText" id="interactionVoiceNote"></p>
 <div class="checks05">
 <label><input id="chatEnabled" type="checkbox" role="switch" checked>弹幕接话</label>
 <label><input id="entryEnabled" type="checkbox" role="switch">进场欢迎</label>
 <label><input id="shortName" type="checkbox" role="switch">本机念两字昵称</label>
 <label><input id="idleEnabled" type="checkbox" role="switch">空闲闲聊</label></div>
 <p class="quietText">只认新出现的进场提示，每 45 秒最多欢迎一次。点名仅念本机安全名单内的两字昵称。多人、未命中或超时都用通用欢迎语。接入前设置点名。</p>
 <label class="inline05">互动时段<select id="timeChoice"><option value="auto">自动跟随北京时间</option>${slots.map(([key,label,time])=>'<option value="'+key+'">'+time+'　'+label+'</option>').join('')}</select></label>
 <p id="slotNote" class="quietText"></p>
 <div class="modelPanel">
 <div class="spread"><label><input id="useModel" type="checkbox" role="switch">本机小模型</label><button id="checkModel">检查组件</button></div>
 <select id="modelSize" aria-label="选择本机模型"><option value="0.5b">Qwen 0.5B · 省内存 · 实测峰值约 470 MiB</option><option value="1.5b">Qwen 1.5B · 标准 · 实测峰值约 1,040 MiB</option></select>
 <p class="quietText" id="modelStatus" role="status"></p>
 <p class="quietText">接入前可选。按原声规则、固定回答、本机模型的顺序处理，生成完就退出。需允许 Windows 慧慧配音，不接在线服务。内存为本机短句测试值。</p></div>
 <p id="rulesStats" class="quietText"></p><p id="rulesSaved" role="status"></p>`;
 const dialog=$('interactionDialog'),mode=$('listenMode');
 let p=newPace(r.now()),checked='',available=[],free='',lastSlot='',locked=false,alternating=0,welcome;
 try{
   const saved=JSON.parse(localStorage.getItem(PREF));
   if(saved){
     for(const key of flags)$(key).checked=saved[key]===true;
     if(slots.some(slot=>slot[0]===saved.timeChoice))$('timeChoice').value=saved.timeChoice;
     if(saved.modelSize==='1.5b')$('modelSize').value=saved.modelSize
   }
 }catch{notify('互动偏好无法读取，请检查设置。')}
 function save(){
   const pref=Object.fromEntries(flags.map(k=>[k,$(k).checked]));
   try{
     localStorage.setItem(PREF,JSON.stringify({...pref,timeChoice:$('timeChoice').value,modelSize:$('modelSize').value}));
     set('rulesSaved','已在这台电脑保存')
   }catch{set('rulesSaved','未能保存，本次仍生效。')}
 }
 function update(){
   const a=source(),slot=timeSlot(Date.now(),$('timeChoice').value);
   const key=slot[0]+$('timeChoice').value;
   if(lastSlot!==key){
     lastSlot=key;set('slotNote','当前 · '+slot[1]+'　安静时约 '+slot[3]/60+' 分钟一句。只调整话题和节奏，画面和配乐不变。')
   }
   const off=!director.canSpeak;
   set('interactionVoiceNote',director.bankName?director.bankName+' · 固定回复、欢迎和闲聊优先播本机录音。'+(director.windowsAllowed?'其他文字允许慧慧补读。':'未收录的话术不切换到慧慧。'):off?'慧慧已关。保留原声和已选在线配音。点名、闲聊、本机模型暂不出声。':'关闭后只播录音和已选的在线配音。');
   $('shortName').disabled=(!director.recordingNames&&!director.windowsAllowed)||!!a||!$('entryEnabled').checked;
   $('idleEnabled').disabled=off;
   $('useModel').disabled=$('modelSize').disabled=!director.windowsAllowed||!!a||locked;
   $('checkModel').disabled=locked;
   const using=director.windowsAllowed&&!!a?.settings.model;
   const label=using?'本机 Qwen '+a.settings.model.toUpperCase()+' · 按需运行':a?.mode==='smart'?'在线接话':a?.mode==='review'?'只读模式':director.bankName?director.bankName+'录音':off?'仅原声规则':'本机规则';
   set('rulesStats',label+'　模型接话 '+p.generated+' 次 · 闲聊 '+p.chats+' 次');
   for(const [id,n] of Object.entries({statChat:p.comments,statEnter:p.entries,statWelcome:p.greetings,statAnswer:p.answers}))set(id,String(n));
   set('paceLabel',slot[1]+' · '+label);
   $('findPanel').disabled=!relay()||!!a;
   if(!a||a.cropping||!a.running||a.mode==='review'||paused()||r.phase!=='story'||r.muted||!relay()){
     p.arrival=null;p.idle=r.now();return
   }
   const now=r.now();
   if(now-p.chat<90000||now-p.welcome<45000||!welcome?.ready())return;
   if(p.arrival&&now-p.arrival.at>15000)p.arrival=null;
   if(p.arrival&&$('entryEnabled').checked&&now-p.arrival.at>=1250){
     const {ticket}=p.arrival;p.arrival=null;p.idle=now;p.welcome=now;
     welcome.insert('entry',!off&&$('shortName').checked?ticket:'');return
   }
   if(!off&&$('idleEnabled').checked&&!p.arrival&&!welcome.dueSoon&&now-p.idle>=slot[3]*1000){
     p.idle=now;welcome.insert('idle','',slot[4+(alternating++%2)])
   }
 }
 async function inspect(check=false){
   if(locked||!relay())return;
   locked=true;update();
   try{
     const status=await request('modelStatus');
     available=status.available;free='　当前可用 '+(status.freeMiB/1024).toFixed(1)+' GiB';
     const key=$('modelSize').value;
     if(!available.includes(key)){
       set('modelStatus','未找到此档。把可选组件解压到启动器旁的「本机模型」目录，再检查。'+free);checked='';return
     }
     if(check){set('modelStatus','正在校验文件，不启动模型…');await request('modelCheck',{key});checked=key}
     set('modelStatus',(checked===key?'已校验 · ': '已找到文件 · ')+(status.busy?'正在接话':'待命时不加载模型')+free)
   }catch(e){checked='';set('modelStatus',e.message)}
   finally{locked=false;update()}
 }
 function open(){
   if(!dialog.open)dialog.showModal();
   update();inspect()
 }
 $('interactionRules').onclick=open;
 $('closeInteraction').onclick=()=>dialog.close();
 for(const id of [...flags,'timeChoice','modelSize'])$(id).onchange=()=>{
   if(id==='chatEnabled'&&!$(id).checked)autoCancel('已关闭弹幕接话');
   if(id==='entryEnabled'||id==='idleEnabled'){p.arrival=null;p.idle=r.now();welcome?.cancelExtra()}
   if(id==='modelSize'||id==='useModel'){
     if($('useModel').checked&&mode.value!=='local'){mode.value='local';mode.dispatchEvent(new Event('change'))}
     inspect($('useModel').checked)
   }
   save();update()
 };
 $('checkModel').onclick=()=>inspect(true);
 $('findPanel').onclick=async()=>{
   try{
     const {windows}=await request('windows');
     const names={douyin:'抖音直播伴侣',wechat:'微信视频号',bilibili:'B 站直播姬'};
     const found=windows.map(({platform,kind})=>names[platform]+(kind==='chat'?' · 互动消息':' · 主窗'));
     set('panelHints',found.length?'找到 '+found.join('、')+'。点接入，在系统列表确认共享。':'没找到直播工具。打开互动消息窗口后，点接入选择。')
   }catch(e){set('panelHints',e.message)}
 };
 function receive(result){
   set('engineNote',[result.engine,result.ms==null?'':result.ms+' ms',result.notice,result.slow?'本帧跳过':''].filter(Boolean).join(' · '));
   // A timed-out OCR response carries timing only. Preserve the last good batch.
   if(result.slow)return;
   trackFrame(p,result,r.now());
   if(!result.first&&result.rows.length)welcome.yieldToViewer();
   if(!$('entryEnabled').checked||paused())p.arrival=null;
 }
 function event(e){
   if(e.type==='REPLY_START'){
     const item=r.reply;p.idle=r.now();
     if(item?.occasion==='idle'||item?.occasion==='host'){p.chats++;p.welcome=r.now();p.arrival=null}
     else if(item?.welcome){p.greetings++;p.welcome=r.now();p.arrival=null}
     else if(item?.automatic||item?.origin){p.answers++;if(item.model)p.generated++}
   }
   if(['PAUSE','MUTE','CUE','HARD_STOP','HUMAN_TAKEOVER','AUDIO_ERROR','PROGRAM_END'].includes(e.type)){
     p.arrival=null;p.idle=r.now()
   }
   if(e.type==='STORY_START'&&!source())p.idle=r.now()
 }
 return {update,open,receive,event,get verified(){return !!checked&&checked===$('modelSize').value},attach(w){welcome=w},get stats(){return p},
   get quiet(){return r.now()-p.chat>=90000},get respond(){return $('chatEnabled').checked},
   get settings(){return {names:(director.windowsAllowed||director.recordingNames)&&$('shortName').checked&&$('entryEnabled').checked&&mode.value!=='review',
     model:director.windowsAllowed&&mode.value==='local'&&$('useModel').checked?$('modelSize').value:''}},
   reset(){p=newPace(r.now());set('engineNote','')},stop(){p.arrival=null;welcome.cancelExtra()}
 }
}
