const video=document.querySelector('video'),box=document.querySelector('#avstart'),msg=document.querySelector('#avmsg'),go=document.querySelector('#avgo');
let lease=null;
function closeOutput(){
 if(lease){lease.release();lease=null}
 if(video.srcObject)video.srcObject.getTracks().forEach(t=>t.stop());
 video.srcObject=null;box.hidden=false;go.hidden=true;msg.textContent='主控已断开，请从主控重新打开。'
}
try{
 const parent=window.opener;
 if(parent&&parent.location.origin===location.origin&&typeof parent.takeProgram==='function'){
   lease=parent.takeProgram(window);
   if(lease){
    video.srcObject=lease.stream;video.muted=true;
    msg.textContent='这是有浏览器边框的备用网页。直播采集请回主控打开独立窗口。启用网页声音后，主控不再重复播放。';
    go.hidden=false;go.onclick=async()=>{
      try{if(!lease)return;lease.claim();video.muted=false;await video.play();box.hidden=true}
      catch{video.muted=true;lease?.release();msg.textContent='浏览器暂未允许声音。请再点击一次。'}
    };
    addEventListener('pagehide',closeOutput,{once:true});
    setInterval(()=>{try{if(lease&&(parent.closed||!parent.takeProgram||!lease.isValid()))closeOutput()}catch{closeOutput()}},500)
   }
 }
}catch{closeOutput()}
