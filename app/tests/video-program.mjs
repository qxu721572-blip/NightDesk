
import {requireTestDesktop} from './private-window.mjs';
requireTestDesktop();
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
 await p.addInitScript(()=>{if(location.protocol==='http:')localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.waitForSelector('#quickPair:enabled');
 return p
};

import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const proof=await mkdtemp(join(tmpdir(),'program-check-'));
const media=process.env.ND_ROLE_MEDIA;
const server=makeServer({roleFolder:join(proof,'library'),clips:()=>null,art:()=>null});
const wav=(seconds=4.5)=>{
 const sr=24000,b=Buffer.alloc(Math.floor(sr*seconds)*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round(4200*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
 return b
};
let p;
try{
 console.log('output',proof);
 p=await startPage(server);
 const pages=[];p.on('popup',page=>pages.push(page));
 const click=id=>p.click('#'+id);
 const wait=(id,t)=>p.waitForFunction(([id,t])=>document.getElementById(id).textContent.includes(t),[id,t],{timeout:11000});
 const tab=async id=>{if(!await p.locator('#moreDesk').evaluate(n=>n.open))await p.click('#moreDesk summary');await p.click('[data-tab='+id+']')};
 const shot=name=>p.screenshot({path:join(proof,name+'.png')});
 const open=async id=>{await click(id);await wait('windowLamp','已打开');assert.equal(context.pages().length,1);assert.equal(pages.length,0)};
 const close=async id=>{await click(id);await wait('windowStatus','已关闭');await p.waitForSelector('#windowStart:enabled',{state:'attached'})};
 const cleanPreview=async()=>assert.deepEqual(await p.locator('#preview').evaluate(n=>[n.textContent.trim(),getComputedStyle(n,'::after').backgroundImage]),['','none']);
 const motion=async slot=>{await p.waitForSelector('#preview video[data-slot="'+slot+'"]',{timeout:9000});await p.waitForTimeout(260);await cleanPreview()};
 const pureFrame=async name=>{
   const data=await readFile(join(proof,name+'.png'),'base64');
   const difference=await p.evaluate(async data=>{
     const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
     const canvas=document.createElement('canvas'),w=canvas.width=img.width,h=canvas.height=img.height;
     const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
     const rgba=ctx.getImageData(0,0,w,h).data,mid=4*(Math.floor(h/2)*w+Math.floor(w/2));
     let max=0;
     // Test clips have a moving white square in the middle. Check both title and subtitle bands.
     for(let y=2;y<h-2;y++)if(y<h*.36||y>h*.64)for(let x=Math.ceil(w*.38);x<w*.62;x++)for(let i=0;i<3;i++)
       max=Math.max(max,Math.abs(rgba[4*(y*w+x)+i]-rgba[mid+i]));
     return max
   },data);
   assert(difference<16,name+' has unexpected overlay / shading '+difference)
 };
 const capture=(name,ratio,target=null)=>{
   const run=spawnSync(process.env.ND_WINDOW_PROBE,[join(proof,name+'.png')],{windowsHide:true,timeout:5000,encoding:'utf8'});
   assert.equal(run.status,0,'Check own private window '+name+' code '+run.status+' '+run.stderr);
   const [w,h,...rgb]=run.stdout.trim().split(/\s+/).map(Number);
   assert(Math.abs(w/h-ratio)<.001);
   if(target)assert(target.every((c,i)=>Math.abs(c-rgb[i])<15),name+' expected '+target+' got '+rgb);
   console.log('native borderless',name,w+'x'+h,rgb.join(','));return [w,h]
 };
 await open('windowStart');capture('home',9/16);await close('windowEnd');
 await p.click('#toolsBar [data-go=output]');await p.selectOption('#outputShape','portrait');
 await open('openProgram');capture('output',9/16);await close('closeProgram');
 await click('guideFromOutput');
 for(const platform of ['local','wechat','douyin','bilibili']){
   await p.selectOption('#platformTarget',platform);await p.selectOption('#channelShape',platform==='wechat'?'portrait':'landscape');
   assert.equal(await p.inputValue('#channelRoute'),'window');await open('channelMonitor');await wait('checkVideo','独立窗口');
   capture(platform,platform==='wechat'?9/16:16/9);await shot('channel-'+platform);await close('channelClose')
 }
 await click('channelHome');
 for(const side of [540,720,1080])for(const layout of ['landscape','portrait']){
   const id=layout+'-'+side,other=side*16/9;
   await p.selectOption('#liveShape',id);
   for(const s of ['#outputShape','#channelShape'])assert.equal(await p.inputValue(s),id);
   await open('windowStart');
   const actual=capture(id,layout==='landscape'?16/9:9/16);
   assert.deepEqual(actual,layout==='landscape'?[other,side]:[side,other]);
   await close('windowEnd')
 }
 const picking=p.waitForEvent('filechooser');await click('newVideoRole');
 await (await picking).setFiles(['欢迎','讲故事','待机','回应'].map(name=>join(media,'测试-'+name+'.webm')));
 await p.waitForSelector('#roleTitle:enabled');await p.waitForFunction(()=>document.querySelectorAll('#movieSlots [data-slot]:enabled').length===4);
 for(const slot of ['welcome','story','reply','idle'])await p.click('[data-slot="'+slot+'"]');
 for(const width of [320,390,768,1064,1366]){
   await p.setViewportSize({width,height:850});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'role editor overflow '+width);
   if(width===1366||width===390)await shot('editor-'+width)
 }
 await p.fill('#roleTitle','灯下');await p.check('#videoRights');await click('applyMovie');
 await motion('idle');
 await click('pickStory');await p.setInputFiles('#files',{name:'窗边故事.wav',mimeType:'audio/wav',buffer:wav(27)});
 await p.click('#storyAdvanced summary');await p.fill('#marks','5,11,16,21');await p.check('#rights');await click('importUse');
 await wait('title','窗边故事');
 await p.click('#welcomeEditor summary');await p.selectOption('#welcomeSource','recorded');
 await p.fill('#welcomeCaption','欢迎来听故事。');await p.setInputFiles('#welcomeFile',{name:'hello.wav',mimeType:'audio/wav',buffer:wav(3)});
 await p.check('#welcomeRights');await click('saveWelcomeClip');await wait('welcomeTitle','1 句原声');
 await p.click('#welcomeEditor summary');await click('welcomeEnabled');
 await p.locator('#quickPhrases button').first().click();await wait('callout','预录短句');
 await p.selectOption('#liveShape','landscape-1080');await open('windowStart');
 capture('idle',16/9,[27,154,149]);
 // Force frequent real decoder seeks near loop boundaries while the native window stays open.
 const seeks=await p.locator('#preview video').evaluate(async video=>{
   let drops=0;
   for(let i=0;i<60;i++){
     video.currentTime=i%2?0.02:video.duration-.08;
     if(video.readyState<2)drops++;
     await new Promise(done=>setTimeout(done,65));
     if(document.getElementById('windowLamp').textContent!=='已打开')throw Error('native window lost at seek '+i)
   }
   return drops
 });
 console.log('low readiness during actual seeks',seeks);
 capture('after-seeks',16/9,[27,154,149]);
 await click('play');await motion('story');capture('story',16/9,[206,71,39]);
 await motion('reply');capture('reply',16/9,[54,119,229]);
 await motion('story');await click('welcomeNow');await wait('welcomeStatus','等下个停顿');
 await motion('welcome');capture('welcome',16/9,[229,176,0]);await wait('phase','定时欢迎');
 await motion('story');capture('resumed',16/9,[206,71,39]);
 await click('play');await motion('idle');await close('windowEnd');
 await p.selectOption('#liveShape','portrait-1080');await open('windowStart');
 assert.deepEqual(capture('portrait-video',9/16,[27,154,149]),[1080,1920]);await close('windowEnd');
 await p.selectOption('#liveShape','landscape');await p.selectOption('#host','wanzhou');await p.waitForSelector('#preview svg');await open('windowStart');
 capture('illustration',16/9);await click('stop');await wait('windowLamp','未打开');
 await cleanPreview();
 for(const name of ['idle','after-seeks','story','reply','welcome','resumed','portrait-video'])await pureFrame(name);
 assert.deepEqual(faults,[]);assert.equal(pages.length,0);
 console.log('PASS all entry points, four media states, paused switch, emergency close, zero popups')
}catch(e){
 if(p){console.error('ui',await p.evaluate(()=>['movieMessage','notice','toast','phase','welcomeStatus','callout','windowStatus'].map(id=>document.getElementById(id)?.textContent).join('|')),faults);await p.screenshot({path:join(proof,'failure.png')})}
 throw e
}finally{await browser.close();server.close();server.closeAllConnections()}
