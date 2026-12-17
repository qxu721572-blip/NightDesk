// Real main desk and encrypted store in a new temporary folder. Only provider I/O is substituted.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {makeServer} from '../server.mjs';
import {createAssist} from '../assist.mjs';
import {windowsVault} from '../session.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const root=await mkdtemp(join(tmpdir(),'nightdesk-assistant-'));
const requests=[],faults=[];
let next={action:'none',answer:'已连接。'};
const assistant=createAssist({vault:windowsVault(root),transport:async(_url,options)=>{
 const sent=JSON.parse(JSON.parse(options.body).messages.at(-1).content);requests.push(sent);
 if(options.headers.Authorization!=='Bearer assistant-test-only')throw Error('Unexpected credential');
 if(sent.问题==='取消这条')return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('cancel'))));
 return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(next)}}],usage:{total_tokens:73}}),{headers:{'Content-Type':'application/json'}})
}});
const ai=createAssist({transport:async()=>{throw Error('unexpected live provider request')}});
const srv=makeServer({ai,assistant,roleFolder:join(root,'roles'),roleSample:join(process.cwd(),'..','角色包示例','栖月·窗边夜读.ndrole'),clips:()=>null,art:()=>null});
const browser=await chromium.launch({executablePath:process.env.STORY_CHROME,headless:true,args:['--no-first-run','--disable-background-networking','--disable-sync','--mute-audio']});
try{
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 const url='http://127.0.0.1:'+srv.address().port;
 const p=await browser.newPage({viewport:{width:1366,height:850},locale:'zh-CN'});
 p.setDefaultTimeout(7200);
 p.on('pageerror',e=>{faults.push(e.message);console.error(e.message)});
 p.on('dialog',d=>d.accept());
 await p.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
 p.on('request',req=>{if(req.postData()?.includes('assistant-test-only'))faults.push('cleartext')});
 const click=id=>p.click('#'+id),wait=(id,s)=>p.waitForFunction(([id,s])=>document.getElementById(id)?.textContent.includes(s),[id,s]);
 const snap=async(name,sel)=>{if(process.env.ND_PROOF)await (sel?p.locator(sel):p).screenshot({path:join(process.env.ND_PROOF,name+'.png')})};
 const open=async()=>{await p.waitForSelector('#openAssistant:enabled');await click('openAssistant');await p.waitForSelector('#helperSend:enabled')};
 const send=async text=>{await p.fill('#helperInput',text);await click('helperSend')};
 const draft=async(text,action,answer)=>{
   next={action,answer};await send(text);
   await p.waitForFunction(answer=>document.querySelector('#helperDraft').value===answer,answer)
 };
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto(url);await p.waitForSelector('#openAssistant:enabled');await snap('console');await open();
 const live=ai.status();
 await wait('helperProvider','本机指南');
 for(const width of [1920,1366,1280,1190,1120,1024,936,835,768,726,690,420,375,360]){
   await p.setViewportSize({width,height:800});
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   const info=await p.evaluate(()=>{
     const rect=id=>document.querySelector('#'+id).getBoundingClientRect();
     const a=rect('openAssistant'),b=rect('stop'),d=rect('assistantPanel');
     return [document.documentElement.scrollWidth-innerWidth,Math.round(b.right-innerWidth),a.width,d.width,Math.round(a.bottom),Math.round(d.top)]
   });
   if([360,768,1190].includes(width))await snap('top-'+width,'#topBar');
   assert(info[0]<=0&&info[1]<=0&&info[2]>0&&info[3]<=width&&info[4]<=info[5]+4,'layout '+width+' '+info)
 }
 await p.setViewportSize({width:1366,height:850});await snap('desk');
 await p.click('[data-tip="chat"]');await wait('helperAnswer','还没接入');
 await click('helperApply');assert(await p.isHidden('#assistantPanel'));await open();
 for(const [q,area] of [['打开试播体检','health'],['怎么设置画面采集','channels'],['在哪里录制','output'],['怎么备份','save'],['房间管理','rooms'],['混音','audio']]){
   await send(q);await click('helperApply');assert(await p.isVisible('[data-page="'+area+'"]'),q);await open()
 }
 await p.click('[data-tip="roles"]');await click('helperApply');
 assert(await p.isVisible('#characterDesk'));await open();
 await send('把定时欢迎改为每三分钟');await wait('helperApply','3 分钟');
 assert.equal(await p.inputValue('#welcomeEvery'),'10');
 await click('helperApply');await wait('helperPlan','已应用');
 assert.equal(await p.inputValue('#welcomeEvery'),'3');assert(await p.isChecked('#welcomeEnabled'));
 assert.equal(requests.length,0);
 await click('helperConfig');await snap('assistant-config','#assistantPanel');
 await p.fill('#helperKey','assistant-test-only');await click('helperSave');
 await wait('helperFeedback','已加密保存');
 assert(!(await readFile(join(root,'services.dpapi'))).includes('assistant-test-only'));
 assert.equal(requests.length,0);assert.equal(await p.inputValue('#helperKey'),'');
 await click('helperConfig');await click('helperTest');await wait('helperFeedback','连接成功');
 assert.equal(requests.length,1);assert.equal(requests[0].状态,undefined);
 await click('helperConfig');
 next={action:'mark-on',answer:'可在节目画面下方开启 AI 标识。'};
 await send('打开画面标识');await wait('helperApply','开启 AI 标识');
 assert.equal(await p.inputValue('#frameText'),'clean');
 assert.equal(requests.at(-1).状态.弹幕,'未接入');
 await click('helperApply');await wait('helperPlan','已应用');assert.equal(await p.inputValue('#frameText'),'mark');
 await p.uncheck('#helperShare');
 await draft('写一条欢迎语','greeting','晚风正好，欢迎坐一会儿。');
 assert.equal(requests.at(-1).状态,undefined);
 assert(!(await p.inputValue('#welcomeLines')).includes('晚风正好'));
 await snap('assistant-draft','#assistantPanel');
 await click('helperApply');await wait('helperFeedback','已加入');
 assert((await p.inputValue('#welcomeLines')).includes('晚风正好'));
 await draft('拟一句回复','reply','这盏灯也为你亮着。');
 await click('helperApply');await wait('helperFeedback','没有立即播出');
 assert((await p.inputValue('#scriptLines')).includes('这盏灯也为你亮着'));
 await draft('写个故事','story','今晚有一只打盹的小猫。');
 const download=p.waitForEvent('download');await click('helperApply');
 assert((await readFile(await (await download).path(),'utf8')).includes('今晚有一只打盹的小猫'));
 await send('取消这条');await p.waitForSelector('#helperCancel:visible');
 await p.waitForFunction(()=>document.querySelector('#helperFeedback').innerText.includes('正在询问'));
 await click('helperCancel');await wait('helperFeedback','停止等待');
 await p.reload();await open();await wait('helperProvider','DeepSeek');
 assert.equal(await p.inputValue('#welcomeEvery'),'3');
 assert((await p.inputValue('#welcomeLines')).includes('晚风正好'));
 await click('helperConfig');await click('helperForget');await wait('helperFeedback','已清除');
 assert.equal(await windowsVault(root).read(),null);
 await p.fill('#helperKey','assistant-test-only');await click('helperTest');await wait('helperFeedback','连接成功');
 await click('helperForget');await wait('helperFeedback','已清除');
 await p.uncheck('#helperRemember');await p.fill('#helperKey','assistant-test-only');await click('helperSave');
 await wait('helperFeedback','仅本次有效');assert.equal(await windowsVault(root).read(),null);
 await click('helperConfig');await click('helperTest');await wait('helperFeedback','连接成功');
 await click('helperForget');await wait('helperFeedback','已清除');
 await click('helperConfig');
 await click('closeHelper');assert(await p.isHidden('#assistantPanel'));
 assert(!(await p.innerText('#phase')).includes('急停'));
 await open();await p.keyboard.press('Escape');await wait('phase','急停');
 assert(await p.isHidden('#assistantPanel'));
 assert.equal(ai.status().text.attempted,live.text.attempted);
 assert.deepEqual(faults,[]);
 console.log('PASS assistant drawer, local navigation, confirmation, encrypted save, mock AI, drafts, cancel, reload, forget and emergency stop')
}finally{await browser.close();srv.close();srv.closeAllConnections()}
