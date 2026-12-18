const $=id=>document.getElementById(id);
const scores=[
 ['waterlight','渡口灯影','轻柔琴音 · 讲述'],
 ['lantern','雾中脚步','低音与回声 · 悬疑'],
 ['sundown','转角汽水','轻拨弦 · 聊天'],
 ['ambient','场景环境音','有环境音的场景才播放'],
 ['off','关闭配乐','只保留人声和节目原声']
];
const prefix='score:';
export const builtInMusic=id=>scores.find(([key])=>id===prefix+key);
export function musicDesk({radio:r,sound,bind,put,notify,imports,locked,studio},{selected,remember,changeBed}){
 const dialog=$('musicRoom'),picker=$('musicChoice');
 const label=id=>builtInMusic(id)?.[1]||imports.get(id)?.story.title||'场景环境音';
 let loading=null;
 function cancel(){
   loading?.abort();loading=null
 }
 function refresh(){
   const id=selected();
   put('airMusic','配乐 · '+label(id));
   put('musicInfo',r.story.source==='film'?'原声视频期间不叠加配乐。':loading?'本机载入中…':
    id==='score:off'?'配乐已关，节目原声不受影响。':
    '已选「'+label(id)+'」 · '+(sound.rain?'播放中':'跟随节目')+' · 设置保存在本机');
   $('musicStop').disabled=locked()||id==='score:off'&&!loading;
   $('musicPreview').disabled=!!loading||!sound.bed||r.busy||r.muted||sound.mix.monitorMuted||locked()||studio.audition;
   put('musicPreview',sound.monitor?.buffer===sound.buffers.get(sound.bed)&&sound.monitor?'结束试听':'仅本机试听')
 }
 function clearTrack(){
   cancel();
   if(sound.monitor&&sound.monitor.buffer===sound.buffers.get('studio-score'))sound.cancelPreview();
   sound.buffers.delete('studio-score')
 }
 async function select(id,initial=false){
   const item=builtInMusic(id);
   if(!initial&&(locked()||studio.audition))throw Error('接管、急停或彩排结束后可以换配乐。');
   if(!item){const custom=imports.get(id);if(!custom)throw Error('找不到这条音乐，请重新导入。');changeBed(custom.story);refresh();return}
   cancel();
   const [file]=item,job=loading=new AbortController();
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
     if(!initial&&(locked()||studio.audition))throw Error('节目状态已变化，暂不切换配乐。');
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
     picker.value=selected();notify(message);put('musicInfo',message);return
   }
   refresh()
 }
 function levels(){
   for(const [source,key] of [['rain','musicVolume'],['duck','musicDuck']]){
     const v=$('level-'+source).value;$(key).value=v;put(key+'Value',v+'%')
   }
 }
 function change(key,value){
   const input=$('level-'+key);
   input.value=value;input.dispatchEvent(new Event('input'));levels()
 }
 function open(){
   const options=scores.map(([id,name,info])=>new Option(name+'　'+info,prefix+id));
   for(const item of imports.values())if(item.kind==='background-audio')options.push(new Option('我的音乐 · '+item.story.title,item.story.id));
   picker.replaceChildren(...options);
   picker.value=selected()||'score:ambient';
   levels();refresh();dialog.showModal()
 }
 $('musicVolume').oninput=e=>change('rain',e.target.value);
 $('musicDuck').oninput=e=>change('duck',e.target.value);
 bind('musicSoft',()=>{change('rain','18');change('duck','52')});
 bind('musicStop',()=>{picker.value='score:off';return select(picker.value)});
 picker.onchange=()=>select(picker.value).catch(e=>{picker.value=selected();put('musicInfo',e.message)});
 bind('airMusic',open);bind('mixMusic',open);
 bind('musicClose',()=>dialog.close());
 bind('musicPreview',async()=>{
   if(sound.monitor){sound.cancelPreview();refresh();return}
   if(r.busy||!sound.bed||sound.mix.monitorMuted||r.muted)return;
   await sound.unlock();
   if(dialog.open&&!r.busy){sound.preview(sound.bed);refresh()}
 });
 dialog.onclose=()=>{if(sound.monitor&&sound.monitor.buffer===sound.buffers.get(sound.bed))sound.cancelPreview()};
 return {select,refresh,clearTrack,dispose:cancel}
}
