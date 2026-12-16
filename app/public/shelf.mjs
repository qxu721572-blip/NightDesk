import {clipURL,movieActions,hasAudioTrack} from './movies.mjs';
import {slots,formatSize,resolveMotion} from './rolepack.mjs';
import {stamp,paint} from './portrait.mjs';
import {SAMPLE,sceneOnly,lili} from './packs.mjs';
import {openStill,forgetStill,stillURL} from './stills.mjs';
import {assemble,library,putBatch,filmFile,scanFilm} from './storage.mjs';

const $=id=>document.getElementById(id);
const key='nightdesk-shelf-01';
const seconds=s=>s.clips.reduce((sum,c)=>sum+c.duration,0);
const uid=()=>crypto.randomUUID().replaceAll('-','').slice(0,20);
const ext=f=>f.name.toLowerCase().split('.').pop();
const valueOf=(list,id)=>list.find(x=>x.id===id);
const audioTypes=['wav','mp3','flac','m4a','ogg','aac'];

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
export function materialShelf(env){
 const {el,button,bind,wrap,put,sheet,go,notify,radio:r,sound,actors,sets,stories,phrases,imports,movies,choose,
   selectors,editing,locked,playable,useStory,voice,director,ready,sceneChange,removeActor,restoreActors}=env;
 let tags={},profiles={},bed='',filter='all',lastCast='',lastTable='',lastQueue='',importing=false;
 let tagsRevision=0;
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
     if(bg&&playable(bg)&&imports.get(bg.id)?.files.length===1){bed=bg.id;sound.setBed(bg.clips[0].key,r.scene.style)}
     else if(saved.bed)notify('之前的背景音乐没有载入。请重新选择。')
   }
 }catch{notify('本机素材标签无法读取，请检查保存设置。')}
 const metadata=a=>({tag:tags[a.id]?.tag||a.tag,weight:Number(tags[a.id]?.weight)||1});
 const priority=s=>metadata(s).weight;
 const persona=a=>profiles[a.id]?.note||a.persona;
 const sceneFor=a=>valueOf(sets,a.scene)||sets[0];
 const canPause=()=>editing()&&!r.canSkip&&ready();
 const canJump=()=>ready()&&!locked()&&!r.swap&&(!r.canSkip||r.pending?.atEnd===true);
 async function jump(index){
   if(!canJump()||!playable(r.queue[index])||index===r.index)return;
   const playing=r.busy;
   if(playing)r.pause();
   if(r.cue(index,0)&&playing)await env.resume()
 }
 function queueStory(s,next=false){
   if(locked()||!playable(s)||!stories.includes(s))throw Error('故事尚未准备好。');
   const current=r.story,q=r.queue;
   if(current===s)return;
   if((current===SAMPLE&&!playable(current)&&q.length===1||r.phase==='ended')&&canPause()){useStory(s);return}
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
   if(locked())throw Error('请先退出接管或急停。');
   if(story&&(!playable(story)||!musicById(story.id)))throw Error('请选择一条完整的本机音乐文件。');
   bed=story?.id||'';sound.setBed(story?.clips[0].key,r.scene.style);store();r.tell('BED_CHANGE');
   notify(story?'已设为录音故事的背景音乐。原声视频不叠加音乐。':'录音故事已恢复角色环境音')
 }
 function inspect(item){
   const data=metadata(item),music=!!musicById(item.id);
   async function removeMusic(){
     if(locked()||!editing()||bed===item.id)throw Error('请先暂停节目并停用这首背景音乐。');
     await library('delete',item.id);
     sound.cancelPreview();sound.buffers.delete(item.key);imports.delete(item.id);delete tags[item.id];
     store();r.tell('REMOVE_MUSIC')
   }
   sheet({title:'素材属性',remove:music?removeMusic:null,confirmRemoval:'移除本机音乐副本？原始录音不受影响。',html:'<p id="fileLabel"></p><label>分类标签<input id="tagLabel" maxlength="12" required></label><label>权重（1–99）<input id="itemWeight" type="number" required min="1" max="99"></label><p class="note">「按权重排序」只调整当前篇之后的故事，权重相同的保持原顺序。</p>',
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
   const signature=[actor.id,scene.id,r.swap?.when,locked(),tagsRevision,...actors.map(a=>a.id+a.name)].join('|');
   if(signature!==lastCast){
     lastCast=signature;const root=$('roleCards');unwatch(root);root.classList.toggle('moreRoles',actors.length>3);
     root.replaceChildren(...actors.map(a=>{
       const tile=button('',()=>choose(a,'segment'),locked(),'roleCard');
       tile.dataset.actor=a.id;tile.setAttribute('aria-pressed',String(a===actor));tile.title=a.name+' · '+persona(a);
       tile.append(thumb(a,sceneFor(a),null,el),el('strong',a.name),el('small',a.movie?'视频 · '+movieActions(a.id).length+' 段':a.photo?'静态图片':'插画 · 口型'));
       const card=el('div',null,'roleTile');card.append(tile);
       if(a!==lili){
         const del=button('×',()=>removeActor(a),locked(),'removeRole');
         del.title='移除「'+a.name+'」';del.setAttribute('aria-label',del.title);
         card.append(del)
       }
       return card
     }));
     if(!actors.length){
       const empty=el('div',null,'emptyRoles');
       empty.append(el('strong','暂时只显示布景'),el('span','原声故事照常播放。可添加形象，或恢复内置形象。'),
         button('导入形象',()=>pick(false),false,'direct'),button('恢复内置形象',()=>restoreActors(),false,'thin'));
       root.append(empty)
     }
     const active=root.querySelector('[aria-pressed=true]')?.parentElement;
     if(active&&(active.offsetTop<root.scrollTop||active.offsetTop+active.offsetHeight>root.scrollTop+root.clientHeight))root.scrollTop=active.offsetTop
   }
   put('castCount',actors.length+' 个');
   $('previewActor').hidden=$('editProfile').hidden=$('profileText').parentElement.hidden=actor===sceneOnly;
   $('host').closest('label').hidden=!actors.length;
   put('characterTitle',actor.name+(r.swap?' · 等待切换':actor.movie?' · '+clips.length+'/4 个动作':actor.photo?' · 静态画面':' · '+scene.name));
   put('profileText',persona(actor));$('profileText').title=persona(actor);
   $('previewActor').textContent=actor.photo?'查看原图':'预览动作';
   const voice=director.status?.voice,mode=$('listenMode').value;
   const manual=!voice?'读取中':voice.online?voice.provider+' · '+(voice.systemVoice||voice.voice||'已设置'):voice.mode==='windows'?'Windows 慧慧':voice.mode==='off'?'已停用':'本机试音';
   const automatic=mode==='review'?'仅看留言':mode==='local'?'Windows 慧慧':voice?.online?voice.provider:'待配置';
   put('actorVoice','自动回应　'+automatic);$('actorVoice').title='手动选评配音 · '+manual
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
     if(a.movie)for(const slot of movieActions(a.id))rows.push({id:a.id+'-'+slot,actor:a,name:a.name+' · '+slots[slot],desc:'角色视频',slot,tag:slots[slot],kind:'video'});
     else if(a.photo)rows.push({id:a.id,actor:a,name:a.name,desc:'静态画面',kind:'image',tag:'图片'})
   }
   for(const p of phrases)rows.push({id:p.id,key:p.key,phrase:p,name:p.line,kind:'sound',tag:'预录短句',desc:(valueOf(actors,p.actor)?.name||'未匹配')+' · '+sound.length(p.key).toFixed(1)+' 秒'});
   for(const scene of sets)rows.push({id:scene.id,scene,name:scene.name,desc:'插画背景',tag:'布景',kind:'image'});
   return rows.sort((a,b)=>Number(b.story===r.story)-Number(a.story===r.story))
 }
 function row(item){
   const {name,actor,story,scene,phrase,slot,key}=item;
   const {tag,weight}=metadata(item),n=el('div',null,'assetRow');
   n.dataset.asset=item.id;
   const attrs=button('',()=>inspect(item),false,'assetLabel');
   attrs.title=name+' · 编辑标签'+(item.kind==='story'?'与权重':'');
   const text=el('span');text.append(el('strong',name),el('small',item.desc+(item.kind==='story'&&weight!==1?' · 权重 '+weight:'')));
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
     const selected=scene===r.scene,unavailable=r.actor.movie||r.actor.photo;
     state(unavailable?'插画用':selected?'在用':'可用',selected&&!unavailable);
     enabled('使用布景',()=>sceneChange(scene),locked()||selected||unavailable,'direct')
   }else{
     const ok=!!sound.length(key),active=r.story===story,inList=r.queue.includes(story),music=bed===item.id;
     if(film)enabled('预览',()=>inspectStory(story));
     else if(ok)enabled('试听',()=>voice(()=>{sound.preview(key);$('stopListen').hidden=false;sound.monitor.addEventListener('ended',()=>{if(!sound.monitor)$('stopListen').hidden=true})}),!editing());
     if(phrase){
       state(phrase.actor===r.actor.id?'可用':'其他角色');
       enabled('插播',()=>director.queueRecorded(phrase),locked()||r.canSkip||r.phase==='ended'||phrase.actor!==r.actor.id,'direct')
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
   target.replaceChildren(...shown.map(row));
   if(!shown.length)target.append(el('p',search?'未找到匹配的素材。':'这个分类还没有素材。','noAssets'));
   put('shelfInfo',bed&&r.story.source==='film'?'原声视频 · 不叠加背景音乐':bed?'背景音乐 · '+musicById(bed)?.title:shown.length+' 项 · 点名称编辑标签和权重');
 }
 function rail(){
   const q=r.queue,upcoming=q.slice(r.index+1);
   put('queueCount',q.length+' 篇');
   put('nextStory',upcoming.length?'后续 '+upcoming.length+' 篇':q.length===1?'播放顺序':'已到最后一篇');
   put('pendingSlot',r.reply?'插播中':r.pending?(r.pending.welcome?'待播欢迎语':r.pending.script==='bridge'?'待播转场':r.pending.script==='end'?'待播结束语':'待播回应'):r.waiting?'准备回应中':$('welcomeEnabled').checked?'欢迎 · '+$('welcomeEvery').value+' 分钟':'');
   $('queueNext').disabled=!canJump()||!playable(upcoming[0]);
   $('queueNext').title=!upcoming.length?'已经是最后一篇':!canJump()?'请先处理待播互动或角色切换':r.busy?'立即播放下一篇':'定位下一篇，保持暂停';
   $('sortByWeight').disabled=locked()||upcoming.length<2;
   const signature=JSON.stringify([r.index,r.phase,canJump(),tagsRevision,q.map(x=>[x.title,x.id,seconds(x)])]);
   if(lastQueue===signature)return;
   lastQueue=signature;
   const target=$('queueRail');
   target.replaceChildren(...q.map((s,i)=>{
     const n=el('div',null,'queueItem'),head=el('span');
     const current=i===r.index;n.classList.toggle('current',current);
     head.append(el('b',s.title),el('small',(current?'当前 · ':i<r.index?'前篇 · ':i===r.index+1?'下一篇 · ':'')+stamp(seconds(s))));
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
     if(!locked())changeBed(first)
   }else if(type!=='store'){
     if(type!=='append'&&canPause())useStory(first);
     for(const {entry} of done)if(!locked()&&r.story!==entry.story)queueStory(entry.story)
   }
   r.tell('IMPORT_STORY');
   const result=options.video&&done.length===1?'保留原声 · '+(first.clips.length===1?'片尾回应':first.clips.length+' 段，可在停顿处回应'):done.length+' 篇已入库';
   notify(single?'背景音乐已保存在本机。':result+(r.story===first?' · 当前选用《'+first.title+'》':''))
 }
 async function savePictures(files,label){
   const entries=[],list=[];
   try{
     for(const file of files){
       const entry={kind:'still-photo',id:'pic-'+uid(),file,name:(files.length===1&&label||file.name.replace(/\.[^.]+$/,'')).slice(0,12)};
       list.push(await openStill(entry));entries.push(entry)
     }
     await putBatch(entries)
   }catch(e){for(const row of entries)forgetStill(row.id);throw e}
   actors.push(...list);selectors();if(!locked())choose(list[0],'segment');
   r.tell('IMPORT_PACK');notify('已添加 '+list.length+' 张图片 · 静态画面不做口型合成。')
 }
 function inspectStory(story){
   sheet({title:story.title,html:'<div id="watchAsset"></div><p class="note">静音预览 · 要听原声，请选用故事后在主控试播。</p>',
     apply:'关闭预览',open(){
       const player=el('video');
       player.muted=true;player.playsInline=true;player.src=sound.films.items.get(story.clips[0].key).url;
       const play=button('播放',()=>player.paused?player.play():player.pause());
       const bar=el('input');bar.type='range';bar.step='0.1';bar.value='0';bar.setAttribute('aria-label','视频位置');
       player.onloadedmetadata=()=>bar.max=player.duration;
       player.ontimeupdate=()=>bar.value=player.currentTime;
       player.onplay=()=>play.textContent='暂停';
       player.onpause=()=>play.textContent='播放';
       bar.oninput=()=>player.currentTime=Number(bar.value);
       $('watchAsset').append(player);$('watchAsset').after(bar,play)
     },submit(){}
   })
 }
 function importVideo(files,append){
   const many=files.length>1,first=files[0];
   sheet({title:'这段视频怎么用？',apply:'确认导入',html:
     '<div class="filmFile"><video id="filmPeek" muted playsinline preload="auto"></video><div><strong id="selectedFile"></strong><small id="filmInfo"></small></div></div>'+
     '<div class="filmModes">'+
       '<label><input type="radio" id="asStory" name="filmUse" checked><b>原声故事</b><small>保留画面和声音，回应时切到角色</small></label>'+
       '<label><input type="radio" id="asMotion" name="filmUse"><b>角色动作</b><small>静音循环，配合已有录音或回复</small></label>'+
     '</div>'+
     '<div id="filmSettings"><label class="check"><input type="checkbox" id="filmAuto" checked>在安静处自动找停顿</label>'+
     '<p class="note" id="filmHint"></p>'+
     '<details id="filmManual"><summary>自己指定停顿</summary><label>停顿点（秒或分:秒）<input id="filmMarks" placeholder="例如 12.5, 24, 1:05"></label></details>'+
     '<label class="check"><input type="checkbox" id="assetRights" required>我有权使用这些画面和声音</label></div>'+
     '<p class="note" hidden id="motionHint">下一步分配待机、讲故事、回应、欢迎动作。缺少的动作会标出替用片段。</p>',
     open(){
       const peek=$('filmPeek'),url=URL.createObjectURL(first),rights=$('assetRights'),auto=$('filmAuto'),marks=$('filmMarks');
       put('selectedFile',first.name+(many?' 等 '+files.length+' 条':''));
       const size=formatSize(files.reduce((n,f)=>n+f.size,0));
       put('filmInfo',size+' · 仅存本机');
       const update=()=>{
         const role=$('asMotion').checked,manual=!!marks.value.trim(),large=!many&&!scanFilm(first,peek.duration||0);
         rights.required=!role;$('filmSettings').hidden=role;$('motionHint').hidden=!role;
         $('filmManual').hidden=many;
         auto.disabled=manual||large;
         if(large)auto.checked=false;
         put('filmHint',manual?'按填写的时间插话，讲完接着播。':large?'原片超过 96 MB 或 20 分钟。可手动指定停顿，留空就在片尾回应。':
           !auto.checked?'播完整篇再回应。':many?'按文件名排序，每条一篇。超过 96 MB 或 20 分钟的单片只在片尾回应。':'只在停顿时插话，找不到停顿就等到片尾。')
       };
       peek.onloadedmetadata=()=>{if(!many)put('filmInfo',stamp(peek.duration)+' · '+size+' · 仅存本机');update()};
       if(!many)peek.onloadeddata=()=>{
         if(hasAudioTrack(peek))return;
         $('asStory').disabled=true;$('asMotion').checked=true;
         put('filmInfo',stamp(peek.duration)+' · '+size+' · 无音轨');
         put('motionHint','这段视频没有音轨，已选「角色动作」。如需原声故事，请换带声音的视频。');
         update()
       };
       peek.src=url;
       $('deskDialog').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
       $('asStory').onchange=$('asMotion').onchange=()=>{put('sheetError','');update()};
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
         await saveMedia(files,append?'append':'separate','',{video:true,cuts:$('filmMarks').value,autoPauses:$('filmAuto').checked});
         showImported()
       }finally{importing=false}
     }
   })
 }
 function showImported(){
   $('assetSearch').value='';selectTab('all');$('assetRows').scrollTop=0;go('home')
 }
 function selectFiles(files,append=false){
   if(!files.length||importing)return;
   if(!ready())throw Error('主控正在准备，请稍后导入。');
   if(files.every(filmFile))return importVideo(files,append);
   if(files.every(f=>ext(f)==='ndrole')){
     if($('roleFiles').disabled)throw Error('视频库未就绪，请等当前导入完成。');
     return movies.select(files)
   }
   if(files.length===1&&ext(files[0])==='json'){
     setInput('pack',files);go('casts');$('importPack').scrollIntoView({block:'center'});return
   }
   const pictures=files.every(f=>['jpg','jpeg','png'].includes(ext(f)));
   if(!pictures&&!files.every(f=>audioTypes.includes(ext(f))))throw Error('每次拖入同类文件。视频、录音、图片或配置包请分开选择。');
   const size=files.reduce((n,f)=>n+f.size,0),many=files.length>1;
   const types=pictures?[]:many?[['separate','每条一篇 · 选用或排队'],['append','每条一篇 · 排在后面'],['join','合为一篇 · 每条一段'],['store','合为一篇 · 只存入库']]:
     [['use','原声故事 · 选用或排队'],['append','原声故事 · 排在后面'],['music','背景音乐 · 循环播放'],['phrase','预录短句 · 用于互动'],['store','原声故事 · 只存入库']];
   sheet({title:pictures?'导入图片':'导入录音',html:
     '<p id="selectedFile"></p><label>用途<select id="assetUse"></select></label>'+
     '<label>名称<input id="assetTitle" maxlength="'+(pictures?12:40)+'" placeholder="留空使用文件名"></label>'+
     '<p class="note" id="assetHint"></p><label class="check"><input type="checkbox" required id="assetRights">我有权使用这些素材及其中的声音</label>',
     open(){
       const file=files[0];
       put('selectedFile',file.name+(many?' 等 '+files.length+' 个文件':'')+' · '+formatSize(size));
       const select=$('assetUse'),title=$('assetTitle');
       select.parentElement.hidden=pictures;
       select.replaceChildren(...types.map(([v,t])=>new Option(t,v)));
       if(append&&!pictures)select.value='append';
       title.value=many?'':file.name.replace(/\.[^.]+$/,'').slice(0,title.maxLength);
       select.onchange=()=>{
         const val=select.value;
         title.parentElement.hidden=many&&(pictures||val==='separate'||val==='append')||val==='phrase';
         put('assetHint',pictures?'保存为静态角色，按原比例显示。':val==='phrase'?'用当前角色的原声，最长 10 秒。请在下方填写实际说出的内容。':val==='music'?'将代替默认环境音，跟随故事播放和暂停。':many?'按文件名顺序导入，单条最长 20 分钟。':'自动分析自然停顿。单条最多 20 分钟、96 MB。')
       };
       const caption=el('label','短句原文'),line=el('input');line.id='phraseLine';line.maxLength=52;
       caption.append(line);title.parentElement.after(caption);
       select.addEventListener('change',()=>{caption.hidden=select.value!=='phrase';line.required=!caption.hidden});
       select.dispatchEvent(new Event('change'))
     },
     apply:'确认导入',async submit(){
       if(importing||!$('assetRights').checked)return;
       const type=$('assetUse').value,label=$('assetTitle').value.trim();
       importing=true;
       try{
         if(pictures)await savePictures(files,label);
         else if(type==='phrase')await env.studio.savePhrase($('phraseLine').value,files[0]);
         else await saveMedia(files,type,label);
         showImported()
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
 bind('queueNext',()=>jump(r.index+1));
 bind('sortByWeight',sort);
 bind('editProfile',editProfile);
 bind('previewActor',()=>inspectVisual(r.swap?.actor||r.actor));
 bind('changeVoice',()=>$('goServices').click());
 bind('stopListen',()=>{sound.cancelPreview();$('stopListen').hidden=true});
 return {
   queueStory,hello:()=>profiles[r.actor.id]?.hello,changeBed,
   update(){
     if(bed&&!musicById(bed)){bed='';sound.setBed(null,r.scene.style);store()}
     if(!sound.monitor)$('stopListen').hidden=true;
     showRoles();list();rail()
   },
   dispose(){see.disconnect();for(const a of actors)if(a.photo)forgetStill(a.id);covers.clear()}
 }
}
