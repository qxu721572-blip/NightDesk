import {driver} from './vendor/driver.js.mjs';
const $=id=>document.getElementById(id);
export function liveGuide({radio,live,notify}){
 let tour=null,last=-1,capture=false,position='';
 function remember(key){
   try{localStorage.setItem(key,'yes')}catch{notify('无法保存引导进度。')}
 }
 function close(){const old=tour;tour=null;capture=false;last=-1;old?.destroy()}
 function home(){
   close();
   if(radio.busy){notify('故事正在播放，暂停后可以重看引导。');return}
   remember('nightdesk-taught-05');
   const settings={allowKeyboardControl:false,animate:false,showProgress:true,progressText:'{{current}} / {{total}}',
     nextBtnText:'下一步',prevBtnText:'上一步',doneBtnText:'我会了',popoverClass:'help05',
     onPopoverRender:panel=>{panel.closeButton.textContent='跳过';panel.closeButton.setAttribute('aria-label','跳过引导')},
     onDestroyed:()=>{tour=null},
     steps:[['#easyStories','选一篇故事，也能先用免费示例。'],['.desk > .preview','选择主持人，或只放背景和声音。'],
       ['#easyPlace','选平台，先试播再检查节目。']].map(([element,title])=>({element,popover:{title,side:'bottom',align:'center'}}))};
   tour=driver(settings);tour.drive()
 }
 function chat(force=false){
   if(!force&&(radio.busy||localStorage.getItem('nightdesk-chat-taught-05')))return;
   close();capture=true;remember('nightdesk-chat-taught-05');
   tour=driver({allowKeyboardControl:false,animate:false,stagePadding:5,popoverClass:'help05',
     showButtons:['close'],onCloseClick:close,onDestroyed:()=>{tour=null;capture=false},
     onPopoverRender:p=>{p.closeButton.textContent='跳过';p.closeButton.setAttribute('aria-label','跳过引导')}});
   update()
 }
 function update(){
   if(!capture||!tour)return;
   const s=live.state;
   if(s.hold||s.stats.comments>0&&s.reading){close();if(!s.hold)notify('读到新留言了，处理结果会出现在弹幕列表。');return}
   const step=s.cropping?1:s.reading?2:0;
   const [element,title]=[['#joinRow','点接入，在系统列表选聊天窗口。'],['#cropBox','核对聊天范围，拖动可重选。'],['#readerBox','发一条新留言，等这里读到它。']][step];
   const target=$(element.slice(1));
   if(!target.getClientRects().length){last=-1;return}
   const rect=target.getBoundingClientRect(),bounds=[rect.x,rect.y,rect.width,rect.height].join();
   if(step===last){
     if(bounds!==position){position=bounds;tour.refresh()}
     return
   }
   last=step;position=bounds;
   tour.highlight({element,popover:{title,side:'left',align:'center',showButtons:['close']}})
 }
 return {home,chat,close,update,get capturing(){return capture}}
}
