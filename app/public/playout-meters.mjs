import {stamp} from './portrait.mjs';

const clock=t=>stamp(t).padStart(5,'0');
export const timePair=(at,duration)=>clock(at)+' / '+clock(duration);
const timed=t=>Number.isFinite(t)&&t>0;
const $=id=>document.getElementById(id);

function setProgress(bar,at,duration){
 if(bar.max!==duration)bar.max=duration;
 const value=Math.min(duration,Math.max(0,at));
 if(bar.value!==value)bar.value=value;
 const time=timePair(value,duration);
 if(bar.getAttribute('aria-valuetext')!==time)bar.setAttribute('aria-valuetext',time);
 return time
}

// Only the console owns these meters. Read the players already used for playout.
export function playoutMeters({radio:r,sound,el,studio}){
 const root=$('preview'),rows=new Map(),byKey=new Map();
 let activeRows=new Set(),queueBar=null;
 function meter(parent,kind){
   const line=el('div',null,'mediaClock'),name=el('span'),bar=el('progress'),time=el('span');
   line.dataset.track=kind;line.append(name,bar,time);line.hidden=true;parent.append(line);
   return (title,at,duration)=>{
     const hide=!timed(duration);
     if(line.hidden!==hide)line.hidden=hide;
     if(hide)return;
     if(name.textContent!==title){name.textContent=title;bar.setAttribute('aria-label',title+'进度')}
     const pair=setProgress(bar,at,duration);
     if(time.textContent!==pair)time.textContent=pair
   }
 }
 const clocks=$('playClocks'),main=meter(clocks,'program'),video=meter(clocks,'backdrop'),
   role=meter(clocks,'role'),insert=meter(clocks,'insert'),listen=meter(clocks,'listen'),
   music=meter($('bedPosition'),'music');
 function showRow(id,at,duration,label){
   const row=rows.get(id);
   if(!row||!timed(duration))return;
   if(row.bar.hidden)row.bar.hidden=false;
   const pair=setProgress(row.bar,at,duration);
   const text=label+' · '+pair;
   if(row.note.textContent!==text)row.note.textContent=text;
   activeRows.add(row)
 }
 function movie(show,player,id,title){
   if(!player||player.error||!timed(player.duration)){show();return}
   show(title,player.currentTime,player.duration);
   showRow(id,player.currentTime,player.duration,player.paused?'暂停':player.loop?'循环':'播放')
 }
 function tick(v,bed){
   const previous=activeRows;activeRows=new Set();
   main(r.story.source==='film'?'原片':'节目',v.elapsed,v.duration);
   showRow(r.story.id,v.elapsed,v.duration,'节目');
   if(queueBar&&timed(v.duration))setProgress(queueBar,v.elapsed,v.duration);
   movie(video,root.querySelector('video.motionBackdrop'),v.scene.id,'背景');
   const actor=studio.feed.performer;
   if(actor)movie(role,actor.video,null,'动作');
   else movie(role,root.querySelector('video.movieVisual'),v.actor.id,'动作');
   if(v.phase==='reply'){
     const at=r.position(),clip=r.reply.clip,label=v.welcome?'欢迎':'插话';
     insert(label,at,clip.duration);
     showRow(byKey.get(clip.key)||r.reply.bankId,at,clip.duration,label)
   }else insert();
   const preview=sound.monitor,previewBed=preview&&sound.monitorKey===sound.bed;
   const track=sound.bed&&sound.buffers.get(sound.bed);
   if(track&&(previewBed||r.story.source!=='film')){
     const at=previewBed?sound.monitorPosition():sound.bedPosition();
     music(previewBed?'试听':'伴奏',at,track.duration);
     showRow(bed,at,track.duration,previewBed?'试听':'伴奏')
   }else music();
   if(preview&&!previewBed){
     const at=sound.monitorPosition();
     listen('试听',at,preview.buffer.duration);
     showRow(byKey.get(sound.monitorKey),at,preview.buffer.duration,'试听')
   }else listen();
   for(const row of previous)if(!activeRows.has(row)){row.bar.hidden=true;row.note.textContent=row.description}
 }
 return {tick,
   reset(){rows.clear();byKey.clear();activeRows.clear()},
   add(item,text){
     const note=text.querySelector('small'),bar=el('progress',null,'assetProgress');
     bar.hidden=true;bar.setAttribute('aria-label',item.name+'进度');text.append(bar);
     rows.set(item.id,{note,bar,description:note.textContent});
     if(item.key)byKey.set(item.key,item.id)
   },
   queue(head){
     queueBar=null;
     if(!head)return;
     queueBar=el('progress',null,'assetProgress');queueBar.setAttribute('aria-label','当前篇进度');head.append(queueBar)
   }
 }
}
