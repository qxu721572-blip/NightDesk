import {SAMPLE} from './packs.mjs';
export function demoControl({radio,sound,director,bind,notify,go,built,stories}){
 const button=document.getElementById('makeTrial'),progress=document.getElementById('trialState');
 let active=false,controller,problem='',generated=false;
 function set(){
  if(!stories.includes(SAMPLE)){button.hidden=true;progress.textContent='已移除示例故事，可在素材库恢复。';return}
  if(button.hidden&&!active)progress.textContent='';
  const ready=SAMPLE.clips.every(c=>sound.length(c.key)>0)&&sound.length('demo4')&&sound.length('demo5');
  button.hidden=!!ready;button.disabled=!director.windowsAllowed||active||radio.busy||radio.canSkip||['manual','stopped'].includes(radio.phase);
  if(ready)progress.textContent='本机合成示例已就绪。仅用于演练。';
  else if(!director.windowsAllowed)progress.textContent='慧慧已关，请导入故事原声。';
  else if(progress.textContent==='慧慧已关，请导入故事原声。')progress.textContent=''
 }
 async function prepare(quick=false){
   if(button.disabled||button.hidden||active)return;
   if(!quick&&!confirm('仅使用这台 Windows 已安装的慧慧音色，在内存合成固定演练稿。不会读取你的录音、评论或密钥，也不会请求外部服务。关闭页面后不保留。继续吗？'))return;
   active=true;problem='';controller=new AbortController();set();radio.tell('LOCAL_DEMO_BEGIN');
   const clips=[];
   try{
    for(let i=0;i<9;i++){
      progress.textContent='本机正在准备固定测试音 '+(i+1)+' / 9 …';
      const t=await director.ask('trial',{index:i,confirmed:true},controller.signal);
      const raw=Uint8Array.from(atob(t.audio),c=>c.charCodeAt(0));
      const b=await sound.decode(raw.buffer);
      if(controller.signal.aborted)throw Error();
      if(Math.abs(b.duration-t.seconds)>.022||b.duration>10.01)throw Error('本机试音长度不合要求');
      clips.push(b)
    }
    if(radio.busy||radio.canSkip||controller.signal.aborted)throw Error('主控状态变化，本轮未载入');
    generated=true;
    clips.forEach((b,i)=>sound.buffers.set('demo'+i,b));
    for(const c of SAMPLE.clips)c.duration=sound.length(c.key);
    if(radio.story===SAMPLE&&radio.phase==='error')radio.cue(radio.index,0);
    built();radio.tell('LOCAL_DEMO_READY');if(!quick)notify('示例已就绪，未改变互动音色设置');return true
   }catch(e){problem=controller.signal.aborted?'准备已取消。':(e.message||'慧慧不可用，请导入原声');progress.textContent=problem;notify(problem);return false}
   finally{active=false;set();radio.tell('LOCAL_DEMO_FINISH')}
 }
 bind('makeTrial',()=>prepare());
 function stopWindows(){
   controller?.abort();
   if(!generated)return;
   generated=false;
   if(radio.story===SAMPLE&&radio.busy)radio.pause();
   for(let i=0;i<9;i++)sound.buffers.delete('demo'+i);
   for(const c of SAMPLE.clips)c.duration=0;
   set()
 }
 return {set,prepare,stopWindows,get active(){return active},get problem(){return problem},cancel:()=>controller?.abort()}
}
