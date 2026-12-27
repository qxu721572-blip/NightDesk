import {SAMPLE} from './packs.mjs';
import {canned,helloLine} from './providers.mjs';
const $=id=>document.getElementById(id);

// Rehearse a copy. Split a long clip only for the exercise, never edit an import.
export function auditionPlan(story,withReply=true){
 const clips=[];
 let duration=0,at=-1;
 if(!story.clips.length||story.clips.some(c=>!(c.duration>0)))throw Error('请先准备可播放的故事。');
 for(let i=0;duration<32;i++){
   const c=story.clips[i%story.clips.length],end=duration+c.duration;
   if(withReply&&at<0&&duration<14&&end>17){
     const left=14-duration;
     clips.push({...c,duration:left,canReply:true});
     at=clips.length-1;
     clips.push({...c,start:c.start+left,duration:c.duration-left})
   }else{
     clips.push({...c});
     if(withReply&&at<0&&end>=12&&end<=17&&c.canReply)at=clips.length-1;
     if(withReply&&at<0&&end>=14){at=clips.length-1;clips[at].canReply=true}
   }
   duration=end
 }
 return {story:{...story,clips},at}
}

export function rehearsal({radio:r,studio,sound,director,live,playable,notify,bind,put,ready}){
 const feed=studio.feed,dialog=$('testRoom'),video=$('testReplay');
 let active=null,view=null,saved=null,passed=null,closing=false;
 // The dialog still owns this attempt while the recorder flushes after restore.
 const current=a=>view===a&&dialog.open&&!closing;
 const invalid=()=>!ready()||r.busy||r.canSkip||r.swap||director.job||director.configuring||live.pendingHuman||
   ['manual','stopped'].includes(r.phase)||live.state.connected||feed.live||feed.native||feed.virtualActive||feed.bridgeActive||sound.mix.delivery||sound.mix.input||sound.mix.pending;
 function cleanup(){
   video.onloadeddata=video.onerror=null;
   video.pause();video.removeAttribute('src');video.load();
   if(saved)URL.revokeObjectURL(saved);saved=null;$('testSave').removeAttribute('href');
   if(dialog.open)dialog.close()
 }
 function restore(a){
   clearTimeout(a.end);clearInterval(a.timer);
   if(a.meter)sound.master.disconnect(a.meter);
   if(a.rec&&a.rec.state!=='inactive')a.rec.stop();
   a.stream?.getTracks().forEach(track=>track.stop());
   if(a.ownsFeed){feed.audition=false;feed.cleanup()}
   if(a.previous){
     const emergency=['stopped','manual'].includes(r.phase)?r.phase:'';
     r.interrupt();sound.quiet();r.pending=r.reply=null;
     Object.assign(r,a.previous);
     if(emergency){r.phase=emergency;r.clearComments();r.auto=false}
   }
   sound.buffers.delete('audition-response');
   active=studio.audition=null;r.tell('AUDITION_END')
 }
 function cancel(message){
   const a=active;view=null;
   if(a){a.controller.abort();studio.trial.cancel();restore(a)}
   cleanup();if(message&&!closing)notify(message)
 }
 function event(e){
   const a=active;
   if(['HARD_STOP','HUMAN_TAKEOVER','AUDIO_ERROR'].includes(e.type)&&dialog.open){cancel(e.type==='AUDIO_ERROR'?'试播未完成，请检查音频。':'');return}
   if(!a?.previous)return;
   if(e.type==='PAUSE'||e.type==='MUTE'||e.type==='CUE'){cancel('本次试播已结束，原节目位置已恢复。');return}
   if(e.type==='STORY_START'&&a.response&&r.part===a.plan.at&&!a.armed){
     a.armed=true;
     director.queueRecorded({...a.response,actor:r.actor.id,occasion:'trial'})
   }
   if(e.type==='REPLY_START'&&r.reply?.occasion==='trial')a.spoke=true
 }
 function measure(a){
   a.meter.getFloatTimeDomainData(a.samples);
   const voice=a.samples.some(v=>Math.abs(v)>.001);
   // The master also carries music. Verify the dry voice bus during the intended segment.
   const speech=voice&&sound.mouth()>.01;
   if(r.phase==='story'&&speech)a.audible=true;
   if(a.spoke&&r.phase==='reply'&&speech)a.reply=true;
   const seconds=Math.floor((performance.now()-a.began)/1000);
   $('testProgress').value=seconds;
   put('testState',Math.min(30,seconds)+' / 30 秒　'+(!a.response?'正在播放节目原声（本次不测回复）':r.phase==='reply'?'正在插入回复':a.spoke?'继续播放节目':'正在播放节目'))
 }
 function report(a){
   const c=document.createElement('canvas');c.width=48;c.height=72;
   const ctx=c.getContext('2d');ctx.drawImage(video,0,0,48,72);
   const picture=video.videoWidth>0&&ctx.getImageData(0,0,48,72).data.some((n,i)=>i%4!==3&&n>8);
   passed={sound:a.audible,reply:a.reply,picture,id:a.plan.story.id};
   put('testAudio',a.audible?'录制时检测到节目声音（原声轨）。':'没有检测到节目原声，请检查静音和原声音量。');
   put('testImage',picture?'回放里有节目画面。':'回放没有可见画面，请换一个背景。');
   put('testReply',!a.response?'未测试互动回复：本机没有可用的试音。节目原声和画面可单独检查。':a.reply?'中途已播出一句回复。':'没有检测到回复声，请检查回复音量。');
   $('testReport').hidden=false
 }
 async function finish(a){
   if(a!==active)return;
   const stopped=new Promise(resolve=>a.rec.addEventListener('stop',resolve,{once:true}));
   restore(a);if(current(a))put('testState','正在打开本机回放…');
   await stopped;
   if(!current(a)){a.parts.length=0;return}
   const movie=new Blob(a.parts,{type:a.rec.mimeType});
   a.parts.length=0;
   if(!movie.size){cancel('没有录到有效片段，请检查浏览器的录制支持。');return}
   const url=saved=URL.createObjectURL(movie);
   const showing=()=>current(a)&&saved===url;
   $('testSave').href=url;$('testSave').hidden=false;
   $('testRunning').hidden=true;video.hidden=false;$('testCancel').textContent='关闭并清除';
   put('testTitle','回放这 30 秒');put('testState','临时录像仅在本机，关闭后清除。');
   video.onloadeddata=()=>{if(showing())report(a)};
   video.onerror=()=>{if(showing())put('testState','回放失败。可保存原始 WebM 检查浏览器的解码支持。')};
   video.muted=sound.mix.monitorMuted;video.src=url;
   try{await video.play()}catch{if(showing())put('testState','点播放听回放。关闭后清除临时录像。')}
 }
 async function start(){
   if(active||dialog.open||closing)return;
   if(invalid())throw Error('请在本机备播时试录，先暂停节目、关闭输出和弹幕接入。');
   if(!r.story.clips.length)throw Error('先选一段节目素材，再做本机彩排。');
   if(r.muted)throw Error('已静音，请先恢复声音。');
   const mime=window.MediaRecorder&&['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
   if(!mime)throw Error('浏览器不支持本机 WebM 录制。');
   const a=active=view={controller:new AbortController(),parts:[],audible:false,reply:false};
   studio.audition=true;
   $('testProgress').value=0;$('testRunning').hidden=false;
   video.hidden=$('testReport').hidden=$('testSave').hidden=true;
   put('testTitle','本机彩排 30 秒');put('testState','正在准备本机声音…');put('testCancel','取消彩排');
   dialog.showModal();
   try{
     await sound.unlock();if(a!==active)return;
     if(r.story===SAMPLE&&!playable(SAMPLE))await studio.trial.prepare(true);
     if(a!==active)return;
     if(!playable(r.story))throw Error(studio.trial.problem||'请先导入可用的故事录音。');
     const original=studio.phrases.find(p=>director.acceptsPhrase(p)&&sound.length(p.key)>0&&sound.length(p.key)<=8);
     if(original)a.response=original;
     else if(r.story===SAMPLE&&sound.length('demo4'))a.response={line:canned['fixture-a'].text,key:'demo4'};
     else{
       // This is the existing local-only voice route. A missing local voice must
       // not block rehearsal of imported audio or video, and never falls back online.
       try{
         const t=await live.speech(helloLine,a.controller.signal);if(a!==active)return;
         const b=await sound.decode(Uint8Array.from(atob(t.audio),c=>c.charCodeAt(0)).buffer);
         if(a!==active)return;
         sound.buffers.set('audition-response',b);a.response={line:helloLine,key:'audition-response'}
       }catch{if(a!==active)return}
     }
     if(invalid())throw Error('节目状态已变化，请回到备播后重试。');
     a.plan=auditionPlan(r.story,!!a.response);
     a.previous=Object.fromEntries(['queue','index','part','offset','phase','replies','lastReply','groups','auto','problem','loopQueue'].map(k=>[k,r[k]]));
     Object.assign(r,{queue:[a.plan.story],loopQueue:false,index:0,part:0,offset:0,phase:'paused',groups:[],auto:false});
     feed.audition=a.ownsFeed=true;feed.ensure();
     a.stream=feed.live.clone();
     a.rec=new MediaRecorder(a.stream,{mimeType:mime,videoBitsPerSecond:1800000,audioBitsPerSecond:96000});
     a.rec.ondataavailable=e=>{if(e.data.size&&current(a))a.parts.push(e.data)};
     a.rec.onerror=()=>{if(a===active)cancel('本机录制出错，已恢复原节目。')};
     a.meter=sound.ctx.createAnalyser();a.meter.fftSize=2048;a.samples=new Float32Array(2048);sound.master.connect(a.meter);
     a.rec.start(1000);a.began=performance.now();
     if(!r.play())throw Error(r.problem||'本机试播未启动。');
     a.timer=setInterval(()=>measure(a),80);a.end=setTimeout(()=>finish(a).catch(e=>{if(current(a))cancel(e.message)}),30000)
   }catch(e){if(a===active)cancel(e.message)}
 }
 bind('testCancel',()=>cancel(''));
 dialog.oncancel=e=>{e.preventDefault();cancel('')};
 return {start,event,get last(){return passed},dispose(){closing=true;cancel('')}}
}
