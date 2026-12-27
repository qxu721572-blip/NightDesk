import {icon} from './control-view.mjs';
import {VoiceShapes} from './voice-shapes.mjs';
import {FaceEngine} from './face-engine.mjs';
import {cloudPanel,cloudMarkup} from './cloud-panel.mjs';
import {isRecording} from './shelf.mjs';
import {filmFile} from './storage.mjs';

const $=id=>document.getElementById('face'+id);
function input(key,title,hint,accept,symbol){
 return `<div class="fsFile">
  <button type="button" id="face${key}Pick"><i>${icon(symbol)}</i>
    <span><span id="face${key}Title">${title}</span><small id="face${key}Name">${hint}</small></span>${icon('add')}</button>
  <input hidden type="file" aria-label="${title}" id="face${key}" accept="${accept}">
 </div>`
}
function control(name,title,caption,slider,label,min,max,value){
 return `<section class="fsControl">
  <label><span>${title}<small>${caption}</small></span><input type="checkbox" role="switch" id="face${name}" checked></label>
  <label class="fsLevel">${label}<input type="range" id="face${slider}" min="${min}" max="${max}" value="${value}" step="5">
   <output id="face${slider}Out" for="face${slider}">${value}%</output></label>
 </section>`
}
function panel(){
 const dialog=document.createElement('dialog');
 dialog.id='facePanel';dialog.className='ndUi';dialog.setAttribute('aria-labelledby','faceTitle');
 dialog.innerHTML=`<header><span class="fsIcon">${icon('face')}</span>
  <div><h2 id="faceTitle">换脸与口型</h2><p id="faceSubtitle">火山引擎 · AI MediaKit</p></div>
  <div class="fsTabs" role="group" aria-label="制作方式">
   <button id="faceCloud" aria-pressed="true">云端换脸</button>
   <button id="faceFinished" aria-pressed="false">成片口型</button>
   <button id="faceLocal" aria-pressed="false">离线试播</button>
  </div>
  <button type="button" aria-label="关闭换脸与口型" id="faceDismiss">×</button></header>
 <div id="faceProgram">
  ${icon('wave')}<span>节目声音</span><strong id="faceRecording"></strong>
  <button type="button" id="faceChooseRecording" class="ndLink">导入录音</button>
  <input id="faceRecordFile" type="file" hidden accept=".wav,.mp3,.flac,.m4a,.ogg,.aac" aria-label="导入节目录音">
 </div>
 ${cloudMarkup(input)}
 <section id="faceLocalPanel" hidden>
 <div class="fsBody">
  <div class="fsMonitor">
   <div class="fsScreen">
    <div id="faceStage"></div>
    <div id="faceEmpty">${icon('face')}<strong id="facePrompt"></strong><small id="facePromptHint"></small></div>
    <span id="faceBadge">仅本机可见</span><span id="faceRate" title="本机成功处理的人脸帧数"></span>
    <div class="fsCompare" role="group" aria-label="本机对比">
     <button id="faceRaw" aria-pressed="false">原片</button><button id="faceEffect" aria-pressed="true">效果</button>
    </div>
   </div>
   <div class="fsSound">${icon('wave')}<span id="faceAudio"></span><button id="faceTest">试读 8 秒</button></div>
  </div>
  <div class="fsTools">
   <h3>本机素材 <small>点击选择或拖入文件</small><button id="faceSample" type="button" class="ndLink">载入示例</button></h3>
   ${input('Video','动作视频','单人近景 · MP4 / WebM','video/mp4,video/webm,.mov,.m4v','camera')}
   ${input('Photo','替换用照片','正脸睁眼 · JPG / PNG / WebP','image/jpeg,image/png,image/webp','face')}
   <div class="fsSettings">
    ${control('Swap','照片换脸','保留视频的头部动作和背景','Light','光影与肤色',0,100,95)}
    ${control('Drive','语音驱动口型','随节目和插话开合，动作视频始终静音','Amount','口型幅度',40,150,90)}
   </div>
   <label class="fsRights"><input type="checkbox" id="faceRights"><span id="faceRightsLabel"></span></label>
  </div>
 </div>
 <div class="fsStatus" role="status"><span id="faceStatus"></span><small id="faceInfo">接入时显示 AI 合成标识，失去跟踪时恢复原角色。</small></div>
 <footer><small>Esc 急停 · 仅本次使用</small><button id="faceRemove">撤下并恢复原角色</button>
  <button id="faceStart" class="ndPlain">开始预览</button><button id="faceApply">接入节目</button></footer></section>`;
 document.body.append(dialog);return dialog
}

