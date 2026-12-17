// Run with tests/workbench.mjs --soak. Real elapsed time, no platform, no account, no paid service.
// Synthetic audio with regular silences lets the actual importer find the pause points.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const mb=n=>Number.isFinite(n)?Math.round(n/1048576*10)/10:null;
const names=['一号测试音','二号测试音','三号测试音'];

export async function soak({page,upload,wav,click,wait,calls,faults,shot,seconds}){
 const paint=list=>page.evaluate(rows=>window.messages(rows),list);
 await page.setViewportSize({width:1366,height:768});
 await click('demoMovie');await page.waitForSelector('#preview video[data-slot=idle]');
 const media=names.map((name,i)=>{
   const audio=wav('0'+(i+1)+'-'+name,180,230+32*i);
   for(let sec=15;sec<180;sec+=15)audio.buffer.fill(0,44+sec*48000,44+(sec+1)*48000);
   return audio
 });
 await upload(media,'separate');await wait('queueCount','3 篇');
 await page.evaluate(()=>{
   const stats=window.soakStats={parts:0,replies:0,finished:0,errors:0,frames:0,drops:0,advancing:0};
   const log=new MutationObserver(records=>{
     for(const r of records)for(const node of r.addedNodes){
       const event=node.textContent;
       if(event.includes('STORY_START'))stats.parts++;
       if(event.includes('REPLY_START'))stats.replies++;
       if(event.includes('REPLY_FINISH'))stats.finished++;
       if(/AUDIO_ERROR|ASSIST_FAILED|REPLY_UNAVAILABLE/.test(event))stats.errors++
     }
   });
   log.observe(document.getElementById('events'),{childList:true});
   const watched=new WeakMap();
   setInterval(()=>{
     for(const v of document.querySelectorAll('#preview video')){
       const q=v.getVideoPlaybackQuality(),old=watched.get(v);
       const frames=q.totalVideoFrames,drops=q.droppedVideoFrames;
       stats.frames+=old&&old.frames<=frames?frames-old.frames:frames;
       stats.drops+=old&&old.drops<=drops?drops-old.drops:drops;
       if(old&&old.frames!==frames)stats.advancing++;
       watched.set(v,{frames,drops})
     }
   },1000)
 });
 await paint(['晚安']);await click('choosePanel');await click('confirmPanel');await wait('lastRead','已有');await wait('phase','故事播放');
 await page.waitForSelector('#preview video[data-slot=story]');
 const start=performance.now(),elapsed=()=>(performance.now()-start)/1000;
 let n=0,reportAt=0,interactAt=4,alertAt=35,alerts=0,jumps=0,samples=0,lastVideoAt=0,lastFrames=0;
 const readings=[];
 const samplesChat=['想听雨声','谢谢主播','晚上好','你是机器人吗','你在吗','今天好累','晚安大家'];
 const stats=()=>page.evaluate(()=>({
   ...window.soakStats,heap:performance.memory?.usedJSHeapSize,title:document.getElementById('title').textContent,
   current:document.getElementById('now').textContent.split('·').pop(),reading:document.getElementById('readBadge').textContent,
   clean:document.getElementById('preview').textContent==='',playing:document.getElementById('play').textContent==='暂停',
   attention:!document.getElementById('attentionStrip').hidden||!document.getElementById('humanNotice').hidden,
   rows:document.querySelectorAll('#readList li').length,events:document.querySelectorAll('#events li').length
 }));
 console.log('Start UTC',new Date().toISOString(),'duration',seconds,'seconds');
 while(elapsed()<seconds){
   const t=elapsed(),s=await stats();
   samples++;
   assert(s.playing&&s.clean&&!s.attention&&s.reading==='正在读取'&&!s.errors,'unexpected state '+JSON.stringify(s));
   assert(s.events<=120&&s.rows<=32);assert.deepEqual(faults,[]);
   if(s.frames>lastFrames){lastVideoAt=t;lastFrames=s.frames}
   assert(t-lastVideoAt<25,'preview frame counter has stalled');
   if(t>=reportAt){
     readings.push({t:Math.round(t),heap:mb(s.heap),rss:mb(process.memoryUsage().rss),frames:s.frames,drops:s.drops,starts:s.parts,finished:s.finished,alerts,jumps});
     console.log('SAMPLE',JSON.stringify(readings.at(-1)));reportAt+=60
   }
   if(s.title.includes(names[2])&&s.current.includes('2:')&&await page.locator('#queueRail .jumpStory').first().isEnabled()){
     await page.locator('#queueRail .jumpStory').first().click();
     await wait('title',names[0]);jumps++
   }else if(t>=alertAt){
     await paint(['想听雨声','不想活了']);await page.waitForSelector('#humanNotice:visible');
     assert((await page.title()).startsWith('等你处理'));
     await click('resumeReplies');await page.waitForSelector('#humanNotice',{state:'hidden'});
     await paint(['夜色真好']);alerts++;alertAt+=900
   }else if(t>=interactAt){
     const next=samplesChat[n++%samplesChat.length];
     await paint(['夜色真好',next]);interactAt+=95
   }
   await page.waitForTimeout(3000)
 }
 const final=await stats();
 assert.equal(final.errors,0);assert(final.playing&&final.clean&&!final.attention);
 assert(final.parts>=Math.floor(seconds/30));assert(final.finished>=Math.max(1,Math.floor(seconds/250)));
 assert(alerts>=1);if(seconds>3600)assert(jumps>10);
 assert.equal(calls.filter(v=>v.startsWith('/api/assist/')&&!v.endsWith('/status')).length,0);
 const summary={duration:Math.floor(elapsed()),samples,jumps,alerts,generated:n,storyStarts:final.parts,
   replies:final.replies,finished:final.finished,errors:final.errors,frames:final.frames,drops:final.drops,
   peakNodeMB:Math.max(...readings.map(r=>r.rss)),peakJsMB:Math.max(...readings.map(r=>r.heap)),
   lastNodeMB:mb(process.memoryUsage().rss),lastJsMB:mb(final.heap),liveRows:final.rows,liveEvents:final.events};
 await shot('soak-finished');await click('stop');await wait('play','解除急停');
 console.log('PASS',JSON.stringify(summary));console.log('End UTC',new Date().toISOString())
}
