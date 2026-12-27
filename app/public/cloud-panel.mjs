import {sealFields,validKey} from './keys.mjs';
import {CHUNK,formatSize} from './rolepack.mjs';
import {icon} from './control-view.mjs';
import {checkFaces} from './cloud-check.mjs';

const $=key=>document.getElementById('fc'+key);
export function cloudMarkup(input){
 return `<section id="fcPanel">
  <div class="fsBody">
   <div class="fsMonitor">
    <div class="fsScreen">
     <video id="fcVideo" muted loop playsinline controlslist="nodownload noremoteplayback" disablepictureinpicture disableremoteplayback hidden aria-label="静音视频预览"></video>
     <div id="fcEmpty">${icon('camera')}<strong id="fcEmptyTitle">拖入视频和照片</strong><small id="fcEmptyHint">也可以把节目录音一起拖进来</small></div>
     <span id="fcBadge">本机预览</span>
    </div>
    <div class="fsSound">${icon('wave')}<span id="fcMedia">预览静音，保留节目声音</span>
     <button id="fcCompare" hidden>对比原片</button></div>
   </div>
   <div class="fsTools">
    <h3><span id="fcHeading">准备素材</span><button id="fcFind" class="ndLink">凭任务号取片</button></h3>
    <div id="fcInput" class="fcStack">
     ${input('CloudVideo','动作视频','单人 MP4 · 最高 1080P','video/mp4,.mp4','camera')}
     ${input('CloudPhoto','替换用照片','清晰正脸 · JPG / PNG','image/jpeg,image/png','face')}
     <div class="fcRange"><span>处理范围</span><div class="fsTabs" role="group" aria-label="处理范围">
      <button id="fcShort" aria-pressed="true">前 10 秒</button><button id="fcAll" aria-pressed="false">整段</button>
     </div></div>
     <small>整段最长 10 分钟，云端处理约 0.80 元 / 分钟。</small>
    </div>
    <div id="fcReview" class="fcStack" hidden>
     <div class="fcCost"><img alt="所选照片" id="fcPortrait"><span>预计处理费<strong id="fcPrice"></strong></span>
      <div><small id="fcLength"></small><button type="button" class="ndLink" id="fcResize" hidden></button></div>
     </div>
     <p class="fcCheck"><strong id="fcFaces"></strong><small id="fcLight"></small></p>
     <small>仅上传静音片段和照片。云端保留素材 30 天，成片链接有效 24 小时。费用以账单为准。</small>
    </div>
    <div id="fcRecovery" class="fcStack" hidden>
     <label class="fcEntry">视频人脸融合任务号<input id="fcNumber" autocomplete="off" spellcheck="false" placeholder="amk-tool-face-swap-video-…"></label>
     <p class="fcNotice">只取回原任务，成片生成后 24 小时内可下载。</p>
    </div>
    <label id="fcCredential" class="fcEntry" hidden>AI MediaKit API Key <small>仅本次使用</small>
     <input id="fcKey" type="password" autocomplete="new-password" spellcheck="false" autocapitalize="off" placeholder="在本机输入火山引擎密钥">
    </label>
    <div id="fcConfirm" class="fcStack" hidden>
     <label class="fsRights"><input type="checkbox" id="fcRights">我有权将这些人物和素材用于云端合成与播出</label>
     <label class="fsRights"><input type="checkbox" id="fcConsent">我同意本次上传至火山引擎并按量计费</label>
    </div>
    <div id="fcTask" class="fcStack" hidden>
     <strong id="fcTaskTitle"></strong><p class="fcNumber" id="fcTaskId"></p>
     <p id="fcTaskNote" class="fcNotice"></p>
    </div>
    <div id="fcIssue" class="fcStack" role="alert" hidden>
     <strong id="fcIssueTitle"></strong><p class="fcNotice" id="fcReason"></p>
    </div>
    <small id="fcPath" hidden></small>
   </div>
  </div>
  <div class="fsStatus" id="fcStatus" role="status" hidden><span id="fcMessage"></span></div>
  <footer><small id="fcHint">检查不上传 · Esc 急停</small>
   <button id="fcBack" class="ndPlain" hidden>重选素材</button>
   <button id="fcAction">本机检查</button></footer>
 </section>`
}

