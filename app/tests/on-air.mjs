import assert from 'node:assert/strict';

export async function checkInteraction({page:p,click,upload,wav,wait,faults,calls,shot}){
 const key=process.env.ND_MODEL_VARIANT||'0.5b';
 const named=key==='0.5b';
 const paint=items=>p.evaluate(words=>window.messages(words),items);
 const count=action=>calls.filter(path=>path==='/api/desktop/'+action).length;
 let slow=0,read=0;
 p.on('response',async res=>{
   if(!res.url().endsWith('/api/desktop/read'))return;
   read++;if((await res.json().catch(()=>null))?.slow)slow++
 });
 await upload([wav('一',8),wav('二',9),wav('三',8),wav('四',9),wav('五',8)],'join','夜色');
 await click('interactionRules');
 assert(!await p.isChecked('#shortName')&&!await p.isChecked('#useModel'));
 await wait('modelStatus','已找到文件');
 await p.check('#entryEnabled');await p.check('#shortName');await p.selectOption('#modelSize',key);
 await p.check('#useModel');await wait('modelStatus','已校验',30000);
 await shot('model-config');await click('closeInteraction');
 await paint(['礼物行|星河来了']);await click('choosePanel');await click('confirmPanel');
 await wait('phase','故事播放');await wait('readerStatus','已有进场');
 await click('proAir');await wait('airEngine','PP-OCRv6');
 const incoming=named?'山月':'新来的朋友';
 const items=['礼物行|星河来了','礼物行|'+incoming+'来了'];
 await paint(items);await wait('statEnter','1');
 await wait('events','WELCOME_ARM');await shot('welcome-on-air');
 assert.equal(count('sayName'),Number(named));assert.equal(count('welcome'),Number(!named));
 if(named)await wait('lineText','本机点名欢迎');
 assert(!(await p.textContent('#onAir')).includes(incoming));
 await wait('statWelcome','1');await wait('events','REPLY_FINISH');
 const text='下班路上看见了彩虹。';
 const more=[...items,text];
 await paint(more);await wait('lineSource','本机 Qwen');
 await paint([...more,'礼物行|夏天来了']);await wait('statEnter','2');
 await p.waitForFunction(()=>{const s=document.querySelector('#lineText').textContent;return !!s&&!/等待合适|正在准备/.test(s)});
 const line=await p.textContent('#lineText');
 assert.notEqual(line,text);
 await shot('local-answer');await wait('statAnswer','1',16000);await wait('statChat','1');
 await p.waitForFunction(()=>document.querySelectorAll('#events li').length&&document.getElementById('events').textContent.split('REPLY_FINISH').length===3);
 await click('airRules');await wait('rulesStats','模型接话 1 次');await click('closeInteraction');
 assert.equal(count('answer'),1);assert.equal(count('welcome'),Number(!named));
 assert(!await p.evaluate(alias=>JSON.stringify([localStorage,sessionStorage,document.title,document.querySelector('#events').textContent,document.querySelector('#preview').textContent]).includes(alias),incoming));
 const messages=[...more,'不想活了'];await paint(messages);await wait('lineText','不想活了');
 await click('holdTake');await wait('holdTake','取消预约');await wait('phase','真人接管',13000);await wait('micBadge','麦克风关');
 await click('helpResume');await wait('phase','真人接管');await click('airPlay');await wait('phase','故事播放');
 assert.equal(count('answer'),1);assert.equal(calls.filter(v=>v.startsWith('/api/assist/')&&!v.endsWith('/status')).length,0);
 await p.keyboard.press('Escape');await wait('phase','急停锁定');
 assert.deepEqual(faults,[]);
 console.log('PASS',key,named?'safe nickname via local TTS':'general greeting for other alias','Qwen and Huihui at real boundaries, joins during answer, held takeover, no mic or online requests, OCR responses',read,'over 300ms',slow)
}
