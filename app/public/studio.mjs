import {mouthControls} from './mouth.mjs';
import {backup,restore,loadPhrase,loadWelcomePack} from './archive.mjs';
import {demoControl} from './trial.mjs';
import {StageFeed} from './stagefeed.mjs';
import {library,putBatch} from './storage.mjs';
import {lili,sceneOnly} from './packs.mjs';
import {authorizeArt} from './portrait.mjs';
const $=id=>document.getElementById(id);
export function newStudio(opts){
 const {radio:r,sound:a,phrases,notify,bind,wrap,button,go,row,director,reload,voice}=opts;
 const trial=demoControl(opts);mouthControls(opts);
 const feed=new StageFeed({radio:r,sound:a,preview:$('preview'),notify,update:status});
 let busy=false;
 const canEdit=()=>!r.busy&&!r.canSkip&&!['stopped','manual'].includes(r.phase);
 function status(){
  $('outState').textContent=feed.status();
  $('recShort').disabled=$('recDisk').disabled=!!feed.rec||feed.finalizing||r.phase==='stopped';
  $('recStop').disabled=!feed.rec||feed.finalizing;
  $('recSave').hidden=!feed.download;
  if(feed.download){$('recSave').href=feed.download;$('recSave').download='夜读电台-本机演练-'+feed.downloadAt+'.webm'}
  const mic=a.mix;
  $('micOn').disabled=r.phase!=='manual'||!!mic.input||mic.pending;
  $('micOff').disabled=!mic.input&&!mic.pending;
  $('micBadge').textContent=mic.input?'麦克风开':mic.pending?'等麦克风授权':'麦克风关';$('micBadge').classList.toggle('warn',!!(mic.input||mic.pending));
  $('micState').textContent=mic.input?'麦克风已启用 · 仅送节目轨':mic.pending?'等待本机授权':'麦克风已关闭';
  const ok=opts.actors.includes(lili);
  $('portraitState').textContent=ok?'已加载本机确认的静态形象。':'只认定已锁定的银月 III 正面立绘。若当前没有原画，请从原件导入。'
 }
 async function removePhrase(p){
   if(!canEdit()||busy)throw Error('请先暂停并处理待播互动，再删除短句。');
   if(!phrases.includes(p)||!confirm('从本机删除「'+p.line+'」？会同时取消这条录音的欢迎轮播，原始文件保留。'))return;
   busy=true;
   try{
     if(p.bankId)opts.hideBank(p.bankId);
     await library('delete',p.id);a.cancelPreview();
     phrases.splice(phrases.indexOf(p),1);a.buffers.delete(p.key);r.tell('REMOVE_PHRASE');
     notify('已从电台删除「'+p.line+'」，原文件保留。')
   }finally{busy=false;render()}
 }
 function render(){
  status();trial.set();
  for(const id of ['quickPhrases','phrases'])$(id).replaceChildren();
  const current=phrases.filter(p=>director.acceptsPhrase(p));
  if(!current.length)$('phrases').textContent='当前角色暂无预录短句。';
  for(const p of current){
    const disabled=busy||r.canSkip||['stopped','ended','manual','error'].includes(r.phase)||!a.length(p.key);
    const arm=()=>{if(!disabled){director.queueRecorded(p);notify('预录短句已排入下一停顿，没有调用模型')}};
    if($('quickPhrases').children.length<3)$('quickPhrases').append(button('预录 · '+p.line.slice(0,10),arm,disabled,'chip'));
    row('phrases','预录 · '+p.line,a.length(p.key).toFixed(2)+' 秒 · '+r.actor.name,[
     button('下一停顿播放',arm,disabled),button('试听',()=>voice(()=>a.preview(p.key)),r.busy||['manual','stopped'].includes(r.phase)),
     button('删除本机副本',()=>removePhrase(p),!canEdit()||busy)
    ])
  }
  $('phraseAdd').disabled=busy;
  $('restoreGo').disabled=busy||!canEdit();
  $('closeWebProgram').disabled=!feed.window||feed.window.closed
 }
 function event(e){
  if(['HARD_STOP','AUDIO_ERROR','PROGRAM_END'].includes(e.type))feed.stop();
  if(['HARD_STOP','HUMAN_TAKEOVER','STORY_START'].includes(e.type))trial.cancel();
  if(r.phase!=='manual'&&(a.mix.input||a.mix.pending))a.mix.closeMic();
 }
 bind('openWebProgram',()=>{if(r.phase==='stopped')throw Error('请先解除急停');feed.open();render();return a.unlock()});
 bind('closeWebProgram',()=>{feed.close();render()});
 bind('recShort',()=>feed.begin(false));
 bind('recDisk',async()=>{try{await feed.begin(true)}catch(e){if(e.name!=='AbortError')throw e}});
 bind('recStop',()=>feed.stop());
 bind('micOn',()=>a.mix.openMic(()=>r.phase==='manual',status));
 bind('micOff',()=>{a.mix.closeMic();status()});
 async function saveWelcomePack(file){
  const available=()=>canEdit()&&['idle','paused','ended'].includes(r.phase)&&!r.swap&&!director.job;
  if(busy||!available())throw Error('请先暂停并处理待播互动，再导入整组欢迎语。');
  busy=true;render();
  try{
   const clips=await loadWelcomePack(file,a);
   if(!available())throw Error('播出状态已变化，请暂停后重新导入。');
   if(!confirm('导入 '+clips.size+' 句原声，切到纯景电台并按顺序定时轮播？原有短句保留在素材库。请确认你有权使用这些录音和音色。'))return;
   // A mounted replacement may deliberately keep the older id for keyword rules.
   const ids=[...clips.keys()].map(id=>phrases.find(p=>p.bankId===id)?.id||id);
   const fresh=[...clips.values()].filter(({entry})=>!phrases.some(p=>p.id===entry.id||p.bankId===entry.id));
   await putBatch(fresh.map(c=>c.entry));
   for(const {entry,buffer} of fresh){a.buffers.set(entry.key,buffer);phrases.push(entry)}
   r.tell('PHRASE_SAVED');
   if(!available())throw Error('已将短句存入素材库。播出状态发生变化，暂停后重新导入即可启用。');
   if(r.actor!==sceneOnly)r.changeActor(sceneOnly,null,'segment');
   return ids
  }finally{busy=false;render()}
 }
 async function savePhrase(line,file){
  if(busy)throw Error('正在保存，请稍后再试。');
  busy=true;render();
  try{
   const {entry,buffer}=await loadPhrase({id:'r-'+crypto.randomUUID().replaceAll('-','').slice(0,20),actor:r.actor.id,line:line.trim(),file},a);
   await library('put',entry);a.buffers.set(entry.key,buffer);phrases.push(entry);
   r.tell('PHRASE_SAVED');return entry
  }finally{busy=false;render()}
 }
 $('phraseForm').onsubmit=wrap(async e=>{
  e.preventDefault();if(busy||!$('phraseRights').checked)return;
  await savePhrase($('phraseText').value,$('phraseFile').files[0]);
  $('phraseForm').reset();notify('已保存到当前角色；播放不经过模型')
 });
 bind('savePlan',async()=>{await backup(r,false);notify('已导出本机素材引用与调音，不含音视频原件')});
 bind('saveAll',async()=>{
  if(!confirm('将把本机导入的录音、故事视频、音乐、短句、编排、字幕和自建素材（含导入的图片角色）保存为未加密私人备份。不含锁定原画、角色动作视频、凭据、示例音或评论。请只保存在自己电脑上。继续吗？'))return;
  await backup(r,true);notify('已生成私人备份，请妥善保管')
 });
 bind('restoreGo',async()=>{
  if(!canEdit()||busy)return;busy=true;render();
  try{if(await restore($('restoreFile').files[0],opts)){reload();$('restoreFile').value='';notify('已恢复本机节目，等待手动播放')}}
  finally{busy=false;render()}
 });
 bind('useArt',async()=>{
  const file=$('artFile').files[0];await authorizeArt(file);await library('put',{id:'_lili-art',kind:'lili-art',file});
  if(!opts.actors.includes(lili))opts.actors.push(lili);
  for(const n of document.querySelectorAll('[data-lili=true]'))n.replaceChildren();
  $('artFile').value='';reload();notify('已通过原画指纹检查，未上传。')
 });
 addEventListener('beforeunload',e=>{if(feed.rec||feed.finalizing){e.preventDefault();e.returnValue=''}}); 
 return {event,render,trial,phrases,savePhrase,saveWelcomePack,removePhrase,deleteButton:p=>button('删除',()=>removePhrase(p),false,'thin clipDelete'),dispose:()=>{trial.cancel();feed.dispose()},feed}
}
