// Check the extracted archive with no private machine setup. Generates a short tone in memory only.
import {makeServer} from '../server.mjs';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
const isolated=process.argv.includes('--local-isolated');
const needWindows=process.argv.includes('--windows');
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const here=fileURLToPath(new URL('../',import.meta.url));
const server=isolated?makeServer({art:()=>null,clips:()=>null}):createServer();
server.listen(0,'127.0.0.1');await once(server,'listening');
const port=server.address().port, root='http://127.0.0.1:'+port;
let child;
const exe=process.env.STORY_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sr=16000,b=Buffer.alloc(2*sr*3+44);
b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
for(let i=0;i<sr*3;i++)b.writeInt16LE(Math.round(3000*Math.sin(i/sr*2*Math.PI*(220+20*Math.floor(i/sr)))),44+2*i);
const errors=[];let browser;
try{
 if(!isolated){
   for(const n of ['radio.settings.local.json','lili-image.local.txt','sample-folder.local.txt'])assert(!existsSync(here+n),'Only run this test in an extracted release');
   await new Promise(ok=>server.close(ok));
   const env={STORY_RADIO_PORT:String(port),STORY_TEST_NO_OPEN:'1'};
   for(const k of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramFiles','ProgramData','COMSPEC','SystemDrive','ProgramFiles(x86)'])if(process.env[k])env[k]=process.env[k];
   child=spawn(process.execPath,['server.mjs','--open'],{cwd:here,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
   await Promise.race([once(child.stdout,'data',{signal:AbortSignal.timeout(6000)}),once(child,'exit').then(()=>{throw Error('Cannot start server')})])
 }
 assert.equal((await fetch(root+'/api/health')).status,200);
 assert.equal((await fetch(root+'/portrait/lili.png')).status,404);
 assert.equal((await fetch(root+'/sample/1.wav')).status,404,'Must be run against archive without machine-local test setup');
 for(const route of ['/','/remote','/stage','/output'])assert.equal((await fetch(root+route)).status,200);
 browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{}),args:['--mute-audio','--disable-background-networking','--disable-gpu']});
 const context=await browser.newContext();
 await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(root+'/')||/^(blob|data):/.test(url))return route.continue();errors.push('external-request');return route.abort()});
 const page=await context.newPage();page.setDefaultTimeout(7500);page.on('pageerror',e=>errors.push(e.message));
 const wait=(id,text)=>page.waitForFunction(([i,v])=>document.getElementById(i)?.textContent.includes(v),[id,text]);
 await page.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
  await page.goto(root);await wait('notice','未附带试音');assert(await page.isDisabled('#play'));
 assert.equal(await page.inputValue('#host'),'wanzhou');
 const calls=[];let confirmed=0;
 page.on('request',r=>{if(r.url().includes('/api/assist/'))calls.push(r.url().split('/').at(-1))});
 page.on('dialog',async d=>{
   if(d.type()==='confirm'&&d.message().startsWith('仅使用这台 Windows 已安装的慧慧音色，')){confirmed++;await d.accept()}
   else{errors.push('unexpected dialog');await d.dismiss()}
 });
 if(needWindows){
   await wait('calls','外部调用 0 次');
   await page.click('#quickLocal');await wait('voiceBrief','已在本机合成');
   await page.waitForFunction(()=>/演练|不可用|取消|失败|不合|允许/.test(document.getElementById('trialState').textContent)&&!document.getElementById('makeTrial').disabled,null,{timeout:40000});
   assert.match(await page.textContent('#trialState'),/已就绪/);assert.equal(confirmed,0);assert.equal(calls.filter(x=>x==='trial').length,9);
   await page.click('#sample');await page.click('#suggestion [data-ai=draft]');await page.click('#suggestion [data-ai=voice]');
   await page.waitForSelector('#suggestion [data-ai=armed]');await page.click('#play');await wait('phase','故事播放');
   await page.waitForFunction(()=>document.getElementById('phase').textContent==='AI 合成回应',null,{timeout:13000});
   await wait('now','第 2 / 6');await wait('phase','故事播放');await page.click('#play');await wait('phase','已暂停');
   assert.equal(calls.filter(x=>x==='voice').length,1);assert.equal(calls.filter(x=>x==='draft').length,1);
   assert.match(await page.innerText('#costBadge'),/免费 · 外部 0 次/);
   await page.reload();await wait('notice','未附带试音');assert(await page.isDisabled('#play'));console.log('PASS / 9 ephemeral local Windows lines; approve once; original sound to next segment; reload did not keep audio')
 }
 await page.click('#moreDesk summary');await page.click('[data-tab="library"]');await page.fill('#storyTitle','便携演练');
 await page.setInputFiles('#files',{name:'tone.wav',mimeType:'audio/wav',buffer:b});
 await page.click('#storyAdvanced summary');await page.fill('#marks','1,2');await page.check('#rights');await page.click('#importNow');
 await wait('stories','便携演练');await page.locator('#stories .item').last().locator('button').first().click();await wait('title','便携演练');
 assert.match(await page.innerText('#counter'),/1 \/ 1/);
 await page.click('#sample');await page.click('#suggestion [data-ai=draft]');await wait('suggestion','人工提词');assert(await page.locator('#suggestion [data-ai=voice]').isDisabled());await page.click('#skip');
 await page.click('#play');await wait('phase','故事播放');await wait('now','第 3 / 3');
 assert.equal(await page.getAttribute('#deskLoop','aria-pressed'),'true');
 await wait('now','第 1 / 3');assert.equal(await page.textContent('#phase'),'故事播放');
 await page.locator('#deskLoop').evaluate(button=>button.click());await wait('phase','节目结束');await wait('now','第 3 / 3');
 assert.equal(await page.getAttribute('#airLoop','aria-pressed'),'false');
 await page.reload();await wait('title','便携演练');assert.equal(await page.getAttribute('#deskLoop','aria-pressed'),'false');await page.click('#play');await wait('phase','故事播放');await page.click('#stop');await wait('phase','急停锁定');assert.deepEqual(errors,[]);
 await page.click('#play');await page.click('#pickStory');
 assert(await page.isChecked('#autoPauses'));assert(!await page.isVisible('#marks'));
 const recording=Buffer.alloc(sr*32*2+44);b.copy(recording,0,0,44);
 recording.writeUInt32LE(recording.length-8,4);recording.writeUInt32LE(recording.length-44,40);
 for(let i=0;i<sr*32;i++){
   const time=i/sr;
   if((time>=11&&time<12)||(time>=23&&time<24))continue;
   recording.writeInt16LE(Math.round(2500*Math.sin(time*440*Math.PI)),44+2*i)
 }
 await page.setInputFiles('#files',{name:'晚安小舟.wav',mimeType:'audio/wav',buffer:recording});
 await page.check('#rights');await page.click('#importUse');await wait('title','晚安小舟');await wait('now','第 1 / 3');
 assert.equal(await page.locator('#segments .item').count(),3);assert.equal(await page.textContent('#phase'),'已暂停');
 await page.reload();await wait('title','晚安小舟');await wait('now','第 1 / 3');assert.deepEqual(errors,[]);
 console.log('PASS / one-step use; 32s WAV with two pauses split locally; title, selection and segments recovered');
 console.log('PASS / isolated portable start; four routes; no sample or fallback voice; 3 x 1s generated PCM; IndexedDB recovery; hard stop; no uncaught errors or external requests');
}finally{await browser?.close();if(isolated){server.closeAllConnections();server.close()}if(child&&child.exitCode===null){child.kill();await once(child,'exit')}}