export function cloudPanel({auth,blocked,accept,notify,canRead,intake}){
 const clips={},files={};
 let step='input',short=true,job,version=0,view='',timer,error='',notice='',portrait,output,checking,invalidSelection=false,lastBlock,readOffered=false;
 const face=id=>document.getElementById('faceCloud'+id);
 const headings={input:'准备素材',check:'检查素材',ready:'确认换脸',send:'提交任务',recover:'取回成片',watch:'云端换脸中',fetch:'正在取片',done:'检查成片',error:'处理提示'};
 const actions={input:'本机检查',ready:'确认上传并计费',recover:'查询并取回',done:'试口型'};
 const busy=()=>['check','send','watch','fetch'].includes(step);
 const offerRead=()=>step==='done'&&!!job.plan&&canRead();
 const hints={input:'检查不上传 · Esc 急停',check:'正在本机检查 · Esc 急停',ready:'确认后才上传 · Esc 急停',
  send:'关闭不会撤销已提交的任务',watch:'关闭不会撤销已提交的任务',recover:'只查询原任务',fetch:'不会重新提交换脸',done:'成片可在本机复用',error:'请先核对任务记录'};
 function paint(){
  const reason=blocked(),review=step==='ready',find=step==='recover',waiting=step==='watch',saved=step==='done';
  lastBlock=reason;
  const pending=busy();
  const failed=step==='error',resume=failed&&job?.task&&!job.saved;
  $('Issue').hidden=!failed;
  $('Reason').textContent=failed?error:'';
  $('Heading').textContent=headings[step];
  $('Message').textContent=failed?notice:error||reason||notice;
  $('Status').hidden=!$('Message').textContent;
  if(!view){
   $('EmptyTitle').textContent=find?'凭任务号取回':files.Photo?'拖入动作视频':'拖入视频和照片';
   $('EmptyHint').textContent=find?'无需重新上传素材':files.Photo?'已选择替换照片':'也可以把节目录音一起拖进来'
  }
  $('Message').dataset.tone=error||reason?'warn':saved?'good':'';
  $('Input').hidden=!['input','check'].includes(step);
  $('Review').hidden=!review&&step!=='send';
  $('Recovery').hidden=!find;
  $('Credential').hidden=!review&&!find;
  $('Confirm').hidden=!review;
  $('Task').hidden=!job?.task;
  $('Find').hidden=step!=='input';
  $('Find').disabled=!!reason;
  $('Back').hidden=step==='input';
  $('Back').textContent=waiting?'停止等待':pending?'停止本机操作':find?'返回':review?'调整素材':'重选素材';
  $('Hint').textContent=hints[step];
  readOffered=offerRead();
  $('Action').textContent=resume?'继续取片':readOffered?'试读并对口型':actions[step]||'';
  $('Resize').hidden=!review||job.plan.sourceSeconds<=10||job.plan.sourceSeconds>600;
  $('Resize').disabled=!!reason;
  $('Action').hidden=!actions[step]&&!resume;
  $('Action').disabled=!!reason||pending||step==='input'&&(invalidSelection||!files.Video||!files.Photo)||
   review&&(!$('Rights').checked||!$('Consent').checked||!$('Key').value.trim())||
   find&&(!$('Number').value.trim()||!$('Key').value.trim());
  for(const id of ['Short','All'])$(id).disabled=pending;
  for(const id of ['VideoPick','PhotoPick'])face(id).disabled=pending;
  $('Short').setAttribute('aria-pressed',String(short));$('All').setAttribute('aria-pressed',String(!short));
  if(job?.task){
   $('TaskTitle').textContent=saved?'成片已保存在本机':'火山引擎任务号';
   if($('TaskId').textContent!==job.task)$('TaskId').textContent=job.task;
   $('TaskNote').textContent=saved?'先看转头时脸颊和颈部的光影，再试读节目。':'中断后可凭任务号取片，无需重新提交。'
  }
  $('Compare').hidden=!clips.before||!clips.after;
 }
 function preview(name){
  const video=$('Video'),time=video.currentTime,paused=video.paused;
  view=name;video.hidden=!name;$('Empty').hidden=!!name;
  video.onloadedmetadata=video.onerror=null;video.pause();video.muted=true;
  if(!name){video.removeAttribute('src');video.load();$('Badge').textContent='本机预览';return}
  video.controls=name!=='raw';
  $('Badge').textContent=({raw:'本机原片',before:'待上传 · 静音',after:'云端成片'})[name];
  if(name==='before'&&clips.after)$('Badge').textContent='原片 · 静音';
  $('Compare').textContent=name==='before'?'查看成片':'对比原片';
  video.onerror=()=>{error='本机无法播放此片段，请检查 MP4 编码。';paint()};
  video.onloadedmetadata=()=>{
   if(clips.after&&clips.before)video.currentTime=Math.min(time,video.duration);
   if(name==='raw'||!paused)video.play().catch(()=>{notice='点击视频播放。';paint()})
  };
  video.src=clips[name]
 }
 function previewURL(name,blob){
  if(clips[name])URL.revokeObjectURL(clips[name]);
  clips[name]=URL.createObjectURL(blob);preview(name)
 }
 async function api(action,data={},at=version,headers={}){
  const {owner,operator}=auth(),binary=action==='chunk';
  const res=await fetch('/api/face-cloud/'+action,{method:'POST',headers:{
   'content-type':binary?'application/octet-stream':'application/json',
   'x-desk-token':owner,'x-operator-proof':operator,...headers
  },body:binary?data:JSON.stringify(data)});
  const body=await (res.ok&&['preview','portrait','result','last'].includes(action)?res.blob():res.json());
  if(!res.ok)throw Error(body.error||'本机预制失败。');
  if(action!=='release'&&at!==version){
   if(['begin','recover'].includes(action))release(body.id);
   throw Error('操作已停止。')
  }
  return body
 }
 function release(id){
  if(id)return api('release',{id}).catch(e=>{
   if(!/会话已结束|仅供本机/.test(e.message))notify('请检查 E 盘预制临时文件，'+e.message)
  })
 }
 function clear(keep=false){
  const {Video,Photo}=files,scope=short;
  version++;clearTimeout(timer);checking?.abort();checking=null;
  const released=release(job?.id);
  job=output=null;step='input';short=true;notice=error='';invalidSelection=false;
  $('Panel').classList.remove('dragging');
  preview('');
  for(const k of Object.keys(clips)){URL.revokeObjectURL(clips[k]);delete clips[k]}
  if(portrait){URL.revokeObjectURL(portrait);portrait=null}
  $('Portrait').removeAttribute('src');face('PhotoPick').querySelector('img')?.remove();
  for(const k of ['Video','Photo']){delete files[k];face(k+'Name').textContent=face(k+'Name').dataset.hint;face(k).value=''}
  $('Key').value=$('Number').value='';$('Rights').checked=$('Consent').checked=false;
  $('Path').textContent=$('TaskId').textContent='';$('Path').hidden=true;
  $('Media').textContent='预览静音，保留节目声音';
  if(keep){short=scope;if(Video)choose('Video',Video);if(Photo)choose('Photo',Photo)}
  paint();return released
 }
 function select(batch){
  if(step!=='input'||!batch.length)return;
  const next={};
  for(const file of batch){
   const key=/\.mp4$/i.test(file.name)?'Video':/\.(?:jpe?g|png)$/i.test(file.name)?'Photo':'';
   if(!file.size||!key||next[key]){
    invalidSelection=true;
    error=!file.size?'文件为空，请重新选择。':!key?'只支持 MP4 视频和 JPG / PNG 照片。':'一次最多选一个视频和一张照片，请重新选择。';
    paint();return
   }
   next[key]=file
  }
  invalidSelection=false;error=notice='';
  for(const [key,file] of Object.entries(next))choose(key,file);
  paint()
 }
 function choose(key,file){
  files[key]=file;
  face(key+'Name').textContent=file.name;
  if(key==='Video')previewURL('raw',file);
  else{
   if(portrait)URL.revokeObjectURL(portrait);
   const img=new Image();img.alt='';img.src=portrait=URL.createObjectURL(file);
   face('PhotoPick').querySelector('img')?.remove();face('PhotoPick').querySelector('i').append(img);
   $('Portrait').src=portrait
  }
 }
 function progress(phase,text){
  step=phase;notice=text;paint()
 }
 async function check(at){
  const {Video,Photo}=files;
  progress('check','正在准备 E 盘本机工作区…');
  job=await api('begin',{short,video:Video.size,photo:Photo.size},at);
  let sent=0;
  for(const [part,file] of [['video',Video],['photo',Photo]]){
   for(let start=0;start<file.size;start+=CHUNK){
    const chunk=file.slice(start,start+CHUNK);
    await api('chunk',chunk,at,{'x-face-part':part,'x-face-offset':String(start),'x-face-id':job.id});
    sent+=chunk.size;
    progress('check','本机读取素材 '+Math.round(100*sent/(Video.size+Photo.size))+'%')
   }
  }
  progress('check','正在本机去除原声、检查画面与时长…');
  job=await api('prepare',{id:job.id},at);
  const clip=await api('preview',{id:job.id},at);
  const photo=await api('portrait',{id:job.id},at);
  progress('check','正在本机抽检单人脸和两侧脸颊的亮度…');
  previewURL('before',clip);
  checking=new AbortController();
  const check=await checkFaces(clips.before,photo,checking.signal);
  if(at!==version)return;
  $('Faces').textContent=check.summary;$('Light').textContent=check.note;
  $('Faces').dataset.warn=String(check.warn);
  const plan=job.plan;
  $('Price').textContent=plan.estimate==='0.00'?'不足 ¥0.01':'约 ¥'+plan.estimate;
  const trimmed=short&&plan.sourceSeconds>10;
  $('Length').textContent=(trimmed?'前段 ':'整段 ')+plan.seconds.toFixed(2)+' 秒 · '+formatSize(plan.size);
  $('Resize').textContent=trimmed?'改用整段 · '+plan.sourceSeconds.toFixed(1)+' 秒':'改用前 10 秒';
  $('Media').textContent=plan.width+' × '+plan.height+' · 无声';
  URL.revokeObjectURL(portrait);$('Portrait').src=portrait=URL.createObjectURL(photo);
  progress('ready','')
 }
 async function query(at){
  job=await api('query',{id:job.id},at);
  if(job.phase==='running'){
   timer=setTimeout(()=>run(query,at),4500);
   progress('watch','云端处理中，完成后自动取回 E 盘。');return
  }
  $('Path').hidden=false;$('Path').textContent=job.saved;
  progress('fetch','成片已保存，正在加载本机预览…');
  const blob=await api('result',{id:job.id},at);
  output=new File([blob],job.task+'.mp4',{type:'video/mp4'});
  previewURL('after',output);$('Media').textContent='无声 · '+formatSize(blob.size);progress('done','')
 }
 async function connect(at){
  const value=$('Key').value.trim();
  if(!validKey(value)){error='请检查 AI MediaKit 密钥格式，只填写密钥本身。';paint();return}
  const submit=step==='ready',op=submit?'submit':'recover';
  const settings=submit?{id:job.id,estimate:job.plan.estimate,authorized:$('Rights').checked,consent:$('Consent').checked}:
   {task:$('Number').value.trim()};
  $('Key').value='';
  progress(submit?'send':'fetch',submit?'正在上传静音视频和照片，随后提交换脸任务…':'正在查找原任务…');
  const {operator,spki}=auth();
  const payload=await sealFields({media:value},spki,operator,1,'face-'+op,settings);
  if(at!==version||blocked())throw Error('主控状态已变化，已停止提交。');
  job=await api(op,payload,at,submit?{'x-cost-confirmed':'face-swap-video'}:{});
  progress('watch','正在查询云端进度…');
  await query(at)
 }
 async function find(at){
  preview('');progress('recover','正在读取本机任务记录…');
  const info=await api('recent',{},at);
  if(step!=='recover')return;
  if(!$('Number').value)$('Number').value=info.task;
  $('Path').textContent='本机成片目录 · '+info.folder;$('Path').hidden=false;
  progress('recover','')
 }
 async function run(action,at=version){
  if(at!==version)return;
  error='';
  try{await action(at)}
  catch(e){
   if(at!==version)return;
   if(step==='check'){
    clear(true);error='未上传 · '+e.message;paint();return
   }
   if(step==='recover'||step==='fetch'&&!job){
    if(step==='fetch')step='recover';
    notice='';error=e.message;paint();return
   }
   const uncertain=step==='send'&&e instanceof TypeError;
   $('IssueTitle').textContent=job?.saved?'成片已保存，预览未加载':job?.task?'取片已中断':'本次操作未完成';
   notice=job?.saved?'请从「成片口型」载入本机文件。':job?.task?'继续取片只查询原任务。':'请核对提示后再操作。';
   error=uncertain?'未收到提交回执，请先核对火山引擎任务记录，勿重复提交。':e.message;
   step='error';$('Key').value='';paint()
  }
 }
 for(const id of ['Short','All'])$(id).onclick=()=>{short=id==='Short';paint()};
 for(const id of ['Rights','Consent','Key','Number'])$(id).oninput=paint;
 for(const key of ['Video','Photo']){
  const pick=face(key+'Pick'),field=face(key);
  face(key+'Name').dataset.hint=face(key+'Name').textContent;
  pick.onclick=()=>field.click();
  field.onchange=()=>{select(field.files);field.value=''}
 }
 const panel=$('Panel');
 panel.ondragover=e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();panel.classList.toggle('dragging',step==='input')
 };
 panel.ondragleave=e=>{if(!panel.contains(e.relatedTarget))panel.classList.remove('dragging')};
 panel.ondrop=e=>{
  e.preventDefault();e.stopPropagation();panel.classList.remove('dragging');
  if(step!=='input')return;
  const batch=Array.from(e.dataTransfer.files);
  try{if(!intake(batch,true))select(batch)}
  catch(e){error=e.message;paint()}
 }
 $('Compare').onclick=()=>preview(view==='before'?'after':'before');
 $('Resize').onclick=async()=>{
  if(step!=='ready'||$('Resize').disabled)return;
  const released=clear(true),at=version;
  short=!short;progress('check','正在调整范围并重新估价…');
  await released;
  if(at===version)run(check,at)
 };
 $('Find').onclick=()=>run(find);
 $('Back').onclick=()=>clear(['ready','check','recover'].includes(step));
 $('Action').onclick=()=>{
  if($('Action').disabled)return;
  if(step==='done'){accept(output,!!job.plan&&$('Rights').checked,readOffered);return}
  if(step==='error'&&job?.task){
   const task=job.task;
   clear();$('Number').value=task;progress('recover','');$('Key').focus();return
  }
  if(step==='input')run(check);
  else if(['ready','recover'].includes(step))run(connect)
 };
 async function last(){
  const blob=await api('last');
  return [new File([blob],'最近取回的成片.mp4',{type:'video/mp4'})]
 }
 function prepare(video,photo){
  select([video,photo].filter(Boolean));
  if(video&&photo&&!$('Action').disabled)run(check)
 }
 return {clear,last,busy,prepare,sync(){if(blocked()!==lastBlock||readOffered!==offerRead())paint()}}
}
