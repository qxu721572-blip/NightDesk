import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';
import {characters,scenes} from '../public/packs.mjs';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const runId='channel-'+new Date().toISOString().replace(/[:.]/g,'-');
const evidence=new URL('../evidence/'+runId+'/',import.meta.url);
await mkdir(evidence,{recursive:true});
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
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
// Exercise the same live handoff as the operator. Feed the anonymous reader to a
// separate publisher over stdin. No capabilities or credentials in process args.
const encoder=join(process.env.LOCALAPPDATA||'.','Microsoft','WinGet','Packages','Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe','ffmpeg-9.0.2-full_build','bin','ffmpeg.exe');
async function sendLoopback(){
 const h=createHash('sha256');for await(const b of createReadStream(encoder))h.update(b);
 assert.equal(h.digest('hex').toUpperCase(),'589E50B766D251AFDF181DD664D40BD94407E200B019989FD7468C7D118A28D0');
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const dest='rtmp://127.0.0.1:'+socket.address().port+'/live/synthetic';
 await new Promise(ok=>socket.close(ok));
 const env=Object.fromEntries(['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','SystemDrive'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 const launch=args=>{
   const child=spawn(encoder,['-nostdin','-hide_banner','-loglevel','quiet','-nostats',...args],{timeout:16000,windowsHide:true,env,stdio:['pipe','pipe','ignore']});
   child.stdin.on('error',()=>{});child.stdout.on('error',()=>{});
   const end=new Promise(resolve=>child.on('close',resolve));return {child,end}
 };
 const remux=['-map','0:v:0','-map','0:a:0','-c','copy','-f','flv','-flvflags','no_duration_filesize','-flush_packets','1'];
 const rx=launch(['-listen','1','-timeout','6','-protocol_whitelist','rtmp,tcp','-analyzeduration','380000','-i',dest,...remux,'pipe:1']);
 const data=[];rx.child.stdin.end();rx.child.stdout.on('data',b=>data.push(b));
 await new Promise(ok=>setTimeout(ok,500));
 assert.equal(rx.child.exitCode,null);
 const tx=launch(['-protocol_whitelist','pipe','-probesize','900000','-analyzeduration','380000','-f','flv','-i','pipe:0',...remux,'-protocol_whitelist','rtmp,tcp',dest]);
 return {
  write(b){if(tx.child.stdin.writable)tx.child.stdin.write(b)},
  async finish(){tx.child.stdin.end();const [out]=await Promise.all([tx.end,rx.end]);assert.equal(out,0);return Buffer.concat(data)},
  dispose(){for(const p of [tx.child,rx.child])if(p.exitCode===null&&!p.killed)p.kill()}
 }
}
let local;
const file=name=>fileURLToPath(new URL(name,evidence));
let recOK=false,metrics={};
try{
 browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{}),args:['--mute-audio','--disable-background-networking','--disable-gpu','--disable-background-timer-throttling']});
 const create=async()=>{
  const ctx=await browser.newContext({viewport:{width:1340,height:910},locale:'zh-CN',acceptDownloads:true});
  await ctx.route('**/*',route=>{let u=route.request().url();if(u.startsWith(root+'/')||/^(data|blob):/.test(u))return route.continue();failed.push(u.split('/')[0]);return route.abort()});
  ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{if(/^将把本机导入的录音|^将核对本机素材/.test(d.message()))await d.accept();else{errors.push('unexpected prompt');await d.dismiss()}})});
  const page=await ctx.newPage();page.setDefaultTimeout(13500);await page.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
  await page.goto(root);await page.waitForFunction(()=>document.getElementById('phase').textContent==='先选一个故事');return page
 };
 const page=await create();const click=id=>page.locator('#'+id).click(),tab=async(t,p=page)=>{if(!await p.locator('#moreDesk').evaluate(n=>n.open))await p.click('#moreDesk summary');await p.locator('[data-tab="'+t+'"]').click()};
 const wait=(id,t,p=page)=>p.waitForFunction(([id,t])=>document.getElementById(id).textContent.includes(t),[id,t],{timeout:16000});
 await wait('notice','未附带试音');assert.equal(await page.locator('#host').inputValue(),'wanzhou');

 await page.setViewportSize({width:1366,height:768});await wait('costBadge','外部 0 次');
 const shot=async name=>page.screenshot({path:file(name+'.png')});
 await shot('start');
 await page.setViewportSize({width:390,height:844});await shot('narrow');
 await page.setViewportSize({width:1366,height:768});
 await click('setupTextAPI');await shot('providers');await page.check('input[name=textProvider][value=openai]');await click('setupNext');await shot('api');
 await click('setupClose');await click('openChannelSetup');await page.selectOption('#platformTarget','wechat');
 await click('wechatAddress');assert(await page.isVisible('#encoderGuide'));await shot('link');
 await page.click('#loopTest summary');await click('relayProbe');await wait('probeState','回环成功');const probe=await page.textContent('#probeState');
 pass(probe);
 await page.selectOption('#platformTarget','douyin');
 assert.equal(await page.getAttribute('#officialTool','href'),'https://streamingtool.douyin.com/');
 await page.selectOption('#platformTarget','local');assert.equal(await page.getAttribute('#officialTool','href'),null);
 await click('channelHome');await click('pickStory');
 await page.fill('#storyTitle','编码器测试音');
 await page.setInputFiles('#files',{name:'tone.wav',mimeType:'audio/wav',buffer:wav(23)});
 await page.check('#rights');await click('importNow');await wait('stories','编码器测试音');
 await page.locator('#stories .item').last().locator('button').first().click();
 await wait('title','编码器测试音');await click('play');await wait('phase','故事播放');
 await tab('channels');await page.selectOption('#platformTarget','wechat');await click('wechatAddress');
 const start=async(sender=null)=>{
  await page.check('#allowBridge');await click('relayStart');await page.waitForSelector('#relayURL');
  const url=await page.inputValue('#relayURL');
  assert(url.startsWith(root+'/program/'));assert(!JSON.stringify(await (await fetch(root+'/api/view')).json()).includes(url));
  assert.equal((await fetch(url,{headers:{origin:'https://invalid.invalid'}})).status,403);
  assert.equal((await fetch(url,{headers:{origin:root}})).status,404);
  const active=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{Range:'bytes=0-'}});assert.equal(active.status,200);
  const chunks=[];const done=(async()=>{try{for await(const x of active.body){chunks.push(Buffer.from(x));sender?.write(x)}}catch{}})();
  assert.equal((await fetch(url)).status,409);await wait('relayState','已连接一个本机读取端');
  assert.equal(await page.inputValue('#relayURL'),'');return {url,done,chunks}
 };
 local=await sendLoopback();const a=await start(local);await page.waitForTimeout(3600);await click('drawerClose');await click('play');await wait('phase','已暂停');await a.done;
 assert.equal((await fetch(a.url)).status,404);
 const input=Buffer.concat(a.chunks);assert(input.length>10000);assert.equal(input.toString('ascii',0,3),'FLV');
 await writeFile(file('local.flv'),input);
 function inspect(input,width=720,height=1280){
 const run=(exe,args)=>spawnSync(exe,args,{input,windowsHide:true,maxBuffer:10000000,timeout:10000});
 const check=run('ffprobe',['-v','error','-protocol_whitelist','pipe','-f','flv','-i','pipe:0','-count_frames','-show_entries','stream=width,height,codec_type,codec_name,sample_rate,channels,nb_read_frames','-of','json']);
 assert.equal(check.status,0);
 const streams=JSON.parse(check.stdout).streams;
 assert.equal(streams.length,2);const video=streams.find(s=>s.codec_type==='video'),audio=streams.find(s=>s.codec_type==='audio');
 assert.equal(video.codec_name,'h264');assert.equal(video.width,width);assert.equal(video.height,height);assert(video.nb_read_frames>40);
 assert.equal(audio.codec_name,'aac');assert.equal(audio.sample_rate,'48000');assert.equal(audio.channels,2);
 const pcm=run('ffmpeg',['-v','error','-protocol_whitelist','pipe','-f','flv','-i','pipe:0','-vn','-ac','1','-ar','16000','-f','s16le','pipe:1']).stdout;
 let sum=0;for(let i=0;i<pcm.length;i+=2)sum+=(pcm.readInt16LE(i)/32768)**2;
 const rms=Math.sqrt(sum/(pcm.length/2));assert(rms>.005);return {streams,seconds:pcm.length/32000,rms,bytes:input.length}
 }
 const actual=await local.finish();await writeFile(file('rtmp.flv'),actual);
 metrics={...inspect(input),received:inspect(actual)};
 assert(Math.abs(metrics.rms-metrics.received.rms)<.018);
 assert(Math.abs(metrics.seconds-metrics.received.seconds)<.25);
 pass('实际媒体源 → 本机编码器 → 127.0.0.1 RTMP 接收进程 → 音画独立解码。媒体未离开本机。');
 pass('真节目源解码通过 H.264 720×1280、单路 AAC 立体声、非静音。单读取、防浏览器取流、暂停失效。');
 await tab('channels');await page.selectOption('#encoderAspect','landscape');
 assert.match(await page.inputValue('#liveShape'),/^landscape/);
 await click('drawerClose');await click('play');await wait('phase','故事播放');await tab('channels');const b=await start();assert.notEqual(a.url,b.url);
 await wait('relayState','1280×720');await page.waitForTimeout(2100);
 await click('drawerStop');await wait('phase','急停锁定');await b.done;assert.equal((await fetch(b.url)).status,404);
 metrics.wide=inspect(Buffer.concat(b.chunks),1280,720);
 pass('横屏本机节目源解码 1280×720，保留声音。');
 pass('新地址不复用，急停切断编码源，不再接受读取。');
 assert.equal(failed.length,0);assert.deepEqual(errors,[]);pass('未登录、未外联、未启用麦克风。')
}finally{
 local?.dispose();
 await writeFile(file('channel.json'),JSON.stringify({results,errors,failed,metrics},null,2));console.log(runId,JSON.stringify({errors,failed,metrics}));
 await browser?.close();server.closeAllConnections();server.close()
}
