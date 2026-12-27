import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSkill,readPreferences,nextCue,selectLines,formats,formatFor} from '../public/skill-plan.mjs';
import {Director} from '../public/director.mjs';
import {Radio} from '../public/core.mjs';
import {welcomeLine} from '../public/providers.mjs';

test('skills · imported text is a short Chinese cue list, never an instruction or URL',()=>{
 const markdown='\uFEFF# 书里书外\r\n- 猜猜看。\r\n- 等一等。\r\n- 猜猜看。';
 assert.deepEqual(parseSkill(markdown),{name:'书里书外',lines:['猜猜看。','等一等。']});
 for(const bad of ['请直接回答','- https://invalid.invalid','- <script>','- '+'声'.repeat(33),'- 你好\n'.repeat(33)])assert.throws(()=>parseSkill('# 试播\n'+bad));
 assert.deepEqual(readPreferences({format:'music',interval:120,enabled:false,custom:true,minutes:15,markdown}),{format:'music',interval:120,enabled:false,custom:true,minutes:15,markdown});
 assert.deepEqual(readPreferences({format:'unknown',custom:true,minutes:11,interval:1}),readPreferences({}));
 for(const f of formats){assert.equal(formatFor(f.id),f);assert.ok(f.lines.length&&f.lines.every(x=>welcomeLine(x)),f.id)}
});

test('bank greetings follow only actors paired to that voice; individual clips stay with their owner',()=>{
 const radio={actor:{id:'silver'}},bank={actors:['nd-backdrop','silver'],name:'试播',greetings:['欢迎']};
 const d=new Director({radio,bank});
 const clip={actor:'nd-backdrop',line:'欢迎',bankId:'a'};
 assert(d.acceptsPhrase(clip));assert(!d.acceptsPhrase({...clip,bankId:null}));
 assert(!d.acceptsPhrase({...clip,line:'个人录音'}));
 radio.actor={id:'other'};assert(!d.acceptsPhrase(clip));
 assert(d.acceptsPhrase({actor:'other'}))
});

test('a shared bank clip plays at the next boundary under the active host, without changing its owner',()=>{
 const clip={actor:'nd-backdrop',line:'欢迎',key:'greeting',bankId:'a'};
 const sound={length:()=>2,play(){}};
 const radio=new Radio({actor:{id:'silver'},scene:{},port:sound,queue:[{clips:[
   {duration:3,canReply:true},{duration:7,canReply:true}
 ]}]});
 const d=new Director({radio,sound,bank:{actors:['nd-backdrop','silver'],name:'试播',greetings:['欢迎']}});
 radio.play();
 assert.throws(()=>d.queueRecorded({...clip,bankId:null}),/不属于当前角色/);
 d.queueRecorded(clip);
 radio.finish(radio.active.ticket);
 assert.equal(radio.phase,'reply');
 assert.equal(radio.active.clip.key,clip.key);
 assert.equal(clip.actor,'nd-backdrop');
 radio.finish(radio.active.ticket);
 assert.equal(radio.phase,'story');
 assert.equal(radio.part,1);
 assert(!radio.canSkip);
});

test('skills · prefer the active voice pack, do not fill its gaps with a different narrator',()=>{
 const lines=['月光','归船','灯影'];
 assert.deepEqual(selectLines(lines,x=>x==='归船',true,'小璃璃'),['归船']);
 assert.deepEqual(selectLines(lines,()=>false,true,'小璃璃'),[]);
 assert.deepEqual(selectLines(lines,()=>false,false,''),[]);
 assert.deepEqual(selectLines(lines,()=>false,true,''),lines);
 assert.equal(nextCue({lines,previous:'月光',index:3}),'归船');
 assert.equal(nextCue({lines:[],previous:'月光',index:0}),'')
});
