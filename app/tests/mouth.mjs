import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';
import {characters,scenes} from '../public/packs.mjs';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const runId='mouth-'+new Date().toISOString().replace(/[:.]/g,'-');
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
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round([0,1500,4300][Math.floor(i/(sr*.35))%3]*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
 return b
};
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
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
 for(const t of ['home','show','casts','library','review','audio','output','save','health','guide']){await tab(t);assert(await page.locator('[data-page="'+t+'"]').isVisible())}
 pass('缺图时默认晚舟与十页导航；无样音不会代播');
 await tab('home');await page.selectOption('#mode','listen');await page.selectOption('#host','wanzhou');await wait('swapnote','晚舟');
 await tab('library');await page.fill('#storyTitle','三档人声与环境基线');
 await page.setInputFiles('#files',{name:'story.wav',mimeType:'audio/wav',buffer:wav(154)});
 await page.click('#storyAdvanced summary');await page.fill('#marks','62,124,127,130,133,136,139,142,145,148,151');
 await page.check('#rights');await click('importNow');await wait('stories','三档人声与环境基线');
 await page.locator('#stories .item').last().locator('button').first().click();await wait('title','三档人声与环境基线');
 await tab('library');await page.click('#phrasesPanel summary');await page.fill('#phraseText','这是一条节拍演练音。');await page.setInputFiles('#phraseFile',{name:'reply.wav',mimeType:'audio/wav',buffer:wav(8.3)});
 await page.check('#phraseRights');await click('phraseAdd');await wait('phrases','节拍演练音');await tab('output');
 await click('recShort');await wait('outState','短录模式');await tab('home');
 page.on('console',m=>{if(m.text().startsWith('STAGE '))console.log(m.text())});
 metrics=await page.evaluate(async()=>{
   const $=id=>document.getElementById(id),tick=ms=>new Promise(ok=>setTimeout(ok,ms)),now=()=>performance.now(),at=now();
   const periods=[],bins={listen:[0,0,0],host:[0,0,0],reply:[0,0,0],rain:[0,0,0]},phase=()=>$('phase').textContent;
   let kind='',from=now();
   function mode(k){
    if(k===kind)return;
    if(kind)periods.push({part:kind,start:(from-at)/1000,end:(now()-at)/1000});
    console.log('STAGE '+k+' '+((now()-at)/1000).toFixed(2));from=now();kind=k
   }
   function fixture(k){
    if($('mode').value===k)return;
    $('mode').value=k;$('mode').dispatchEvent(new Event('change',{bubbles:true}))
   }
   function observe(){
    if(!kind||now()-from<270)return;
    const mouth=Number($('preview').style.getPropertyValue('--jaw'));
    if(!Number.isFinite(mouth)||!$('preview').querySelector('svg .jaw'))throw Error('mouth or host missing');
    bins[kind][mouth>.48?2:mouth>.1?1:0]++
   }
   $('play').click();
   let times=0,last=false;
   while(now()-at<230000){
    await tick(65);const p=phase(),n=Number($('now').textContent.match(/第 (\d+) \//)?.[1]||0);
    if(p==='故事播放'){
     if(last&&times>=8){mode('');$('play').click();break}
     last=false;
     if(n===1)mode('listen');
     if(n===2){fixture('host');mode('host')}
     if(n>=3){fixture('listen');mode('');const b=document.querySelector('#quickPhrases button');if(b&&!b.disabled)b.click()}
    }else if(p==='预录短句'){if(!last){times++;last=true;mode('reply')}}
    else if(['节目结束','音频待检查','急停锁定'].includes(p))throw Error('early stop '+p);
    observe()
   }
   for(let i=0;i<25&&phase()!=='已暂停';i++)await tick(40);
   if(times!==8||phase()!=='已暂停')throw Error('expected 8 replies and pause; got '+times+' '+phase());
   await tick(180);document.querySelector('[data-tab=audio]').click();$('rain').click();await tick(250);
   if(!$('rain').textContent.includes('关闭环境'))throw Error('ambient missing');
   mode('rain');while(now()-from<121000){observe();await tick(67)}
   mode('');$('rain').click();document.querySelector('[data-tab=output]').click();$('recStop').click();
   return {bins,periods,times,total:(now()-at)/1000}
 });
 await page.locator('#recSave').waitFor({state:'visible'});const dl=page.waitForEvent('download');await click('recSave');await (await dl).saveAs(file('modes.webm'));recOK=true;
 console.log('result',JSON.stringify(metrics));
 for(const k of ['listen','host','reply','rain']){
  const sum=metrics.periods.filter(x=>x.part===k).reduce((n,t)=>n+t.end-t.start,0);assert(sum>=(k==='rain'?120:60));const b=metrics.bins[k];
  if(k==='listen'||k==='rain')assert(b[0]>300&&!b[1]&&!b[2]);else assert(b.every(n=>n>120));
  pass(k+' '+sum.toFixed(2)+' s')
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[])
}finally{
 console.log('evidence',file('mouth.json'),'problems',errors);
 await browser?.close();server.closeAllConnections();server.close();
 await writeFile(new URL('mouth.json',evidence),JSON.stringify({results,errors,external:failed.length,recOK,metrics,ok:results.length===5&&errors.length===0&&failed.length===0},null,2))
}
