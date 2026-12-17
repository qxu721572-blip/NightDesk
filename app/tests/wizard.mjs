import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeServer} from '../server.mjs';
import {characters,scenes} from '../public/packs.mjs';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT||'playwright');
const exe=process.env.STORY_CHROME||String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
import {createAssist} from '../assist.mjs';
import {isOnline} from '../public/routes.mjs';
import {randomBytes} from 'node:crypto';
const wav=(seconds=4.5)=>{
 const sr=24000,b=Buffer.alloc(Math.floor(sr*seconds)*2+44);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<(b.length-44)/2;i++)b.writeInt16LE(Math.round(4200*Math.sin(i/sr*2*Math.PI*(210+30*Math.floor(i/sr)))),44+i*2);
 return b
};

const evidence=new URL('../evidence/setup-'+new Date().toISOString().replace(/[:.]/g,'-')+'/',import.meta.url);await mkdir(evidence,{recursive:true});
const checks=[],errors=[],requests=[],prompts=[];
const pass=(title,value=true)=>{assert(value,title);checks.push(title);console.log('ok',title)};
let delayed=null,lastText='',lastAudio='',listStatus=200;
const fake=()=>randomBytes(24).toString('hex'),keys={text:fake(),voice:fake()};
const probe=(value)=>assert(!Object.values(keys).some(k=>JSON.stringify(value).includes(k)),'token disclosed');
const example='夜色正好，愿你好梦。';
const ai=createAssist({resolver:async host=>[{address:['api.breeze.blue','dashscope.aliyuncs.com'].includes(host)?'198.18.0.73':'93.184.216.34',family:4}],transport:async(url,req)=>{
 if(req.method==='GET'){
   assert.equal(url,'https://api.breeze.blue/v1/voices?page=1&page_size=100');
   assert.equal(req.headers['xi-api-key'],keys.voice);
   requests.push('list');
   if(listStatus!==200)return new Response(keys.voice,{status:listStatus});
   return Response.json({voices:[{voice_id:'voc_sampleA',name:'测试 · 静夜'},{voice_id:'bad/id',name:'无效条目'}],has_more:false})
 }
 const voice=!url.endsWith('/chat/completions');
 if(url.includes('api.breeze.blue')){
    assert.equal(req.headers['xi-api-key'],keys.voice);assert.equal(JSON.parse(req.body).model_id,'breeze-tts-2');
    assert.equal(url,'https://api.breeze.blue/v1/text-to-speech/voc_sampleA?output_format=pcm_24000')
 }
 if(!voice)lastText=JSON.parse(req.body).messages[1].content;
 if(url.includes('api.breeze.blue'))lastAudio=JSON.parse(req.body).text;
 requests.push(voice?'voice':'text');
 if(delayed)await delayed;
 if(!voice)return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({line:example,action:'smile'})}}]}),{headers:{'Content-Type':'application/json'}});
 const raw=wav(.45).subarray(44);
 if(url.includes('.maas.aliyuncs.com')||url.includes('dashscope.aliyuncs.com'))return new Response('data: '+JSON.stringify({output:{audio:{data:raw.toString('base64')},finish_reason:'stop'}})+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
 return new Response(raw,{headers:{'Content-Type':'audio/pcm'}})
}});
const server=makeServer({ai,clips:()=>null,art:()=>null});
server.listen(0,'127.0.0.1');await once(server,'listening');const root='http://127.0.0.1:'+server.address().port;
let browser,p;
try{
 browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{}),args:['--mute-audio','--disable-background-networking','--disable-gpu','--disable-background-timer-throttling']});
 const context=await browser.newContext({viewport:{width:1366,height:768},locale:'zh-CN'});
 await context.route('**/*',route=>{
   const url=route.request().url();
   if(url.startsWith(root+'/')||/^(data|blob):/.test(url)){probe([url,route.request().postData()]);return route.continue()}
   errors.push('forbidden external request');return route.abort()
 });
 p=await context.newPage();p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{errors.push('blocker dialog');d.dismiss()});
 const click=id=>p.locator('#'+id).click(),set=(k,m)=>p.check('input[name='+k+'Provider][value='+m+']');
 const wait=(id,t)=>p.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,t]);
 const text=id=>p.textContent('#'+id);
 const screenshot=async file=>{await p.screenshot({path:fileURLToPath(new URL(file+'.png',evidence))})};
 const inputKey=async k=>{
   const el=p.locator('#'+k+'Secret');await el.waitFor({state:'visible'});
   assert.equal(await el.getAttribute('type'),'password');
   keys[k]=fake();await el.fill(keys[k]);prompts.push(k)
 };
 const checkWidth=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow');
 const checkVars=async()=>probe(await p.evaluate(()=>[document.documentElement.outerHTML,JSON.stringify(localStorage),JSON.stringify(sessionStorage),location.href]));
 const tab=async id=>{if(!await p.locator('#moreDesk').evaluate(n=>n.open))await p.click('#moreDesk summary');await p.click('[data-tab='+id+']')};
 await p.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('nightdesk-view-05'))localStorage.setItem('nightdesk-view-05','pro')});
 await p.goto(root);await wait('costBadge','外部 0 次');await wait('notice','未附带试音');
 await checkWidth();await screenshot('01-home');
 await click('quickAliVoice');await checkWidth();await screenshot('01-voice');
 assert(!await p.isVisible('#voiceWorkspace')&&!await p.isVisible('#voiceModel')&&!await p.isVisible('#limitVoice'));
 await click('setupClose');await click('quickBreeze');await checkWidth();await screenshot('01-breeze');await click('setupClose');
 await click('tryReply');assert(await p.locator('#message').evaluate(n=>document.activeElement===n));
 await click('pickStory');await checkWidth();await screenshot('01-story');await tab('home');
 await click('setupTextAPI');await checkWidth();await screenshot('02-text');
 pass('visible text choices, voice protected',await p.locator('#setupText input').count()===7&&!await p.isVisible('#routeVoice'));
 await set('text','deepseek');await click('setupNext');await screenshot('03-quick');
 pass('no base URL required for DeepSeek',!await p.isVisible('#textBase')&&!await p.isVisible('#textWorkspace')&&await p.inputValue('#textModel')==='deepseek-flash');
 await p.fill('#limitText','5');await inputKey('text');await click('detailsNext');await screenshot('04-submit');
 pass('inline masked key with explicit confirmation',await p.isDisabled('#setupSave')&&requests.length===0);
 await p.check('#setupConsent');await click('setupSave');await wait('textBrief','已设置');
 pass('configuration alone makes no calls',requests.length===0&&prompts.length===1);
 await click('testTextAPI');await wait('chargeNote','晚安');await screenshot('05-consent');await click('chargeNo');
 pass('declined text test never dispatches',requests.length===0);
 await click('testTextAPI');await click('chargeYes');await wait('safeStatus',example);await wait('textBrief','1/5');
 pass('text test returns no unsolicited voice or programme',requests.join(',')==='text'&&!JSON.stringify(await(await fetch(root+'/api/view')).json()).includes(example));
 await click('setupVoiceAPI');await screenshot('06-voice');await set('voice','azure');await click('setupNext');
 await click('detailsNext');await wait('setupMessage','区域');
 pass('missing region kept previous settings',!ai.status().voice.online&&ai.status().text.verified==='ok'&&prompts.length===1);
 await p.selectOption('#voiceRegion','eastasia');await p.fill('#limitVoice','5');await screenshot('07-region');
 await inputKey('voice');await click('detailsNext');await p.check('#setupConsent');await click('setupClose');assert.equal(await p.inputValue('#voiceSecret'),'');
 pass('inline cancellation clears the entry and preserves routes',ai.status().text.attempted===1&&!ai.status().voice.online);
 await click('setupVoiceAPI');await set('voice','azure');await click('setupNext');await p.selectOption('#voiceRegion','eastasia');
 await inputKey('voice');await click('detailsNext');await p.check('#setupConsent');await click('setupSave');await wait('voiceBrief','已设置');
 pass('Azure keeps previous draft route and usage',ai.status().text.mode==='deepseek'&&ai.status().text.attempted===1&&requests.length===1);
 await click('testVoiceAPI');await wait('chargeNote','语音测试');await click('chargeNo');
 pass('declined voice test never dispatches',requests.length===1);
 await click('testVoiceAPI');await click('chargeYes');await wait('safeStatus','测试音');await wait('voiceBrief','1/5');
 await screenshot('08-result');await click('monitorSample');await checkVars();
 pass('separate voice turn and manual monitor only',requests.join(',')==='text,voice');
 await click('sample');await tab('review');await p.click('#comments [data-ai=draft]');await click('chargeNo');
 pass('actual draft declined independently',requests.length===2);
 await p.click('#comments [data-ai=draft]');await click('chargeYes');await wait('comments',example);
 await p.click('#comments [data-ai=voice]');await click('chargeNo');
 pass('unapproved synthesis remains a draft',requests.join(',')==='text,voice,text');
 await p.click('#comments [data-ai=voice]');await click('chargeYes');await p.waitForSelector('#comments [data-ai=armed]');
 pass('confirmed response queued, no automatic playback',requests.join(',')==='text,voice,text,voice'&&(await(await fetch(root+'/api/view')).json()).frame.phase==='idle');
 await click('drawerClose');await click('skip');await click('setupTextAPI');await set('text','custom');await click('setupNext');
 await p.fill('#textBase','https://127.0.0.1/v1');await p.fill('#textOwn','my-model');await click('detailsNext');
 await wait('setupMessage','HTTPS');pass('intranet address rejected before key entry',prompts.length===3);
 await p.fill('#textBase','https://text.example.org/v1');await inputKey('text');await click('detailsNext');await p.check('#setupConsent');
 pass('exact custom destination separately gated',await p.isDisabled('#setupSave')&&(await text('textAuth')).includes('text.example.org'));
 await p.check('#textAllowed');await click('setupSave');await wait('textHeadline','text.example.org');
 pass('voice unchanged after new destination',ai.status().voice.mode==='azure'&&ai.status().voice.attempted===2);
 await p.setViewportSize({width:390,height:844});await checkWidth();await click('setupVoiceAPI');await checkWidth();await screenshot('09-narrow');
 await set('voice','eleven');await click('setupNext');await checkWidth();await screenshot('10-id');
 await p.fill('#elevenVoice','ExampleVoiceId123456');await inputKey('voice');await click('detailsNext');await checkWidth();await p.check('#setupConsent');await click('setupSave');await wait('voiceHeadline','ElevenLabs');
 await checkVars();pass('narrow 3-step flow and exact voice route',ai.status().voice.mode==='eleven');
 let release;delayed=new Promise(ok=>release=ok);
 await click('testVoiceAPI');await click('chargeYes');await p.waitForSelector('#stopSample');
 for(let i=0;i<100&&requests.length<5;i++)await new Promise(ok=>setTimeout(ok,20));
 assert.equal(requests.length,5);
 await p.keyboard.press('Escape');await wait('play','解除急停');release();delayed=null;await wait('safeStatus','已取消');
 pass('hard stop cancels late sample, not routed',!await p.isVisible('#monitorSample')&&ai.status().voice.verified!=='ok');
 await click('offlineNow');await wait('safeStatus','释放');await checkVars();
 pass('returned offline without resetting budget',!ai.status().voice.online&&!ai.status().text.online&&ai.status().voice.attempted===3);
 await click('play');await p.setViewportSize({width:1366,height:768});
 await click('quickBailian');await checkWidth();await screenshot('11-both');
 pass('Beijing one-page defaults',!await p.isVisible('#textWorkspace')&&!await p.isVisible('#voiceWorkspace')&&!await p.isVisible('#limitVoice')&&await p.isVisible('#setupTimbre'));
 const previous=requests.length;await inputKey('text');assert(!await p.isVisible('#voiceSecret'));
 await click('fastListen');await p.waitForSelector('#chargeDialog[open]');await wait('chargeNote','语音测试');
 pass('saving a preset never spends',requests.length===previous&&ai.status().voice.mode==='bailian'&&ai.status().text.mode==='bailian');
 await click('chargeYes');await wait('safeStatus','已在本机播放');await checkVars();
 const oldPrompts=prompts.length;
 await click('quickAliVoice');await screenshot('12-beijing');await p.selectOption('#setupTimbre','Seren');
 await click('fastListen');await p.waitForSelector('#chargeDialog[open]');await wait('chargeNote','语音测试');await click('chargeNo');
 pass('change only timbre, no re-entry or charge on cancel',prompts.length===oldPrompts&&requests.length===previous+1&&ai.status().systemVoice==='Seren');
 await p.setViewportSize({width:390,height:844});
 await click('quickAliVoice');await checkWidth();await screenshot('13-narrow');
 await p.click('#voiceFine summary');await p.fill('#voiceWorkspace','https://llm-example.cn-beijing.maas.aliyuncs.com/compatible-mode/v1');
 await inputKey('voice');await click('detailsNext');await wait('safeStatus','已设置');
 pass('private endpoint needs a newly entered key',ai.status().voice.dedicated&&prompts.length===oldPrompts+1);
 await click('quickBreeze');await checkWidth();await screenshot('14-breeze');
 assert(await p.isVisible('#readVoices')&&!await p.isVisible('#fastListen')&&!await p.isVisible('#detailsNext'));
 await inputKey('voice');await click('readVoices');await p.waitForSelector('#breezeList');await checkWidth();
 pass('one read without changing the active service',ai.status().voice.mode==='bailian'&&requests.at(-1)==='list'&&await p.locator('#breezeList option').count()===2);
 await p.selectOption('#breezeList','voc_sampleA');assert(await p.isVisible('#fastListen'));await screenshot('15-picker');
 await click('fastListen');await p.waitForSelector('#chargeDialog[open]');await wait('chargeNote','语音测试');await click('chargeYes');await wait('safeStatus','已在本机播放');
 pass('Breeze list and speech share one credential',prompts.length===oldPrompts+2&&ai.status().voice.mode==='breeze'&&requests.length===previous+3);
 await checkVars();
 const reusePrompts=prompts.length,reuseCount=ai.status().voice.attempted;
 await click('quickBreeze');assert(await p.isChecked('#reuseKey'));await p.click('#manualVoice summary');
 const remaining=await text('voiceBudget');
 listStatus=403;
 await click('readVoices');await wait('setupMessage','读取权限');await checkWidth();await checkVars();
 pass('Breeze permission failure leaves current settings and voice budget alone',!await p.isVisible('#breezeList')&&await p.isChecked('#reuseKey')&&await text('voiceBudget')===remaining&&ai.status().voice.attempted===reuseCount);
 listStatus=200;
 await click('readVoices');await p.waitForSelector('#breezeList');await checkWidth();
 pass('operator can read again with the same key and no speech charge',prompts.length===reusePrompts&&await text('setupMessage')===''&&await text('voiceBudget')===remaining&&await p.locator('#breezeList option').count()===2&&ai.status().voice.attempted===reuseCount);
 await click('setupClose');await checkVars();
 await click('tryReply');
 for(const line of ['我喜欢这个小猫名字','我不喜欢这个小猫名字','我不喜欢这个小猫名字']){
   await p.fill('#message',line);await p.click('#comment button')
 }
 await wait('suggestion','我不喜欢');await p.click('#suggestion [data-ai=draft]');
 await p.waitForSelector('#sendLine');await checkWidth();await screenshot('16-preview');
 pass('opposing comments kept separate',await p.inputValue('#reviewedLine')==='我不喜欢这个小猫名字'&&(await text('comments')).includes('我喜欢这个小猫名字'));
 await p.fill('#reviewedLine','手机号一二三四五');assert(await p.isDisabled('#sendLine'));
 await p.fill('#reviewedLine','我觉得这只小猫应该叫雪团');await click('sendLine');
 await p.waitForSelector('#reviseLine');pass('only reviewed excerpt was shared',JSON.parse(lastText).听众留言==='我觉得这只小猫应该叫雪团');
 await p.fill('#reviseLine','雪团这个名字也很可爱。');await click('saveRevision');await wait('suggestion','人工已改');
 await p.click('#suggestion [data-ai=voice]');await wait('chargeNote','雪团这个名字');await click('chargeYes');await p.waitForSelector('#suggestion [data-ai=armed]');
 pass('cloud voice received the newly approved line only',lastAudio==='雪团这个名字也很可爱。');
 await click('skip');await click('offlineNow');await wait('safeStatus','释放');
 await click('setupVoiceAPI');await set('voice','custom');await click('setupNext');
 await p.fill('#voiceBase','https://api.breeze.blue/v1');await p.keyboard.press('Tab');await p.waitForSelector('#breezeBox');
 pass('known API host never enters the generic speech adapter',!await p.isVisible('#voiceOwn'));
 await click('setupClose');await checkVars();
 await click('quickBreeze');await p.click('#manualVoice summary');await p.fill('#breezeVoice','voc_sampleA');await inputKey('voice');const before=requests.length;
 await click('detailsNext');await wait('safeStatus','已设置');
 pass('known Breeze ID can skip both listing and speech',ai.status().voice.mode==='breeze'&&requests.length===before);
 await click('offlineNow');await wait('safeStatus','释放');
 listStatus=403;
 await click('quickBreeze');await inputKey('voice');await click('readVoices');await wait('setupMessage','读取权限');
 pass('failed list keeps the masked input on this page for a retry',await p.inputValue('#voiceSecret')===keys.voice);
 await click('setupClose');assert.equal(await p.inputValue('#voiceSecret'),'');await checkVars();
 assert.deepEqual(errors,[]);
 pass('no external browser connections, no raw keys on wire or in storage');
 await writeFile(new URL('wizard.json',evidence),JSON.stringify({checks,requests,errors},null,2))
}catch(e){
 console.error(errors);if(p)await p.screenshot({path:fileURLToPath(new URL('failure.png',evidence))}).catch(()=>{});throw e
}finally{
 await browser?.close();server.closeAllConnections();server.close()
}
