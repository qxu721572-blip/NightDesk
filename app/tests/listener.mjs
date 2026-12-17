// Reproducible bursts at the OCR boundary. tests/douyin.mjs covers real Windows OCR.
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';
import {createAssist} from '../assist.mjs';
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

const proof=new URL('../evidence/listener-'+Date.now()+'/',import.meta.url);
await mkdir(proof,{recursive:true});
let lines=['你好啊','声音真好听','晚安'],reads=0,slowFrames=0;
const desktop={dispose(){},async handle(op){
 if(op==='read'){
   reads++;
   if(slowFrames){slowFrames--;return {slow:true,engine:'PP-OCRv6',ms:727}}
   return {messages:lines,lines:lines.length}
 }
 if(op==='startReader'||op==='stopReader')return {ok:true};
 throw Error('unexpected device action')
}};
const rejected=process.argv.includes('--rejected');
const smart=rejected||process.argv.includes('--smart'),calls=[];
const question=smart?'今天为什么能看到月亮呢':'你是机器人吗';
const resultText=smart?'今晚的月光很适合听故事。':'智能';
const ai=createAssist({
 config:{text:'bailian',voice:'bailian',workspace:'isolated-fixture',allowPaid:true,limitText:3,limitVoice:3,systemVoice:'Serena'},
 getKey:k=>'isolated-not-a-key-'+k,
 transport:async(url,opts)=>{
   calls.push(JSON.parse(opts.body));
   if(rejected)return Response.json({choices:[{finish_reason:'stop',message:{content:'{"line":"含数字123","action":"nod"}'}}],usage:{total_tokens:300}});
   if(url.endsWith('/completions'))return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({line:resultText,action:'nod'})}}]});
   const output={audio:{data:Buffer.alloc(24000,1).toString('base64')},finish_reason:'stop'};
   return new Response('data: '+JSON.stringify({output})+'\n\n',{headers:{'content-type':'text/event-stream'}})
 }
});
const server=makeServer({desktop,ai,clips:()=>null,art:()=>null});
let p;
async function run(){
 await context.addInitScript(()=>{
   if(location.protocol==='http:'){
     localStorage.setItem('nightdesk-view-05','pro');localStorage.setItem('nightdesk-chat-taught-05','yes')
   }
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   canvas.width=494;canvas.height=530;
   window.paint=lines=>{
     ctx.fillStyle='#201f1f';ctx.fillRect(0,0,494,530);
     ctx.font='bold 21px Microsoft YaHei';ctx.fillStyle='white';ctx.fillText('互动消息区',18,36);
     ctx.font='19px Microsoft YaHei';
     lines.forEach((s,i)=>{
       ctx.fillStyle='#79d5ec';ctx.fillText(['山月','晚风','星河','小鱼','小圆','知夏','云舟'][i]+'：',18,89+40*i);
       ctx.fillStyle='white';ctx.fillText(s,82,89+40*i)
     })
   };
   Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async()=>{
     const stream=canvas.captureStream(3),track=stream.getVideoTracks()[0];
     window.track=track;track.getSettings=()=>({displaySurface:'window'});
     const loop=setInterval(()=>{
       if(track.readyState==='ended'){clearInterval(loop);return}
       ctx.fillRect(0,0,1,1);track.requestFrame()
     },180);
     return stream
   }})
 });
 p=await startPage(server);
 const paint=async list=>{lines=list;await p.evaluate(ls=>paint(ls),list)};
 const click=id=>p.click('#'+id);
 const shot=async name=>p.locator('#liveDesk').screenshot({path:fileURLToPath(new URL(name+'.png',proof))});
 await paint(lines);
 if(smart){
   await p.selectOption('#listenMode','smart');
   await p.selectOption('#replyLimit','1');
   await wait(p,'onlineHint','可能计费');
   await wait(p,'choosePanel','同意 1 次');
   assert.equal(calls.length,0)
 }else assert.equal(await p.inputValue('#listenMode'),'local');
 await click('choosePanel');await click('confirmPanel');
 await wait(p,'lastRead','已有');
 for(const line of lines)assert((await p.textContent('#comments')).includes(line),'missing existing message: '+line);
 assert(await p.isVisible('#watchFrame'));
 assert.equal(await p.locator('#readList li').count(),3);
 assert(!(await p.textContent('#events')).includes('REPLY_ARM'));
 await shot('baseline');
 console.log('one button, full first screen visible and silent');
 assert.equal(await p.evaluate(()=>document.querySelector('#watchFrame').width),494);
 await click('quickLocal');await p.waitForSelector('#play:visible:enabled',{timeout:40000});
 await click('play');await wait(p,'play','暂停');
 assert.equal(calls.length,0);
 const checkSlow=process.argv.includes('--slow');
 if(checkSlow)slowFrames=2;
 await paint(['晚安','你好呀',question,'声音好好听','加微信一起聊']);
 if(checkSlow){
   await p.waitForFunction(()=>document.getElementById('engineNote').textContent.includes('727')||track.readyState==='ended');
   assert.equal(await p.evaluate(()=>track.readyState),'live',await p.textContent('#readerStatus'));
   assert.equal(await p.locator('#readList li').count(),3);
   assert.equal(await p.textContent('#statChat'),'0');
   assert.equal(calls.length,0);
   assert(!/undefined/.test(await p.textContent('#readerStatus')))
 }
 await wait(p,'readList',question);
 if(checkSlow){assert.equal(slowFrames,0);console.log('PASS 727 ms x2, same source recovered, one fresh batch, no quota spent on skipped frames')}
 if(rejected){
   await wait(p,'attentionList','服务失败');
   assert((await p.title()).startsWith('请检查'));
   assert.equal(await p.textContent('#play'),'暂停');
   assert.equal(calls.length,1);assert.equal(ai.status().text.tokens,300);
   assert.equal(ai.status().voice.attempted,0);
   assert(!(await p.textContent('#events')).includes('REPLY_ARM'));
   await p.screenshot({path:fileURLToPath(new URL('failure-alert.png',proof))});
   await click('ackAlerts');await paint(['晚安','还能听到吗']);
   await wait(p,'readList','还能听到吗');
   assert.equal(calls.length,1);assert.equal(await p.title(),'NightDesk · 夜读电台');
   assert.deepEqual(faults,[]);await click('endReader');
   console.log('PASS rejected answer counted 300 tokens, no voice, no retry, live story, silent alert and acknowledgement');
   return
 }
 await wait(p,'events','REPLY_ARM');
 await wait(p,'answerLine',resultText);
 assert(!(await p.textContent('#answerLine')).includes('机器人吗'));
 assert(!(await p.textContent('#readList')).includes('加微信'));
 assert((await p.textContent('#readList')).includes('过滤'));
 assert(await p.isVisible('#dismissReply'));
 assert((await p.textContent('#readList')).includes('优先'));
 await shot('choice');
 const status=await p.evaluate(async()=>{const v=await (await fetch('/api/view')).json();if(!v.live||!v.frame?.title)throw Error('program unavailable');return JSON.stringify(v)});
 assert(!status.includes(question)&&!/机器人吗|加微信|声音好好听/.test(status));
 if(smart){
   assert.deepEqual(JSON.parse(calls[0].messages[1].content),{听众留言:question});
   assert.equal(calls[1].input.text,resultText);
   await wait(p,'liveMode','剩 0 轮')
 }
 await p.waitForFunction(()=>document.getElementById('events').textContent.includes('REPLY_FINISH'),null,{timeout:27000});
 await wait(p,'answerLine',resultText);
 await wait(p,'replyState','已回应');
 await paint(['你好呀',question,'声音好好听','晚上好']);
 await wait(p,'readList',smart?'用完':'冷却');
 const events=await p.textContent('#events');
 for(const name of ['REPLY_ARM','REPLY_START','REPLY_FINISH'])assert.equal(events.split(name).length-1,1,name);
 assert(!events.includes(question)&&!events.includes('加微信'));
 assert.equal(calls.length,smart?2:0);
 console.log('one priority reply, no unsafe content, exact once and cooldown visible');
 await shot('done');
 for(const width of [360,768,1366]){
   await p.setViewportSize({width,height:850});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'listener overflow '+width)
 }
 await click('endReader');await wait(p,'readerStatus','已停止');
 assert.equal(await p.evaluate(()=>track.readyState),'ended');
 assert.equal(await p.textContent('#readList'),'');
 assert.equal(await p.evaluate(()=>document.querySelector('#watchFrame').width),1);
 const n=reads;
 await click('play');await wait(p,'play','继续');
 await p.selectOption('#listenMode','review');
 await click('choosePanel');await wait(p,'lastRead','已有');
 await paint(['今晚讲什么故事']);
 await wait(p,'readList','仅看');
 assert.equal((await p.textContent('#events')).split('REPLY_ARM').length-1,1);
 assert(reads>=n+2);await click('endReader');
 assert.deepEqual(faults,[]);assert.equal(calls.length,smart?2:0);
 console.log('mobile, stop and privacy cleanup, read-only mode passed');
}
try{await run()}finally{await browser.close();server.closeAllConnections();server.close()}
