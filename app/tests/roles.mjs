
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

import {mkdtemp,stat,readdir,mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {tmpdir} from 'node:os';
import {parseHeader,MAX_PREFIX,CHUNK} from '../public/rolepack.mjs';
const media=process.env.ND_ROLE_MEDIA;
const proof=await mkdtemp(join(tmpdir(),'roles-check-')),folder=join(proof,'library');
await mkdir(folder);
const orphan=join(folder,'.'+'abcdef01'.repeat(5)+'.part'),other=join(folder,'my-video.part');
await writeFile(orphan,'incomplete');await writeFile(other,'keep');
const server=makeServer({roleFolder:folder,clips:()=>null,art:()=>null});
assert(existsSync(orphan),'constructing a new server must not touch another instance’s import');
const digest=async (file,start,end)=>{
 const h=createHash('sha256');
 for await(const data of createReadStream(file,{start,end}))h.update(data);
 return h.digest('hex')
};
let p,uploads=0,sized=0;
try{
 p=await startPage(server);
 assert(!existsSync(orphan));assert.equal(await readFile(other,'utf8'),'keep');
 console.log('PASS controlled first library load clears only interrupted NightDesk partials');
 p.on('request',q=>{
   if(q.url().endsWith('/api/roles/chunk')){
     uploads++;sized=Math.max(sized,+q.headers()['content-length']||0)
   }
 });
 const shot=name=>p.screenshot({path:join(proof,name+'.png')});
 const wait=(id,t)=>p.waitForFunction(([id,t])=>document.getElementById(id).textContent.includes(t),[id,t]);
 const choose=async files=>{
   const prompt=p.waitForEvent('filechooser');await p.click('#newVideoRole');
   await (await prompt).setFiles(files);
   await p.waitForSelector('#roleDraft:not([hidden]) #roleTitle:enabled');
   assert(!await p.isEnabled('#applyMovie'));
 };
 const apply=async title=>{
   await p.fill('#roleTitle',title);await p.check('#videoRights');
   await p.click('#applyMovie');
   await p.waitForFunction(t=>document.querySelector('#host option:checked')?.textContent===t,title,{timeout:100000});
   await p.waitForSelector('#preview video');await p.waitForFunction(()=>document.querySelector('#preview video')?.currentTime>0);
   const id=await p.inputValue('#host');assert.match(id,/^v-[a-f0-9]{20}$/);
   assert(await p.evaluate(()=>document.querySelector('#preview video').muted));
   return id
 };
 const set=async id=>{await p.selectOption('#host',id);await p.waitForTimeout(350)};
 const hasH264=await p.evaluate(()=>!!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'));
 console.log('media',hasH264?'h264 + webm':'webm',proof);
 await p.setInputFiles('#roleFiles',{name:'损坏.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(512)});
 await wait('movieMessage','无法解码');assert(await p.isHidden('#roleDraft'));
 await p.click('[data-page="casts"] [data-go="home"]');
 await choose([join(media,'test.webm')]);
 await p.click('#cancelMovie');assert(await p.isHidden('#roleDraft'));
 await p.click('[data-page="casts"] [data-go="home"]');
 const kinds=process.argv.includes('--small')?['test.webm']:['竖版大文件.webm',...(hasH264?['横版大文件.mp4']:[])];
 let last='',packPath;
 for(const name of kinds){
   const file=join(media,name),before=uploads;
   const size=(await stat(file)).size;
   await choose([file]);await shot('draft-'+name);
   const id=await apply(name.split('.')[0]);
   assert.equal(uploads-before,Math.ceil(size/CHUNK));
   assert(sized<=CHUNK);
   const lib=join(folder,id+'.ndrole'),len=(await stat(lib)).size;
   const {entries}=parseHeader(await new Promise((ok,fail)=>createReadStream(lib,{start:0,end:MAX_PREFIX-1}).once('data',ok).once('error',fail)),len);
   assert.equal(entries.length,1);assert.equal(entries[0].size,size);
   assert.equal(await digest(file),await digest(lib,entries[0].start));
   const mediaResult=await p.evaluate(async()=>{
      const v=document.querySelector('#preview video'),res=await fetch(v.src,{headers:{Range:'bytes=-64'}});
      const u=new URL(v.src);const parts=u.pathname.split('/');parts[2]='invalid';
      const denied=await fetch(parts.join('/'));
      const view=await (await fetch('/api/view')).text();
      return [v.videoWidth,v.videoHeight,res.status,(await res.arrayBuffer()).byteLength,denied.status,view.includes('/video/')]
   });
   assert.deepEqual(mediaResult.slice(2),[206,64,404,false]);
   console.log('verified byte-to-byte',name,size,'bytes',uploads-before,'chunks, playback',mediaResult[0]+'x'+mediaResult[1]);
   await shot('loaded-'+name);last=id;packPath=lib
 }
 await p.selectOption('#liveShape','portrait');await p.selectOption('#listenMode','review');
 await p.click('#openChannelSetup');await p.selectOption('#platformTarget','wechat');
 const old=await p.locator('#preview video').getAttribute('src');
 await p.reload();await p.waitForSelector('#quickPair:enabled');await p.waitForSelector('#preview video');
 assert.equal(await p.inputValue('#host'),last);
 assert.equal(await p.inputValue('#listenMode'),'review');assert.equal(await p.inputValue('#platformTarget'),'wechat');
 assert.equal(await p.inputValue('#liveShape'),'portrait');assert.equal(await p.inputValue('#channelShape'),'portrait');
 assert.equal(await p.evaluate(async url=>(await fetch(url)).status,old),404);
 await p.click('#openActors');
 await p.selectOption('#pickActor',last);await p.waitForSelector('#mini video');
 const down=p.waitForEvent('download');await p.click('#exportActor');
 const artifact=await down,exported=join(proof,'export.ndrole');
 await artifact.saveAs(exported);assert.equal(await digest(packPath),await digest(exported));
 assert(await p.isEnabled('#rmActor'));
 p.removeAllListeners('dialog');p.once('dialog',d=>d.dismiss());
 await p.click('#rmActor');assert.equal(await p.inputValue('#host'),last);assert(existsSync(packPath));
 await p.click('[data-page="casts"] [data-go="home"]');
 await set('wanzhou');await p.waitForSelector('#preview svg');assert.equal(await p.locator('#preview video').count(),0);
 await p.click('#openActors');await p.selectOption('#pickActor',last);
 p.removeAllListeners('dialog');p.once('dialog',d=>d.accept());await p.click('#rmActor');
 await p.waitForFunction(id=>!Array.from(document.querySelector('#pickActor').options).some(x=>x.value===id),last);
 assert(!existsSync(packPath));
 await p.click('[data-page="casts"] [data-go="home"]');await choose([exported]);
 assert.equal(last,await apply('原包重导'));
 assert.deepEqual((await readdir(folder)).filter(f=>f.endsWith('.part')),['my-video.part']);
 assert.deepEqual(faults,[]);console.log('PASS restart/preferences, closed token, export, remove and re-import with ID; no partial media or page errors',proof)
}catch(e){
 if(p){console.error('ui',await p.evaluate(()=>['movieMessage','notice','toast','draftMeta','linkstate'].map(id=>document.getElementById(id)?.textContent)),faults);await p.screenshot({path:join(proof,'failure.png')})}
 throw e
}finally{await browser.close();server.close();server.closeAllConnections()}
