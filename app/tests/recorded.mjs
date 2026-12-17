// User recording path exercised with generated tones, on the real desk.
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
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
let consent='';
const controls=process.argv.includes('--voice-controls');
await context.route('**/*',route=>/^http:\/\/127\.0\.0\.1:\d+\//.test(route.request().url())?route.continue():route.abort());
const startPage=async server=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const p=await context.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>faults.push(e.name));
 p.on('dialog',async d=>{
   if(consent&&d.type()==='confirm'&&d.message().includes(consent)){consent='';await d.accept();return}
   faults.push('dialog');await d.dismiss()
 });
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.waitForSelector('#quickPair:enabled');
 return p
};
const wait=(p,id,word)=>p.waitForFunction(([id,word])=>document.getElementById(id)?.textContent.includes(word),[id,word]);

const wav=(seconds=4.5)=>{
 const sr=24000,b=Buffer.alloc(Math.floor(sr*seconds)*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round(4200*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
 return b
};
const proof=new URL('../evidence/recorded-'+Date.now()+'/',import.meta.url);
await mkdir(proof,{recursive:true});
const server=makeServer({clips:()=>null,art:()=>null}),external=[];
let p;
try{
 p=await startPage(server);
 const click=id=>p.click('#'+id);
 const edit=()=>p.click('#welcomeEditor summary');
 p.on('request',q=>{if(/\/api\/(desktop\/(welcome|answer|sayName)|assist\/(draft|trial|voice|test))/.test(q.url()))external.push(q.url())});
 const lines=['欢迎来听故事。','愿你做个好梦。'];
 const add=async(i,duration)=>{
   await p.fill('#welcomeCaption',lines[i]);
   await p.setInputFiles('#welcomeFile',{name:'welcome'+i+'.wav',mimeType:'audio/wav',buffer:wav(duration)});
   await p.check('#welcomeRights');await click('saveWelcomeClip')
 };
 await edit();await p.selectOption('#welcomeSource','recorded');
 assert(await p.isDisabled('#welcomeNow'));
 await add(0,11);await wait(p,'welcomeSaved','10 秒');assert(await p.isDisabled('#welcomeNow'));
 await add(0,1.5);await wait(p,'welcomeTitle','1 句原声');
 await add(1,1.5);await wait(p,'welcomeTitle','2 句原声');
 await p.selectOption('#host','shanlan');await wait(p,'welcomeActor','山岚');
 assert(!await p.textContent('#welcomeChoices')&&await p.isDisabled('#welcomeNow'));
 await p.selectOption('#host','wanzhou');await wait(p,'welcomeTitle','2 句原声');
 assert.equal(await p.locator('#welcomeChoices input:checked').count(),2);
 const choices=p.locator('#welcomeChoices label');
 await choices.first().locator('input').uncheck();await wait(p,'welcomeTitle','1 句原声');
 assert.equal(await p.locator('#welcomeChoices input:checked').count(),1);
 assert((await choices.first().textContent()).startsWith(lines[0]));
 assert((await choices.last().textContent()).startsWith('1 · '+lines[1]));
 await choices.first().locator('span').click();await wait(p,'welcomeTitle','2 句原声');
 assert((await choices.first().textContent()).startsWith('2 · '+lines[0]));
 await edit();await p.waitForFunction(()=>document.querySelector('#welcomeChoices label')?.textContent.startsWith('1 · '));
 await click('welcomeEnabled');
 await p.reload();await wait(p,'welcomeTitle','2 句原声');
 await edit();
 assert.equal(await p.inputValue('#welcomeSource'),'recorded');
 assert.equal(await p.locator('#welcomeChoices input:checked').count(),2);
 assert((await p.textContent('#welcomeChoices')).startsWith('1 · '+lines[1]));
 if(controls){
   await p.click('[data-script=end]');await p.check('#autoCue');
   await p.click('[data-script=answer]');
   await p.fill('#scriptLines',(await p.inputValue('#scriptLines'))+'\n好好休息，明天见。');
   consent='与默认内容相同';await click('clearDefaults');
   assert.equal(consent,'');
   assert.equal(await p.inputValue('#scriptLines'),'好好休息，明天见。');
   assert.equal(await p.locator('#ruleList .ruleGrid').count(),0);
   assert.equal(await p.inputValue('#welcomeLines'),'');
   assert.equal(await p.locator('#welcomeChoices input:checked').count(),2);
   await p.click('[data-script=end]');
   assert.equal(await p.inputValue('#scriptLines'),'');
   assert(!await p.isChecked('#autoCue'));
   await p.fill('#scriptLines','听到这里，晚安。');
   await p.check('#autoCue');
   consent='清空「结束语」';await click('clearLines');
   assert.equal(consent,'');assert(!await p.isChecked('#autoCue'));
   await p.selectOption('#welcomeSource','local');
   await click('defaultLines');assert.equal((await p.inputValue('#welcomeLines')).split('\n').length,5);
   consent='清空欢迎文字';await click('clearWelcome');
   assert.equal(consent,'');assert.equal(await p.inputValue('#welcomeLines'),'');
   await p.uncheck('#allowWindowsVoice');
   assert.equal(await p.inputValue('#welcomeSource'),'recorded');
   await p.check('#welcomeEnabled');
   await click('interactionRules');
   assert(!await p.isChecked('#interactionWindowsVoice'));
   await p.check('#entryEnabled');
   for(const id of ['idleEnabled','shortName','useModel'])assert(await p.isDisabled('#'+id));
   await click('closeInteraction');
   await p.reload();await wait(p,'welcomeTitle','2 句原声');
   assert(!await p.isChecked('#allowWindowsVoice'));
   assert.equal(await p.inputValue('#welcomeLines'),'');
   assert.equal(await p.locator('#ruleList .ruleGrid').count(),0);
   await p.click('[data-script=end]');assert.equal(await p.inputValue('#scriptLines'),'');
   await p.click('[data-script=answer]');assert.equal(await p.inputValue('#scriptLines'),'好好休息，明天见。');
   assert(await p.isDisabled('#tryLine'));assert(await p.isDisabled('#quickLocal'));
   await edit();assert(await p.isDisabled('#welcomeSource option[value="local"]'));
   await p.locator('#scriptDesk').screenshot({path:fileURLToPath(new URL('controls.png',proof))});
   console.log('PASS presets removed without changing recordings or custom text, Huihui off survives reload, no local trial, idle chat or nickname TTS')
 }
 for(const width of [360,1366]){
   await p.setViewportSize({width,height:850});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'recording overflow '+width)
 }
 await p.locator('#welcomeDesk').screenshot({path:fileURLToPath(new URL('voice.png',proof))});
 await click('welcomeNow');await wait(p,'toast','正在本机试听');
 await click('pickStory');await p.setInputFiles('#files',{name:'声音测试.wav',mimeType:'audio/wav',buffer:wav(14)});
 await p.click('#storyAdvanced summary');await p.fill('#marks','3,6,9,12');await p.check('#rights');await click('importUse');
 await wait(p,'now','第 1 / 5');await click('play');await wait(p,'play','暂停');
 for(const line of [lines[1],lines[0],lines[1]]){
   await click('welcomeNow');await wait(p,'welcomeStatus','正在欢迎 · '+line);await wait(p,'phase','定时欢迎');
   await p.waitForFunction(async text=>{
     const v=await (await fetch('/api/view')).json();
     return v.live&&v.frame?.caption===text&&v.frame?.source==='欢迎语 · 预录原声'
   },line);
   await wait(p,'phase','故事播放')
 }
 if(controls){
   await click('play');await wait(p,'play','继续');
   consent=lines[1];await p.locator('#welcomeChoices .clipDelete').first().click();
   await wait(p,'welcomeTitle','1 句原声');assert.equal(consent,'');
   await p.reload();await wait(p,'welcomeTitle','1 句原声');await edit();
   assert(!(await p.textContent('#welcomeChoices')).includes(lines[1]));
   assert((await p.textContent('#welcomeChoices')).includes(lines[0]));
   consent=lines[0];await p.locator('#welcomeChoices .clipDelete').click();
   await wait(p,'welcomeTitle','0 句原声');assert.equal(consent,'');
   await p.reload();await wait(p,'welcomeTitle','0 句原声');
   assert(await p.isDisabled('#welcomeNow'));assert.equal(await p.inputValue('#welcomeSource'),'recorded');
   assert(!await p.isChecked('#allowWindowsVoice'));assert.equal(await p.locator('#welcomeChoices label').count(),0);
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('nightdesk-welcome-01')).selected.length),0);
   await click('interactionRules');await p.check('#interactionWindowsVoice');await click('closeInteraction');
   assert(await p.isChecked('#allowWindowsVoice'));await p.reload();await p.waitForSelector('#quickPair:enabled');
   assert(await p.isChecked('#allowWindowsVoice'));assert.equal(await p.inputValue('#welcomeLines'),'');
   console.log('PASS deleting current and final welcome removes selected IDs and disk copies after reload, re-enabling does not restore deleted text or clips')
 }
 assert.deepEqual(external,[]);assert.deepEqual(faults,[]);
 await click('stop');console.log('two recorded greetings, validation, actor isolation, deselect/reselect, reload, preview, A/B/A at real pauses, no provider or synthesis calls')
}catch(e){
 if(p){console.error('recorded status',await p.evaluate(()=>['phase','welcomeStatus','welcomeSaved','welcomeActor','welcomeChoices'].map(id=>document.getElementById(id)?.textContent)),faults);
 await p.screenshot({path:fileURLToPath(new URL('failure.png',proof))})}
 throw e
}finally{await browser.close();server.closeAllConnections();server.close()}
