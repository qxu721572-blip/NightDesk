// Windows & Chromium integration: simulate only the OS selection dialog and
// its chosen content. The reader, microphone restrictions, local speech,
// app, queue and segment scheduling run unchanged. No live account is used.
import {requireTestDesktop} from './private-window.mjs';
if(process.argv.includes('--show-window'))requireTestDesktop();
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createDesktop} from '../desktop.mjs';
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

const native=createDesktop(),captured=[],realWindow=process.argv.includes('--show-window');
let reads=0,frames=0,closed=0,showing=false,firstFrame;
const proof=new URL('../evidence/desktop-'+Date.now()+'/',import.meta.url);
await mkdir(proof,{recursive:true});
const desktop={dispose(){native.dispose();showing=false},async handle(op,data){
 if(op==='read')reads++;
 if(op==='open'){
   showing=true;
   if(!realWindow)return data.layout==='portrait'?{width:540,height:960}:{width:1280,height:720}
 }
 if(op==='frame'){
   assert(showing);
   assert(data.length>5000&&data.readUInt16BE()===0xffd8);
   if(++frames===1){firstFrame=data;await writeFile(new URL('canvas.jpg',proof),data)}
   if(!realWindow)return {ok:true}
 }
 if(op==='close'){closed++;showing=false;if(!realWindow)return {ok:true}}
 const reply=await native.handle(op,data);
 if(op==='read')captured.push(...reply.messages);
 return reply
}};
const server=makeServer({desktop,clips:()=>null,art:()=>null});
let p;
try{
 const fixture=process.env.STORY_READER_FIXTURE?await readFile(process.env.STORY_READER_FIXTURE,'base64'):'';
 await context.addInitScript(value=>{
   if(location.protocol==='http:'){
     localStorage.setItem('nightdesk-view-05','pro');localStorage.setItem('nightdesk-chat-taught-05','yes')
   }
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),img=new Image();
   canvas.width=494;canvas.height=574;
   function clear(){ctx.fillStyle='#201f1f';ctx.fillRect(0,0,494,574)}
   clear();
   window.newMessage=async()=>{
      clear();
      if(value){img.src='data:image/png;base64,'+value;await img.decode();ctx.drawImage(img,0,0)}
      else {
        ctx.font='20px Microsoft YaHei';ctx.fillStyle='#70d9d5';ctx.fillText('小满：',14,395);
        ctx.fillStyle='white';ctx.fillText('你好啊',75,395)
      }
   };
   window.updateStatus=()=>{ctx.fillStyle='#404040';ctx.fillRect(220,465,29,12)};
   window.mockSource='monitor';
   Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async options=>{
      if(options.audio!==false||options.monitorTypeSurfaces!=='exclude')throw Error('overbroad');
      const stream=canvas.captureStream(3),track=stream.getVideoTracks()[0];
      window.activePanelTrack=track;
      track.getSettings=()=>({displaySurface:window.mockSource});
      const loop=setInterval(()=>{
        if(track.readyState==='ended'){clearInterval(loop);return}
        ctx.fillStyle='#201f1f';ctx.fillRect(0,0,1,1);track.requestFrame()
      },180);
      return stream
   }})
 },fixture);
 p=await startPage(server);
 p.on('request',q=>{if(q.url().includes('/api/assist/'))assert(!/你好啊/.test(q.postData()||''))});
 const click=id=>p.click('#'+id);
 const shot=async name=>p.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});
 await shot('home');
 for(const width of [360,768,1366]){
   await p.setViewportSize({width,height:850});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'body overflow')
 }
 await click('choosePanel');await wait(p,'readerStatus','不能选整个屏幕');
 assert.equal(await p.evaluate(()=>activePanelTrack.readyState),'ended');
 assert.equal(reads,0);
 console.log('reject full-screen share, no capture until selected and started');
 await p.evaluate(()=>{window.mockSource='window'});
 await click('choosePanel');await click('confirmPanel');await wait(p,'lastRead','还没有读到');
 assert(await p.isVisible('#watchFrame')&&await p.isHidden('#cropBox'));
 assert.equal(await p.inputValue('#listenMode'),'local');
 await p.selectOption('#liveShape','landscape');await click('windowStart');await wait(p,'windowStatus','已打开');
 await p.waitForTimeout(900);assert(frames>1);
 assert(await p.evaluate(async encoded=>{
   const img=new Image();img.src='data:image/jpeg;base64,'+encoded;await img.decode();
   if(img.width!==720||img.height!==1280)return false;
   const c=document.createElement('canvas');c.width=720;c.height=1280;
   const g=c.getContext('2d');g.drawImage(img,0,0);
   const face=g.getImageData(265,500,190,130).data;
   let pixels=0;
   for(let i=0;i<face.length;i+=4)if(face[i]>190&&face[i]>face[i+2]+18)pixels++;
   return pixels>3000
 },firstFrame.toString('base64')),'initial frame must contain the illustrated reader');
 console.log('first program frame includes reader art');
 await click('windowEnd');await wait(p,'windowStatus','已关闭');
 await p.selectOption('#liveShape','portrait');
 await click('windowStart');await wait(p,'windowStatus','已打开');
 await p.waitForTimeout(500);
 assert(closed===1&&showing);
 console.log('both layouts sent the program canvas to '+(realWindow?'native windows':'a test sink'));
 await click('quickLocal');
 await p.waitForSelector('#play:visible:enabled',{timeout:40000});
 assert(await p.isHidden('#joinRow'));
 await shot('ready');
 await click('play');await wait(p,'play','暂停');
 await p.evaluate(()=>window.newMessage());
 await wait(p,'lastRead','你好啊');
 await wait(p,'suggestion','你好啊');
 assert.deepEqual(captured,['你好啊']);
 await wait(p,'answerLine','今晚的故事');
 assert(!(await p.textContent('#answerLine')).includes('你好啊'));
 assert.equal(await p.evaluate(()=>{
   const canvas=document.getElementById('watchFrame'),ctx=canvas.getContext('2d');
   const p=ctx.getImageData(0,0,6,canvas.height).data;
   for(let i=0;i<p.length;i+=4)if(p[i+1]>180&&p[i+1]>p[i]+58&&p[i+1]>p[i+2]+18)return true;
   return false
 }),true,'matched row must be marked on actual preview');
 await p.evaluate(()=>updateStatus());
 await p.waitForFunction(()=>document.getElementById('events').textContent.includes('REPLY_START'),null,{timeout:16000});
 await wait(p,'events','REPLY_FINISH');
 assert(reads>=3);
 const events=await p.textContent('#events');
 for(const name of ['COMMENT','REPLY_ARM','REPLY_START','REPLY_FINISH'])assert.equal(events.split(name).length-1,1,name);
 assert(!events.includes('你好啊')&&!events.includes('MERGE'));
 console.log('Windows OCR matched the greeting, exact-once local voice at the next pause, no comment text in events');
 await click('endReader');await wait(p,'readerStatus','已停止');
 assert.equal(await p.evaluate(()=>activePanelTrack.readyState),'ended');
 const previous=reads;await p.waitForTimeout(1250);assert.equal(reads,previous);
 await click('choosePanel');await wait(p,'lastRead','已有');
 await click('adjustCrop');await p.waitForSelector('#panelPreview:visible');
 const area=await p.locator('#panelPreview').boundingBox();
 await p.mouse.move(area.x+4,area.y+area.height*.47);await p.mouse.down();
 await p.mouse.move(area.x+area.width*.9,area.y+area.height*.75,{steps:5});await p.mouse.up();await click('confirmPanel');
 await p.waitForSelector('#cropBox',{state:'hidden'});await wait(p,'lastRead','已有');await wait(p,'lastRead','你好啊');
 await p.waitForFunction(()=>document.getElementById('watchFrame').width<494);
 assert.equal((await p.textContent('#events')).split('REPLY_ARM').length-1,1);
 await click('stop');await p.waitForFunction(()=>activePanelTrack.readyState==='ended');
 assert(await p.isHidden('#readerBox')&&await p.isHidden('#windowEnd'));
 assert.deepEqual(faults,[]);
 console.log('crop, first frame review only, stop, recapture and hard stop passed. Frames:',frames)
}catch(e){
 if(p){console.error('state',await p.evaluate(()=>['readerStatus','windowStatus','replyState','lastRead','trialState'].map(id=>document.getElementById(id).textContent).join(' ')),faults);await p.screenshot({path:(await import('node:url')).fileURLToPath(new URL('failure.png',proof))})}
 throw e
}finally{
 await browser.close();server.closeAllConnections();server.close();desktop.dispose()
}
