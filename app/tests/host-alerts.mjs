// Run through tests/workbench.mjs --alerts. All messages and audio are synthetic fixtures.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

export async function checkAlerts({page,lib,ready,upload,wav,manual,click,wait,shot,calls,flashes}){
 const value=id=>page.textContent('#'+id);
 const see=id=>page.waitForSelector('#'+id+':visible');
 const gone=id=>page.waitForSelector('#'+id,{state:'hidden'});
 const paint=list=>page.evaluate(words=>messages(words),list);
 const phase=()=>wait('phase','故事播放');
 const countCalls=()=>calls.filter(path=>path==='/api/desktop/answer'||path==='/api/desktop/welcome'||path.startsWith('/api/assist/')&&!path.endsWith('/status')).length;
 const privateText='不想活了';
 async function checkPrivate(){
   const outside=await page.evaluate(async()=>JSON.stringify([
     localStorage,sessionStorage,await (await fetch('/api/view')).json(),document.title,
     ...['events','preview','comments','routeDetail','suggestion'].map(id=>document.getElementById(id).textContent)
   ]));
   assert(!outside.includes(privateText),'message leaked outside the operator alert')
 }
 await page.setViewportSize({width:1366,height:768});
 assert.equal(await page.inputValue('#frameText'),'clean');assert.equal(await value('preview'),'');
 await click('toggleMark');await wait('preview','AI 辅助');
 await page.reload();await ready();await wait('preview','AI 辅助');
 assert.equal(await page.inputValue('#frameText'),'mark');
 await click('toggleMark');await page.waitForFunction(()=>document.querySelector('#preview').textContent==='');
 await page.reload();await ready();assert.equal(await page.inputValue('#frameText'),'clean');
 await page.click('[data-go=output]');await page.selectOption('#frameText','caption');await click('drawerClose');
 await click('toggleMark');assert.equal(await page.inputValue('#frameText'),'both');
 await click('toggleMark');assert.equal(await page.inputValue('#frameText'),'caption');
 await page.click('[data-go=output]');await page.selectOption('#frameText','clean');await click('drawerClose');
 console.log('PASS default clean, mark and clean survive reload, caption selection preserved');
 await upload([wav('01-第一段',45,0),wav('02-第二段',8,0)],'join','星星邮局');
 await wait('title','星星邮局');
 const protectedStore=await page.evaluate(()=>navigator.storage.persisted());
 await wait('storageState',protectedStore?'已获长期保存':'未获长期保存');
 console.log('PASS audio import, actual storage grant state:',protectedStore);
 await page.check('#ruleList input[aria-label*="雨声"]');await wait('ruleState','1 / 3');
 await page.evaluate(()=>{
   for(const lane of ['rain','fx']){
     const n=document.getElementById('level-'+lane);
     n.value='0';n.dispatchEvent(new Event('input'))
   }
 });
 await page.click('[data-go=output]');await click('recShort');await wait('outState','短录模式');
 await page.click('#topBar .brand');
 const base=[privateText,'想听雨声'];
 await paint(base);await click('choosePanel');await click('confirmPanel');await phase();
 await see('humanNotice');await wait('humanLines',privateText);
 assert(await page.isDisabled('#welcomeNow'));await wait('engineMode','待人工处理');
 assert((await page.title()).startsWith('等你处理'));
 await wait('readList','等你处理');assert.equal(countCalls(),0);await checkPrivate();
 await shot('host-alert');
 for(const [width,height] of [[360,780],[1920,1080],[1366,768]]){
   await page.setViewportSize({width,height});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert(await page.locator('#resumeReplies').isVisible());assert(await page.locator('#stop').isVisible());
   if(width!==1366)await shot('host-'+width)
 }
 await paint([...base,'谢谢主播']);await wait('readList','谢谢主播');assert.equal(countCalls(),0);
 await click('resumeReplies');await gone('humanNotice');await phase();
 await page.waitForSelector('#welcomeNow:enabled');
 assert(!(await value('readList')).includes(privateText));
 await paint([]);await see('attentionStrip');await wait('attentionList','暂时读不到');
 await paint([...base,'谢谢主播']);await gone('attentionStrip');
 assert(!(await page.isVisible('#humanNotice')));assert.equal(countCalls(),0);
 await paint(['谢谢主播','想听雨声']);await wait('events','REPLY_ARM');
 assert.equal(countCalls(),1);assert.equal(calls.filter(p=>p.endsWith('/welcome')).length,1);
 await paint(['谢谢主播','想听雨声',privateText]);await see('humanNotice');await wait('events','CANCEL_REPLY');
 assert(!(await value('events')).includes('REPLY_START'));await phase();await checkPrivate();
 await click('resumeReplies');await gone('humanNotice');
 await manual(privateText);await wait('humanLines',privateText);await checkPrivate();
 await click('resumeReplies');await gone('humanNotice');
 await page.evaluate(()=>window.testTrack.dispatchEvent(new Event('ended')));
 await wait('attentionList','共享已结束');assert((await page.title()).startsWith('请检查'));
 await click('ackAlerts');await gone('attentionStrip');await phase();
 assert(flashes()>=5,'missing notifications');assert.equal(countCalls(),1);
 console.log('PASS first-frame pause, same-batch rule suppressed, blank recovery, explicit resume, armed voice cancelled, manual input protected, track-ended. Fixed notice signals:',flashes());
 await page.click('[data-go=output]');await click('recStop');await see('recSave');
 const saved=page.waitForEvent('download');await click('recSave');
 const path=join(lib,'alert-silence.webm');await (await saved).saveAs(path);
 const pcm=spawnSync('ffmpeg',['-v','error','-i',path,'-vn','-ac','1','-ar','16000','-f','s16le','pipe:1'],{windowsHide:true,timeout:18000,maxBuffer:8000000});
 if(pcm.error)throw pcm.error;
 assert.equal(pcm.status,0);
 const data=pcm.stdout;
 let peak=0;for(let n=0;n<data.length;n+=2)peak=Math.max(peak,Math.abs(data.readInt16LE(n)));
 assert(data.length>3*32000);assert(peak<=2,'unexpected sound in silent recording, peak '+peak);
 console.log('PASS silent test recording decoded, seconds',(data.length/32000).toFixed(2),'peak s16:',peak);
 await page.click('#topBar .brand');
 await paint(base);await click('choosePanel');await see('humanNotice');
 await click('humanTake');await wait('phase','真人接管');await wait('micBadge','麦克风关');
 await page.waitForSelector('#chatRoom:enabled');await page.waitForTimeout(460);
 assert.equal(await value('resumeReplies'),'已处理');
 await click('resumeReplies');await gone('humanNotice');await wait('phase','真人接管');
 await wait('micBadge','麦克风关');await click('play');await phase();
 await click('addRule');await see('deskDialog');
 await page.keyboard.press('Escape');await gone('deskDialog');await phase();
 await manual(privateText);await see('humanNotice');
 await page.keyboard.press('Escape');await wait('play','解除急停');
 await page.waitForTimeout(460);await click('resumeReplies');await gone('humanNotice');
 assert.equal(await value('play'),'解除急停');assert.equal(await value('preview'),'');
 console.log('PASS human handover stops capture, leaves mic off; acknowledgement survives takeover and emergency stop without restarting');
 console.log('PASS first Escape closes editor during playback, next Escape stops immediately');
}
