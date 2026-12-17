import assert from 'node:assert/strict';
import {join} from 'node:path';

export async function checkCycles({page:p,click,upload,wav,wait,faults,calls,shot}){
 const dir=process.env.ND_ROLE_MEDIA;
 const livePicture=()=>p.waitForFunction(()=>{
   const v=document.querySelector('#preview .motionBackdrop');return v&&v.muted&&v.readyState>=2
 });
 await upload([wav('小窗',22)],'use');
 await p.setInputFiles('#backdropFiles',['测试-欢迎.webm','测试-待机.webm','测试-讲故事.webm'].map(n=>join(dir,n)));
 await p.check('#assetRights');await click('sheetApply');await p.waitForSelector('#deskDialog',{state:'hidden'});
 await livePicture();
 const count=async()=>assert.equal(await p.locator('.motionBackdrop').count(),1);
 await count();
 const background=()=>p.locator('#preview').getAttribute('data-scenery');
 const original=await background();
 await click('cycleSetup');
 await p.fill('#groupName','三个场景');
 await p.locator('#groupScenes input[value^="bg-"]').evaluateAll(boxes=>{for(const n of boxes)if(!n.checked)n.click()});
 await click('sheetApply');await p.waitForSelector('#deskDialog',{state:'hidden'});
 const active=await p.inputValue('#sceneGroup');assert(active);
 await click('play');await wait('phase','故事播放');
 await p.waitForFunction(id=>document.getElementById('preview').dataset.scenery!==id,original,{timeout:5000});
 await livePicture();await count();
 const second=await background();assert.notEqual(second,original);
 await p.waitForFunction(id=>document.getElementById('preview').dataset.scenery!==id,second,{timeout:5000});
 await livePicture();assert.notEqual(await background(),original);
 await p.waitForFunction(id=>document.getElementById('preview').dataset.scenery===id,original,{timeout:5000});
 assert.equal(await p.locator('#events li').filter({hasText:'STORY_START'}).count(),1);
 await count();await click('play');await wait('phase','已暂停');
 await shot('cycle-working');
 await p.reload();await livePicture();assert.equal(await p.inputValue('#sceneGroup'),active);
 await click('cycleNext');await p.waitForFunction(id=>document.getElementById('preview').dataset.scenery!==id,original);
 await p.selectOption('#sceneGroup','');await livePicture();assert.equal(await background(),original);
 await click('cycleSetup');await p.selectOption('#editingGroup',active);
 assert.equal(await p.locator('#groupScenes input:checked').count(),3);
 await click('sheetCancel');
 assert.deepEqual(faults,[]);assert.equal(calls.filter(s=>s.endsWith('/answer')).length,0);
 console.log('PASS 3 muted videos rotate on end, single decoder in preview, uninterrupted story, persisted group, manual step and stop')
}
