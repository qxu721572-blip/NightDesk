const $=id=>document.getElementById(id);
const scores=[
 ['waterlight','渡口灯影','轻柔琴音 · 讲述'],
 ['quiet-keys','静夜琴声 · Quiet Keys','轻钢琴 · 夜谈'],
 ['lantern','雾中脚步','低音与回声 · 悬疑'],
 ['sundown','转角汽水','轻拨弦 · 聊天'],
 ['ambient','场景环境音','有环境音的场景才播放'],
 ['off','关闭配乐','只保留人声和节目原声']
];
const prefix='score:';
export const builtInMusic=id=>scores.find(([key])=>id===prefix+key);
export function musicDesk({radio:r,sound,bind,put,notify,imports,locked,studio},{selected,remember,changeBed}){
 const dialog=$('musicRoom'),picker=$('musicChoice'),quick=$('bedTrack');
 const label=id=>builtInMusic(id)?.[1]||imports.get(id)?.story.title||'场景环境音';
 const previewing=()=>!!sound.monitor&&sound.monitorKey===sound.bed;
 const blocked=()=>locked()||studio.audition;
 let loading=null,optionsKey='',lastStatus='';
 function cancel(){
   loading?.abort();loading=null
 }
 function status(){
   const id=selected(),listening=previewing(),film=r.story.source==='film',off=id==='score:off';
   const silent=!sound.lanes.rain.gain.value;
   const state=loading?'载入中':off?'伴奏已关':film&&!listening?'视频原声 · 不叠加':
     r.muted?'节目静音':silent?'伴奏静音':listening?'本机试听':
     sound.rain?(sound.target<1?'伴奏压低中':'循环中'):r.busy?'无环境音':r.phase==='paused'?'已暂停':'随节目播放';
   const reason=blocked()?'接管、急停或彩排结束后可试听':loading?'正在载入音乐':
     !sound.bed?'请选择一首音乐':silent?'请先恢复伴奏音量':r.busy||sound.live?'暂停节目后可试听':r.muted||sound.mix.monitorMuted?'开启本机声音后可试听':'';
   const key=[id,state,reason,blocked(),listening].join('|');
   if(lastStatus===key)return;
   lastStatus=key;
   put('bedState',state);
   $('bedState').dataset.playing=String(!loading&&!silent&&!r.muted&&(listening||(!film&&!!sound.rain)));
   put('musicInfo',loading?'本机载入中…':off?'伴奏已关，节目原声不受影响。':
     '已选「'+label(id)+'」 · '+state+(film?'。切回音频节目后启用伴奏。':''));
   $('musicStop').disabled=blocked()||off&&!loading;
   quick.disabled=picker.disabled=$('bedAdd').disabled=!!blocked();
   $('bedVolume').disabled=false;
   $('bedMute').disabled=off;
   for(const button of [$('bedListen'),$('musicPreview')]){
     button.disabled=!listening&&!!reason;
     button.title=listening?'结束本机试听':reason||'仅本机试听，不进入节目';
     put(button.id,listening?(button=== $('bedListen')?'结束':'结束试听'):(button=== $('bedListen')?'试听':'仅本机试听'))
   }
 }
 function refresh(){
   const custom=Array.from(imports.values()).filter(item=>item.kind==='background-audio').map(({story})=>[story.id,story.title]);
   const signature=JSON.stringify(custom);
   if(signature!==optionsKey){
     optionsKey=signature;
     for(const input of [picker,quick]){
       const options=scores.map(([id,name,info])=>new Option(input===quick?name:name+'　'+info,prefix+id));
       for(const [id,name] of custom)options.push(new Option(input===quick?name:'我的音乐 · '+name,id));
       input.replaceChildren(...options)
     }
   }
   const id=loading?.track||selected()||'score:ambient';
   for(const input of [quick,picker])if(input.value!==id)input.value=id;
   quick.title=label(id);
   put('airMusic','配乐 · '+label(selected()));
   levels();status()
 }
 function clearTrack(){
   cancel();
   if(previewing())sound.cancelPreview();
   sound.buffers.delete('studio-score')
 }
 async function select(id,initial=false){
   const item=builtInMusic(id);
   if(!initial&&blocked())throw Error('接管、急停或彩排结束后可以换配乐。');
   if(!item){const custom=imports.get(id);if(!custom)throw Error('找不到这条音乐，请重新导入。');changeBed(custom.story);refresh();return}
   cancel();
   const [file]=item,job=loading=new AbortController();job.track=id;
   refresh();
   try{
     let buffer;
     if(!['ambient','off'].includes(file)){
       const res=await fetch('/music/'+file+'.mp3',{signal:job.signal});
       if(!res.ok)throw Error('内置音乐文件没有载入，请检查本机软件包。');
       const decoder=new OfflineAudioContext(1,1,24000);
       buffer=await decoder.decodeAudioData(await res.arrayBuffer());
       if(!buffer.duration)throw Error('本机音乐解码失败。')
     }
     if(loading!==job)return;
     if(!initial&&blocked())throw Error('节目状态已变化，暂不切换配乐。');
     clearTrack();
     if(buffer)sound.buffers.set('studio-score',buffer);
     sound.setBed(buffer?'studio-score':null,r.scene.style,file==='off');
     if(r.busy&&r.story.source!=='film'&&!sound.rain)sound.ambience(r.scene.style);
     remember(id);
     if(!initial)r.tell('BED_CHANGE')
   }catch(e){
     if(loading!==job)return;
     loading=null;
     const message='配乐未切换。'+e.message;
     refresh();notify(message);put('musicInfo',message);return
   }
   refresh()
 }
 function levels(){
   for(const [source,key] of [['rain','musicVolume'],['rain','bedVolume'],['duck','musicDuck'],['story','studioStory'],['reply','studioReply']]){
     const v=$('level-'+source).value;
     if($(key).value!==v)$(key).value=v;
     put(key+'Value',v+'%')
   }
   const silent=$('bedVolume').value==='0';
   $('bedMute').setAttribute('aria-pressed',String(silent));
   $('bedMute').title=silent?'恢复伴奏至 '+Math.round(sound.lastBedLevel*100)+'%':'仅静音伴奏，人声继续播放';
   put('bedMuteLabel',silent?'恢复伴奏':'静音伴奏');
   const kept=$('musicDuck').value;
   put('bedSettings',kept==='100'?'不压低':'说话时 '+kept+'%');
   $('bedSettings').title='说话时保留 '+kept+'% 的伴奏音量，点击调整'
 }
 function change(key,value){
   const input=$('level-'+key);
   input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))
 }
 function open(){refresh();dialog.showModal()}
 $('levels').addEventListener('input',levels);
 $('bedVolume').oninput=$('musicVolume').oninput=e=>change('rain',e.target.value);
 bind('bedMute',()=>change('rain',$('bedVolume').value==='0'?Math.round(sound.lastBedLevel*100):0));
 $('musicDuck').oninput=e=>change('duck',e.target.value);
 $('studioStory').oninput=e=>change('story',e.target.value);
 $('studioReply').oninput=e=>change('reply',e.target.value);
 bind('musicSoft',()=>{change('rain','18');change('duck','52')});
 bind('musicStop',()=>select('score:off'));
 quick.onchange=picker.onchange=e=>select(e.target.value).catch(error=>{refresh();notify(error.message);put('musicInfo',error.message)});
 for(const id of ['airMusic','mixMusic','bedSettings'])bind(id,open);
 bind('musicClose',()=>dialog.close());
 for(const id of ['bedListen','musicPreview'])bind(id,async()=>{
   if(previewing()){sound.cancelPreview();status();return}
   if($(id).disabled)return;
   const key=sound.bed;
   await sound.unlock();
   status();
   if(!$(id).disabled&&key===sound.bed&&(id==='bedListen'||dialog.open)){
     sound.preview(key);status()
   }
 });
 dialog.onclose=()=>{if(previewing())sound.cancelPreview();status()};
 return {select,refresh,status,clearTrack,dispose:cancel}
}
