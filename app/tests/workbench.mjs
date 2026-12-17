// Isolated role storage and browser profile, real application, local media and speech.
// Only the shared-window input is synthesized. The Windows reader processes the pixels.
import {makeServer} from '../server.mjs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const lib=await mkdtemp(join(tmpdir(),'workbench-'));
let flashes=0;
const server=makeServer({attention:()=>flashes++,roleFolder:join(lib,'actors'),clips:()=>null,art:()=>null,
  roleSample:join(process.cwd(),'..','角色包示例','栖月·窗边夜读.ndrole')});
const browser=await chromium.launch({headless:true,executablePath:process.env.STORY_CHROME,args:['--no-first-run','--disable-background-networking','--mute-audio','--disable-sync','--disable-gpu','--disable-background-timer-throttling']});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const viewport={width:1680,height:1050};
let page=await browser.newPage({viewport,locale:'zh-CN'}),expected='';
const faults=[],calls=[];
async function instrument(){
page.setDefaultTimeout(12500);
if(!process.argv.includes('--modes'))await page.addInitScript(()=>{
 if(location.protocol!=='http:'||localStorage.getItem('nightdesk-view-05'))return;
 localStorage.setItem('nightdesk-view-05','pro');localStorage.setItem('nightdesk-chat-taught-05','yes')
});
page.on('pageerror',e=>{faults.push(e.message);console.log('Page error',e.message)});
page.on('dialog',d=>{
 if(expected&&d.message().includes(expected)){expected='';return d.accept()}
 faults.push('unexpected dialog');d.dismiss()
});
await page.route('**/*',async route=>{
 const uri=route.request().url();
 if(uri.startsWith(origin+'/')||/^(blob|data):/.test(uri))return route.continue();
 faults.push('external request');return route.abort()
});
page.on('request',req=>{
 const path=new URL(req.url()).pathname;
 if(path.startsWith('/api/desktop/')||path.startsWith('/api/assist/'))calls.push(path)
});
}
await instrument();
await page.addInitScript(()=>{
 if(location.protocol!=='http:')return;
 const canvas=document.createElement('canvas'),pen=canvas.getContext('2d');
 canvas.width=490;canvas.height=460;
 window.messages=(lines=[])=>{
   pen.fillStyle='#16191f';pen.fillRect(0,0,490,460);
   pen.font='bold 23px Microsoft YaHei';pen.fillStyle='white';pen.fillText('互动消息区',18,54);
   pen.font='24px Microsoft YaHei';
   lines.forEach((text,i)=>{
     if(text.startsWith('礼物行|')){pen.fillStyle='white';pen.fillText(text.slice(4),22,128+56*i);return}
     pen.fillStyle='#83d8e6';pen.fillText(['蓝天','小桃','流星','白云'][i]+'：',22,128+56*i);
     pen.fillStyle='white';pen.fillText(text,94,128+56*i)
   })
 };
 Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async()=>{
   const stream=canvas.captureStream(3),track=stream.getVideoTracks()[0];window.testTrack=track;track.getSettings=()=>({displaySurface:'window'});
   const pulse=setInterval(()=>{if(track.readyState==='ended')clearInterval(pulse);else{pen.fillRect(0,0,1,1);track.requestFrame()}},200);
   return stream
 }})
});
const click=id=>page.locator('#'+id).click(),fill=(id,v)=>page.fill('#'+id,v);
const wait=(id,text,timeout=12500)=>page.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,text],{timeout});
const ready=async()=>{await page.waitForSelector('#quickPair:enabled');await page.waitForSelector('#roleCards .roleCard')};
const cast=async id=>page.click('[data-actor="'+id+'"]');
const shot=async(name,reset=true)=>{
 if(reset)await page.evaluate(()=>window.scrollTo(0,0));
 await page.mouse.move(1,1);await page.screenshot({path:join(lib,name+'.png')})
};
const source=async n=>page.selectOption('#chatRoom',{index:n});
const manual=async word=>{await fill('message',word);await page.click('#comment button')};
const wav=(name,sec=6,tone=240)=>{
 const rate=24000,b=Buffer.alloc(rate*sec*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<sec*rate;i++)b.writeInt16LE(Math.round((4900+3200*Math.sin(i/130))*Math.sin(i/rate*2*Math.PI*tone)),44+i*2);
 return {name:name+'.wav',mimeType:'audio/wav',buffer:b}
};
async function upload(files,kind,caption){
 await page.setInputFiles('#assetFiles',files);
 await page.waitForSelector('#deskDialog[open]');
 if(kind)await page.selectOption('#assetUse',kind);
 if(kind==='phrase')await fill('phraseLine',caption);
 if(kind==='join')await fill('assetTitle',caption);
 await page.check('#assetRights');await click('sheetApply');
 await page.waitForSelector('#deskDialog',{state:'hidden'})
}
async function readScript(name,value,group){
 await page.setInputFiles('#scriptFile',{name,mimeType:'text/plain',buffer:Buffer.from(value)});
 await page.waitForSelector('#deskDialog[open]');if(group)await page.selectOption('#importCategory',group);
 await click('sheetApply');await page.waitForSelector('#deskDialog',{state:'hidden'})
}
async function run(){
 console.log('Workbench evidence',lib);
 await page.goto(origin);
 if(process.argv.includes('--modes')){
   const {checkModes}=await import('./modes.mjs');
   return checkModes({page,click,upload,wav,wait,faults,calls,shot})
 }
 await ready();
 if(process.argv.includes('--interaction')){
   const {checkInteraction}=await import('./on-air.mjs');
   return checkInteraction({page,click,upload,wav,wait,faults,calls,shot})
 }
 if(process.argv.includes('--cycle')){
   const {checkCycles}=await import('./scene-cycle.mjs');
   return checkCycles({page,click,upload,wav,wait,faults,calls,shot})
 }
 if(process.argv.includes('--scenes')){
   const {checkScenes}=await import('./scenes.mjs');
   return checkScenes({page,upload,wav,click,wait,calls,faults,shot,lib,accept:text=>{expected=text}})
 }
 if(process.argv.includes('--soak')||process.argv.includes('--soak-smoke')){
   const {soak}=await import('./stability.mjs');
   await soak({page,upload,wav,click,wait,calls,faults,shot,seconds:process.argv.includes('--soak')?7260:70});
   assert.deepEqual(faults,[]);return
 }
 if(process.argv.includes('--alerts')){
   const {checkAlerts}=await import('./host-alerts.mjs');
   await checkAlerts({page,lib,ready,upload,wav,manual,click,wait,shot,calls,flashes:()=>flashes});
   assert.deepEqual(faults,[]);return
 }
 assert.equal(await page.locator('#roleCards .roleCard').count(),3);
 assert.equal(await page.locator('#ruleList input').count(),3);
 assert.equal(await page.textContent('#preview'),'');
 for(const [width,height] of [[320,720],[390,844],[768,1024],[1050,800],[1120,768],[1366,768],[1920,1080]]){
   await page.setViewportSize({width,height});
   await page.waitForTimeout(100);
   const state=await page.evaluate(()=>{
     const svg=document.querySelector('#preview svg').getBoundingClientRect();
     const roles=document.querySelector('#roleCards'),end=roles.getBoundingClientRect().bottom;
     return [document.documentElement.scrollWidth<=innerWidth,svg.width>40&&svg.height>75,roles.querySelector('strong').getBoundingClientRect().bottom<end]
   });
   assert.deepEqual(state,[true,true,true],'layout '+width)
 }
 await page.setViewportSize({width:1680,height:1050});
 await cast('shanlan');await wait('characterTitle','山岚');
 await click('editProfile');await fill('personaNote','轻声读故事，喜欢收集温暖的细节。');await fill('profileHello','晚上好，老地方见。');await click('sheetApply');
 await wait('profileText','轻声读故事');
 await click('previewActor');await page.waitForSelector('#watchAsset svg');
 await page.click('#motionTabs [data-slot=page]');
 assert.equal(await page.getAttribute('#watchAsset .portrait','data-action'),'page');await click('dismissSheet');
 const png=await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=800;c.height=450;const g=c.getContext('2d');
   g.fillStyle='#503080';g.fillRect(0,0,c.width,c.height);return c.toDataURL('image/png').split(',')[1]
 });
 await upload({name:'暮色.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.waitForSelector('#preview img.stillVisual');const picture=await page.inputValue('#host');assert.match(picture,/^pic-/);
 assert.equal(await page.getAttribute('#preview','data-wide'),'true');
 await page.reload();await ready();await page.waitForSelector('#preview img.stillVisual');
 assert.equal(await page.inputValue('#host'),picture);
 await cast('shanlan');await wait('profileText','轻声读故事');
 assert.equal(await page.textContent('#preview'),'');
 console.log('PASS viewport, blank canvas text, still image + profile restore, cast selection');
 await upload([wav('晚风与灯塔',20),wav('月光列车',6,340),wav('森林来信',7,300)],'separate');
 await wait('queueCount','3 篇');
 const queue=()=>page.locator('#queueRail b').allTextContents();
 const initial=await queue();
 const promote=initial[2];
 await page.locator('#assetRows .assetLabel').filter({hasText:promote}).click();
 await fill('itemWeight','12');await fill('tagLabel','夜航');await click('sheetApply');await click('sortByWeight');
 assert.deepEqual(await queue(),[initial[0],initial[2],initial[1]]);
 await fill('assetSearch','夜航');assert.equal(await page.locator('#assetRows .assetRow').count(),1);
 await page.click('#assetRows .assetOps button:first-child');await page.waitForSelector('#stopListen:visible');await click('stopListen');
 await fill('assetSearch','');
 await upload(wav('雨幕',3,180),'music');await wait('shelfInfo','雨幕');
 assert(!(await page.textContent('#stories')).includes('雨幕'));
 await upload(wav('小狐狸',1,350),'phrase','小狐狸已经睡着啦。');await wait('quickPhrases','小狐狸');
 await readScript('转场.txt','月光洒在小路上。\n小狐狸推开门。','bridge');
 assert((await page.inputValue('#scriptLines')).includes('小狐狸推开门'));
 await readScript('词库.csv','关键词,回复,优先级\n星光 / 星星,希望这束星光可以陪着你。,20');
 await wait('ruleList','星光');assert.equal(await page.locator('#ruleList input:checked').count(),0);
 await page.locator('#ruleList button').first().click();
 await page.selectOption('#ruleRoom',{index:2});
 await page.check('#ruleOn');await click('sheetApply');await wait('ruleState','1 / 4');
 await source(0);await manual('今晚有星光吗');
 await source(1);await manual('今晚有星光吗');
 await wait('count','2 组');await wait('suggestion','命中');
 assert.equal(await page.locator('#inbox .entry').count(),2);
 await page.locator('#inbox .entry').last().click();assert(!(await page.textContent('#suggestion')).includes('命中'));
 await page.locator('#inbox .entry').first().click();await wait('routeDetail','B 站');
 await manual('加微信手机号');await wait('count','拦截 1');
 assert(!(await page.textContent('#inbox')).includes('手机号'));
 await page.reload();await ready();await wait('queueCount','3 篇');await wait('shelfInfo','雨幕');await wait('ruleState','1 / 4');
 assert.equal(await page.inputValue('#chatRoom'),'cross-02@bilibili');
 assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('今晚有星光吗'));
 assert.deepEqual(await queue(),[initial[0],initial[2],initial[1]]);
 assert.equal(await page.locator('#inbox .entry').count(),0);
 console.log('PASS file import, queue weights, filtering, music, voice binding, TXT/CSV, scoped rules & no comment storage');
 await upload([wav('第一段',10),wav('第二段',7)],'join','星星邮局');
 await wait('title','星星邮局');
 await page.evaluate(()=>messages(['晚上好']));
 await click('choosePanel');await click('confirmPanel');await wait('lastRead','已有');await wait('phase','故事播放');
 assert.equal(await page.isDisabled('#chatRoom'),true);
 await page.evaluate(()=>messages(['晚上好','想听雨声','星光']));
 await wait('readList','星光');await wait('answerLine','希望这束星光');
 await wait('routeDetail','B 站');await wait('routeDetail','星光');
 assert.equal(await page.textContent('#preview'),'');
 await page.waitForSelector('#toast',{state:'hidden'});await shot('routing');
 await wait('events','REPLY_FINISH',24000);await wait('now','第 2 / 2');
 assert.equal((await page.textContent('#events')).split('REPLY_START').length-1,1);
 assert.equal(calls.filter(p=>p==='/api/desktop/answer').length,0);
 assert.equal(calls.filter(p=>p==='/api/desktop/welcome').length,1);
 await click('endReader');await page.waitForSelector('#chatRoom:enabled');
 await click('play');await wait('phase','已暂停');
 assert.equal(await page.locator('#readList li').count(),0);
 console.log('PASS Windows OCR on a synthetic window, one local rule before provider, Huihui voice, exact pause and resume');
 await page.reload();await ready();
 await click('addRule');await fill('ruleWords','狐狸');await page.selectOption('#ruleType','recording');
 await page.selectOption('#ruleTarget',{label:'小狐狸已经睡着啦。'});await click('sheetApply');await wait('ruleList','狐狸');
 await page.click('[data-go=show]');await page.locator('#segments .item').first().locator('button').click();
 await page.click('#topBar .brand');await click('play');await wait('phase','故事播放');
 await manual('狐狸去哪里了');await wait('suggestion','执行规则');
 await page.getByRole('button',{name:'执行规则',exact:true}).click();await wait('events','REPLY_ARM');
 await wait('phase','预录短句',16000);await wait('events','REPLY_FINISH');
 assert.equal(calls.filter(p=>p==='/api/desktop/welcome').length,1);
 await click('stop');await wait('phase','急停锁定');await page.reload();await page.waitForSelector('#roleCards .roleCard');
 await wait('phase','急停锁定');assert(await page.isDisabled('#quickPair'));assert.equal(await page.isEnabled('#choosePanel'),false);
 assert.deepEqual(faults,[]);
 assert.equal(calls.filter(p=>p.startsWith('/api/assist/')&&!p.endsWith('/status')).length,0);
 console.log('PASS recorded action, no TTS or assistant calls for the clip, latched stop, no external requests');
 await click('play');await wait('phase','已暂停');
 const drop=wav('飞鸟图书馆',8);
 await page.evaluate(({name,data})=>{
   const transfer=new DataTransfer();
   transfer.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name,{type:'audio/wav'}));
   for(const type of ['dragover','drop'])document.getElementById('assetDrop').dispatchEvent(new DragEvent(type,{dataTransfer:transfer,bubbles:true,cancelable:true}))
 },{name:drop.name,data:drop.buffer.toString('base64')});
 await page.selectOption('#assetUse','store');await page.check('#assetRights');await click('sheetApply');
 await wait('assetRows','飞鸟图书馆');assert(!(await queue()).includes('飞鸟图书馆'));
 await page.locator('#assetRows .assetRow').filter({hasText:'飞鸟图书馆'}).getByRole('button',{name:'选用',exact:true}).click();
 await wait('title','飞鸟图书馆');
 const picker=page.waitForEvent('filechooser');await page.locator('#queueRail .addQueue').click();
 await (await picker).setFiles([wav('03-星光',6),wav('02-晨曦',10),wav('01-小路',6)]);
 await page.waitForSelector('#deskDialog[open]');assert.equal(await page.inputValue('#assetUse'),'append');
 await page.check('#assetRights');await click('sheetApply');await page.waitForSelector('#deskDialog',{state:'hidden'});
 assert.equal(await page.textContent('#title'),'飞鸟图书馆');
 await click('queueNext');await wait('title','01-小路');await wait('phase','已暂停');
 assert.deepEqual((await queue()).slice(-3),['01-小路','02-晨曦','03-星光']);
 await click('play');await wait('phase','故事播放');await click('queueNext');
 await wait('title','02-晨曦');await wait('phase','故事播放');await click('play');await wait('phase','已暂停');
 console.log('PASS real file drop processing, direct selection, numeric ordering, on-air next story');
 await cast(picture);await page.waitForSelector('#preview img.stillVisual');
 await click('deskExtras');await page.click('[data-tab=save]');
 const download=page.waitForEvent('download');expected='私人备份';await click('saveAll');
 const bytes=await readFile(await (await download).path()),backup=JSON.parse(bytes);
 assert.equal(backup.photos.length,1);
 assert.equal(backup.recordings.filter(r=>r.kind==='background-audio').length,1);
 assert(!JSON.stringify(backup).includes('今晚有星光吗'));
 await page.goto('about:blank');await page.close();
 page=await browser.newPage({viewport,locale:'zh-CN'});await instrument();
 await page.goto(origin);await ready();await click('deskExtras');await page.click('[data-tab=save]');
 assert.equal(await page.locator('#roleCards .roleCard').count(),3);
 expected='恢复节目单';
 await page.setInputFiles('#restoreFile',{name:'恢复.json',buffer:bytes,mimeType:'application/json'});await click('restoreGo');
 await wait('title','02-晨曦');await wait('phase','已暂停');await page.click('#topBar .brand');
 await page.waitForSelector('#preview img.stillVisual');assert.equal(await page.inputValue('#host'),picture);
 assert(!(await page.textContent('#stories')).includes('雨幕'));
 const music=page.locator('#assetRows .assetRow').filter({hasText:'雨幕'});
 await music.getByRole('button',{name:'作背景'}).click();await wait('shelfInfo','雨幕');
 await page.reload();await ready();await wait('shelfInfo','雨幕');await wait('title','02-晨曦');
 assert.equal(await page.inputValue('#host'),picture);
 console.log('PASS full backup to an empty profile, restored picture, music, progress and originals');
 await page.click('[data-script=bridge]');await fill('scriptLines','让我们继续听。');await page.check('#autoCue');
 await page.click('[data-script=end]');await fill('scriptLines','愿你好梦。');await page.check('#autoCue');
 await page.getByRole('button',{name:'移出队列 03-星光'}).click();
 await click('play');await wait('phase','故事播放');await wait('pendingSlot','待播结束语');
 await page.getByRole('button',{name:'加入播放队列 03-星光'}).click();
 await wait('events','CANCEL_REPLY');await wait('pendingSlot','待播转场');
 await wait('routeDetail','让我们继续听。');
 await wait('title','03-星光',17000);await wait('pendingSlot','待播结束语');
 await wait('routeDetail','愿你好梦。');await wait('events','PROGRAM_END',16000);
 const log=await page.textContent('#events');
 for(const event of ['REPLY_START','REPLY_FINISH'])assert.equal(log.split(event).length-1,2,log);
 assert.equal(calls.filter(p=>p==='/api/desktop/welcome').length,4);
 assert.deepEqual(faults,[]);
 assert.equal(calls.filter(p=>p.startsWith('/api/assist/')&&!p.endsWith('/status')).length,0);
 console.log('PASS cancelled outdated ending, real Windows bridge and ending speech, no external services')
}
try{await run()}catch(e){
 console.log('state',await page.evaluate(()=>Object.fromEntries(['notice','sheetError','phase','ruleState','scriptStatus','roomReach','routeDetail','readerStatus','lastRead','answerLine','replyState','suggestion','toast'].map(id=>[id,document.getElementById(id)?.textContent?.slice(0,150)]))));
 await shot('failure',false);throw e
}finally{await browser.close();server.closeAllConnections();server.close()}
