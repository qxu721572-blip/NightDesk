import {clipURL,movieActions,hasAudioTrack} from './movies.mjs';
import {slots,formatSize,resolveMotion} from './rolepack.mjs';
import {stamp,paint} from './portrait.mjs';
import {SAMPLE,sceneOnly,lili,blankScene} from './packs.mjs';
import {openStill,forgetStill,stillURL,scenery} from './stills.mjs';
import {assemble,library,putBatch,filmFile,scanFilm} from './storage.mjs';

const $=id=>document.getElementById(id);
const key='nightdesk-shelf-01';
const seconds=s=>s.clips.reduce((sum,c)=>sum+c.duration,0);
const uid=()=>crypto.randomUUID().replaceAll('-','').slice(0,20);
const ext=f=>f.name.toLowerCase().split('.').pop();
const valueOf=(list,id)=>list.find(x=>x.id===id);
const audioTypes=['wav','mp3','flac','m4a','ogg','aac'];
export const isRecording=file=>audioTypes.includes(ext(file));

// Decode a single still per clip on demand. Never keep a wall of video players running.
const covers=new Map();
let opening=Promise.resolve();
function poster(canvas){
 const src=canvas.dataset.src;
 let done=covers.get(src);
 if(!done){
   done=opening=opening.then(()=>new Promise(resolve=>{
     const video=document.createElement('video');video.muted=true;video.preload='auto';video.playsInline=true;
     const end=img=>{
       clearTimeout(timer);video.onloadeddata=video.onerror=null;
       video.removeAttribute('src');video.load();resolve(img)
     };
     const timer=setTimeout(()=>end(null),8000);
     video.onerror=()=>end(null);
     video.onloadeddata=()=>{
       const c=document.createElement('canvas');
       c.width=240;c.height=240;const scale=Math.max(c.width/video.videoWidth,c.height/video.videoHeight);
       const w=video.videoWidth*scale,h=video.videoHeight*scale;
       c.getContext('2d').drawImage(video,(240-w)/2,(240-h)/2,w,h);
       end(c)
     };
     video.src=src
   }));
   covers.set(src,done)
 }
 done.then(image=>{
   if(image)canvas.getContext('2d').drawImage(image,0,0);
   else{covers.delete(src);canvas.replaceWith(document.createTextNode('无预览'))}
 })
}
const see=new IntersectionObserver(items=>{
 for(const item of items)if(item.isIntersecting){see.unobserve(item.target);poster(item.target)}
});
function unwatch(root){for(const node of root.querySelectorAll('canvas[data-src]'))see.unobserve(node)}
function videoThumb(src,el){
 const frame=el('span',null,'assetThumb');
 const c=el('canvas');c.width=240;c.height=240;c.dataset.src=src;
 frame.append(c);see.observe(c);return frame
}
function thumb(actor,scene,slot,el){
 if(actor.movie)return videoThumb(clipURL(actor.id,slot||movieActions(actor.id)[0]),el);
 const frame=el('span',null,'assetThumb');
 if(actor.photo){
   const img=new Image();img.src=stillURL(actor.id);img.alt='';frame.append(img)
 }else{
   const art=el('span',null,'portrait');frame.append(art);paint(art,{actor,scene,action:'listen'})
 }
 return frame
}
function wave(audio,el){
 const root=el('span',null,'assetThumb audioBadge');
 const c=el('canvas');c.width=98;c.height=60;root.append(c);
 const ctx=c.getContext('2d'),values=audio?.getChannelData(0);
 ctx.fillStyle='#75d9fb';
 if(values){
   for(let i=0;i<20;i++){
     const from=Math.floor(values.length*i/20),n=Math.floor(values.length/20);let peak=0;
     for(let j=0;j<n;j+=Math.ceil(n/140))peak=Math.max(peak,Math.abs(values[from+j]));
     const height=Math.max(3,Math.min(55,peak*85));ctx.fillRect(i*5,30-height/2,3,height)
   }
 }else{
   ctx.beginPath();ctx.moveTo(40,12);ctx.lineTo(66,30);ctx.lineTo(40,48);ctx.fill()
 }
 return root
}
import {builtInMusic,musicDesk} from './music.mjs';
import {playoutMeters,timePair} from './playout-meters.mjs';
export function materialShelf(env){
 const {el,button,bind,wrap,put,sheet,go,notify,radio:r,sound,actors,sets,stories,phrases,imports,movies,choose,
   selectors,editing,locked,playable,useStory,voice,director,ready,sceneChange,removeActor,restoreActors}=env;
 let tags={},profiles={},bed='',filter='all',lastCast='',lastTable='',lastQueue='',importing=false;
 let tagsRevision=0,preset='score:waterlight';
 const musicById=id=>{const item=imports.get(id);return item?.kind==='background-audio'?item.story:null};
 const store=()=>{
   tagsRevision++;
   try{localStorage.setItem(key,JSON.stringify({tags,profiles,bed}))}
   catch{notify('保存失败，请检查浏览器本机存储空间。')}
 };
 try{
   const saved=JSON.parse(localStorage.getItem(key));
   if(saved){
     if(saved.tags&&typeof saved.tags==='object')tags=saved.tags;
     if(saved.profiles&&typeof saved.profiles==='object')profiles=saved.profiles;
     const bg=musicById(saved.bed);
     if(builtInMusic(saved.bed))preset=saved.bed;
     else if(bg&&playable(bg)&&imports.get(bg.id)?.files.length===1){bed=bg.id;sound.setBed(bg.clips[0].key,r.scene.style)}
     else if(saved.bed){preset='';notify('之前的背景音乐没有载入。请重新选择。')}
   }
 }catch{notify('本机素材标签无法读取，请检查保存设置。')}
 const music=musicDesk(env,{selected:()=>bed,remember:id=>{bed=id;store()},changeBed});
 const meters=playoutMeters(env);
 if(!bed&&preset)void music.select(preset,true);
 const metadata=a=>({tag:tags[a.id]?.tag||a.tag,weight:Number(tags[a.id]?.weight)||1});
 const priority=s=>metadata(s).weight;
 const persona=a=>profiles[a.id]?.note||a.persona;
 const sceneFor=a=>valueOf(sets,a.scene)||sets[0]||blankScene;
 const canPause=()=>editing()&&!r.canSkip&&ready();
 const canJump=()=>ready()&&!locked()&&!r.swap&&(!r.canSkip||r.pending?.atEnd===true);
 function jump(index){
   if(!canJump()||!playable(r.queue[index])||index===r.index)return;
   r.cue(index,0,0,{continuous:true})
 }
 function queueStory(s,next=false){
   if(locked()||!playable(s)||!stories.includes(s))throw Error('故事尚未准备好。');
   const current=r.story,q=r.queue;
   if(current===s)return;
   if((!q.length||current===SAMPLE&&!playable(current)&&q.length===1||r.phase==='ended')&&canPause()){useStory(s);return}
   if(q.includes(s)){
     if(!next)return;
     q.splice(q.indexOf(s),1);r.index=q.indexOf(current)
   }
   q.splice(next?r.index+1:q.length,0,s);
   r.tell('ADD_TO_LIST');notify((next?'已排为下一篇':'已排入节目单')+' · '+s.title)
 }
 function sort(){
   const start=r.index+1,order=r.queue.slice(start).sort((a,b)=>priority(b)-priority(a));
   r.queue.splice(start,order.length,...order);r.tell('MOVE');notify('已按权重从高到低排列后续故事，当前播放位置不变。')
 }
 function changeBed(story){
   if(locked()||env.studio.audition)throw Error('接管、急停或彩排结束后可以换配乐。');
   if(story&&(!playable(story)||!musicById(story.id)))throw Error('请选择一条完整的本机音乐文件。');
   music.clearTrack();bed=story?.id||'score:ambient';sound.setBed(story?.clips[0].key,r.scene.style);
   if(r.busy&&r.story.source!=='film'&&!sound.rain)sound.ambience(r.scene.style);
   store();r.tell('BED_CHANGE');
   notify(story?'已设为录音故事的背景音乐。原声视频不叠加音乐。':'录音故事已恢复角色环境音')
 }
 async function removeMusic(item){
   if(!canPause())throw Error('请先暂停并处理待播互动，再删除背景音乐。');
   await library('delete',item.id);
   if(bed===item.id){bed='score:ambient';sound.setBed(null,r.scene.style)}
   sound.cancelPreview();sound.buffers.delete(item.key);imports.delete(item.id);delete tags[item.id];
   store();r.tell('REMOVE_MUSIC');notify('已从本机素材库删除音乐。')
 }
 function erase(item){
   if(!ready()||importing)throw Error('请等素材保存完成。');
   if(item.phrase)return env.studio.removePhrase(item.phrase);
   if(item.scene)return env.removeScene(item.scene);
   if(item.actor)return removeActor(item.actor);
   if(item.kind==='story')return env.removeStory(item.story);
   if(confirm('删除背景音乐「'+item.name+'」？当前使用时会同步停用，原始文件保留。'))return removeMusic(item)
 }
 function inspect(item){
   const data=metadata(item),music=!!musicById(item.id);
   sheet({title:'素材属性',remove:music?()=>removeMusic(item):null,confirmRemoval:'移除本机音乐副本？原始录音不受影响。',html:'<p id="fileLabel"></p><label>分类标签<input id="tagLabel" maxlength="12" required></label><label>权重（1–99）<input id="itemWeight" type="number" required min="1" max="99"></label><p class="note">「按权重排序」只调整当前篇之后的故事，权重相同的保持原顺序。</p>',
     open(){
       $('fileLabel').textContent=item.name;$('tagLabel').value=data.tag;
       $('itemWeight').value=data.weight;$('itemWeight').parentElement.hidden=!item.story||music
     },
     submit(){
       const tag=$('tagLabel').value.trim();
       if(!tag)throw Error('请填写分类标签。');
       tags[item.id]={...tags[item.id],tag,weight:Number($('itemWeight').value)};
       store();r.tell('ASSET_TAG')
     }
   })
 }
 function editProfile(){
   const actor=r.swap?.actor||r.actor;
   sheet({title:actor.name+' · 人设与回应',html:
     '<label>人设备注<input id="personaNote" maxlength="100" required></label><label>专属问候（选填）<input id="profileHello" maxlength="32" placeholder="例如，晚上好，欢迎来听我的故事。"></label><p class="note">只在本机保存。开启本机自动回应后，遇到问好时，优先用这个角色的短句。备注仅供主持人查看。</p>',
     open(){
       $('personaNote').value=persona(actor);$('profileHello').value=profiles[actor.id]?.hello||''
     },
     submit(){
       const hello=$('profileHello').value.trim(),note=$('personaNote').value.trim();
       if(!note||hello&&!env.checkLine(hello))throw Error('请填写人设，问候语限 2 至 32 个字和中文标点。');
       profiles[actor.id]={note,hello};store();r.tell('PROFILE_EDIT')
     }
   })
 }
 function showRoles(){
   const actor=r.swap?.actor||r.actor,clips=movieActions(actor.id),scene=r.scene;
   const pure=actor===sceneOnly;
   const signature=[actor.id,scene.id,r.cycleScene?.id,r.temporaryScene?.id,r.swap?.when,locked(),tagsRevision,...sets.map(s=>s.id+s.name),...actors.map(a=>a.id+a.name)].join('|');
   if(signature!==lastCast){
     lastCast=signature;const root=$('roleCards');unwatch(root);root.classList.toggle('moreRoles',actors.length>3);
     root.dataset.view=pure?'scenes':'roles';
     root.setAttribute('aria-label',pure?'点击切换主景':'点击切换角色');
     root.replaceChildren(...(pure?[]:actors).map(a=>{
       const tile=button('',()=>choose(a,'segment'),locked(),'roleCard');
       tile.dataset.actor=a.id;tile.setAttribute('aria-pressed',String(a===actor));tile.title=a.name+' · '+persona(a);
       tile.append(thumb(a,sceneFor(a),null,el),el('strong',a.name),el('small',a.movie?'视频 · '+movieActions(a.id).length+' 段':a.photo?'静态图片':'插画 · 口型'));
       const card=el('div',null,'roleTile');card.append(tile);
       {
         const del=button('×',()=>removeActor(a),locked(),'removeRole');
         del.title='移除「'+a.name+'」';del.setAttribute('aria-label',del.title);
         card.append(del)
       }
       return card
     }));
     if(pure){
       for(const s of sets){
         const main=s===r.scene,active=s===(r.temporaryScene||r.cycleScene||r.scene);
         const tile=button('',()=>sceneChange(s),locked(),'landscapeCard');
         tile.dataset.scene=s.id;tile.setAttribute('aria-pressed',String(active));
         tile.title='选为主景 · '+s.name;
         const label=active?(r.temporaryScene?'临时画面':r.cycleScene?'正在轮播':'当前主景'):main?'主景':s.kind==='scene-video'?'视频 · '+stamp(s.duration):s.kind==='scene-photo'?'本机图片':'插画';
         tile.append(thumb(sceneOnly,s,null,el),el('strong',s.name),el('small',label));
         const card=el('div',null,'roleTile'),del=button('×',()=>env.removeScene(s),locked(),'removeRole');
         del.title='删除背景「'+s.name+'」';del.setAttribute('aria-label',del.title);
         card.append(tile,del);root.append(card)
       }
       if(!sets.length)root.append(button('＋ 添加电台背景',()=>$('backdropFiles').click(),false,'blankScenery'))
     }
     if(!actors.length){
       const empty=el('div',null,'emptyRoles');
       empty.append(el('strong','暂时只显示布景'),el('span','原声故事照常播放。可添加形象，或恢复内置形象。'),
         button('导入形象',()=>pick(false),false,'direct'),button('恢复内置形象',()=>restoreActors(),false,'thin'));
       root.append(empty)
     }
     const active=root.querySelector('[aria-pressed=true]')?.parentElement;
     if(active&&(active.offsetTop<root.scrollTop||active.offsetTop+active.offsetHeight>root.scrollTop+root.clientHeight))root.scrollTop=active.offsetTop
   }
   put('castHeading',pure?'电台场景':'数字人形象');
   put('castCount',actors.length+' 个');$('castCount').hidden=pure;
   $('newVideoRole').hidden=pure;
   $('giftSetup').hidden=$('quickGift').hidden=false;
   $('swapnote').hidden=pure;
   $('giftNotice').hidden=false;
   $('pureRadio').setAttribute('aria-pressed',String(actor===sceneOnly));
   $('pureRadio').disabled=locked();
   $('pureRadio').title=pure?'批量添加图片和静音视频，第一项作为主景':'只显示背景，视频故事只播放声音';
   put('pureRadio',pure?'＋ 导入背景':'纯景电台');
   $('previewActor').hidden=$('editProfile').hidden=$('profileText').parentElement.hidden=actor===sceneOnly;
   $('host').closest('label').hidden=!actors.length;
   put('characterTitle',pure?'主景 · '+scene.name:actor.name+(r.swap?' · 等待切换':actor.movie?' · '+clips.length+'/4 个动作':actor.photo?' · 静态画面':' · '+scene.name));
   put('profileText',persona(actor));$('profileText').title=persona(actor);
   $('previewActor').textContent=actor.photo?'查看原图':'预览动作';
   const voice=director.status?.voice,mode=$('listenMode').value;
   const manual=!voice?'读取中':voice.online?voice.provider+' · '+(voice.systemVoice||voice.voice||'已设置'):voice.mode==='windows'?(director.windowsAllowed?'Windows 慧慧':'慧慧已关'):voice.mode==='off'?'已停用':'本机试音';
   const automatic=mode==='review'?'仅看留言':director.bankName?director.bankName+'录音'+(mode==='smart'&&voice?.online?' + '+voice.provider:''):mode==='local'?(director.windowsAllowed?'Windows 慧慧':'仅原声规则'):voice?.online?voice.provider:'待配置';
   put('actorVoice','自动回应　'+automatic);$('actorVoice').title='手动选评配音 · '+(director.bankName?'优先用'+director.bankName+'录音，其他用':'')+manual
 }
 function inspectVisual(a,slot){
   const list=movieActions(a.id);
   sheet({title:a.name+' · 素材预览',html:'<div id="watchAsset"></div><div id="motionTabs" class="row wrap"></div><p class="note" id="watchLabel"></p>',
     apply:'使用这个角色',open(){
       const root=$('watchAsset');
       if(!a.movie){
         const scene=sceneFor(a),art=thumb(a,scene,null,el);
         root.append(art);put('watchLabel',persona(a));
         if(!a.photo&&a.id!=='lili'){
           const show=action=>{
             paint(art.querySelector('.portrait'),{actor:a,scene,action,mouth:action==='smile'?.55:0});
             for(const b of $('motionTabs').children)b.setAttribute('aria-pressed',String(b.dataset.slot===action))
           };
           for(const [action,text] of Object.entries({listen:'倾听',nod:'点头',page:'翻页',smile:'微笑'})){
             const b=button(text,()=>show(action));b.dataset.slot=action;$('motionTabs').append(b)
           }
           show('listen')
         }
         return
       }
       const video=document.createElement('video');
       video.muted=true;video.loop=true;video.playsInline=true;video.controls=true;
       root.append(video);
       function play(k){
         const used=resolveMotion(k,list);
         video.muted=true;video.src=clipURL(a.id,used);
         video.play().catch(e=>{if(e.name!=='AbortError'&&root.isConnected)put('sheetError','无法播放该动作，请检查原片。')});
         for(const child of $('motionTabs').children)child.setAttribute('aria-pressed',String(child.dataset.slot===k));
         put('watchLabel',k===used?slots[k]+' · 角色视频静音循环，口型沿用原片。':'缺少「'+slots[k]+'」 · 当前用「'+slots[used]+'」');
         $('watchLabel').classList.toggle('borrowed',k!==used)
       }
       for(const k of Object.keys(slots)){
         const missing=!list.includes(k),b=button(slots[k]+(missing?' · 替用':''),()=>play(k));
         b.dataset.slot=k;b.classList.toggle('borrowed',missing);$('motionTabs').append(b)
       }
       play(slot||list[0])
     },submit(){if(locked())throw Error('请先退出接管或急停。');choose(a,'segment')}
   })
 }
 function collect(){
   const rows=[];
   const musicList=Array.from(imports.values()).filter(x=>x.kind==='background-audio').map(x=>x.story);
   for(const story of [...stories,...musicList]){
     const music=!!musicById(story.id);
     rows.push({id:story.id,name:story.title,story,kind:music?'sound':'story',tag:music?'音乐':story===SAMPLE?'示例':story.source==='film'?'原声视频':'故事',
       desc:stamp(seconds(story))+' · '+story.clips.length+' 段',key:story.clips[0]?.key})
   }
   for(const a of actors){
     if(a.movie){
       const moves=movieActions(a.id);
       rows.push({id:a.id,actor:a,name:a.name,desc:moves.length+' 段 · '+moves.map(k=>slots[k]).join(' / '),slot:moves[0],tag:'角色包',kind:'video'})
     }
     else if(a.photo)rows.push({id:a.id,actor:a,name:a.name,desc:'静态画面',kind:'image',tag:'图片'})
   }
   for(const p of phrases)rows.push({id:p.id,key:p.key,phrase:p,name:p.line,kind:'sound',tag:'预录短句',desc:(p.actor===sceneOnly.id?'纯景电台':valueOf(actors,p.actor)?.name||'已移除角色')+' · '+sound.length(p.key).toFixed(1)+' 秒'});
   for(const scene of sets)rows.push({id:scene.id,scene,name:scene.name,desc:scene.kind==='scene-video'?'动态背景 · '+stamp(scene.duration):scene.kind==='scene-photo'?'本机背景图':scene===blankScene?'纯色底':'插画背景',tag:'布景',kind:scene.kind==='scene-video'?'video':'image'});
   return rows.sort((a,b)=>Number(b.story===r.story)-Number(a.story===r.story))
 }
 function row(item){
   const {name,actor,story,scene,phrase,slot,key}=item;
   const {tag,weight}=metadata(item),n=el('div',null,'assetRow');
   n.dataset.asset=item.id;
   const attrs=button('',()=>inspect(item),false,'assetLabel');
   attrs.title=name+' · 编辑标签'+(item.kind==='story'?'与权重':'');
   const text=el('span');text.append(el('strong',name),el('small',item.desc+(item.kind==='story'&&weight!==1?' · 权重 '+weight:'')));
   if(story||phrase||actor?.movie||scene?.kind==='scene-video')meters.add(item,text);
   const film=story?.source==='film'&&sound.films.items.get(key);
   const art=film?videoThumb(film.url,el):actor||scene?thumb(actor||sceneOnly,scene||sceneFor(actor),slot,el):wave(sound.buffers.get(key),el);
   if(scene)art.classList.add('sceneOnly');
   attrs.append(art,text);
   const label=button(tag,()=>inspect(item),false,'tagBtn');label.title='编辑标签 · '+tag;
   const controls=el('div',null,'assetOps'),status=el('span',null,'assetState');
   const enabled=(text,fn,disabled=false,cls='')=>controls.append(button(text,fn,disabled,cls));
   const state=(text,on=false)=>{status.textContent=text;status.classList.toggle('on',on)};
   if(actor){
     const used=actor===r.actor,queued=actor===r.swap?.actor;
     state(queued?'待切换':used?'在用':'可用',used||queued);
     enabled('预览',()=>inspectVisual(actor,slot));
     enabled(used?'管理':'使用',()=>{if(used){$('pickActor').value=actor.id;go('casts')}else choose(actor,'segment')},locked(),'direct')
   }else if(scene){
     const selected=scene===r.scene,ownImage=!!(r.actor.movie||r.actor.photo);
     state(ownImage?'可切换':selected?'在用':'可用',selected&&!ownImage);
     enabled(ownImage?'切纯景':'用作背景',()=>{if(ownImage)choose(sceneOnly,'segment');sceneChange(scene)},locked()||selected&&!ownImage,'direct')
   }else{
     const ok=!!sound.length(key),active=r.story===story,inList=r.queue.includes(story),music=bed===item.id;
     if(film)enabled('预览',()=>inspectStory(story));
     else if(ok)enabled('试听',()=>voice(()=>{sound.preview(key);$('stopListen').hidden=false;sound.monitor.addEventListener('ended',()=>{if(!sound.monitor)$('stopListen').hidden=true})}),!editing());
     if(phrase){
       state(director.acceptsPhrase(phrase)?'可用':'其他角色');
       enabled('插播',()=>director.queueRecorded(phrase),locked()||r.canSkip||r.phase==='ended'||!director.acceptsPhrase(phrase),'direct')
     }else if(story){
       state(!ok?'待准备':music?'背景音':active?'当前':inList?'队列中':'可用',ok&&(active||inList||music));
       if(!ok&&story===SAMPLE)enabled('准备示例',()=>$('quickLocal').click(),!canPause()||$('quickLocal').hidden);
       else if(item.kind==='sound'){
         enabled(music?'停用':'作背景',()=>changeBed(music?null:story),locked()||!ok,'direct')
       }else{
         if(canPause()||inList)enabled(active?'当前篇':'选用',()=>useStory(story),active||!canPause()||!ok,'direct');
         if(!inList){
           const add=button(canPause()?'＋':'＋ 排队',()=>queueStory(story),locked()||!ok,'direct addStory');
           add.title='加入播放队列';add.setAttribute('aria-label','加入播放队列 '+name);controls.append(add)
         }
       }
     }
   }
   const del=button('删除',()=>erase(item),locked(),'deleteAsset');
   del.title='删除'+(actor?.movie?'角色包及全部动作':'素材')+'「'+name+'」';del.setAttribute('aria-label',del.title);
   controls.append(del);
   n.append(attrs,label,status,controls);
   return n
 }
 function list(){
   const search=$('assetSearch').value.trim().toLowerCase();
   const rows=collect(),shown=rows.filter(a=>(filter==='all'||filter===a.kind||filter==='video'&&a.story?.source==='film')&&(a.name+' '+metadata(a).tag).toLowerCase().includes(search));
   const signature=JSON.stringify([filter,search,bed,tagsRevision,r.story.id,r.actor.id,r.swap?.actor.id,r.scene.id,r.phase,r.canSkip,ready(),r.queue.map(s=>s.id),rows.map(a=>[a.id,a.name,a.desc])]);
   if(lastTable===signature)return;
   lastTable=signature;
   const target=$('assetRows');unwatch(target);
   put('assetCount',rows.length+' 条');
   meters.reset();
   target.replaceChildren(...shown.map(row));
   if(!shown.length)target.append(el('p',search?'未找到匹配的素材。':'这个分类还没有素材。','noAssets'));
   put('shelfInfo',bed&&r.story.source==='film'?'原声视频 · 不叠加背景音乐':musicById(bed)?'背景音乐 · '+musicById(bed).title:shown.length+' 项 · 点名称编辑标签和权重');
 }
 function rail(){
   const q=r.queue,upcoming=q.slice(r.index+1);
   put('queueCount',q.length+' 篇');
   put('nextStory',!q.length?'导入故事后可排队':upcoming.length?'后续 '+upcoming.length+' 篇':r.loopQueue?'接着回到第一篇':q.length===1?'播放顺序':'已到最后一篇');
   put('pendingSlot',r.reply?'插播中':r.pending?(r.pending.welcome?'待播欢迎语':r.pending.script==='bridge'?'待播转场':r.pending.script==='end'?'待播结束语':'待播回应'):r.waiting?'准备回应中':$('welcomeEnabled').checked?'欢迎 · '+$('welcomeEvery').value+' 分钟':'');
   $('queueNext').disabled=!canJump()||r.nextIndex===r.index||!playable(q[r.nextIndex]);
   $('queueNext').title=r.nextIndex===0?'回到第一篇':!upcoming.length?'已经是最后一篇':!canJump()?'请先处理待播互动或角色切换':r.busy?'立即播放下一篇':'定位下一篇，保持暂停';
   $('sortByWeight').disabled=locked()||upcoming.length<2;
   const signature=JSON.stringify([r.index,r.phase,canJump(),tagsRevision,q.map(x=>[x.title,x.id,seconds(x)])]);
   if(lastQueue===signature)return;
   lastQueue=signature;
   const target=$('queueRail');
   meters.queue(null);
   target.replaceChildren(...q.map((s,i)=>{
     const n=el('div',null,'queueItem'),head=el('span');
     const current=i===r.index;n.classList.toggle('current',current);
     head.append(el('b',s.title),el('small',(current?'当前 · ':i<r.index?'前篇 · ':i===r.index+1?'下一篇 · ':'')+stamp(seconds(s))));
     if(current&&seconds(s)>0)meters.queue(head);
     const select=button('',()=>jump(i),!playable(s)||!canJump()||current,'jumpStory');
     select.append(el('span',String(i+1).padStart(2,'0'),'index'),head);select.title=(current?'当前篇':r.busy?'立即播放':'定位到')+' · '+s.title;
     n.append(select);
     if(i>r.index){
       const remove=button('×',()=>{const index=r.queue.indexOf(s);if(index>r.index&&!locked()){r.queue.splice(index,1);r.tell('REMOVE_FROM_LIST')}},locked(),'railDel');
       remove.setAttribute('aria-label','移出队列 '+s.title);n.append(remove)
     }
     return n
   }));
   const add=button('＋ 添加故事',()=>pick(true),false,'addQueue');target.append(add);
   const now=target.querySelector('.current');if(now)target.scrollLeft=now.offsetLeft
 }
 function setInput(id,files){
   const data=new DataTransfer();for(const file of files)data.items.add(file);
   $(id).files=data.files;$(id).dispatchEvent(new Event('input',{bubbles:true}))
 }
 async function saveMedia(files,type,label,options={}){
   const single=type==='music',pieces=['separate','append'].includes(type)?files.slice().sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true})).map(f=>[f]):[files];
   if(single&&files.length!==1)throw Error('请选择一条音乐文件作为背景。');
   if(options.video&&files.length>60)throw Error('每次最多导入 60 篇故事。');
   if(!options.video&&(files.length>60||files.reduce((n,f)=>n+f.size,0)>96*1024*1024))throw Error('请分批选择音频，每次最多 60 条、96 MB。');
   const done=[];let bytes=0;
   for(const part of pieces){
     const bundle=await assemble({files:part,title:pieces.length>1?'':label,cuts:'',captions:'',autoPauses:!single,...options},sound);
     for(const [,b] of bundle.buffers)bytes+=b.length*b.numberOfChannels*4;
     if(bytes>230*1024*1024)throw Error('解码后超过 230 MB，请分批导入。');
     if(single)bundle.entry.kind='background-audio';
     done.push(bundle)
   }
   await putBatch(done.map(v=>v.entry));
   for(const {entry,buffers} of done){
     for(const [id,b] of buffers)sound.buffers.set(id,b);
     if(entry.story.source==='film')sound.films.register(entry);
     imports.set(entry.id,entry);if(!single)stories.push(entry.story)
   }
   const first=done[0].entry.story;
   if(single){
     if(!locked()&&!env.studio.audition)changeBed(first)
   }else if(type!=='store'){
     if(type!=='append'&&canPause())useStory(first);
     for(const {entry} of done)if(!locked()&&r.story!==entry.story)queueStory(entry.story)
   }
   r.tell('IMPORT_STORY');
   const result=options.video&&done.length===1?'保留原声 · '+(first.clips.length===1?'片尾回应':first.clips.length+' 段，可在停顿处回应'):done.length+' 篇已入库';
   notify(single?(bed===first.id?'已将「'+first.title+'」设为伴奏。':'已保存，当前状态无法切换伴奏。'):result+(r.story===first?' · 当前选用《'+first.title+'》':''))
   return first
 }
 function backdropCast(after){
   const dialog=$('appearance05'),fromPicker=dialog.open;
   const field=el('label','出镜角色'),select=el('select');
   select.id='backdropActor';
   const selected=fromPicker?$('actor05').value:(r.actor.movie||r.actor.photo?r.actor.id:sceneOnly.id);
   if(fromPicker)dialog.close();
   select.replaceChildren(...[sceneOnly,...actors].map(a=>new Option(a===sceneOnly?'纯景 · 只留背景和声音':a.name,a.id)));
   select.value=selected;field.append(select);after.after(field);
   return field
 }
 async function savePictures(files,label,background){
   if(background&&(r.busy||r.canSkip||r.swap||locked()))throw Error('请先暂停并处理待播互动，再导入背景。');
   const cast=background&&[sceneOnly,...actors].find(a=>a.id===$('backdropActor').value);
   if(background&&!cast)throw Error('请选择出镜角色或纯景。');
   const entries=[],list=[];
   try{
     for(const file of files){
       const entry={kind:background?filmFile(file)?'scene-video':'scene-photo':'still-photo',id:(background?'bg-':'pic-')+uid(),file,name:(files.length===1&&label||file.name.replace(/\.[^.]+$/,'')).slice(0,12)};
       list.push(await openStill(entry));entries.push(entry)
     }
     await putBatch(entries)
   }catch(e){for(const row of entries)forgetStill(row.id);throw e}
   if(background){
     sets.push(...list);selectors();
     if(!locked()){
       if(cast!==r.actor&&cast!==sceneOnly)r.mode='host';
       choose(cast,'segment');sceneChange(list[0]);$('pickScene').value=list[0].id;
       const portrait=$('portraitOnImport'),shape=$('liveShape');
       if(portrait&&!portrait.parentElement.hidden&&portrait.checked&&!shape.disabled){
         shape.value=shape.value.replace('landscape','portrait');shape.dispatchEvent(new Event('change'))
       }
     }
     r.tell('IMPORT_PACK');
     const note=cast===sceneOnly?'纯景电台只保留声音和背景。':r.story.source==='film'?'原声故事视频优先显示原片，切到音频节目可看合成画面。':'已让「'+cast.name+'」出镜，可在「布局与调色」调整位置。';
     notify('已保存 '+list.length+' 个背景。'+(locked()?'解除接管或急停后可选用。':note));return
   }
   actors.push(...list);selectors();if(!locked())choose(list[0],'segment');
   r.tell('IMPORT_PACK');notify('已添加 '+list.length+' 张图片 · 静态画面不做口型合成。')
 }
 function inspectStory(story){
   sheet({title:story.title,html:'<div id="watchAsset"></div><p class="note">静音预览 · 要听原声，请选用故事后在主控试播。</p>',
     apply:'关闭预览',open(){
       const player=el('video');
       player.muted=true;player.playsInline=true;player.src=sound.films.items.get(story.clips[0].key).url;
       const play=button('播放',()=>player.paused?player.play():player.pause());
       const bar=el('input'),time=el('span',null,'movieTime');bar.type='range';bar.step='0.1';bar.value='0';bar.setAttribute('aria-label','视频位置');
       player.onloadedmetadata=player.ontimeupdate=()=>{
         if(!Number.isFinite(player.duration))return;
         bar.max=player.duration;bar.value=player.currentTime;
         time.textContent=timePair(player.currentTime,player.duration);bar.setAttribute('aria-valuetext',time.textContent)
       };
       player.onplay=()=>play.textContent='暂停';
       player.onpause=()=>play.textContent='播放';
       bar.oninput=()=>player.currentTime=Number(bar.value);
       const controls=el('div',null,'movieSeek');controls.append(play,bar,time);
       $('watchAsset').append(player);$('watchAsset').after(controls)
     },submit(){}
   })
 }
 function importVideo(files,append){
   const many=files.length>1,first=files[0];
   sheet({title:'这段视频怎么用？',apply:'确认导入',html:
     '<div class="filmFile"><video id="filmPeek" muted playsinline preload="auto"></video><div><strong id="selectedFile"></strong><small id="filmInfo"></small></div></div>'+
     '<div class="filmModes">'+
       '<label><input type="radio" id="asStory" name="filmUse" checked><b>原声故事</b><small>保留画面和声音，回应时切到角色</small></label>'+
       '<label><input type="radio" id="asBackdrop" name="filmUse"><b>动态背景</b><small>静音循环，保留故事和配乐</small></label>'+
       '<label><input type="radio" id="asMotion" name="filmUse"><b>角色动作</b><small>静音循环，配合已有录音或回复</small></label>'+
     '</div>'+
     '<div id="filmSettings"><label class="check"><input type="checkbox" id="filmAuto" checked>在安静处自动找停顿</label>'+
     '<p class="note" id="filmHint"></p>'+
     '<details id="filmManual"><summary>自己指定停顿</summary><label>停顿点（秒或分:秒）<input id="filmMarks" placeholder="例如 12.5, 24, 1:05"></label></details>'+
     '</div><label class="check"><input type="checkbox" id="assetRights" required>我有权使用这些画面和声音</label>'+
     '<p class="note" hidden id="motionHint">下一步分配待机、讲故事、回应、欢迎动作。缺少的动作会标出替用片段。</p>',
     open(){
       const peek=$('filmPeek'),url=URL.createObjectURL(first),rights=$('assetRights'),auto=$('filmAuto'),marks=$('filmMarks');
       put('selectedFile',first.name+(many?' 等 '+files.length+' 条':''));
       const cast=backdropCast($('filmSettings'));
       const size=formatSize(files.reduce((n,f)=>n+f.size,0));
       put('filmInfo',size+' · 仅存本机');
       const update=()=>{
         const role=$('asMotion').checked,manual=!!marks.value.trim(),large=!many&&!scanFilm(first,peek.duration||0);
         rights.required=!role;rights.parentElement.hidden=role;$('filmSettings').hidden=role||$('asBackdrop').checked;$('motionHint').hidden=!role;
         cast.hidden=!$('asBackdrop').checked;
         $('filmManual').hidden=many;
         auto.disabled=manual||large;
         if(large)auto.checked=false;
         put('filmHint',manual?'按填写的时间插话，讲完接着播。':large?'原片超过 96 MB 或 20 分钟。可手动指定停顿，留空就在片尾回应。':
           !auto.checked?'播完整篇再回应。':many?'按文件名排序，每条一篇。超过 96 MB 或 20 分钟的单片只在片尾回应。':'只在停顿时插话，找不到停顿就等到片尾。')
       };
       peek.onloadedmetadata=()=>{if(!many)put('filmInfo',stamp(peek.duration)+' · '+size+' · 仅存本机');update()};
       if(!many)peek.onloadeddata=()=>{
         if(hasAudioTrack(peek))return;
         $('asStory').disabled=true;if(!$('asBackdrop').checked)$('asMotion').checked=true;
         put('filmInfo',stamp(peek.duration)+' · '+size+' · 无音轨');
         put('motionHint','这段视频没有音轨，已选「角色动作」。如需原声故事，请换带声音的视频。');
         update()
       };
       peek.src=url;
       $('deskDialog').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
       $('asStory').onchange=$('asBackdrop').onchange=$('asMotion').onchange=()=>{put('sheetError','');update()};
       marks.oninput=auto.onchange=update;update()
     },
     async submit(){
       if($('asMotion').checked){
         if($('roleFiles').disabled)throw Error('视频库未就绪，请等当前导入完成。');
         return movies.select(files)
       }
       if(!$('assetRights').checked)throw Error('请先确认素材使用权。');
       importing=true;
       try{
         if($('asBackdrop').checked)await savePictures(files,'',true);
         else await saveMedia(files,append?'append':'separate','',{video:true,cuts:$('filmMarks').value,autoPauses:$('filmAuto').checked});
         showImported()
       }finally{importing=false}
     }
   })
 }
 function showImported(){
   $('assetSearch').value='';selectTab('all');$('assetRows').scrollTop=0;go('home')
 }
 function selectFiles(files,append=false,purpose='',next){
   if(!files.length||importing)return;
   if(!ready())throw Error('主控正在准备，请稍后导入。');
   const onlyBackdrop=purpose==='backdrop',onlyMusic=purpose==='music',program=purpose==='program';
   if(program&&!canPause())throw Error('请先暂停节目并处理待播互动，再更换录音。');
   if((program||onlyMusic)&&(files.length!==1||!isRecording(files[0])))throw Error('请选择一条录音，支持 MP3、WAV、FLAC、M4A、OGG、AAC。');
   if(onlyBackdrop&&!files.every(f=>filmFile(f)||['jpg','jpeg','png'].includes(ext(f))))throw Error('请选择 JPG、PNG 或可在本机播放的视频背景。');
   if(files.length===1&&ext(files[0])==='ndwelcome')return env.live.importWelcome(files[0]);
   if(!onlyBackdrop&&files.every(filmFile))return importVideo(files,append);
   if(files.every(f=>ext(f)==='ndrole')){
     if($('roleFiles').disabled)throw Error('视频库未就绪，请等当前导入完成。');
     return movies.select(files)
   }
   if(files.length===1&&ext(files[0])==='json'){
     setInput('pack',files);go('casts');$('importPack').scrollIntoView({block:'center'});return
   }
   const pictures=onlyBackdrop||files.every(f=>['jpg','jpeg','png'].includes(ext(f)));
   if(!pictures&&!files.every(isRecording))throw Error('每次拖入同类文件。视频、录音、图片或配置包请分开选择。');
   const size=files.reduce((n,f)=>n+f.size,0),many=files.length>1;
   const types=pictures?[['backdrop','画面背景 · 可叠加出镜角色'],['photo','静态角色 · 按原比例显示']]:many?[['separate','每条一篇 · 选用或排队'],['append','每条一篇 · 排在后面'],['join','合为一篇 · 每条一段'],['store','合为一篇 · 只存入库']]:
     [['use','原声故事 · 选用或排队'],['append','原声故事 · 排在后面'],['music','背景音乐 · 循环播放'],['phrase','预录短句 · 用于互动'],['store','原声故事 · 只存入库']];
   sheet({title:program?next?'确认节目素材':'确认节目声音':onlyMusic?'导入伴奏 / BGM':onlyBackdrop?'导入电台背景':pictures?'导入图片':'导入录音',html:
     '<p id="selectedFile"></p><label>用途<select id="assetUse"></select></label>'+
     '<label>名称<input id="assetTitle" maxlength="'+(pictures?12:40)+'" placeholder="留空使用文件名"></label>'+
     '<p class="note" id="assetHint"></p><label class="check" hidden><input type="checkbox" id="portraitOnImport">改用竖屏 9:16（不选则保留横屏）</label><label class="check"><input type="checkbox" required id="assetRights">'+
     (program?'<span id="programRights"></span>':'我有权使用这些素材及其中的声音')+'</label>',
     open(){
       const file=files[0];
       put('selectedFile',file.name+(many?' 等 '+files.length+' 个文件':'')+' · '+formatSize(size));
       const select=$('assetUse'),title=$('assetTitle');
       const cast=pictures?backdropCast(title.parentElement):null;
       select.parentElement.hidden=program||onlyBackdrop||onlyMusic;
       select.replaceChildren(...types.map(([v,t])=>new Option(t,v)));
       if(onlyMusic)select.value='music';
       if(pictures&&!onlyBackdrop&&!many&&r.actor!==sceneOnly)select.value='photo';
       if(append&&!pictures)select.value='append';
       title.value=many?'':file.name.replace(/\.[^.]+$/,'').slice(0,title.maxLength);
       select.onchange=()=>{
         const val=select.value;
         if(cast)cast.hidden=val!=='backdrop';
         $('portraitOnImport').parentElement.hidden=val!=='backdrop'||$('liveShape').disabled||$('liveShape').value.startsWith('portrait');
         title.parentElement.hidden=many&&(pictures||val==='separate'||val==='append')||val==='phrase';
         put('assetHint',pictures?(val==='backdrop'?'背景居中铺满，视频静音循环。角色在上层，位置可调。多项可编排轮播。':'保存为静态角色，按原比例显示。'):val==='phrase'?'用当前角色的原声，最长 10 秒。请在下方填写实际说出的内容。':val==='music'?'保存在本机，选用后跟随节目循环。原声视频不叠加。最长 20 分钟、96 MB。':many?'按文件名顺序导入，单条最长 20 分钟。':'自动分析自然停顿。单条最多 20 分钟、96 MB。')
       };
       const caption=el('label','短句原文'),line=el('input');line.id='phraseLine';line.maxLength=52;
       caption.append(line);title.parentElement.after(caption);
       select.addEventListener('change',()=>{caption.hidden=select.value!=='phrase';line.required=!caption.hidden});
       select.dispatchEvent(new Event('change'));
       if(program){
         title.parentElement.hidden=true;
         put('programRights',next?.rights||'我有权将这段录音用于节目播出');
         put('assetHint',next?.hint||'用这段录音驱动口型。仅导入本机，视频画面保持不变。')
       }
     },
     apply:program?next?.label||'导入并选用':onlyMusic?'导入并选用':'确认导入',async submit(){
       if(importing||!$('assetRights').checked)return;
       if(program&&!canPause())throw Error('节目状态已变化，请先暂停并处理待播互动。');
       const type=program?'use':$('assetUse').value,label=$('assetTitle').value.trim();
       importing=true;
       try{
         if(pictures)await savePictures(files,label,type==='backdrop');
         else if(type==='phrase')await env.studio.savePhrase($('phraseLine').value,files[0]);
         else{
           const story=await saveMedia(files,type,label);
           if(program&&next)$('deskDialog').addEventListener('close',wrap(()=>{
             if(r.story!==story||!canPause())return notify('录音已入库，节目状态已变化，请选用录音后继续。');
             next.open()
           }),{once:true})
         }
         if(!onlyMusic)showImported()
       }finally{importing=false}
     }
   })
 }
 function selectTab(kind){
   filter=kind;
   for(const b of $('assetFilter').children)b.setAttribute('aria-pressed',String(b.dataset.kind===filter));
   list()
 }
 for(const b of $('assetFilter').children)b.onclick=()=>selectTab(b.dataset.kind);
 $('assetSearch').oninput=list;
 function pick(append){
   $('assetFiles').dataset.queue=append?'append':'';
   $('assetFiles').click()
 }
 for(const id of ['assetDrop','selectAssets'])bind(id,()=>pick(false));
 $('assetFiles').onchange=wrap(async e=>{
   const files=Array.from(e.target.files);e.target.value='';await selectFiles(files,e.target.dataset.queue==='append')
 });
 const desk=$('mediaDesk');
 desk.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();desk.classList.add('dragHere')}};
 desk.ondragleave=e=>{if(!desk.contains(e.relatedTarget))desk.classList.remove('dragHere')};
 desk.ondrop=wrap(e=>{e.preventDefault();desk.classList.remove('dragHere');return selectFiles(Array.from(e.dataTransfer.files))});
 $('backdropFiles').onchange=wrap(e=>{
   const files=Array.from(e.target.files);e.target.value='';return selectFiles(files,false,'backdrop')
 });
 $('bedFile').accept=audioTypes.map(x=>'.'+x).join(',');
 bind('bedAdd',()=>$('bedFile').click());
 $('bedFile').onchange=wrap(e=>{
   const files=Array.from(e.target.files);e.target.value='';return selectFiles(files,false,'music')
 });
 bind('pureRadio',()=>{if((r.swap?.actor||r.actor)===sceneOnly)return $('backdropFiles').click();choose(sceneOnly,'segment');notify(r.swap?'下段切换到纯景电台。':'只显示背景，欢迎和互动也不出镜。')});
 bind('queueNext',()=>jump(r.nextIndex));
 bind('sortByWeight',sort);
 bind('editProfile',editProfile);
 bind('previewActor',()=>inspectVisual(r.swap?.actor||r.actor));
 bind('changeVoice',()=>$('goServices').click());
 bind('stopListen',()=>{sound.cancelPreview();$('stopListen').hidden=true});
 return {
   meters(v){music.status();meters.tick(v,bed)},
   queueStory,selectFiles,hello:()=>profiles[r.actor.id]?.hello,changeBed,
   storeScript:(files,title,lines)=>saveMedia(files,'store',title,{captions:lines.join('\n'),autoPauses:false}),
   update(){
     if(bed&&!builtInMusic(bed)&&!musicById(bed)){bed='score:ambient';sound.setBed(null,r.scene.style);store()}
     music.refresh();
     if(!sound.monitor)$('stopListen').hidden=true;
     showRoles();list();rail()
   },
   dispose(){music.dispose();see.disconnect();for(const a of [...actors,...sets])if(a.photo||scenery(a))forgetStill(a.id);covers.clear()}
 }
}
