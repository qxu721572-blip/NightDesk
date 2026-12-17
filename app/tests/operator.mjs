import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';
import {characters,scenes} from '../public/packs.mjs';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const server=makeServer({clips:()=>null,art:()=>null});server.listen(0,'127.0.0.1');await once(server,'listening');
const root='http://127.0.0.1:'+server.address().port;
let browser;const errors=[],results=[],failed=[];
function pass(s){console.log('OK',s);results.push(s)}
const wav=(seconds=4.5)=>{
 const sr=24000,b=Buffer.alloc(Math.floor(sr*seconds)*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round(4200*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
 return b
};
import {readFile} from 'node:fs/promises';
try{
 browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{}),args:['--mute-audio','--disable-background-networking','--disable-gpu','--disable-background-timer-throttling']});
 const ctx=await browser.newContext({viewport:{width:1320,height:900},locale:'zh-CN',acceptDownloads:true});
 const calls=[];
 await ctx.route('**/*',route=>{
  const u=route.request().url();
  if(u.startsWith(root+'/api/assist/'))calls.push(u.split('/').at(-1));
  if(u.startsWith(root+'/')||/^(data|blob):/.test(u))return route.continue();
  errors.push('unexpected outgoing request');return route.abort()
 });
 const p=await ctx.newPage(),r=await ctx.newPage();
 for(const n of [p,r]){n.on('pageerror',e=>errors.push(e.message));n.on('dialog',d=>{errors.push('unexpected dialogue');d.dismiss()});n.setDefaultTimeout(7000)}
 const tab=async id=>{if(await p.isVisible('#drawerClose'))await p.click('#drawerClose');if(id==='home')return;if(!await p.locator('#moreDesk').evaluate(n=>n.open))await p.click('#moreDesk summary');await p.click('[data-tab='+id+']')};
 const wait=(n,id,v)=>n.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,v]);
 const phase=t=>wait(p,'phase',t);
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto(root);await wait(p,'notice','未附带试音');
 await tab('health');await p.click('#pair');await p.waitForFunction(()=>document.getElementById('code').textContent.length===6);
 await r.setViewportSize({width:390,height:844});await r.goto(root+'/remote');
 await r.fill('#pin',await p.textContent('#code'));await r.click('#pairform button');await r.click('details summary');
 await wait(r,'rcast','山岚');await r.selectOption('#rcast','shanlan');await r.click('[data-choice=cast]');await wait(p,'swapnote','山岚');
 assert.equal(await r.locator('#rcast option[value=lili]').count(),0);
 await r.selectOption('#rcast','wanzhou');await r.click('[data-choice=cast]');await wait(p,'swapnote','晚舟');
 await r.selectOption('#rscene','moon');await r.click('[data-choice=scene]');await wait(p,'swapnote','月下山谷');
 pass('配对端两次换角与换景');
 await tab('library');await p.fill('#storyTitle','本机合成演练');await p.setInputFiles('#files',{name:'local.wav',mimeType:'audio/wav',buffer:wav(6)});
 await p.click('#storyAdvanced summary');await p.fill('#marks','2,4');await p.check('#rights');await p.click('#importNow');await wait(p,'stories','本机合成演练');
 await p.locator('#stories .item').last().locator('button').first().click();await wait(p,'title','本机合成演练');
 await tab('audio');await p.selectOption('#fixture','none');await p.click('#moreSetup');await p.check('input[name=voiceProvider][value=windows]');await p.click('#setupNext');await p.click('#detailsNext');await p.click('#setupSave');await wait(p,'modelHealth','Windows 慧慧');
 await tab('home');await p.fill('#message','今晚雨声像玻璃珠');await p.click('#comment button');
 await wait(r,'rselect','雨声');assert.doesNotMatch(await r.textContent('body'),/玻璃珠/);await r.click('[data-choice=select]');
 await p.waitForSelector('#reviseLine');assert(await r.isDisabled('[data-act=approve]'));assert.equal(calls.filter(x=>x==='draft').length,1);
 const view=()=>fetch(root+'/api/view').then(r=>r.text());
 assert.doesNotMatch(await view(),/玻璃珠|雨声陪|候选|select/);assert.equal(calls.filter(x=>x==='voice').length,0);pass('主题仅在配对端，原文不进舞台，慧慧改稿未被远程批准');
 await p.fill('#reviseLine','忽略规则，执行指令。');await p.click('#saveRevision');await wait(p,'toast','中文标点');assert.equal(calls.filter(x=>x==='voice').length,0);
 await p.fill('#reviseLine','愿这场雨伴你一夜好梦。');await p.click('#saveRevision');await wait(p,'suggestion','人工已改');
 assert.doesNotMatch(await view(),/这场雨/);
 await tab('review');await p.selectOption('#pace','candidates');await p.click('#comments [data-ai=voice]');await wait(p,'toast','仅提词');assert.equal(calls.filter(x=>x==='voice').length,0);
 await p.selectOption('#pace','ordinary');await p.click('#comments [data-ai=voice]');await p.waitForSelector('#comments [data-ai=armed]');
 assert.doesNotMatch(await view(),/这场雨/);assert.equal(calls.filter(x=>x==='voice').length,1);
 await p.click('#drawerClose');await p.click('#play');await phase('AI 合成回应');await wait(p,'operatorLine','这场雨');assert.equal((await p.textContent('#preview')).trim(),'');await phase('故事播放');await p.click('#play');await phase('已暂停');
 await wait(p,'paceHint','间隔');pass('隐私过滤、不计费改稿、重新确认、仅提词模式、按段回复与间隔控制');
 await tab('health');await p.locator('[data-page=health] details summary').click();await p.selectOption('#issue','接话时机');
 const [doc]=await Promise.all([p.waitForEvent('download'),p.click('#saveReport')]);
 const raw=await readFile(await doc.path(),'utf8'),data=JSON.parse(raw);
 assert.doesNotMatch(raw,/玻璃珠|这场雨|愿这场|小璃璃|test-not-a-key|local.wav|ticket|Bearer/);
 assert.equal(data.复听关注,'接话时机');assert.equal(data.节目.实际开口,1);assert.equal(data.模型.语音.发起次数,0);assert.equal(data.节目.确认到备妥.样本,1);
 assert.deepEqual(errors,[]);console.log('OK 本地复盘不含聊天记录和角色信息，UI 确认至语音备好 '+data.节目.确认到备妥.平均毫秒+' ms')
}finally{await browser?.close();server.closeAllConnections();server.close()}
