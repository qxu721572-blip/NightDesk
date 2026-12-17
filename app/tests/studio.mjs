import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';
import {characters,scenes} from '../public/packs.mjs';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const runId='studio-'+new Date().toISOString().replace(/[:.]/g,'-');
const evidence=new URL('../evidence/'+runId+'/',import.meta.url);
await mkdir(evidence,{recursive:true});
const server=makeServer({clips:()=>null});server.listen(0,'127.0.0.1');await once(server,'listening');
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
 await tab('library');await page.fill('#storyTitle','自造测试音');
 await page.setInputFiles('#files',{name:'tone.wav',mimeType:'audio/wav',buffer:wav(11)});
 await page.click('#storyAdvanced summary');await page.fill('#marks','3.5,8');await page.fill('#captions','甲\n乙\n丙');await page.check('#rights');await click('importNow');
 await wait('stories','自造测试音');await page.locator('#stories .item').last().locator('button').first().click();
 await wait('title','自造测试音');await tab('library');await page.click('#phrasesPanel summary');
 await page.fill('#phraseText','晚安，好梦呀。');await page.setInputFiles('#phraseFile',{name:'short.wav',mimeType:'audio/wav',buffer:wav(1.6)});
 await page.check('#phraseRights');await click('phraseAdd');await wait('phrases','晚安，好梦呀。');
 pass('自造 WAV 导入与原声预录短句绑定');
 await tab('audio');await page.check('#failVoice');await page.check('#failText');await tab('home');await page.locator('#quickPhrases button').first().click();
 await wait('callout','预录短句');await tab('output');
 await page.click('#webBackup summary');const popup=page.waitForEvent('popup');await click('openWebProgram');const out=await popup;await out.locator('#avgo').click({timeout:7500});
 await wait('outState','备用网页出声');
 const tracks=await out.locator('#av').evaluate(v=>Array.from(v.srcObject.getTracks(),t=>t.kind));
 assert.deepEqual(tracks.sort(),['audio','video']);pass('高级备用网页转交声音，具备单音轨和单画轨');
 await click('recShort');await wait('outState','短录模式');await click('play');
 await wait('phase','预录短句');await wait('phase','故事播放');await wait('now','第 2 / 3');
 await click('play');await wait('phase','已暂停');pass('双模拟故障下，预录在第一停顿播出并续播');
 await click('recStop');await page.locator('#recSave').waitFor({state:'visible'});const dl=page.waitForEvent('download');await click('recSave');await (await dl).saveAs(file('local.webm'));
 const probe=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,codec_type,width,height,nb_read_frames','-of','json',file('local.webm')],{windowsHide:true,encoding:'utf8',timeout:30000});
 if(!probe.error){
  assert.equal(probe.status,0);const {streams}=JSON.parse(probe.stdout);
  assert.equal(streams.filter(s=>s.codec_type==='audio').length,1);const video=streams.filter(s=>s.codec_type==='video');assert.equal(video.length,1);assert.equal(video[0].width,720);assert.equal(video[0].height,1280);
  const pcm=spawnSync('ffmpeg',['-v','error','-i',file('local.webm'),'-vn','-ac','1','-ar','8000','-f','s16le','pipe:1'],{windowsHide:true,timeout:18000,maxBuffer:4000000});
  assert.equal(pcm.status,0);let ss=0;for(let i=0;i<pcm.stdout.length;i+=2)ss+=Math.pow(pcm.stdout.readInt16LE(i)/32768,2);
  metrics={streams,seconds:pcm.stdout.length/16000,rms:Math.sqrt(ss/(pcm.stdout.length/2))};
  assert(metrics.seconds>4&&metrics.rms>.008);console.log('measured',JSON.stringify(metrics));pass('FFprobe 实测 720×1280、单声轨、单画轨，解码非静音')
 }else pass('浏览器 WebM 已保存；当前环境缺少 ffprobe，未做轨道验证');
 recOK=true;await click('closeWebProgram');await wait('outState','主控出声');assert(await page.isDisabled('#micOn'));
 await tab('save');const backup=page.waitForEvent('download');await click('saveAll');
 const stream=await (await backup).createReadStream();const parts=[];for await(const chunk of stream)parts.push(chunk);
 const bytes=Buffer.concat(parts),serialized=bytes.toString('utf8');const config=JSON.parse(serialized);assert.equal(config.recordings.length,2);assert.equal(config.actor,'wanzhou');
 assert(!/credential|secret|workspace|password|comment|x-desk-token|provider|LILI-ART/i.test(serialized));pass('私人备份仅含编排和主动导入的两段合成测试资产');
 await page.close();const next=await create();await tab('save',next);
 await next.setInputFiles('#restoreFile',{name:'restore.json',mimeType:'application/json',buffer:bytes});await next.click('#restoreGo');
 await wait('phase','已暂停',next);await wait('title','自造测试音',next);await wait('now','第 2 / 3',next);
 await tab('home',next);await wait('quickPhrases','晚安，好梦呀。',next);assert.equal(await next.locator('#host').inputValue(),'wanzhou');
 await next.click('#play');await wait('phase','故事播放',next);await next.click('#take');await wait('phase','真人接管',next);
 await next.click('#stop');await wait('phase','急停锁定',next);pass('全新浏览器恢复角色、节目单、短句、进度，不自启，仍可接管和急停');
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);pass('无页面异常或项目外联')
}finally{
 console.log('evidence',file('studio.json'),'problems',errors);
 await browser?.close();server.closeAllConnections();server.close();
 await writeFile(new URL('studio.json',evidence),JSON.stringify({results,errors,external:failed.length,recOK,metrics,ok:results.length===8&&errors.length===0&&failed.length===0},null,2))
}
