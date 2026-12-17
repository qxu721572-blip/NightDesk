// Real desk, a separate local profile and the packaged example. No user media.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {makeServer} from '../server.mjs';
import {sampleId} from '../public/rolepack.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const root=await mkdtemp(join(tmpdir(),'nightdesk-cards-'));
const srv=makeServer({roleFolder:root,roleSample:join(process.cwd(),'..','角色包示例','栖月·窗边夜读.ndrole'),clips:()=>null,art:()=>null});
const browser=await chromium.launch({executablePath:process.env.STORY_CHROME,headless:true,args:['--no-first-run','--disable-background-networking','--disable-sync','--mute-audio']});
try{
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 const url='http://127.0.0.1:'+srv.address().port;
 const p=await browser.newPage({viewport:{width:1366,height:850},locale:'zh-CN'});
 const faults=[];
 p.on('pageerror',e=>{faults.push(e.message);console.error(e.message)});
 await p.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
 p.setDefaultTimeout(6500);
 const cards=p.locator('#roleCards .roleCard');
 const wait=n=>p.waitForFunction(n=>document.querySelectorAll('#roleCards .roleCard').length===n&&document.querySelector('#castCount').innerText===n+' 个',n);
 const erase=async(id,accept=true)=>{
   const tile=p.locator('.roleTile').filter({has:p.locator('[data-actor="'+id+'"]')});
   const name=await tile.locator('strong').innerText();
   let question='';
   p.once('dialog',async d=>{question=d.message();await (accept?d.accept():d.dismiss())});
   await tile.locator('.removeRole').click();assert(question.includes(name),question)
 };
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto(url);await wait(3);
 if(process.env.ND_PROOF)await p.locator('#characterDesk').screenshot({path:join(process.env.ND_PROOF,'roles.png')});
 await erase('wanzhou',false);assert.equal(await cards.count(),3);
 await erase('wanzhou');await wait(2);assert.equal(await p.inputValue('#host'),'shanlan');
 await erase('shanlan');await wait(1);assert.equal(await p.inputValue('#host'),sampleId);
 await erase(sampleId);await wait(0);
 assert.equal(await p.isVisible('#demoMovie'),false);
 assert.equal(await p.locator('#assetRows [data-asset^="v-"]').count(),0);
 await p.waitForSelector('#preview[data-backdrop=true] svg');
 assert.equal(await p.isVisible('#preview .reader'),false);
 assert.equal(await p.isVisible('#preview .book'),false);
 assert(await p.isVisible('#preview .windowLayer'));
 await p.reload();await p.waitForSelector('.emptyRoles');await wait(0);
 assert.equal(await p.inputValue('#host'),'nd-backdrop');
 if(process.env.ND_PROOF)await p.locator('#characterDesk').screenshot({path:join(process.env.ND_PROOF,'empty-cast.png')});
 await p.click('#openActors');await p.click('#restoreChoices button:first-of-type');
 await p.click('[data-page="casts"] [data-go="home"]');await wait(1);
 assert.equal(await p.inputValue('#host'),'wanzhou');
 await p.click('#openActors');await p.click('#restoreAll');await p.click('[data-page="casts"] [data-go="home"]');await wait(3);
 await p.click('[data-actor="shanlan"]');await p.waitForFunction(()=>document.querySelector('#host').value==='shanlan');
 await erase(sampleId);await wait(2);
 assert.equal(await p.inputValue('#host'),'shanlan');
 await p.reload();await wait(2);assert.equal(await p.inputValue('#host'),'shanlan');
 await p.selectOption('#host','nd-backdrop');await p.waitForSelector('#preview[data-backdrop=true] svg');
 assert.equal(await p.isVisible('#preview .reader'),false);
 await p.selectOption('#host','wanzhou');await p.waitForSelector('#preview .reader:visible');
 assert.deepEqual(faults,[]);
 console.log('PASS cancel, remove active and inactive examples, zero presenters, background only, persistence and restore')
}finally{await browser.close();srv.close();srv.closeAllConnections()}