export function faceStudio({radio:r,studio,sound,ready,director,notify,put,disc,playable,wrap},note,readSample,launch){
 const style=document.createElement('link');style.rel='stylesheet';style.href='/face-studio.css';document.head.append(style);
 const feed=studio.feed,dialog=panel(),nav=document.querySelector('[data-open="faceStudio"]');
 nav.setAttribute('aria-haspopup','dialog');nav.setAttribute('aria-controls',dialog.id);
 const assets={},set=(key,text)=>put('face'+key,text);
 let loadingSample,sampleVideo;
 let engine,attached=false,tracked=false,raw=false,trial,trying=false,timer,problem='',portraitURL;
 let mode='Cloud',approvedVideo,readClip;
 const finished=()=>mode==='Finished';
 const swap=()=>!finished()&&$('Swap').checked,drive=()=>finished()||$('Drive').checked;
 const locked=()=>!ready()||studio.audition||['stopped','manual'].includes(r.phase);
 const film=()=>r.story.source==='film';
 const hasRecording=()=>!film()&&playable(r.story);
 const preparing=()=>!locked()&&!r.canSkip&&!feed.live&&!feed.virtualActive&&!sound.mix.delivery&&['paused','idle'].includes(r.phase);
 const canRead=()=>preparing()&&!r.muted&&!sound.mix.monitorMuted&&sound.buffers.has(r.clip?.key);
 const cloud=cloudPanel({auth:()=>director.auth(),notify,canRead,intake,accept:useFinished,blocked:()=>locked()||r.busy||feed.live||feed.virtualActive||sound.mix.delivery?
  '请先暂停节目、停止输出，再准备云端素材。':''});
 function useFinished(file,approved,read){
  switchMode('Finished');choose('Video',file);
  if(approved&&assets.Video===file){
   approvedVideo=file;
   if(!requirement())start(read);else show()
  }
 }
 const switchingLocked=()=>attached||!!loadingSample||mode==='Cloud'&&cloud.busy();
 function switchMode(next){
  if(next===mode||switchingLocked())return;
  discard();
  mode=next;
  const online=mode==='Cloud';
  $('LocalPanel').hidden=online;
  document.getElementById('fcPanel').hidden=!online;
  for(const key of ['Local','Cloud','Finished'])$(key).setAttribute('aria-pressed',String(key===mode));
  set('Subtitle',online?'火山引擎 · AI MediaKit':finished()?'本机跟读 · 不重复换脸':'本机合成 · 不上传');
  $('PhotoPick').closest('.fsFile').hidden=$('Swap').closest('.fsControl').hidden=finished();
  $('Drive').hidden=finished();
  set('VideoTitle',finished()?'已换脸的成片':'动作视频');
  $('Video').setAttribute('aria-label',$('VideoTitle').textContent);
  set('Raw',finished()?'成片':'原片');
  dialog.scrollTop=0;show()
 }
 for(const key of ['Local','Cloud','Finished'])$(key).onclick=()=>switchMode(key);
 $('ChooseRecording').onclick=()=>$('RecordFile').click();
 $('RecordFile').onchange=wrap(()=>{
  const file=$('RecordFile').files[0];$('RecordFile').value='';
  if(!file||!dialog.open||$('ChooseRecording').disabled)return;
  stopTrial();disc.selectFiles([file],false,'program')
 });
 function voice(){
  if(r.muted)return null;
  if(r.busy)return sound.articulation();
  if(trial&&trial.node===sound.monitor)return trial.shapes.at(sound.monitorPosition());
  return null
 }
 function stopTrial(){
  readClip=null;
  if(trial&&trial.node===sound.monitor)sound.cancelPreview();
  trial=null
 }
 function trialSource(){
  if(r.busy)return '正在跟随节目人声';
  if(sound.monitor&&sound.monitor===trial?.node)return '本机试读中';
  if(attached)return '播放节目后随人声开合';
  if(feed.live||feed.virtualActive||sound.mix.delivery)return '停止输出后可试读';
  if(r.canSkip)return '处理待播插话后可试读';
  if(sound.mix.monitorMuted||r.muted)return '试听前请恢复本机和节目声音';
  if(sound.buffers.has(r.clip?.key))return '当前节目录音';
  if(director.bankName&&director.example)return '本机原声短句';
  return '导入节目录音后可试读'
 }
 function canTest(){
  return !attached&&!locked()&&!film()&&drive()&&!raw&&engine?.ready&&!r.busy&&!r.canSkip&&
   !sound.mix.monitorMuted&&!r.muted&&!feed.live&&!feed.virtualActive&&!sound.mix.delivery&&
   (sound.buffers.has(r.clip?.key)||director.bankName&&director.example&&['paused','idle'].includes(r.phase))
 }
 async function test(){
  if(trial&&trial.node===sound.monitor){stopTrial();show();return}
  if(!canTest()||trying)return;
  problem='';trying=true;show();
  const current=engine,key=r.clip?.key,stillHere=()=>current===engine&&dialog.open&&canTest();
  try{
   await sound.unlock();
   if(!stillHere())return;
   let node;
   if(sound.buffers.has(key)){sound.preview(key);node=sound.monitor}
   else node=await director.previewRecording(director.example,stillHere);
   if(!node||node!==sound.monitor)return;
   if(!stillHere()){sound.cancelPreview();return}
   const length=Math.min(8,node.buffer.duration);
   trial={node,shapes:new VoiceShapes(node.buffer,0,length)};
   node.stop(sound.monitorStart+length)
  }catch(e){problem='试读失败 · '+e.message}
  finally{trying=false;show()}
 }
 function requirement(){
  if(locked())return '请先解除急停、结束接管或退出彩排。';
  if(film())return '当前是原声故事视频。请先切换到录音节目，原片画面会保留。';
  if(!swap()&&!drive())return '请开启照片换脸或语音驱动口型。';
  if(!assets.Video)return finished()?'请选择已经换脸的成片。':'请选择一段单人动作视频。';
  if(swap()&&!assets.Photo)return '请选择一张正脸照片，或关闭照片换脸只做口型。';
  if(assets.Video!==approvedVideo&&!$('Rights').checked)return '请先确认素材使用授权。';
  return ''
 }
 function show(){
  const ok=!!engine?.ready,active=attached&&ok,busy=!!engine&&!engine.closed;
  nav.dataset.face=active?'on':attached?'lost':'';
  nav.title=active?'已接入 · '+engine.label:attached?'人脸跟踪中断，当前显示原角色':'云端换脸与本机口型';
  if(!dialog.open)return;
  const fixed=switchingLocked(),recorded=hasRecording();
  for(const key of ['Local','Cloud','Finished'])$(key).disabled=fixed;
  set('Recording',recorded?r.story.title:film()?'原声视频优先显示，请换录音':'可先准备画面，试读前选录音');
  set('ChooseRecording',recorded?'更换录音':'导入录音');
  $('ChooseRecording').hidden=attached||r.busy;
  $('ChooseRecording').disabled=fixed||locked()||r.canSkip||!!feed.live||!!feed.virtualActive||!!sound.mix.delivery||trying;
  if(mode==='Cloud'){cloud.sync();return}
  $('Rights').closest('label').hidden=!!approvedVideo&&approvedVideo===assets.Video;
  const status=problem||requirement()||(raw?'正在本机查看静音原片，节目画面不变。':
    active?'已接入 · '+engine.label:attached?engine.message+'，已恢复原角色':engine?.message||'素材已选好，可以开始预览。');
  set('Status',status);
  $('Status').dataset.tone=problem||attached&&!ok||engine?.closed||engine?.message?.startsWith('视频 ·')&&!ok?'warn':ok?'good':'';
  set('Info',attached?'调整前请先撤下。急停、接管或切换角色时会自动撤下。':'接入时显示 AI 合成标识，失去跟踪时恢复原角色。');
  set('Badge',raw?'原片 · 仅本机':active?'已接入节目':attached?'已回到原角色':'仅本机可见');
  set('Rate',ok&&engine.fps&&!raw?engine.fps+' 帧/秒':'');
  set('Audio',drive()?trialSource():'保留视频原口型');
  const reading=trial&&trial.node===sound.monitor;
  set('Test',reading?'停止试读':trying?'正在准备':sound.buffers.has(r.clip?.key)?'试读 8 秒':'试读短句');
  $('Test').hidden=!drive()||attached||r.busy||!busy;
  $('Test').disabled=trying||!canTest()&&!reading;
  $('Raw').disabled=$('Effect').disabled=!busy||!engine.video.videoWidth;
  $('Raw').setAttribute('aria-pressed',String(raw));$('Effect').setAttribute('aria-pressed',String(!raw));
  $('Empty').hidden=raw||ok;
  if(!ok){
   set('Prompt',problem?'请检查素材或设置':busy?engine.video.videoWidth?'等待单人正脸':'正在准备':'等待预览');
   set('PromptHint',busy?engine.message:problem||'选好素材并确认使用权后即可预览')
  }
  if(engine){engine.video.hidden=!raw;engine.canvas.hidden=raw||!ok}
  $('Sample').hidden=!finished()&&!document.body.hasAttribute('data-face-demo')||!!assets.Video||!!assets.Photo;
  $('Sample').disabled=!!loadingSample||locked()||film()||finished()&&r.busy;
  set('Sample',loadingSample?'读取中…':finished()?'载入最近成片':'载入示例');
  set('RightsLabel',finished()?'我有权使用这段成片和人物形象合成与播出':sampleVideo&&assets.Video===sampleVideo?'我只将示例用于本机试播，并有权使用所选照片':'我有权使用这些人物、照片和视频进行合成与播出');
  for(const k of ['VideoPick','Rights','Swap','Drive'])$(k).disabled=attached||!!loadingSample||k==='Drive'&&finished();
  $('PhotoPick').disabled=attached||!!loadingSample||!swap();$('Light').disabled=attached||!swap();$('Amount').disabled=attached||!drive();
  $('Start').hidden=$('Apply').hidden=attached;$('Remove').hidden=!attached;
  const read=finished()&&canRead();
  set('Start',busy?'停止预览':read?'预览并试读':'开始预览');
  $('Start').disabled=!busy&&!!requirement();
  $('Apply').disabled=!!requirement()||!ok||raw||trying;
  set('Apply',feed.live||feed.virtualActive?'切入当前输出':recorded&&preparing()?'接入并核对开播':'接入节目')
 }
 function reset(){
  stopTrial();raw=false;
  if(attached){attached=false;feed.setPerformer(null)}
  engine?.close();engine=null;problem='';show()
 }
 function clearFile(k){
  if(k==='Video')approvedVideo=null;
  set(k+'Name',$(k+'Name').dataset.hint);
  $(k).value='';delete assets[k];
  if(k==='Photo'&&portraitURL){
   URL.revokeObjectURL(portraitURL);portraitURL=null;
   $('PhotoPick').querySelector('img')?.remove()
  }
  $('Rights').checked=false
 }
 function discard(){
  loadingSample=sampleVideo=null;
  if(mode==='Cloud')cloud.clear();
  reset();clearFile('Photo');clearFile('Video')
 }
 function choose(key,file){
  if(attached||!file)return;
  reset();clearFile(key);
  if(!file.size||!(key==='Photo'?/\.(jpe?g|png|webp)$/i:/\.(mp4|webm|mov|m4v)$/i).test(file.name)){
   problem=key==='Photo'?'请选择 JPG、PNG 或 WebP 照片。':'请选择 MP4、WebM、MOV 或 M4V 视频。';show();return
  }
  assets[key]=file;
  set(key+'Name',file.name);
  if(key==='Photo'){
   const root=$('PhotoPick').querySelector('i'),img=new Image();
   img.alt='';img.src=portraitURL=URL.createObjectURL(file);root.append(img)
  }
  show()
 }
 function change(s){
  if(engine!==s)return;
  if(s.closed){
   const message=s.message;
   if(attached){note('合成已撤下 · '+message);notify(message+' 已恢复原角色。')}
   reset();problem=message
  }else if(attached&&tracked!==s.ready){
   tracked=s.ready;
   note(tracked?'人脸跟踪恢复，继续使用合成画面':s.message+'，临时恢复原角色')
  }else if(readClip&&s.ready){
   const clip=readClip;readClip=null;
   if(dialog.open&&clip===r.clip&&canRead())test()
  }
  show()
 }
 $('Sample').onclick=async()=>{
  const request=loadingSample=finished()?cloud.last():Promise.all([
   readSample('faceVideo','单人动作·仅限本机测试.mp4','video/mp4'),
   readSample('facePhoto','虚拟主持人·青禾.png','image/png')
  ]);
  show();
  try{
   const [video,photo]=await request;
   if(loadingSample!==request||!dialog.open||assets.Video||assets.Photo)return;
   if(photo)sampleVideo=video;
   choose('Video',video);if(photo)choose('Photo',photo)
  }catch(e){if(loadingSample===request)problem=e.message}
  finally{if(loadingSample===request){loadingSample=null;show()}}
 };
 function start(read=false){
  if(engine){reset();return}
  const why=requirement();
  if(why){problem=why;show();return}
  problem='';
  try{
   readClip=read&&canRead()?r.clip:null;
   engine=new FaceEngine({video:assets.Video,photo:swap()?assets.Photo:null,drive:drive(),finished:finished(),
    amount:Number($('Amount').value)/100,light:Number($('Light').value)/100,voice,change});
   $('Stage').replaceChildren(engine.video,engine.canvas);
   dialog.scrollTop=0;
   engine.start()
  }catch(e){reset();problem=e.message;show()}
 }
 function apply(){
  if(attached||!engine?.ready||raw||requirement())return;
  const confirm=preparing()&&hasRecording();
  stopTrial();
  try{
   engine.paint();attached=tracked=true;
   feed.setPerformer(engine)
  }catch(e){reset();problem='未能接入画面 · '+e.message;show();return}
  note('接入主持人画面 · '+engine.label);
  show();dialog.close();
  if(confirm)launch();
  else notify('已接入'+engine.label+'，动作视频静音。')
 }
 for(const k of ['Photo','Video']){
  const pick=$(k+'Pick'),input=$(k);
  $(k+'Name').dataset.hint=$(k+'Name').textContent;
  pick.onclick=()=>input.click();
  input.onchange=()=>{choose(k,input.files[0]);input.value=''};
  pick.ondragover=e=>{e.preventDefault();pick.classList.add('over')};
  pick.ondragleave=()=>pick.classList.remove('over');
  pick.ondrop=e=>{e.preventDefault();e.stopPropagation();pick.classList.remove('over');if(!pick.disabled)choose(k,e.dataTransfer.files[0])}
 }
 for(const key of ['Swap','Drive','Rights'])$(key).onchange=reset;
 for(const key of ['Light','Amount'])$(key).oninput=()=>{
  const value=$(key).value;set(key+'Out',value+'%');
  if(engine&&!attached)engine.settings[key.toLowerCase()]=Number(value)/100
 };
 $('Start').onclick=()=>start(finished()&&canRead());$('Apply').onclick=wrap(apply);$('Test').onclick=test;
 $('Remove').onclick=()=>{reset();note('撤下合成画面，恢复原角色')};
 $('Dismiss').onclick=()=>dialog.close();
 $('Raw').onclick=()=>{stopTrial();raw=true;show()};$('Effect').onclick=()=>{raw=false;show()};
 dialog.onclose=()=>{
  clearInterval(timer);loadingSample=null;
  if(!attached){if(mode==='Cloud')discard();else switchMode('Cloud')}
 };
 function event(e){
  if(!engine&&!dialog.open)return;
  if(['HARD_STOP','HUMAN_TAKEOVER','ACTOR_SWITCH'].includes(e.type)||film()){
   if(attached)note('撤下合成画面，恢复原角色',e.at);
   dialog.close();discard()
  }else if(e.type==='MUTE'||e.type==='STORY_START'||e.type==='REPLY_START'){
   if(mode==='Cloud'&&e.type!=='MUTE')dialog.close();
   stopTrial()
  }
 }
 function open(){
  dialog.showModal();show();dialog.scrollTop=0;timer=setInterval(show,240);
 }
 function intake(files,fromPanel=false){
  const recordings=files.filter(isRecording);
  if(fromPanel&&!recordings.length)return false;
  const videos=files.filter(filmFile),photos=files.filter(f=>/\.(png|jpe?g)$/i.test(f.name));
  const groups=[recordings,videos,photos].filter(group=>group.length);
  if(!fromPanel&&groups.length<2)return false;
  if(groups.length!==files.length||files.some(f=>!f.size))throw Error('录音、视频和照片各选一份，文件不能为空。');
  if(locked()||r.busy||r.canSkip||feed.live||feed.virtualActive||sound.mix.delivery)
   throw Error('请先暂停节目、停止输出并处理待播互动，再准备主持人。');
  if(attached)throw Error('请先在「换脸与口型」撤下当前主持人，再换素材。');
  const [video]=videos,[photo]=photos;
  if(photo&&video&&!/\.mp4$/i.test(video.name))throw Error('云端换脸需要 MP4 动作视频。');
  function proceed(){
   if(!document.body.hasAttribute('data-control')||fromPanel&&!dialog.open)return;
   if(!dialog.open)open();
   if(photo)cloud.prepare(video,photo);
   else useFinished(video,true,true)
  }
  if(!recordings.length)proceed();
  else if(!video&&!photo)disc.selectFiles(recordings,false,'program');
  else disc.selectFiles(recordings,false,'program',{
   label:photo?video?'导入并检查素材':'导入并补视频':'导入并试读',
   rights:photo?'':'我有权使用这段录音、成片和人物形象进行合成与播出',
   hint:photo?'换脸素材 · '+[video?.name,photo.name].filter(Boolean).join('、')+'\n录音只留在本机，检查素材不会上传。':
    '口型成片 · '+video.name+'\n用录音在本机试读最多 8 秒，保留原节目画面。',
   open:proceed
  });
  return true
 }
 function dispose(){clearInterval(timer);discard();dialog.remove();style.remove()}
 return {open,intake,event,dispose,get attached(){return attached},get warning(){return attached&&!engine?.ready?'跟踪中断 · 已恢复原角色':''}}
}
