import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createAssist} from '../assist.mjs';
import {makeServer} from '../server.mjs';

// No credentials from the computer. Opaque fixtures exercise shape and cancellation only.
const fake=k=>'not-real-'+k+'-fixture';
const text={text:'bailian',voice:'local',textWorkspace:'north-example',limitText:2,allowPaid:true,systemVoice:'Serena'};
const newVoice={text:'bailian',voice:'bailian',voiceWorkspace:'south-example',limitVoice:2,allowPaid:true,systemVoice:'Cherry',keepRoute:'text'};
const request={id:'test_1',intent:'night',actor:'lili',fixture:'fixture-a'};
const reply=()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({line:'晚安，愿你今夜有个好梦。',action:'nod'})},finish_reason:'stop'}]}),{headers:{'Content-Type':'application/json'}});
const forbid=v=>assert.doesNotMatch(JSON.stringify(v),/not-real|north-example|south-example|Bearer|authorization|windows-internal/);
test('wizard · one route at a time, private owner memory, no implicit use and cumulative limit survives switching',async()=>{
 let calls=0;const routes=[];
 const ai=createAssist({transport:async(url,opts)=>{calls++;assert.equal(new URL(url).hostname,'north-example.cn-beijing.maas.aliyuncs.com');assert.equal(opts.headers.Authorization||opts.headers.authorization,'Bearer '+fake('text'));return reply()}});
 const promptKeys=async cfg=>{const k=cfg.text==='bailian'?'text':'voice';routes.push(k);return {[k]:fake(k)}};
 const start=await ai.configure(text,{promptKeys});forbid(start);
 assert.equal(start.text.verified,'untested');assert.equal(start.text.enabled,true);assert.equal(start.voice.mode,'local');
 const both=await ai.configure(newVoice,{promptKeys});forbid(both);
 assert.equal(both.text.budget,2);assert.equal(both.systemVoice,'Cherry');assert.deepEqual(routes,['text','voice']);assert.equal(calls,0);
 const a=await ai.handle('draft',request);forbid(a);ai.cancel(request.id);assert.equal(calls,1);
 const left=await ai.configure({text:'bailian',voice:'local',systemVoice:'Cherry',keepRoute:'text',allowPaid:false},{promptKeys});
 assert.equal(left.text.verified,'ok');assert.equal(left.voice.mode,'local');assert.equal(left.text.attempted,1);assert.deepEqual(routes,['text','voice']);
 const clean=ai.forget();assert.equal(clean.text.mode,'local');assert.equal(clean.text.attempted,1);forbid(clean);
 await assert.rejects(ai.configure({...text,limitText:1},{promptKeys}));assert.equal(routes.length,2);assert.equal(calls,1);
 await assert.rejects(ai.handle('mode',{text:'bailian',voice:'local',systemVoice:'Serena'}))
});
test('wizard · malformed or cancelled changes roll back, including a late and a failing native prompt',async()=>{
 let prompts=0;const ai=createAssist({transport:()=>assert.fail('configuration must not transmit')});
 const promptKeys=async()=>{prompts++;return {text:fake('text')}};
 const approved=await ai.configure(text,{promptKeys});
 for(const patch of [{textWorkspace:'sk-not-a-workspace'},{textWorkspace:'a.b'},{allowPaid:false},{endpoint:'http://127.0.0.1/'},{key:'private'},{limitText:21},{systemVoice:'unknown'},{keepRoute:'voice',limitVoice:2}]){
  await assert.rejects(ai.configure({...text,...patch},{promptKeys}));assert.deepEqual(ai.status(),approved)
 }
 assert.equal(prompts,1);
 for(const promptKeys of [()=>null,()=>({voice:'too-small'}),()=>{throw Error('windows-internal')}]){
   await assert.rejects(ai.configure(newVoice,{promptKeys}),err=>{forbid(err.message);return true});assert.deepEqual(ai.status(),approved)
 }
 let release;const work=ai.configure(newVoice,{promptKeys:async()=>new Promise(ok=>release=ok)});
 ai.abortSetup();release({voice:fake('voice')});await assert.rejects(work);assert.deepEqual(ai.status(),approved);
 const stale=ai.configure(newVoice,{promptKeys:async()=>new Promise(ok=>release=ok)});
 const baseline=ai.forget();release({voice:fake('voice')});await assert.rejects(stale);assert.deepEqual(ai.status(),baseline)
});
test('wizard · Huihui failure never switches to a paid voice or overwrites the active choice',async()=>{
 const ai=createAssist({transport:()=>assert.fail('no online voice'),synthesize:()=>{throw Error('voice missing')}});
 await assert.rejects(ai.configure({text:'local',voice:'windows',systemVoice:'Serena',allowPaid:false},{promptKeys:()=>assert.fail('no prompts')}));
 assert.equal(ai.status().voice.mode,'local');assert.equal(ai.status().windowsState,'unavailable')
});
test('hub · studio-only configuration, per-request billing consent and expiry, no credential or URL intake',async t=>{
 let now=9000,prompts=0,requests=0;
 const ai=createAssist({clock:()=>now,transport:()=>{requests++;return reply()}});
 const server=makeServer({clock:()=>now,clips:()=>null,art:()=>null,ai,promptKeys:async()=>{prompts++;return {text:fake('text')}}});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()});
 const origin='http://127.0.0.1:'+server.address().port;
 let headers={Origin:origin,'Content-Type':'application/json',Referer:origin+'/'};
 async function post(op,data,code=200,opts={}){
  const res=await fetch(origin+'/api/'+op,{method:'POST',headers:{...headers,...opts},body:JSON.stringify(data)});
  const out=await res.json();forbid(out);assert.equal(res.status,code,op);return out
 }
 const {key,operator}=await post('claim',{});
 headers['X-Desk-Token']=key;headers['X-Radio-Revision']='1';
 await post('frame',{frame:{phase:'story'}});
 await post('assist/configure',text,403);
 await post('bridge/start',{confirmed:true},403);
 headers['X-Operator-Proof']=operator;
 await post('assist/configure',text,403,{Origin:'https://invalid.invalid'});
 await post('assist/configure',text,409,{'X-Radio-Revision':'0'});
 await post('bridge/start',{confirmed:true,host:'test.invalid'},409);
 assert.equal(prompts,0);
 const s=await post('assist/configure',text);assert.equal(prompts,1);assert.equal(requests,0);assert.equal(s.text.verified,'untested');
 const cost={'X-Cost-Confirmed':'text','X-Radio-Mode':'bailian','X-Radio-Revision':String(s.revision)};
 await post('assist/draft',request,403);
 await post('assist/draft',request,403,{...cost,'X-Cost-Confirmed':'voice'});
 await post('assist/draft',request,403,{...cost,'X-Radio-Revision':'1'});
 await post('assist/draft',request,200,cost);assert.equal(requests,1);
 now+=12501;await post('assist/status',{},403);
 assert.equal(ai.status().text.mode,'local');assert.equal(ai.status().text.attempted,1);assert.equal(requests,1)
});