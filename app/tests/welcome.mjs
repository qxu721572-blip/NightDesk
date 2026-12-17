// Full local integration. The selected window is a generated panel; OCR,
// audio, timestamps, storage, import and main controls are the real ones.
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
await context.route('**/*',route=>/^http:\/\/127\.0\.0\.1:\d+\//.test(route.request().url())?route.continue():route.abort());
const startPage=async server=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const p=await context.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>faults.push(e.name));
 p.on('dialog',async d=>{faults.push('dialog');await d.dismiss()});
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
const proof=new URL('../evidence/welcome-'+Date.now()+'/',import.meta.url);
await mkdir(proof,{recursive:true});
const server=makeServer({clips:()=>null,art:()=>null});
const full=process.argv.includes('--full-minute');
let p;
try{
 await context.addInitScript(()=>{
   if(location.protocol==='http:'){
     localStorage.setItem('nightdesk-view-05','pro');localStorage.setItem('nightdesk-chat-taught-05','yes')
   }
   const c=document.createElement('canvas'),g=c.getContext('2d');
   c.width=450;c.height=396;
   window.panel=(lines=[])=>{
     g.fillStyle='#201f1f';g.fillRect(0,0,c.width,c.height);
     g.font='bold 23px Microsoft YaHei';g.fillStyle='#edf2f2';g.fillText('互动消息区',18,40);
     g.fillStyle='#282629';g.fillRect(16,62,418,1);
     g.font='24px Microsoft YaHei';
     lines.forEach((s,i)=>{
       g.fillStyle='#85dbe3';g.fillText(['晚风','星河','清茶','小鱼','小圆'][i]+'：',16,115+53*i);
       g.fillStyle='#fafafa';g.fillText(s,90,115+53*i)
     })
   };
   panel();
   Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async()=>{
     window.picks=(window.picks||0)+1;
     const stream=c.captureStream(3),track=stream.getVideoTracks()[0];
     track.getSettings=()=>({displaySurface:'window'});
     const loop=setInterval(()=>{
       if(track.readyState==='ended'){clearInterval(loop);return}
       g.fillRect(0,0,1,1);track.requestFrame()
     },180);
     return stream
   }})
 });
 p=await startPage(server);
 const sent=[],charges=[];
 p.on('request',q=>{
   const url=q.url();
   if(url.endsWith('/api/desktop/welcome'))sent.push(q.postDataJSON().line);
   if(/\/api\/assist\/(draft|voice|test)/.test(url))charges.push(url)
 });
 const click=id=>p.click('#'+id);
 const shot=async name=>p.locator(name.startsWith('welcome')?'#welcomeDesk':'#liveDesk').screenshot({path:fileURLToPath(new URL(name+'.png',proof))});
 await click('pickStory');
 await p.setInputFiles('#files',{name:'那一夜，他没有敲门.wav',mimeType:'audio/wav',buffer:wav(184)});
 await p.click('#storyAdvanced summary');
 await p.fill('#marks',Array.from({length:16},(_,n)=>11*(n+1)).join(','));
 await p.check('#rights');await click('importUse');await wait(p,'title','那一夜，他没有敲门');await wait(p,'now','第 1 / 17');
 assert(!await p.isChecked('#welcomeEnabled'));
 const defaults=(await p.inputValue('#welcomeLines')).split('\n');
 assert.equal(defaults.length,5);
 const greetings=['欢迎你来听今晚的故事。','晚上好，和我们一起慢慢听吧。'];
 await p.selectOption('#welcomeEvery','1');
 await p.click('#welcomeEditor summary');
 await p.fill('#welcomeLines',greetings.join('\n'));await p.locator('#welcomeLines').blur();
 await wait(p,'welcomeTitle','2 句');
 await click('welcomeEnabled');
 await p.reload();await wait(p,'now','第 1 / 17');
 assert(await p.isChecked('#welcomeEnabled'));assert.equal(await p.inputValue('#welcomeEvery'),'1');
 assert.equal(await p.inputValue('#welcomeLines'),greetings.join('\n'));
 await wait(p,'choosePanel','播放故事');await shot('join');
 await wait(p,'welcomeNow','试听一句');await click('welcomeNow');await wait(p,'toast','正在本机试听');
 assert.deepEqual(sent,[greetings[0]]);sent.length=0;
 assert(!/WELCOME_ARM/.test(await p.textContent('#events')));
 await click('choosePanel');await click('confirmPanel');await wait(p,'play','暂停');await wait(p,'lastRead','还没有读到');
 assert.equal(await p.evaluate(()=>window.picks),1);
 await click('welcomeNow');await wait(p,'welcomeStatus','等下个停顿');
 assert.deepEqual(sent,[greetings[0]]);
 await p.evaluate(()=>panel(['你好啊','声音真好听','你是机器人吗','晚安']));
 await wait(p,'readList','你是机器人吗');await wait(p,'answerLine','智能');
 assert((await p.textContent('#events')).includes('CANCEL_REPLY'));
 assert(!await p.isVisible('#cropBox'));
 await p.mouse.move(1,1);await p.waitForSelector('#toast',{state:'hidden'});
 await shot('chosen');
 await p.waitForFunction(()=>document.getElementById('events').textContent.includes('REPLY_FINISH'),null,{timeout:26000});
 await wait(p,'phase','故事播放');await wait(p,'liveTotals','已回应 1');
 assert(!/欢迎你来/.test(await p.textContent('#phase')));
 await click('play');await wait(p,'phase','已暂停');
 const frozen=await p.textContent('#welcomeStatus');await p.waitForTimeout(2200);
 assert.equal(await p.textContent('#welcomeStatus'),frozen);
 console.log('17 segments persisted, single gesture for play and capture, actual Windows OCR picked question over welcome; pause freezes timer');
 await click('play');await wait(p,'phase','故事播放');
 const start=Date.now();
 for(const [i,line] of greetings.entries()){
   if(!full)await click('welcomeNow');
   await p.waitForFunction(text=>document.getElementById('welcomeStatus').textContent.includes('正在欢迎 · '+text),line,{timeout:full?94000:18000});
   if(full)assert(Date.now()-start>=(i+1)*57000,'automatic welcome too early');
   console.log('welcome',i+1,'playback at',Math.round((Date.now()-start)/1000),'seconds');
   if(full){assert((await p.textContent('#readList')).includes('你是机器人吗'));assert((await p.textContent('#readList')).includes('已过回复时限'))}
   const live=await p.evaluate(async()=>await (await fetch('/api/view')).json());
   assert(live.live);await wait(p,'phase','定时欢迎');await shot('welcome'+i);
   await wait(p,'phase','故事播放')
 }
 assert.deepEqual(sent,[greetings[0],...greetings]);
 assert.deepEqual(charges,[]);
 await click('welcomeNow');await wait(p,'welcomeStatus','等下个停顿');await click('welcomeEnabled');
 await wait(p,'welcomeStatus','开启后');assert(await p.isHidden('#skip'));
 await click('stop');await wait(p,'phase','急停锁定');
 assert.equal((await p.textContent('#events')).split('REPLY_FINISH').length-1,3);
 assert.deepEqual(faults,[]);
 console.log('two ordered welcoming lines, no provider calls, toggle cancels queued voice and emergency stop passed')
}catch(e){
 if(p){
   console.error('generated test state',await p.evaluate(()=>['readerStatus','readList','replyState','answerLine','welcomeStatus','phase','notice'].map(id=>document.getElementById(id)?.textContent).join(' ')),faults);
   await p.screenshot({path:fileURLToPath(new URL('failure.png',proof))})
 }
 throw e
}finally{await browser.close();server.closeAllConnections();server.close()}
