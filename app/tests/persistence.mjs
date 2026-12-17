// Real Windows DPAPI and fresh server instances. Both paid services are isolated.
import {createAssist} from '../assist.mjs';
import {windowsVault,installedVault,dataFolder} from '../session.mjs';
import {randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm,rename,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{}),args:['--mute-audio','--disable-background-networking','--disable-gpu','--disable-background-timer-throttling']});
const context=await browser.newContext({viewport:{width:1366,height:850},locale:'zh-CN'});
const faults=[];
await context.route('**/*',route=>/^http:\/\/127\.0\.0\.1:\d+\//.test(route.request().url())?route.continue():route.abort());
const startPage=async server=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const p=await context.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>faults.push(e.name));
 p.on('dialog',async d=>{faults.push('dialog');await d.dismiss()});
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.waitForSelector('#quickSetup:enabled');
 return p
};
const wait=(p,id,word)=>p.waitForFunction(([id,word])=>document.getElementById(id)?.textContent.includes(word),[id,word]);

const folder=await mkdtemp(join(tmpdir(),'nightdesk-qa-'));
const file=join(folder,'services.dpapi');
const keys=[0,1,2].map(()=>randomBytes(28).toString('hex')),calls=[];
const secure=s=>assert(!keys.some(key=>s.includes(key)),'plaintext exposure');
let p,server,voiceName;
async function stop(){
 if(p&&!p.isClosed())await p.close();
 if(server?.listening){const closed=once(server,'close');server.close();server.closeAllConnections();await closed}
}
async function restart(vault=windowsVault(folder)){
 await stop();
 const ai=createAssist({vault,resolver:async()=>[{address:'93.184.216.34',family:4}],transport:async(url,req)=>{
   const k=url.includes('api.deepseek.com')?0:1;
   assert(JSON.stringify(req.headers).includes(keys[k])&&!JSON.stringify(req.headers).includes(keys[1-k]),'wrong key selected');
   calls.push(k);
   if(!k)return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({line:'今晚好梦。',action:'smile'})}}]});
   return new Response('data: '+JSON.stringify({output:{audio:{data:Buffer.alloc(24000).toString('base64')},finish_reason:'stop'}})+'\n\n',{headers:{'Content-Type':'text/event-stream'}})
 }});
 server=makeServer({ai,clips:()=>null,art:()=>null});
 p=await startPage(server);
 p.on('request',req=>{if(req.url().includes('/api/assist/'))secure(req.postData()||'')});
}
async function confirmPair(remember){
 if(!await p.isVisible('#quickPair'))await p.click('#servicePresets summary');
 await p.click('#quickPair');await p.waitForSelector('#detailSetup:visible');
 for(const [i,role] of ['text','voice'].entries()){
   const input=p.locator('#'+role+'Secret');
   assert(await input.isVisible());
   assert.equal(await input.getAttribute('type'),'password');
   await input.fill(keys[i])
 }
 assert(await p.isChecked('#rememberKeys'));
 if(!remember)await p.uncheck('#rememberKeys');
 await p.click('#detailsNext');
 await wait(p,'safeStatus',remember?'加密保存':'仅在本次');
 for(const id of ['textSecret','voiceSecret'])assert.equal(await p.inputValue('#'+id),'');
 secure(await p.content());
 secure(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage])));
 if(remember)assert(existsSync(file));
 if(remember){
   const raw=await readFile(file);secure(raw);
   assert(!raw.includes('deepseek')&&!raw.includes('bailian'));
   voiceName=await p.textContent('#voiceHeadline')
 }
}
try{
 await restart();await confirmPair(true);assert.equal(calls.length,0);
 console.log('inline masked fields, no browser plaintext, encrypted on disk, zero requests');
 await restart();
 await wait(p,'textBrief','本机已记住');await wait(p,'voiceBrief','本机已记住');
 assert((await p.textContent('#textHeadline')).includes('DeepSeek'));
 assert.equal(voiceName,await p.textContent('#voiceHeadline'));
 await p.click('#servicePresets summary');await p.click('#quickAliVoice');await p.waitForSelector('#detailSetup:visible');
 assert(!await p.isVisible('#voiceSecret')&&await p.isChecked('#reuseKey'));
 await p.selectOption('#setupTimbre',{index:1});await p.click('#detailsNext');
 await wait(p,'safeStatus','加密保存');assert.equal(calls.length,0);
 const changed=await p.textContent('#voiceHeadline');assert.notEqual(voiceName,changed);
 await restart();assert.equal(changed,await p.textContent('#voiceHeadline'));assert.equal(calls.length,0);
 console.log('full restart and change of voice without another key prompt');
 const parent=join(folder,'install'),copy=join(dataFolder(parent),'services.dpapi');
 const original=windowsVault(join(parent,'NightDesk-0.3.3','本机设置')),older=windowsVault(join(parent,'NightDesk-0.3.2','本机设置'));
 const sample=windowsVault(folder).read();original.write(sample);
 older.write({...sample,active:{...sample.active,systemVoice:'Serena'}});
 const oldFile=join(parent,'NightDesk-0.3.3','本机设置','services.dpapi'),before=await readFile(oldFile);
 await restart(installedVault(parent));
 await wait(p,'saveState','0.3.3');
 assert.equal(await p.textContent('#voiceHeadline'),changed);
 assert(!await p.isVisible('#quickPair'));secure(await readFile(copy));secure(await p.content());
 assert((await readFile(oldFile)).equals(before));assert.equal(calls.length,0);
 const archive=join(parent,'夜读电台本机数据','旧版归档','NightDesk-0.3.3');
  await mkdir(archive,{recursive:true});
  await rename(join(parent,'NightDesk-0.3.3','本机设置'),join(archive,'本机设置'));
  const archivedFile=join(archive,'本机设置','services.dpapi');
  assert((await readFile(archivedFile)).equals(before));
  await restart(installedVault(parent));await wait(p,'saveState','已自动恢复');
 assert.equal(await p.textContent('#voiceHeadline'),changed);
 assert.equal(await p.locator('#inheritSettings').count(),0);
 await p.locator('#serviceCard').screenshot({path:join(tmpdir(),'saved-services.png')});
 await p.click('#offlineNow');await wait(p,'safeStatus','已清除');
 assert(!existsSync(copy));assert((await readFile(archivedFile)).equals(before));
 await restart(installedVault(parent));assert(!await p.isVisible('#offlineNow'));assert.equal(calls.length,0);
 assert.equal(await p.textContent('#saveState'),'本机免费');
 const second=join(folder,'older');
 windowsVault(join(second,'夜读电台本机数据','旧版归档','NightDesk-0.3.2','本机设置')).write(sample);
 await restart(installedVault(second));await wait(p,'saveState','0.3.2');
 assert.equal(await p.textContent('#voiceHeadline'),changed);
 const retired=join(folder,'retired');
  const retiredBook=windowsVault(join(retired,'夜读电台本机数据','旧版归档','NightDesk-0.3.3','本机设置'));
  retiredBook.write(sample);await restart(installedVault(retired));await wait(p,'saveState','0.3.3');
  assert.equal(await p.textContent('#voiceHeadline'),changed);assert.equal(calls.length,0);
  assert.deepEqual(retiredBook.read(),sample);
  console.log('automatic upgrade from adjacent and archived settings, newest wins, 0.3.2 fallback, clear persists, legacy intact and no calls');
 await restart();
 for(const role of ['Text','Voice']){
   await p.click('#test'+role+'API');await p.click('#chargeYes');await wait(p,role.toLowerCase()+'Brief','1/5')
 }
 assert.deepEqual(calls,[0,1]);
 console.log('both restored keys used only for their respective provider after separate confirmations');
 await p.click('#offlineNow');await wait(p,'safeStatus','已清除');assert(!existsSync(file));
 await restart();assert(!await p.isVisible('#offlineNow'));await confirmPair(false);assert(!existsSync(file));
 await restart();assert(!await p.isVisible('#offlineNow'));assert.equal(calls.length,2);
 await p.click('#quickBreeze');await p.fill('#voiceSecret',keys[2]);await p.click('#manualVoice summary');
 await p.fill('#breezeVoice','voc_Test04');await p.click('#voiceFine summary');await p.fill('#limitVoice','8');
 await p.click('#detailsNext');await wait(p,'safeStatus','加密保存');await restart();
 await wait(p,'saveState','自动恢复');assert((await p.textContent('#voiceHeadline')).includes('…st04'));
 await p.click('#servicePresets summary');await p.click('#quickBreeze');
 await p.waitForSelector('#detailSetup:visible');
 assert.equal(await p.inputValue('#breezeVoice'),'voc_Test04');assert.equal(await p.inputValue('#limitVoice'),'8');
 assert(!await p.isVisible('#voiceSecret'));assert(await p.isVisible('#detailsNext'));
 await p.click('#detailsNext');await wait(p,'safeStatus','加密保存');
 await confirmPair(false);await restart();assert((await p.textContent('#voiceHeadline')).includes('…st04'));
 await p.click('#offlineNow');await wait(p,'safeStatus','已清除');await p.click('#quickSetup');
 await p.check('#setupVoice input[value=windows]');await p.click('#setupNext');await p.click('#detailsNext');await p.click('#setupSave');
 await wait(p,'saveState','已在本机保存');await restart();await wait(p,'saveState','自动恢复');
 assert((await p.textContent('#voiceHeadline')).includes('Windows 慧慧'));assert.equal(calls.length,2);
 assert.deepEqual(faults,[]);
 console.log('Breeze ID and limit restored without voice lookup, one-off choices preserved saved profile, offline voice survived restart');
 console.log('forget and session-only options survive restarts, no dialogs')
} catch(e){
 console.error('Status:',await p?.locator('#setupMessage').textContent(),await p?.locator('#safeStatus').textContent(),await p?.locator('#voiceBrief').textContent());
 throw e
} finally{
 await stop();await browser.close();await rm(folder,{recursive:true,force:true})
}
