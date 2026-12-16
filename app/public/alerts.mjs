// Host-only display. The launcher gets one fixed signal, never a message or a sound.
const $=id=>document.getElementById(id);
export function hostAlerts({bind,request,radio,notify,relay,onResume}){
 const title=document.title,issues=new Map();
 let hold=null,latest=0,lines=[],live=false;
 function render(){
   $('humanNotice').hidden=!hold;
   $('attentionStrip').hidden=!issues.size;
   $('attentionList').textContent=[...issues.values()].join('\n');
   document.title=hold?'等你处理 · '+title:issues.size?'请检查 · '+title:title
 }
 function flash(){
   if(relay())request('attention').catch(()=>notify('请留意主控提示，启动器提醒暂不可用。'))
 }
 function warn(kind,description){
   if(issues.get(kind)===description)return;
   issues.set(kind,description);render();flash()
 }
 function clear(kind){if(issues.delete(kind))render()}
 function update(a){
   $('humanTake').hidden=['manual','stopped','error','ended'].includes(radio.phase);
   const resumes=a?.running&&a.mode!=='review'&&!a.off&&!a.suspended;
   const label=resumes?'已处理，恢复自动回应':'已处理';
   if($('resumeReplies').textContent!==label)$('resumeReplies').textContent=label;
   live=!!a?.running
 }
 function pause(id,rows){
   if(!id||id<latest||id===latest&&!hold)return;
   const alreadyShown=id===hold;
   hold=latest=id;
   const current=rows.filter(row=>row.urgent).map(row=>row.text);
   if(alreadyShown&&!current.length)return;
   lines=[...current,...lines].slice(0,16);
   $('humanLines').textContent=lines.map(line=>'「'+line+'」').join('\n')||'请核对选中的互动窗口';
   $('humanLines').scrollTop=0;
   $('humanHeading').textContent=lines.length>1?'这些留言需要你亲自看':'这条留言需要你亲自看';
   render();if(!alreadyShown)flash()
 }
 bind('ackAlerts',()=>{issues.clear();render()});
 bind('humanTake',()=>$('take').click());
 bind('resumeReplies',async()=>{
   if(!hold)return;
   const current=hold;
   $('resumeReplies').disabled=true;
   try{
     await request('resumeReplies',{hold:current});
     if(hold!==current)return;
     hold=null;lines=[];$('humanLines').textContent='';
     render();onResume();
     notify(live?'已处理。只关注接下来出现的新留言。':'已处理。需要时请重新接入弹幕。')
   }finally{$('resumeReplies').disabled=false}
 });
 return {warn,clear,pause,update,get paused(){return !!hold}}
}
