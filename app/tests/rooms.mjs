import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{}),args:['--no-first-run','--disable-sync','--mute-audio','--disable-background-networking','--disable-gpu','--disable-background-timer-throttling']});
const context=await browser.newContext({viewport:{width:1366,height:850},locale:'zh-CN'});
const faults=[];
await context.route('**/*',route=>/^http:\/\/127\.0\.0\.1:\d+\//.test(route.request().url())?route.continue():route.abort());
const startPage=async server=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const p=await context.newPage();p.setDefaultTimeout(25000);
 p.on('pageerror',e=>faults.push(e.message));
 p.on('dialog',async d=>{faults.push('dialog');await d.dismiss()});
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.waitForSelector('#quickPair:enabled');
 return p
};
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
const proof=await mkdtemp(join(tmpdir(),'room-check-'));
const server=makeServer({roleFolder:join(proof,'library'),clips:()=>null,art:()=>null,roleSample:join(process.cwd(),'..','角色包示例','栖月·窗边夜读.ndrole')});
const wav=(seconds=4.5)=>{
 const sr=24000,b=Buffer.alloc(Math.floor(sr*seconds)*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round(4200*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
 return b
};
let p;
try{
 console.log('UI tests',proof);
 p=await startPage(server);
 const click=id=>p.click('#'+id),choose=(id,v)=>p.selectOption('#'+id,v);
 const wait=(id,t)=>p.waitForFunction(([id,t])=>document.getElementById(id).textContent.includes(t),[id,t]);
 const grab=async name=>{
   await p.waitForSelector('#toast',{state:'hidden'});await p.evaluate(()=>window.scrollTo(0,0));
   await p.screenshot({path:join(proof,name+'.png')})
 };
 const fit=async width=>{
   await p.setViewportSize({width,height:960});
   assert.deepEqual(await p.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth,document.querySelector('#rooms').scrollWidth<=document.querySelector('#rooms').clientWidth+1]),[true,true],'room overflow '+width)
 };
 const rows=p.locator('.accountRow'),aliases=rows.locator('input');
 const add=async name=>{
   await click('pickStory');await p.setInputFiles('#files',{name:name+'.wav',mimeType:'audio/wav',buffer:wav(9)});
   await p.check('#rights');await click('importUse');await wait('title',name)
 };
 await click('openRooms');await p.click('#commonProgram .loadRoom');await p.waitForSelector('#files');
 await p.click('[data-tab=home]');
 await add('雨夜的书店');await add('月光下的信');
 await choose('liveShape','landscape-720');
 await click('openChannelSetup');await choose('platformTarget','bilibili');await wait('channelStep','直播姬');
 assert.equal(await p.getAttribute('#officialTool','href'),'https://live.bilibili.com/');
 assert.equal(await p.inputValue('#channelShape'),'landscape-720');
 await click('channelHome');
 await click('openRooms');await wait('roomSummary','3 个平台');assert.equal(await rows.count(),3);
 await p.locator('#commonProgram select').first().selectOption({label:'月光下的信'});
 const network=[];p.on('request',req=>{const path=new URL(req.url()).pathname;if(path.startsWith('/api/')&&!['/api/frame','/api/assist/status'].includes(path))network.push(path)});
 const testRoute=async (index,expected)=>{
   await p.selectOption('#testSource',{index});
   await p.fill('#testComment','今晚有雨声吗');
   await p.click('#roomTest button');await wait('routeResult',expected);
   assert((await p.textContent('#routeResult')).includes('就让雨声'));
   assert.equal(await p.textContent('#preview'),'')
 };
 await aliases.nth(0).fill('夜读一台');await aliases.nth(1).fill('听雨小站');await aliases.nth(2).fill('晚安故事');
 await testRoute(1,'B 站 · 02 听雨小站');await wait('routeResult','3 个账号都会听到');
 await fit(1440);await p.waitForTimeout(350);
 const aspect=()=>p.locator('.screenMat').evaluate(n=>n.clientWidth/n.clientHeight);
 assert(Math.abs(await aspect()-16/9)<.02);
 await grab('shared');
 await choose('roomCount','5');assert.equal(await rows.count(),5);
 await aliases.nth(4).fill('五号测试');await testRoute(4,'B 站 · 05 五号测试');
 await choose('roomCount','2');assert.equal(await rows.count(),2);
 await rows.nth(1).locator('select').selectOption('douyin');await wait('roomSummary','至少两个平台');
 await rows.nth(1).locator('select').selectOption('wechat');await wait('roomSummary','2 个平台');
 await choose('roomCount','5');assert.equal(await aliases.nth(4).inputValue(),'五号测试');
 for(const width of [320,390,768,1000,1366])await fit(width);
 await click('singleRoute');assert.equal(await p.inputValue('#roomPlatform'),'douyin');
 await choose('roomCount','5');await choose('roomShare','split');assert.equal(await rows.count(),5);
 await aliases.nth(0).fill('松风书屋');await aliases.nth(1).fill('月亮邮局');await aliases.nth(2).fill('岛上夜话');
 await rows.nth(1).locator('select').first().selectOption({label:'雨夜的书店'});
 await rows.nth(1).locator('select').last().selectOption('shanlan');
 await testRoute(1,'仅 抖音 · 02 月亮邮局 的独立音轨');
 await p.fill('#testComment','https://invalid.example/');await p.click('#roomTest button');await wait('routeResult','未通过');
 assert(!(await p.textContent('#routeResult')).includes('月亮邮局'));
 for(const width of [320,390,768,1024,1440]){
   await fit(width);if(width===390)await grab('mobile')
 }
 await fit(1440);await p.setViewportSize({width:1440,height:1110});await testRoute(1,'月亮邮局');await grab('split');
 await choose('roomShare','shared');await testRoute(1,'5 个账号都会听到');
 await choose('roomShare','split');assert.equal(await rows.nth(1).locator('select').last().inputValue(),'shanlan');
 for(const name of ['bilibili','wechat']){
   await choose('roomPlatform',name);assert.equal(await aliases.nth(0).inputValue(),'');
   await aliases.nth(0).fill(name==='wechat'?'微信一台':'B站一台')
 }
 await choose('roomPlatform','douyin');assert.equal(await aliases.nth(1).inputValue(),'月亮邮局');
 await click('crossRoute');assert.equal(await aliases.nth(4).inputValue(),'五号测试');
 await click('singleRoute');await wait('roomSaveState','已保存');
 assert.deepEqual(network,[]);
 assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem('nightdesk-rooms-01')),/雨声吗|就让雨声|invalid|token|apiKey|password|录音|\.wav/);
 await p.reload();await p.waitForSelector('#quickPair:enabled');await wait('roomSaveState','已读取');
 assert.equal(await p.inputValue('#platformTarget'),'bilibili');assert.equal(await p.inputValue('#liveShape'),'landscape-720');
 assert.equal(await p.inputValue('#roomShare'),'split');assert.equal(await aliases.nth(1).inputValue(),'月亮邮局');
 assert.equal(await p.inputValue('#testComment'),'');assert.equal(await p.isVisible('#routeResult'),false);
 await rows.nth(1).locator('button').click();
 await wait('title','雨夜的书店');assert.equal(await p.inputValue('#host'),'shanlan');
 await wait('phase','已暂停');await click('play');await wait('phase','故事播放');
 await click('openRooms');await rows.first().locator('button').click();await wait('toast','请先暂停');
 assert.equal(await p.inputValue('#host'),'shanlan');await click('drawerStop');await wait('phase','急停锁定');assert.deepEqual(faults,[]);
 console.log('PASS local only, 3 platforms, independent presets, 2–5 accounts, text/audio routes, blocked content, redaction, reload, cue & busy state, responsive layout')
}catch(e){if(p){console.log('page faults',faults);await p.screenshot({path:join(proof,'fail.png')})}throw e}
finally{await browser.close();server.close();server.closeAllConnections()}
