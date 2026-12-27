import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';
import {characters,scenes} from '../public/packs.mjs';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
let neutral=null;
const server=makeServer({clips:()=>null,art:()=>neutral});server.listen(0,'127.0.0.1');await once(server,'listening');
const root='http://127.0.0.1:'+server.address().port;
let browser;const errors=[],results=[],failed=[];
function pass(s){console.log('OK',s);results.push(s)}
const wav=(seconds=4.5)=>{
 const sr=24000,b=Buffer.alloc(Math.floor(sr*seconds)*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round([0,1500,4300][Math.floor(i/(sr*.45))%3]*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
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
 const tab=async id=>{if(!await p.locator('#moreDesk').evaluate(n=>n.open))await p.click('#moreDesk summary');await p.click('[data-tab='+id+']')};
 const wait=(n,id,v)=>n.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,v]);
 const phase=t=>wait(p,'phase',t);
 // Blank fixtures only. No personal portrait or real voice data is read or recorded.
 const pictures=await p.evaluate(()=>{
   function fixture(w,h,color,opaque=false){
    const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
    g.fillStyle=color;if(opaque)g.fillRect(0,0,w,h);else g.fillRect(5,4,14,8);
    return c.toDataURL('image/png').split(',')[1]
   }
   return [fixture(1672,941,'#888888',true),fixture(24,16,'#00ff00'),fixture(24,16,'#ff0000'),fixture(24,16,'#ff0000',true)]
 });
 neutral=Buffer.from(pictures[0],'base64');
 const png=n=>({name:'test-'+n+'.png',mimeType:'image/png',buffer:Buffer.from(pictures[n],'base64')});
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto(root);await wait(p,'notice','未附带试音');await p.waitForFunction(()=>document.querySelector('#preview .liliPortrait img')?.naturalWidth===1672);
 assert.equal(await p.locator('#preview .liliMouth').count(),0);
 await tab('casts');await p.click('#mouthPanel summary');
 await p.setInputFiles('#lipHalf',png(1));await p.setInputFiles('#lipOpen',png(3));await p.click('#loadLips');await wait(p,'toast','使用权');
 await p.check('#lipRights');await p.click('#loadLips');await wait(p,'toast','透明边');assert.equal(await p.locator('#preview .liliMouth').count(),0);
 await p.setInputFiles('#lipOpen',png(1));await p.check('#lipRights');await p.click('#loadLips');await wait(p,'toast','内容不同');
 await p.setInputFiles('#lipOpen',png(2));await p.check('#lipRights');await p.click('#loadLips');await wait(p,'lipStatus','临时载入');
 await r.goto(root+'/stage');await r.waitForFunction(()=>!!document.querySelector('.liliMouth'));pass('默认静态；缺授权、无透明边与同图拒绝；可选层到本机节目页');
 await tab('library');await p.fill('#storyTitle','色块验证');await p.setInputFiles('#files',{name:'test.wav',mimeType:'audio/wav',buffer:wav(18)});
 await p.check('#rights');await p.click('#importNow');await wait(p,'stories','色块验证');
 await p.locator('#stories .item').last().locator('button').first().click();await wait(p,'title','色块验证');
 await tab('output');await p.click('#webBackup summary');const popup=p.waitForEvent('popup');await p.click('#openWebProgram');const out=await popup;await out.locator('#avgo').click();
 await p.click('#drawerClose');await p.click('#play');await phase('故事播放');
 const read=ms=>out.evaluate(async span=>{
   const v=document.getElementById('av'),c=document.createElement('canvas');c.width=720;c.height=1280;
   const ctx=c.getContext('2d',{willReadFrequently:true}),t=performance.now(),count={red:0,green:0,grey:0,drift:0};
   while(performance.now()-t<span){
    await new Promise(ok=>setTimeout(ok,63));if(v.readyState<2)continue;
    ctx.drawImage(v,0,0);const [r,g,b]=ctx.getImageData(363,488,1,1).data;
    if(r>180&&g<60)count.red++;else if(g>180&&r<60)count.green++;else if(r>115&&r<155&&Math.abs(r-g)<15)count.grey++;
    const [u,w,x]=ctx.getImageData(337,488,1,1).data;if(Math.max(u,w,x)-Math.min(u,w,x)>20)count.drift++
   }
   return count
 },ms);
 const idle=await read(1400);assert(idle.grey>5&&idle.red+idle.green===0);
 await p.selectOption('#mode','host');const live=await read(4100);console.log({idle,live});
 assert(live.green>3&&live.red>3&&live.grey>3&&live.drift===0);
 await p.click('#play');await phase('已暂停');await tab('casts');await p.click('#unloadLips');await wait(p,'lipStatus','未启用');
 await r.waitForFunction(()=>!document.querySelector('.liliMouth'));
 await p.click('#drawerClose');await p.click('#play');await phase('故事播放');const after=await read(1580);assert(after.grey>5&&after.red+after.green===0);
 await p.click('#stop');await p.reload();await phase('急停锁定');assert.equal(await p.locator('#preview .liliMouth').count(),0);
 assert.deepEqual(errors,[]);assert.equal(calls.filter(x=>x==='voice'||x==='draft').length,0);
 pass('备用网页画布像素：陪听灰底，主讲灰/绿/红，框外不变，撤下和刷新不复现，不调用模型')
}finally{await browser?.close();server.closeAllConnections();server.close()}
