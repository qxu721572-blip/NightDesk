import {settings,intervals} from './assistant-actions.mjs';
import {sceneOnly} from './packs.mjs';

const $=id=>document.getElementById(id);
const change=id=>$(id).dispatchEvent(new Event('change',{bubbles:true}));
const goto=(page,answer)=>({action:'go-'+page,answer});
const suggest=action=>({action,answer:'可以'+settings[action]+'。确认后才会改动工作台。'});

export function overview({radio:r,playable,live}){
 return {
   节目:({idle:'待机',paused:'暂停',ended:'已结束',story:'播放中',reply:'播放中',error:'播放异常'})[r.phase]||'接管或急停',
   故事:!playable(r.story)?'未就绪':r.story.source==='film'?'原声视频':'音频',
   形象:r.actor===sceneOnly?'仅布景':r.actor.movie?'动作视频':r.actor.photo?'照片':'插画',
   弹幕:({smart:'在线自动',review:'仅看留言',local:'本机自动',crop:'选取范围'})[live.captureMode]||'未接入',
   声音:r.muted?'总静音':'未静音',节目窗:$('windowEnd').hidden?'未打开':'已打开',
   欢迎:$('welcomeEnabled').checked?$('welcomeEvery').value+'分钟':'关闭',
   画面:({clean:'纯画面',caption:'含字幕',mark:'含标识',both:'标识和字幕'})[$('frameText').value],
   回复:live.pendingHuman||live.repliesPaused?'暂停互动':r.canSkip?'等待停顿':'空闲'
 }
}
function chatGuide(state){
 if(state.弹幕==='选取范围')return '正在选取弹幕范围，请在实时选区中框住昵称和文字。';
 if(state.回复==='暂停互动')return '互动已暂停。请先查看主控顶部的提醒，确认情况后再恢复。';
 if(state.弹幕==='未接入')return '还没接入弹幕。在「实时弹幕」选来源房间，再选平台的互动消息窗口，框住昵称和留言。接好后新发一条测试，第一屏旧消息不会自动回复。';
 if(state.弹幕==='仅看留言')return '当前只看留言，不会自动回应。如需回复，先停止接入，改选「本机自动」后重新接入。';
 if(state.声音==='总静音')return '总静音已开启。确认音频输出后再取消静音。';
 if(state.节目!=='播放中')return '故事没有播放，回复要等播放中的自然停顿。先检查故事是否就绪。';
 if(state.回复==='等待停顿')return '已有互动在处理。回复会等到故事停顿，请看「AI 互动中控」的进度。';
 return '已选择弹幕窗口。先看「识别结果」有没有新留言。若没有，点「调整范围」只框住昵称和文字。若已识别，查看每条留言旁的跳过原因。'
}
export function inspectDesk(state){
 if(state.回复==='暂停互动')return goto('chat',chatGuide(state));
 if(state.节目==='接管或急停')return goto('health','正在接管或急停。先在主控确认节目安全，再决定是否手动恢复。');
 if(state.故事==='未就绪')return goto('materials','还没有可播放的故事。把音频或带声音的成片拖进素材库，也可以先点顶栏「准备免费示例」。');
 if(state.声音==='总静音')return goto('audio','现在总静音已开启。检查混音与采集设备，试听前请留意平台是否正在收音。');
 if(state.节目窗==='未打开')return goto('window','独立节目窗口还没打开。先选横竖屏，再让直播工具采集「NightDesk 节目画面」。');
 if(state.弹幕==='未接入')return goto('chat',chatGuide(state));
 return goto('health','已检测到节目窗和弹幕来源。仍需在直播工具中回听声音，确认实际观众画面及平台标识。')
}
export function localGuide(question,state){
 const s=question.normalize('NFKC').replace(/\s/g,'');
 const how=/怎么|如何|哪里|为什么|哪儿|什么|[?？]|不想|不要|别/.test(s);
 if(!how){
   if(/欢迎/.test(s)){
     if(/关闭|关掉|停用|取消/.test(s))return suggest('welcome-off');
     const minutes=s.match(/(\d{1,3}|[一三五十六二零两]+)分/);
     if(minutes){
       const n=Number(minutes[1])||({一:1,三:3,五:5,十:10,十五:15,二十:20,三十:30,六十:60})[minutes[1]];
       if(intervals.includes(n))return suggest('welcome-'+n);
       return goto('welcome','支持 1、3、5、10、15、20、30、60 分钟的间隔。')
     }
     if(/打开|开启|启动/.test(s))return suggest('welcome-on')
   }
   if(/暂停(播放|节目|故事)?$/.test(s))return suggest('pause');
   if(/取消静音|解除静音|恢复声音/.test(s))return suggest('mute-off');
   if(/静音/.test(s))return suggest('mute-on');
   if(/标识|字幕/.test(s)&&/打开|开启|显示|关掉|关闭|隐藏/.test(s))
     return suggest((s.includes('标识')?'mark':'captions')+(/关闭|关掉|隐藏/.test(s)?'-off':'-on'));
   if(/换成|切换|改成|改为/.test(s)){
     for(const [word,action] of [['竖屏','portrait'],['横屏','landscape'],['主讲','host'],['陪听','listen']])
       if(s.includes(word))return suggest(action)
   }
 }
 if(/体检/.test(s))return goto('health','到「试播体检」查看声音、节目和互动状态。');
 if(/采集|接入平台/.test(s))return goto('channels','按「采集指南」选择独立节目窗口，在平台中检查画面和声音。');
 if(/录制|录屏|输出/.test(s))return goto('output','在「输出与录制」中检查节目画面，再开始本机录制。');
 if(/写|生成|创作|拟一|润色|草稿/.test(s))return goto('assistant','写作需要独立的助手 API。点「助手 API 设置」，选择服务商，粘贴密钥并保存。助手单独计次。');
 if(/弹幕|留言|回复|互动|评论/.test(s))return goto('chat',chatGuide(state));
 if(/角色|形象|数字人|口型|动作/.test(s))return goto('roles','形象卡片左上角的 × 可以移除角色。内置形象可在「管理」里恢复。全部移除后仅显示布景，故事原声和原声视频仍可播放。导入文件时，动作视频静音，带原声的成片选「原声故事」。');
 if(/欢迎|间隔/.test(s))return goto('welcome','在「定时欢迎」选择间隔，展开「编辑欢迎语」可添加轮播文案。可以直接说“把欢迎改成每三分钟一次”。');
 if(/标识|字幕|边框|画面|窗口|横屏|竖屏/.test(s))return goto('window','在「节目画面」选横竖屏并打开独立窗口。用平台的窗口采集选择 NightDesk 节目画面。画面内标识开关在预览下方，字幕在「输出与录制」设置。');
 if(/助手|独立.?api/i.test(s))return goto('assistant','助手有独立的密钥和使用上限。保存后点击一次测试连接即可核对配置。');
 if(/配音|密钥|模型|API|api/.test(s))return goto('services','直播回复和配音在「回复与配音」设置。助手单独配置，互不占用次数。');
 if(/备份|恢复/.test(s))return goto('save','可导出节目编排或完整本机备份。原视频和录音请单独留存。');
 if(/声音|混音|音量/.test(s))return goto('audio','主控负责声音输出，请检查总静音与混音设置，并避免直播工具重复收音。');
 if(/账号|房间|共播/.test(s))return goto('rooms','在房间管理中安排来源和节目。平台登录和推流仍需在对应直播工具完成。');
 if(/话术|关键词/.test(s))return goto('scripts','编辑关键词时选好来源和目标，启用规则后会处理新留言。');
 if(/导入|故事|素材/.test(s))return goto('materials','拖入带声音的成片后选「原声故事」。如果只要角色的动作，选「角色动作」，片中声音会静音。');
 if(/检查|排查|诊断|准备好/.test(s))return inspectDesk(state);
 return goto('assistant','本机指南可以定位角色、故事、弹幕和输出，或改欢迎间隔。要咨询其他问题，可以连接独立的助手 API。')
}
export function applySetting(id,{radio:r,live,action}){
 if(!Object.hasOwn(settings,id))throw Error('不支持这项操作。');
 if(['stopped','manual','error'].includes(r.phase)||live.pendingHuman)throw Error('请先处理接管、急停或人工提醒。');
 const on=id.endsWith('-on');
 if(id.startsWith('welcome-')){
   if(id!=='welcome-off'&&$('welcomeSource').value==='recorded'&&!$('welcomeChoices').querySelector('input:checked'))
     throw Error('请先勾选可用的欢迎录音，或改用本机读文字。');
   if(!on&&id!=='welcome-off')$('welcomeEvery').value=id.slice(8);
   $('welcomeEnabled').checked=id!=='welcome-off';change('welcomeEnabled');
   if($('welcomeSaved').classList.contains('warn'))throw Error($('welcomeSaved').textContent)
 }else if(id.startsWith('mark-')||id.startsWith('captions-')){
   const word=$('frameText'),marked=['mark','both'].includes(word.value),caption=['caption','both'].includes(word.value);
   const m=id.startsWith('mark-')?on:marked,c=id.startsWith('captions-')?on:caption;
   word.value=m?(c?'both':'mark'):c?'caption':'clean';change('frameText')
 }else if(id==='pause'){
   if(!r.busy)throw Error('当前没有正在播放的节目。');
   return action('pause')
 }else if(id==='mute-on'||id==='mute-off'){
   if(r.muted!==on)return action('mute')
 }else if(id==='host'||id==='listen'){
   if(r.story.source==='film'||r.actor===sceneOnly||r.actor.photo)throw Error('请先选择可切换动作的角色和独立录音。');
   $('mode').value=id;change('mode')
 }else{
   if(!$('windowEnd').hidden||$('liveShape').disabled)throw Error('请先关闭独立节目窗口，再调整比例。');
   $('liveShape').value=id;change('liveShape')
 }
}
