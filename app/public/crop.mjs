// Only a relative rectangle and the previous window size are stored, never pixels or titles.
const pref=platform=>'nightdesk-chat-crop-v1-'+platform;
export function rememberCrop(platform,{width,height},{x,y,w,h}){
 localStorage.setItem(pref(platform),JSON.stringify({width,height,f:[x/width,y/height,w/width,h/height]}))
}
export function suggestedCrop(platform,{width,height}){
 const saved=JSON.parse(localStorage.getItem(pref(platform)));
 if(saved&&Array.isArray(saved.f)&&saved.f.length===4&&saved.f.every(n=>Number.isFinite(n)&&n>=0&&n<=1)){
   const [left,top,wide,tall]=saved.f;
   if(left+wide<=1.00001&&top+tall<=1.00001&&wide*width>=60&&tall*height>=22){
     const x=Math.round(width*left),y=Math.round(height*top);
     const box={x,y,w:Math.min(width-x,Math.round(width*wide)),h:Math.min(height-y,Math.round(height*tall))};
     const changed=Math.abs(width/saved.width-1)>.08||Math.abs(height/saved.height-1)>.08;
     return {box,auto:!changed,note:changed?'窗口尺寸已变化，请重新确认上次的范围。':'已沿用上次的聊天范围。'}
   }
 }
 return initialRegion(platform,width,height)
}
export function initialRegion(platform,width,height){
 if(width/height<=1.16)return {box:{x:0,y:0,w:width,h:height},note:'已框住独立消息窗。确认范围或拖动重选。'};
 const x=Math.round(width*(platform==='wechat'?.66:platform==='bilibili'?.70:.72));
 return {box:{x,y:Math.round(height*.12),w:width-x,h:Math.round(height*.73)},note:'按平台布局建议右侧聊天区。请核对，拖动可重选。'}
}
