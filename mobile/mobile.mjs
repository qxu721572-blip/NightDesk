import {basicLayers,compose,frameData,imageArt,loadFrame,matchMode,saveFrame,wordsMode} from '../app/public/framing.mjs';
import {localLayout} from '../app/public/frame-pack.mjs';
import {editFrame,frameShortcuts} from '../app/public/frame-editor.mjs';
import {activeLights,startLights} from '../app/public/lights.mjs';
import {nightLake} from './lake.mjs';
import {glyph} from './icons.mjs';
import {platformGuide} from './platforms.mjs';
import {changeFile,mediaNode,MobileMix,stopTracks} from './audio.mjs';
import {takeVideo} from './record.mjs';
import {ingestAddress,sendProgram} from './whip.mjs';
import {phoneHost} from './phone.mjs';

const ui=Object.fromEntries(Array.from(document.querySelectorAll('[id]'),node=>[node.id,node]));
const opts={aspect:'landscape',fit:'screen',platform:'wx',order:'loop',music:'waterlight',mainGain:90,duckGain:6,musicGain:24,cueGain:90,welcome:'0'};
const lists={items:[],cues:[]},files={},art={},profiles={};
const mixer=new MobileMix(opts),{main,bed,cue}=mixer.parts;
const out=ui.program,draw=out.getContext('2d',{alpha:false});
const prefixKey='mobile-01/';
const keyFor=k=>prefixKey+k;
const canVideo=f=>f.type.startsWith('video/')||/\.(mp4|mov|webm|m4v)$/i.test(f.name);
const isAudio=f=>f.type.startsWith('audio/')||/\.(mp3|wav|aac|m4a|ogg|flac|opus)$/i.test(f.name);
const musicPath=key=>'../app/public/music/'+key+'.mp3';
const two=n=>String(n).padStart(2,'0');
const clock=s=>two(Math.floor(s/60))+':'+two(Math.floor(s%60));
const seconds=()=>performance.now()/1000;
const action=(fn)=>async(...args)=>{try{await fn(...args)}catch(e){fail(e.message)}};
let current=0,cueIndex=0,activeCue=null,nextCue=0,scene,camera,front=true,liveLine='';
let shortcuts,running=false,storeOK=true,hintTimer,wake,awakePending=false;
let recorder,recordAt,lastTake,push,connected=false,switching=false,method='';
const android=phoneHost(event=>{
 if(event==='android'){
   ui.nativePush.hidden=false;keepAwake()
 }else{
   const saving=event==='saving';
   ui.save.setAttribute('aria-disabled',String(saving));ui.save.textContent=saving?'正在写入':'保存';
   ui.discard.disabled=saving
 }
},hint,fail);
function fail(message){ui.issue.textContent=message;ui.issue.hidden=!message}
function hint(text){
 ui.hint.textContent=text;ui.hint.hidden=false;clearTimeout(hintTimer);
 hintTimer=setTimeout(()=>ui.hint.hidden=true,2900)
}
function storageError(){
 storeOK=false;ui.storeState.textContent='仅本次可用 · 未保存';
 fail('手机存储不可用或空间不足。已打开的内容可继续使用，离开前请保留原文件。')
}
async function persist(k,value){
 if(!storeOK)return;
 ui.storeState.textContent='正在保存到本机…';
 try{
   await frameData(keyFor(k),value);
   if(storeOK)ui.storeState.textContent='已在本机保存'
 }catch{storageError()}
}
function keepOptions(){return persist('options',opts)}
const layers=()=>profiles[opts.aspect];
function paints(){
 const activeVideo=lists.items[current]&&canVideo(lists.items[current])&&main.readyState>=2;
 const active=v=>v instanceof HTMLVideoElement&&v.readyState<2?null:v;
 return {back:activeVideo?main:active(art.back)||scene,host:active(camera||art.host),glow:activeLights(ui.sources),sub:liveLine,tag:'AI 辅助'}
}
function display(){compose(draw,layers(),paints())}
let stopGlow,fxTimer;
function setGlow(button){
 clearTimeout(fxTimer);
 stopGlow?.();stopGlow=null;
 if(button&&layers().find(l=>l.kind==='glow').hidden){
   hint('礼物光效层已隐藏，请在布局里显示。');button=null
 }
 for(const item of document.querySelectorAll('[data-glow]'))item.setAttribute('aria-pressed',String(item===button));
 ui.endFx.disabled=!button;
 if(button){
   stopGlow=startLights(ui.sources,button.dataset.glow,8);
   fxTimer=setTimeout(()=>setGlow(null),8000)
 }
 display()
}
function fitScreen(){
 const wide=opts.aspect==='landscape',box=ui.monitorBox;
 const full=box.classList.contains('full'),flexible=opts.fit==='screen'&&!recorder&&!push;
 const ratio=full?box.clientWidth/box.clientHeight:innerWidth/innerHeight;
 const parallel=wide===(ratio>1);
 ui.fitHelp.textContent=!flexible?'保留节目原比例。录制和直推始终保持所选画幅。':
   !parallel?'将手机转为'+(wide?'横放':'竖放')+'，与节目同向后可铺满屏幕。':
   '纯画面按屏幕大小取景，背景可能裁边，文字与人物按相对位置排列。';
 let w=wide?1280:720,h=wide?720:1280;
 if(full&&flexible&&parallel&&box.clientWidth&&box.clientHeight){
   if(wide)h=Math.round(w/ratio);else w=Math.round(h*ratio)
 }
 if(scene&&out.width===w&&out.height===h)return;
 out.width=w;out.height=h;scene=nightLake(w,h);display()
}
function resize(){
 ui.monitorBox.dataset.format=opts.aspect;
 shortcuts?.show(opts.aspect);textControls();fitScreen()
}
function textControls(){
 ui.mark.checked=!layers().find(x=>x.kind==='tag').hidden;
 ui.showLine.checked=!layers().find(x=>x.kind==='sub').hidden
}
async function saveLayout(layout,items){
 if(storeOK){
   try{await saveFrame(keyFor(layout),items);ui.storeState.textContent='已在本机保存'}
   catch{storageError()}
 }
 profiles[layout]=items||matchMode(basicLayers(),'clean');textControls();display()
}
function layoutEditor(){
 editFrame({shortcuts,layout:opts.aspect,items:layers(),mode:wordsMode(layers()),source:paints,
   exportFile:async file=>{
     if(android.active)return android.save(file);
     if(window.iosSave)return window.iosSave(file);
     if(navigator.canShare?.({files:[file]}))return navigator.share({files:[file]});
     localLayout(file)
   },
   apply:async (items,mode)=>{await saveLayout(opts.aspect,items||matchMode(basicLayers(),mode));hint(storeOK?'已保存当前画幅的布局':'布局已应用，仅本次有效')}})
}
function toggleCaption(){
 const mode=ui.mark.checked?(ui.showLine.checked?'both':'mark'):(ui.showLine.checked?'caption':'clean');
 saveLayout(opts.aspect,matchMode(layers(),mode))
}
function press(btn,on,label){
 btn.setAttribute('aria-pressed',String(on));btn.querySelector('span').textContent=label
}
function status(){
 fitScreen();
 const active=running||!!activeCue;
 ui.state.dataset.run=active||connected?'yes':'no';
 ui.state.textContent=(connected?method+' 传输中':push?'推流连接中':'本机')+' · '+(activeCue?'插播中':running?'播放中':main.currentTime?'已暂停':'待播');
 ui.play.querySelector('span').textContent=active?'暂停':'播放';
 ui.play.querySelector('i').innerHTML=glyph(active?'pause':'play');
 ui.next.disabled=lists.items.length<2||!!activeCue;
 ui.cue.disabled=!lists.cues.length||!!activeCue;
 ui.title.textContent=activeCue?.name||lists.items[current]?.name||files.back?.name||'湖畔夜色';
 ui.play.disabled=switching;
 ui.aspect.disabled=!!(recorder||push);
 ui.platform.disabled=!!push;
 press(ui.mic,!!mixer.mic,mixer.mic?'麦克风开':'麦克风关');
 press(ui.camera,!!camera,camera?'关闭相机':'本人出镜');
 ui.turn.hidden=!camera;
 press(ui.record,!!recorder,recorder?'停止录制':'录制');
 ui.connect.textContent=push&&method==='WHIP'?'停止发送':'开始发送节目';
 ui.pushGo.textContent=push&&method==='RTMP'?'停止发送':'开始手机直推';
 ui.connect.disabled=!!push&&method!=='WHIP';
 ui.pushGo.disabled=!!push&&method!=='RTMP';
 ui.airStop.hidden=!push;
 ui.endpoint.disabled=ui.token.disabled=ui.pushServer.disabled=ui.pushKey.disabled=!!push;
 for(const b of document.querySelectorAll('[data-file]'))b.disabled=!!push;
 ui.preflight.textContent=[
   (opts.aspect==='landscape'?'横屏 16∶9':'竖屏 9∶16')+' · '+out.width+' × '+out.height,
   mixer.silent?'本机已静音，屏幕采集可能无声':'本机监听已开，采集时选择设备声音',
   mixer.mic?'麦克风已送入录制和直推':'本页麦克风已关',
   connected?'推流连接已建立，请在平台核对播出':'未确认平台开播'
 ].join('\n');
 mixer.update();keepAwake()
}
async function keepAwake(){
 const needed=!!(running||activeCue||recorder||push||camera||mixer.mic||ui.monitorBox.classList.contains('full'));
 if(android.active){
   android.awake(needed);ui.sleep.textContent=needed?'防息屏中':'前台运行';return
 }
 if(!needed){
   if(wake)await wake.release();ui.sleep.textContent='前台运行';return
 }
 if(document.hidden||awakePending||wake)return;
 if(!navigator.wakeLock){ui.sleep.textContent='请手动防息屏';return}
 awakePending=true;
 try{
   wake=await navigator.wakeLock.request('screen');
   ui.sleep.textContent='防息屏中';
   wake.addEventListener('release',()=>{wake=null;ui.sleep.textContent='已释放防息屏'},{once:true})
 }catch{ui.sleep.textContent='请手动防息屏'}
 finally{awakePending=false}
}
function refreshFiles(){
 for(const kind of ['back','host','bed']){
   ui[kind+'Info'].textContent=files[kind]?.name||({back:'内置湖景',host:'仅背景',bed:'使用内置选项'})[kind];
   ui['del'+kind[0].toUpperCase()+kind.slice(1)].hidden=!files[kind]
 }
 ui.music.querySelector('[value=local]').disabled=!files.bed;
 ui.music.value=opts.music
}
async function openVisual(file){
 if(!canVideo(file))return imageArt(file);
 const el=mediaNode('video');el.loop=true;el.muted=true;el.preload='auto';
 try{
   await new Promise((resolve,reject)=>{
     el.onloadedmetadata=resolve;el.onerror=()=>reject(Error('无法解码视频，请换用手机能播放的格式。'));
     changeFile(el,file)
   });
   el.onloadedmetadata=null;el.onerror=null;
   return el
 }catch(e){removeVisual(el);throw e}
}
function removeVisual(el){
 if(el instanceof HTMLVideoElement){changeFile(el,null);el.remove()}
}
async function putFile(kind,file,restore=false){
 if(kind==='bed'){
   if(file&&!isAudio(file))throw Error('请选择音频文件。');
   files.bed=file;
   if(!restore){opts.music=file?'local':'off';await selectBed();keepOptions()}
 }else{
   const source=file?await openVisual(file):null;
   if(source instanceof HTMLVideoElement&&running){
     try{await source.play()}catch{removeVisual(source);throw Error('该视频不能在当前环境播放。')}
   }
   removeVisual(art[kind]);art[kind]=source;files[kind]=file;
 }
 refreshFiles();
 if(!restore)await persist(kind,file);
 display()
}
async function selectBed(){
 const file=opts.music==='local'?files.bed:opts.music==='off'?null:musicPath(opts.music);
 changeFile(bed,file);
 if((running||activeCue)&&file)await bed.play()
}
function selectProgram(index){
 current=index;changeFile(main,lists.items[index]);listDisplay('items');status()
}
function pauseShow(){
 running=false;
 for(const item of [main,bed,cue,art.back,art.host])item?.pause?.();
 if(activeCue){activeCue=null;changeFile(cue,null)}
 status()
}
function restartWelcome(){
 nextCue=seconds()+Number(opts.welcome)*60
}
async function startShow(restart=true){
 if(switching)return;
 if(!lists.items.length&&opts.music==='off'&&!art.back&&!art.host&&!camera)hint('只播放内置场景，声音已关闭。');
 switching=true;fail('');ui.replay.pause();
 try{
   const opening=mixer.resume();
   running=true;status();
   const jobs=[opening];
   if(lists.items.length&&!activeCue)jobs.push(main.play());
   if(opts.music!=='off')jobs.push(bed.play());
   for(const media of [art.back,art.host])if(media instanceof HTMLVideoElement)jobs.push(media.play());
   await Promise.all(jobs);
   if(restart)restartWelcome()
 }catch(e){pauseShow();fail(e.name==='Error'?e.message:'播放未成功，请检查所选音视频能否在本机播放。')}
 finally{switching=false;status()}
}
async function goTo(index,play){
 if(activeCue)finishCue(false);
 const wasRunning=running;
 selectProgram(index);
 if(play)await startShow(!wasRunning)
}
function programEnd(){
 if(!running||activeCue)return;
 if(opts.order==='once'&&current===lists.items.length-1){
   pauseShow();selectProgram(0);hint('已播完节目单。');return
 }
 goTo(opts.order==='one'?current:(current+1)%lists.items.length,true)
}
function finishCue(resume=true){
 if(!activeCue)return;
 activeCue=null;changeFile(cue,null);restartWelcome();
 if(running&&resume&&lists.items.length)main.play().catch(()=>{pauseShow();fail('节目未能恢复，请点播放继续。')});
 status()
}
async function playCue(index){
 if(activeCue||switching||!lists.cues.length)return;
 const file=lists.cues[index%lists.cues.length];
 cueIndex=(index+1)%lists.cues.length;
 activeCue=file;main.pause();changeFile(cue,file);status();
 try{await Promise.all([mixer.resume(),cue.play()])}
 catch{finishCue();fail('播放插播失败，请检查录音格式。')}
}
function editList(key,index,kind){
 const entries=lists[key],selected=lists.items[current],nextWelcome=lists.cues[cueIndex];
 if(kind==='play'){
   if(key==='items')goTo(index,true);else playCue(index);
   return
 }
 const [item]=entries.splice(index,1);
 if(kind!=='remove')entries.splice(index+(kind==='up'?-1:1),0,item);
 if(key==='items'){
   const pos=entries.indexOf(selected);
   if(pos<0){pauseShow();selectProgram(Math.min(index,Math.max(0,entries.length-1)))}
   else current=pos
 }else{
   cueIndex=Math.max(0,entries.indexOf(nextWelcome));
   if(activeCue===item&&kind==='remove')finishCue()
 }
 listDisplay(key);status();persist(key,entries)
}
function listDisplay(key){
 const entries=lists[key],isMain=key==='items';
 ui[key].replaceChildren(...entries.map((entry,index)=>{
   const line=document.createElement('li');line.className='entry';
   line.dataset.picked=String(isMain&&current===index);
   for(const [kind,label] of [['play',isMain?'从这里播':'播这一句'],['up','上移'],['down','下移'],['remove','移除']]){
     const btn=document.createElement('button');btn.setAttribute('aria-label',label+' '+entry.name);
     if(kind==='play'){
       btn.className='itemPlay';
       const num=document.createElement('small'),name=document.createElement('span');
       num.textContent=two(index+1);name.className='entryName';name.textContent=entry.name;btn.append(num,name)
     }else{
       btn.innerHTML='<i data-icon="'+kind+'">'+glyph(kind)+'</i>';
       btn.disabled=kind==='up'&&!index||kind==='down'&&index===entries.length-1
     }
     btn.onclick=()=>editList(key,index,kind);
     line.append(btn)
   }
   return line
 }));
 if(isMain){
   ui.count.textContent=entries.length+' 条';ui.empty.hidden=ui.emptyNote.hidden=!!entries.length
 }else ui.cueInfo.textContent=entries.length?'共 '+entries.length+' 句 · 按顺序播':'尚未添加'
}
function addMany(key,a){
 const entries=a.filter(f=>isAudio(f)||key==='items'&&canVideo(f));
 if(entries.length!==a.length)fail('已跳过无法识别的格式。');
 if(!entries.length)return;
 const first=lists[key].length===0;lists[key].push(...entries);
 if(first&&key==='items'){pauseShow();selectProgram(0)}
 if(first&&key==='cues')restartWelcome();
 listDisplay(key);status();persist(key,lists[key])
}
function dropCamera(){
 if(camera){stopTracks(camera.srcObject);camera.remove();camera=null}
 status()
}
async function openCamera(swapped=false){
 const devices=navigator.mediaDevices;
 if(!devices?.getUserMedia)throw Error('此环境没有相机入口，请用已授权的安全网页或应用。');
 if(swapped)dropCamera();
 const side=swapped?!front:front;
 const video=mediaNode('video');video.muted=true;
 ui.turn.disabled=ui.camera.disabled=true;
 try{
   video.srcObject=await devices.getUserMedia({audio:false,video:{width:{ideal:1280},height:{ideal:720},facingMode:side?'user':'environment'}});
   await video.play();camera=video;front=side;
   camera.srcObject.getVideoTracks()[0].onended=()=>{dropCamera();fail('相机已断开。')};
   if(layers().find(l=>l.kind==='host').hidden)hint('主持人层已隐藏，可到布局里显示。')
 }catch{
   stopTracks(video.srcObject);video.remove();fail('无法使用相机，请在系统设置里检查权限和占用。')
 }finally{ui.camera.disabled=ui.turn.disabled=false;status()}
}
async function toggleMic(){
 if(mixer.mic){mixer.disableMic();status();return}
 if(!navigator.mediaDevices?.getUserMedia)throw Error('当前环境没有麦克风入口，请用已授权的安全网页或应用。');
 ui.mic.disabled=true;
 let stream;
 try{
   await mixer.resume();
   stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true}});
   await mixer.enableMic(stream,()=>{mixer.disableMic();fail('麦克风已断开。');status()});
   hint('麦克风只送录制和直推，不在扬声器回放。')
 }catch{stopTracks(stream);fail('无法使用麦克风，请检查设备和录音权限。')}
 finally{ui.mic.disabled=false;status()}
}
function keepTake(file){
 recorder=null;ui.recClock.textContent='';status();
 if(!file)return;
 lastTake=file;ui.take.hidden=false;ui.replay.hidden=true;
 const url=URL.createObjectURL(file);
 ui.save.href=url;ui.save.download=file.name;ui.replay.src=url;
 ui.share.hidden=!navigator.canShare?.({files:[file]});
 ui.takeInfo.textContent=file.type.split('/')[1].toUpperCase()+' · '+(file.size/1048576).toFixed(1)+' MB';
 hint('录制完成，请保存到手机。')
}
async function toggleRecord(){
 if(recorder){if(recorder.state==='recording')recorder.stop();return}
 if(lastTake)throw Error('先保存并移除上一条短录，再开始新录制。');
 ui.record.disabled=true;
 try{
   if(!running)await startShow();
   if(!running)return;
   recorder=takeVideo(mixer.feed(out),keepTake,fail);recordAt=seconds();status();
   hint('正在本机短录，单条最多 96 MB。')
 }finally{ui.record.disabled=false}
}
function removeTake(){
 if(!confirm('移除此处的短录？尚未另存的内容会丢失。'))return;
 ui.replay.pause();URL.revokeObjectURL(ui.save.href);ui.replay.removeAttribute('src');ui.replay.load();ui.save.removeAttribute('href');
 lastTake=null;ui.take.hidden=true;ui.watch.textContent='回看'
}
async function connect(){
 if(push){return push()}
 const url=ingestAddress(ui.endpoint.value.trim());
 if(!confirm('即将把当前合成画面和节目声'+(mixer.mic?'（含麦克风）':'')+'发送至 '+url.hostname+'。请确认有推流授权。'))return;
 ui.connect.disabled=true;
 try{
   if(!running)await startShow();
   if(!running)return;
   if(!window.RTCPeerConnection)throw Error('当前环境未提供 WebRTC。');
   const stream=mixer.feed(out);
   method='WHIP';push=sendProgram(url,ui.token.value.trim(),stream,
     (text,ok=false)=>{ui.outgoing.textContent=text;connected=ok;status()},
     reason=>{push=null;connected=false;ui.outgoing.textContent=reason||'本机已停止发送。';status();if(reason)fail(reason)});
   ui.token.value=ui.endpoint.value='';status()
 }finally{ui.connect.disabled=false}
}
async function nativeStart(){
 if(push)return push();
 const server=ui.pushServer.value.trim();
 if(!/^rtmps?:\/\//i.test(server))throw Error('请填写平台提供的 RTMP 或 RTMPS 地址。');
 ui.pushGo.disabled=true;
 try{
   if(!running)await startShow();
   if(!running)return;
   method='RTMP';
   ui.pushInfo.textContent='等待确认推流…';
   push=await android.publish(server,ui.pushKey.value.trim(),out,mixer,
     (text,ok)=>{ui.pushInfo.textContent=text;connected=ok;status()},
     reason=>{push=null;connected=false;ui.pushInfo.textContent=reason||'本机已停止发送，请核对平台状态。';status();if(reason)fail(reason)});
   ui.pushServer.value=ui.pushKey.value='';status()
 }catch(e){ui.pushInfo.textContent=e.message;throw e}
 finally{ui.pushGo.disabled=false}
}
function enterClean(){
 if(mixer.silent&&this===ui.cast){fail('本机监听已关。若要采集设备声，请在声音中打开监听。');return}
 ui.monitorBox.classList.add('full');fitScreen();
 if(android.active)android.screen(true);
 else if(document.fullscreenEnabled)ui.monitorBox.requestFullscreen({navigationUI:'hide'}).catch(()=>{
   if(!ui.monitorBox.classList.contains('full'))hint('此处使用页内全屏，系统状态栏可能仍在画面中。')
 });
 keepAwake()
}
function exitClean(){
 if(android.active)android.screen(false);
 if(document.fullscreenElement===ui.monitorBox)document.exitFullscreen();
 ui.monitorBox.classList.remove('full');fitScreen();keepAwake()
}
function openPane(id){
 for(const item of document.querySelectorAll('[data-pane]')){
   const selected=id===item.dataset.pane;
   item.setAttribute('aria-pressed',String(selected));ui[item.dataset.pane].hidden=!selected
 }
}
function knobs(){
 for(const k of Object.keys(opts)){
   const field=ui[k];
   field.value=opts[k];
   if(field.type==='range'){
     const slider=()=>{opts[k]=Number(field.value);field.nextElementSibling.value=field.value+'%';mixer.update()};
     slider();field.oninput=slider;field.onchange=keepOptions;
     continue
   }
   field.onchange=action(async()=>{
     opts[k]=field.value;keepOptions();
     if(k==='aspect')resize();
     if(k==='platform')platformGuide(opts.platform,ui.platformHelp,ui.references);
     if(k==='music')await selectBed();
     if(k==='welcome')restartWelcome();
     status()
   })
 }
}
function bindScreen(){
 for(const i of document.querySelectorAll('i[data-icon]'))i.innerHTML=glyph(i.dataset.icon);
 for(const item of document.querySelectorAll('[data-pane]'))item.onclick=()=>openPane(item.dataset.pane);
 for(const item of document.querySelectorAll('[data-file]')){
   const field=ui[item.dataset.file];
   item.onclick=()=>field.click();
   field.onchange=action(async()=>{
     const files=Array.from(field.files);field.value='';if(!files.length)return;
     fail('');
     if(field===ui.listFiles||field===ui.cueFiles)addMany(field===ui.listFiles?'items':'cues',files);
     else await putFile(field.id.replace('File',''),files[0])
   })
 }
 for(const key of ['Back','Host','Bed'])ui['del'+key].onclick=action(()=>putFile(key.toLowerCase(),null));
 ui.play.onclick=()=>running||activeCue?pauseShow():startShow();
 ui.next.onclick=()=>goTo((current+1)%lists.items.length,true);
 ui.scrub.oninput=()=>{if(Number.isFinite(main.duration))main.currentTime=main.duration*ui.scrub.value/1000};
 ui.cue.onclick=()=>playCue(cueIndex);
 ui.mark.onchange=ui.showLine.onchange=toggleCaption;
 ui.sendLine.onclick=()=>{
   if(!ui.lineText.value.trim()){fail('请输入要显示的字幕。');return}
   liveLine=ui.lineText.value.trim();ui.showLine.checked=true;toggleCaption()
 };
 ui.clearLine.onclick=()=>{liveLine=ui.lineText.value='';display()};
 window.addEventListener('resize',fitScreen);
 ui.clean.onclick=ui.cast.onclick=enterClean;
 ui.monitorBox.onclick=()=>{if(ui.monitorBox.classList.contains('full'))exitClean()};
 document.onfullscreenchange=()=>{if(!document.fullscreenElement)exitClean()};
 document.onkeydown=e=>{if(e.key==='Escape'&&ui.monitorBox.classList.contains('full'))exitClean()};
 ui.layout.onclick=ui.arrange.onclick=layoutEditor;
 for(const effect of document.querySelectorAll('[data-glow]'))effect.onclick=()=>setGlow(effect);
 ui.endFx.onclick=()=>setGlow(null);
 ui.camera.onclick=action(()=>camera?dropCamera():openCamera());
 ui.turn.onclick=action(()=>openCamera(true));ui.mic.onclick=action(toggleMic);
 ui.silent.onchange=()=>{mixer.silent=ui.silent.checked;status()};
 ui.record.onclick=action(toggleRecord);ui.discard.onclick=removeTake;
 ui.watch.onclick=()=>{
   if(ui.replay.hidden&&(push||recorder)){fail('请结束推流和录制后再回看。');return}
   ui.replay.hidden=!ui.replay.hidden;ui.watch.textContent=ui.replay.hidden?'回看':'收起';
   if(ui.replay.hidden)ui.replay.pause();else{pauseShow();ui.replay.play().catch(()=>hint('点击录像中的播放键回看。'))}
 };
 ui.share.onclick=action(async()=>{
   try{await navigator.share({files:[lastTake]})}catch(e){if(e.name!=='AbortError')throw Error('系统未完成分享，请改用保存。')}
 });
 ui.save.onclick=action(async e=>{
   if(android.active){e.preventDefault();await android.save(lastTake)}
   else if(window.iosSave){e.preventDefault();await window.iosSave(lastTake);hint('已保存到所选位置。')}
 });
 ui.airStop.onclick=()=>push?.();
 ui.connect.onclick=action(connect);ui.pushGo.onclick=action(nativeStart);
 main.onended=programEnd;cue.onended=()=>finishCue();
 main.onerror=()=>{if(main.getAttribute('src')){pauseShow();fail('当前节目无法解码，请选择手机支持的音视频。')}};
 bed.onerror=()=>{if(bed.getAttribute('src')){fail('配乐文件不能播放，请更换或关闭配乐。')}};
 cue.onerror=()=>{if(cue.getAttribute('src')){finishCue();fail('插播录音不能播放。')}};
 document.addEventListener('visibilitychange',()=>{
   if(!document.hidden){
     if(running&&!activeCue&&(lists.items.length?main.paused:opts.music!=='off'&&bed.paused)){
       pauseShow();fail('节目在后台被系统暂停，请点击播放继续。')
     }
     keepAwake()
   }
 });
 window.addEventListener('pagehide',()=>{
   push?.();if(recorder?.state==='recording')recorder.stop();pauseShow();dropCamera();mixer.disableMic();status();
   ui.pushServer.value=ui.pushKey.value=ui.token.value=ui.endpoint.value=''
 })
}
let painted=0,refreshed=0;
function frame(t){
 requestAnimationFrame(frame);
 const moving=running||camera||recorder||push||stopGlow;
 if(t-painted>=(moving?1000/25:190)){
   display();painted=t
 }
 if(t-refreshed<120)return;
 refreshed=t;
 const part=activeCue?cue:main,limit=Number.isFinite(part.duration)&&part.duration>0;
 ui.elapsed.textContent=limit?clock(part.currentTime)+' / '+clock(part.duration):'';
 ui.scrub.disabled=!limit||!!activeCue;
 ui.scrub.value=limit?1000*part.currentTime/part.duration:0;
 ui.scrub.style.setProperty('--at',ui.scrub.value/10+'%');
 ui.level.style.width=mixer.sample()+'%';
 if(recorder)ui.recClock.textContent='● '+clock(seconds()-recordAt);
 if(running&&opts.welcome!=='0'&&lists.cues.length&&!activeCue&&seconds()>=nextCue)playCue(cueIndex)
}
async function boot(){
 const keys=['options','items','cues','bed','host','back'];
 const read=async key=>{
   try{return await frameData(keyFor(key))}
   catch{storageError();return null}
 };
 const [options,items,cues,bed,host,back]=await Promise.all(keys.map(read));
 if(options)Object.assign(opts,options);
 lists.items=items||[];lists.cues=cues||[];
 for(const layout of ['landscape','portrait']){
   if(storeOK){
     try{profiles[layout]=await loadFrame(keyFor(layout))}catch{fail('未读取到已存布局，请检查其中的贴图文件。')}
   }
   profiles[layout]??=matchMode(basicLayers(),'clean')
 }
 if(storeOK){
   try{
     shortcuts=await frameShortcuts({prefix:prefixKey,current:()=>opts.aspect,marked:()=>ui.mark.checked,
       apply:saveLayout,notify:hint})
   }catch{fail('无法读取快切方案，请检查设备存储。')}
 }
 resize();bindScreen();
 for(const [kind,file] of Object.entries({bed,host,back})){
   if(file)try{await putFile(kind,file,true)}catch{fail('无法恢复 '+file.name+'，请在手机上重新选择。')}
 }
 if(opts.music==='local'&&!files.bed){opts.music='off';fail('上次的音乐未能恢复，请重新选择。')}
 knobs();refreshFiles();await selectBed();
 listDisplay('cues');selectProgram(0);
 platformGuide(opts.platform,ui.platformHelp,ui.references);
 if(storeOK)ui.storeState.textContent=options||items||host||back||cues||bed?'已载入本机设置':'自动保存到本机';
 ui.desk.inert=false;
 requestAnimationFrame(frame);
 if(navigator.serviceWorker&&location.protocol==='https:'){
   navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>hint('离线缓存未启用。'))
 }
}
boot().catch(()=>{ui.desk.inert=false;fail('未能完成初始化，请确认浏览器支持本地文件和音视频播放。')});
