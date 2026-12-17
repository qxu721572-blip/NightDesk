// The real player, recorder and output share one preview. Run only via WindowQA.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {requireTestDesktop} from './private-window.mjs';

export async function checkModes({page:p,click,upload,wav,wait,faults,calls,shot}){
 requireTestDesktop();
 const show=s=>p.waitForSelector(s+':visible');
 const hide=s=>p.waitForSelector(s,{state:'hidden'});
 const mode=key=>p.waitForSelector('body[data-mode='+key+']');
 const frame=async(width,height,screen)=>{
   await p.setViewportSize({width,height});await p.waitForTimeout(160);
   const sizes=await p.evaluate(()=>{
     const e=document.documentElement;
     const controls=[...document.querySelectorAll('a[href],button,select,summary,input,textarea')].filter(n=>n.getClientRects().length);
     return {w:e.scrollWidth,h:e.scrollHeight,n:controls.length,preview:document.getElementById('preview').clientHeight}
   });
   assert(sizes.w<=width&&sizes.h<=height,JSON.stringify(sizes));
   if(screen==='simple')assert(sizes.n<=20,JSON.stringify(sizes));
   assert(sizes.preview>200,JSON.stringify(sizes));
   console.log('PASS viewport',screen,width,height,sizes)
 };
 await mode('simple');await show('.driver-popover-next-btn');
 for(const label of ['选一篇故事','选择主持人','选平台']){
   await p.waitForFunction(t=>document.querySelector('.driver-popover-title')?.textContent.includes(t),label);
   await p.click('.driver-popover-next-btn')
 }
 await hide('.driver-popover');await frame(1366,768,'simple');
 assert.equal(await p.inputValue('#liveShape'),'portrait');
 assert.equal(await p.inputValue('#frameText'),'clean');
 await shot('easy');await click('teachMe');await p.click('.driver-popover-close-btn');
 await click('toCheck');assert.equal(await p.locator('#checkItems>div').count(),6);
 await shot('check');await click('closeCheck');
 await click('prepMark');await p.waitForFunction(()=>document.getElementById('frameText').value==='mark');
 await click('prepMark');assert.equal(await p.inputValue('#frameText'),'clean');
 await p.click('[data-platform=wechat]');assert.equal(await p.inputValue('#platformTarget'),'wechat');
 await p.reload();await mode('simple');await hide('.driver-popover');
 assert.equal(await p.inputValue('#platformTarget'),'wechat');
 await p.click('[data-platform=douyin]');
 await click('connect05');await show('#drawerClose');
 await show('#joinRow.driver-active-element');
 const paint=list=>p.evaluate(lines=>window.messages(lines),list);
 await paint(['晚安']);await click('choosePanel');
 await show('#cropBox.driver-active-element');await shot('crop');
 await click('confirmPanel');await show('#readerBox.driver-active-element');
 await wait('lastRead','已有');
 await paint(['晚安','你好啊']);await wait('readList','你好啊');await hide('.driver-popover');
 assert((await p.textContent('#engineNote')).length>0);await shot('chat');
 await click('drawerClose');assert(await p.evaluate(()=>document.activeElement.id==='connect05'));
 await click('toCheck');await click('enterAir');await mode('live');await wait('airRows','你好啊');
 await frame(1366,768,'live');await frame(1920,1080,'live');
 await p.setViewportSize({width:1366,height:768});
 await click('airRules');assert(!await p.isChecked('#shortName'));assert(!await p.isChecked('#useModel'));
 await p.check('#entryEnabled');assert(await p.isDisabled('#shortName'));await p.check('#idleEnabled');await p.selectOption('#timeChoice',{index:3});
 await click('closeInteraction');await click('airSuspend');await wait('airSuspend','恢复');
 await click('airSuspend');await wait('airSuspend','暂停');
 await paint(['晚安','你好啊','不想活了','想听雨声']);
 await wait('lineText','不想活了');await show('#helpActions');await shot('help');
 assert.equal(await p.textContent('#preview'),'');
 await click('helpResume');await hide('#helpActions');
 await click('airOutput');await show('#drawerClose');await shot('output-drawer');
 await p.keyboard.press('Escape');await wait('phase','急停锁定');await hide('#drawerClose');
 assert.equal(await p.evaluate(()=>window.testTrack.readyState),'ended');
 console.log('PASS home and capture tutorials, saved platform, checks, alert, moderator resume and one-key stop in a drawer');
 await click('airPlay');await click('airRules');await p.check('#shortName');await click('closeInteraction');await p.reload();await mode('live');await click('airRules');
 assert(await p.isChecked('#entryEnabled'));assert(await p.isChecked('#shortName'));assert(await p.isChecked('#idleEnabled'));
 await p.uncheck('#idleEnabled');await p.uncheck('#shortName');await p.uncheck('#entryEnabled');
 await click('closeInteraction');await click('airBack');await mode('simple');
 await click('easyPro');await mode('pro');await p.reload();await mode('pro');
 await upload([wav('窗上的月光',45)],'use');
 await p.setInputFiles('#backdropFiles',join(process.env.ND_ROLE_MEDIA,'测试-待机.webm'));
 await p.check('#assetRights');await click('sheetApply');await hide('#deskDialog');
 await p.waitForFunction(()=>document.querySelector('#preview .motionBackdrop')?.readyState>=2);
 await p.selectOption('#liveShape','portrait-540');
 await click('windowStart');await wait('windowLamp','已打开');
 await p.click('[data-go=output]');await click('recShort');await wait('outState','短录模式');
 await click('drawerClose');await click('play');await wait('phase','故事播放');
 await p.evaluate(()=>{
   window.qaPreview=document.getElementById('preview');
   window.qaVideo=qaPreview.querySelector('video.motionBackdrop');window.reloads=window.pauses=0;
   qaVideo.addEventListener('loadstart',()=>reloads++);qaVideo.addEventListener('pause',()=>pauses++)
 });
 await click('proSimple');await mode('simple');await frame(1366,768,'simple');
 await click('toCheck');await click('enterAir');await mode('live');
 await wait('airWindow','已打开');await wait('airTitle','窗上的月光');await shot('live');
 await click('airBack');await click('easyPro');await click('proAir');await mode('live');
 await click('airOutput');await wait('outState','短录模式');await p.waitForTimeout(800);
 const continuity=await p.evaluate(()=>[
   qaPreview===document.getElementById('preview'),qaVideo===qaPreview.querySelector('video.motionBackdrop'),
   qaVideo.paused,reloads,pauses,document.getElementById('windowLamp').textContent,
   document.querySelectorAll('#preview').length,document.querySelector('#events').textContent.split('STORY_START').length-1
 ]);
 assert.deepEqual(continuity,[true,true,false,0,0,'已打开',1,1]);
 await click('recStop');await show('#recSave');
 const saving=p.waitForEvent('download');await click('recSave');
 const path=await (await saving).path();
 const probe=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,nb_read_frames,width,height','-of','json',path],{encoding:'utf8',windowsHide:true,timeout:13000});
 if(probe.error)throw probe.error;
 assert.equal(probe.status,0,probe.stderr);
 const media=JSON.parse(probe.stdout).streams;
 assert(media.some(t=>t.codec_type==='audio'&&Number(t.nb_read_frames)>10));
 assert(media.some(t=>t.codec_type==='video'&&Number(t.nb_read_frames)>10&&t.width>0&&t.height>0));
 await click('drawerClose');await p.keyboard.press('Escape');await wait('phase','急停锁定');await wait('windowLamp','未打开');
 assert.equal(await p.locator('dialog[open]').count(),0);
 assert.equal(calls.filter(x=>x.startsWith('/api/assist/')&&!x.endsWith('/status')).length,0);
 assert.deepEqual(faults,[]);
 console.log('PASS one uninterrupted player, video and native window across mode switches, real WebM',media)
}
