// Real app and its native desktop output. Only OCR input is a synthetic window.
import {requireTestDesktop} from './private-window.mjs';
requireTestDesktop();
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

export async function checkScenes({page:p,upload,wav,click,wait,calls,faults,shot,lib,accept}){
 const waitReady=async()=>{await p.waitForSelector('#quickPair:enabled');await p.waitForSelector('#preview[data-backdrop=true][data-scenery]')};
 const clean=async()=>{
   assert.equal(await p.inputValue('#host'),'nd-backdrop');
   assert.equal(await p.inputValue('#frameText'),'clean');
   assert.equal(await p.textContent('#preview'),'');
   assert.equal(await p.locator('#preview :is(.book,.reader,video,.stillVisual):visible').count(),0);
   assert.equal(await p.locator('#preview').evaluate(el=>getComputedStyle(el).backgroundImage.startsWith('url(')),true)
 };
 const fixture=async index=>{
   const png=await p.evaluate(n=>{
     const c=document.createElement('canvas');c.width=180;c.height=320;
     const ctx=c.getContext('2d');ctx.fillStyle=['#2c5471','#1c3342','#773152'][n];
     ctx.fillRect(0,0,180,320);return c.toDataURL().split(',')[1]
   },index);
   return {name:'夜景'+(index+1)+'.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')}
 };
 const scenes=process.env.ND_ART_PATHS?JSON.parse(process.env.ND_ART_PATHS):await Promise.all([0,1,2].map(fixture));
 await p.setInputFiles('#backdropFiles',scenes);
 await p.waitForSelector('#deskDialog[open]');
 assert.equal(await p.inputValue('#assetUse'),'backdrop');
 await p.check('#assetRights');await click('sheetApply');await waitReady();
 assert.equal(await p.inputValue('#liveShape'),'portrait');
 const cards=p.locator('#roleCards [data-scene^="bg-"]');
 assert.equal(await cards.count(),3);
 const ids=await cards.evaluateAll(nodes=>nodes.map(n=>n.dataset.scene));
 const main=ids[0];assert.equal(await p.inputValue('#scene'),main);await clean();
 const lines=Array.from({length:6},(_,i)=>{
   const clip=wav('原声'+i,1,180+i*40);
   return {line:'晚上好呀，第'+(i+1)+'句。',file:{name:clip.name,bytes:clip.buffer.toString('base64')}}
 });
 const pack=data=>({name:'短句.ndwelcome',mimeType:'application/octet-stream',buffer:Buffer.from(JSON.stringify({type:'nightdesk-welcome',version:1,lines:data}))});
 const source=process.env.ND_AUDIO_SET||pack(lines);
 const first=process.env.ND_AUDIO_SET?JSON.parse(await readFile(source,'utf8')).lines[0].line:lines[0].line;
 await p.setInputFiles('#welcomePack',pack([lines[0],{...lines[1],line:''}]));
 await wait('toast','第 2 句');assert.equal(await p.locator('#welcomeChoices input').count(),0);
 for(const id of ['welcomePack','assetFiles']){
   accept('6 句原声');await p.setInputFiles('#'+id,source);
   await wait('toast','已启用 6 句');
   await p.waitForFunction(()=>document.querySelector('#welcomeChoices input:checked')&&!document.querySelector('#phraseAdd').disabled);
   assert.equal(await p.locator('#welcomeChoices input').count(),6);
   assert.equal(await p.locator('#welcomeChoices input:checked').count(),6);
   if(id==='welcomePack')await p.waitForSelector('#toast',{state:'hidden'})
 }
 await p.selectOption('#welcomeEvery','5');
 await p.reload();await waitReady();
 assert.equal(await p.isChecked('#welcomeEnabled'),true);
 assert.equal(await p.inputValue('#welcomeSource'),'recorded');
 assert.equal(await p.inputValue('#welcomeEvery'),'5');
 assert.equal(await p.locator('#welcomeChoices input:checked').count(),6);
 assert((await p.locator('#welcomeChoices label').first().textContent()).includes(first));
 assert.equal(await p.inputValue('#scene'),main);
 await clean();await shot('after-reload');
 console.log('PASS full set import, reject malformed line with no partial save, deduplication, selection, order and restart');
 await p.selectOption('#liveShape','portrait-1080');
 await p.evaluate(async()=>{
   const {StageFeed}=await import('/stagefeed.mjs'),orig=StageFeed.prototype.nativeCanvas;
   StageFeed.prototype.nativeCanvas=function(...args){
     const canvas=orig.apply(this,args);window.outputScene=this.radio.snapshot().scene.id;
     window.programFrame=canvas;window.onAir=this.radio;
     return canvas
   }
 });
 await click('windowStart');await wait('windowLamp','已打开');
 const actual=async id=>{
   await p.waitForFunction(id=>window.outputScene===id,id);
   return p.evaluate(()=>{
     const c=window.programFrame;if(c.width!==1080||c.height!==1920)throw Error('Unexpected programme output size');
     return c.toDataURL('image/png').split(',')[1]
   })
 };
 const exports=[];
 for(const [i,id] of ids.entries()){
   await p.selectOption('#scene',id);const png=await actual(id);await clean();
   assert(!exports.includes(png));exports.push(png);
   await writeFile(join(lib,'program-'+(i+1)+'.png'),Buffer.from(png,'base64'))
 }
 await p.selectOption('#scene',main);assert.equal((await actual(main))===exports[0],true);
 if(process.env.ND_WINDOW_PROBE){
   const result=spawnSync(process.env.ND_WINDOW_PROBE,[join(lib,'real-window.png')],{windowsHide:true,encoding:'utf8',timeout:6000});
   assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/^1080\s+1920\s/);
   console.log('PASS borderless window',result.stdout.trim())
 }
 await upload([wav('上篇',4),wav('下篇',25,270)],'join','夜读');
 await wait('title','夜读');await click('play');await wait('phase','故事播放');
 await click('welcomeNow');await wait('events','REPLY_START');
 await clean();assert.equal((await actual(main))===exports[0],true,'A greeting changed the programme picture');
 await wait('events','REPLY_FINISH');await wait('now','第 2 / 2');await clean();
 assert.equal(calls.some(v=>v.endsWith('/welcome')),false);
 console.log('PASS 1080 x 1920 native output for three different scenes; original greeting at a story boundary without a face, text or TTS');
 await click('play');await wait('phase','已暂停');await click('windowEnd');await wait('windowStatus','已关闭');
 assert.deepEqual(faults,[])
}
