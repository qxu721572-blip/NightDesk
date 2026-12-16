import assert from 'node:assert/strict';
import test from 'node:test';
import {createAssist,PublicError} from '../assist.mjs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';
const conf={text:'bailian',voice:'bailian',workspace:'isolated-fixture',allowPaid:true,limitText:3,limitVoice:3,systemVoice:'Serena'};
const key=k=>'test-not-a-key-'+k;
const input=(id='c1')=>({id,intent:'night',actor:'lili',fixture:'fixture-a'});
const confirm=(d)=>({id:d.id,ticket:d.ticket,confirmed:true});
const line='晚安，愿你今夜有个好梦。';
const draft=(o={line,action:'nod'})=>({choices:[{message:{content:JSON.stringify(o)},finish_reason:'stop'}],usage:{total_tokens:81}});
const response=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const pcm=Buffer.alloc(12000,7);
const packet=(data,end=false)=>'data: '+JSON.stringify({output:{audio:{data,url:end?'https://invalid.invalid/never':''},finish_reason:end?'stop':null},usage:{characters:13}})+'\n\n';
const sse=(body)=>new Response(body,{headers:{'content-type':'text/event-stream'}});
test('strict local-only setup, no secret persisted or bearer inherited implicitly',async()=>{
 let reads=0;const a=createAssist({getKey:()=>{reads++;throw Error()}});const s=a.status();assert.equal(reads,0);
 assert.equal(s.text.mode,'local');assert.equal(s.voice.mode,'local');assert.equal(s.text.attempted,0);
 await assert.rejects(a.handle('mode',{text:'bailian',voice:'local',systemVoice:'Cherry'}));
 const d=await a.handle('draft',{...input(),intent:'name'});assert.equal(d.line,'好呀，就听你的，叫它小满吧。');
 const v=await a.handle('voice',confirm(d));assert.equal(v.kind,'fixture');assert.equal(v.key,'demo4');assert.equal(reads,0);
 const b=createAssist();let masked=0;
 const cfg={text:'bailian',voice:'off',textWorkspace:'sample-space',limitText:1,allowPaid:true,systemVoice:'Serena'};
 const opts={promptKeys:async()=>{masked++;return {text:key('text')}}};
 const blocked=process.env.NODE_USE_ENV_PROXY==='1'||process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0';
 if(blocked){await assert.rejects(b.configure(cfg,opts));assert.equal(masked,0);return}
 const got=await b.configure(cfg,opts);assert.equal(masked,1);assert.equal(got.text.enabled,true);
 assert.equal(got.text.configured,'bailian');assert.equal(got.text.budget,1);
 assert.equal(got.voice.mode,'off');assert.doesNotMatch(JSON.stringify(got),/sample-space|test-not-a-key/);
 await assert.rejects(b.configure({...cfg,limitText:-1},opts));assert.equal(masked,1)
});
test('workspace, unknown setting, missing secret, zero cap and no consent fail closed before dispatch',async()=>{
 let calls=0;
 for(const change of [{textWorkspace:'zone.test'},{workspace:'http://127.0.0.1'},{workspace:'bad/path'},{workspace:'bad:443'},{baseURL:'https://invalid.invalid'},{allowPaid:false},{limitText:0},{limitText:1000},{workspace:'x'.repeat(70)},{apiKey:'no'}]){
  const a=createAssist({config:{...conf,...change},getKey:key,transport:()=>{calls++}});
  assert(!a.status().text.enabled);await assert.rejects(a.handle('draft',input()))
 }
 const a=createAssist({config:conf,getKey:k=>k==='voice'?key(k):'',transport:()=>{calls++}});assert(!a.status().text.enabled);assert(a.status().voice.enabled);
 await assert.rejects(a.handle('draft',input()));assert.equal(calls,0)
});
test('owner only sends reviewed enum; SSE fragmented across bytes; no retrieval of returned URL; sample-exact WAV',async t=>{
 const all=[];
 const upstream=createServer(async(req,res)=>{
  const parts=[];for await(const c of req)parts.push(c);
  const body=JSON.parse(Buffer.concat(parts).toString());all.push({body,headers:req.headers,path:req.url});
  if(req.url.endsWith('/completions')){
   res.writeHead(200,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(draft()))
  }else{
   res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8'});
   const s=[packet(pcm.subarray(0,4890).toString('base64')),packet(pcm.subarray(4890).toString('base64')),packet('',true)].join('');
   res.write(s.slice(0,71));res.write(s.slice(71,-39));res.end(s.slice(-39))
  }
 });
 upstream.listen(0,'127.0.0.1');await once(upstream,'listening');t.after(()=>{upstream.closeAllConnections();upstream.close()});
 const a=createAssist({config:conf,getKey:key,transport:async(url,opt)=>{
  const u=new URL(url);assert.equal(u.origin,'https://isolated-fixture.cn-beijing.maas.aliyuncs.com');assert.equal(opt.redirect,'error');
  assert.equal(opt.credentials,'omit');return fetch('http://127.0.0.1:'+upstream.address().port+u.pathname,opt)
 }});
 for(const bad of [{...input(),text:'不得发出的私密留言'},{...input(),intent:'https://invalid.invalid'},{...input(),actor:'__proto__'}])await assert.rejects(a.handle('draft',bad));
 assert.equal(all.length,0);const d=await a.handle('draft',input());assert.equal(all.length,1);assert.equal(d.line,line);
 for(const wrong of [{...confirm(d),confirmed:false},{...confirm(d),line:'其他句子'},{...confirm(d),ticket:'discard'}])await assert.rejects(a.handle('voice',wrong));
 assert.equal(all.length,1);const v=await a.handle('voice',confirm(d));assert.equal(all.length,2);
 assert.equal(all[0].headers.authorization,'Bearer '+key('text'));assert.equal(all[1].headers.authorization,'Bearer '+key('voice'));
 assert.equal(all[0].path,'/compatible-mode/v1/chat/completions');assert.equal(all[0].body.enable_thinking,false);assert.equal(all[0].body.model,'qwen3.5-flash');
 assert.equal(all[1].path,'/api/v1/services/aigc/multimodal-generation/generation');assert.equal(all[1].headers['x-dashscope-sse'],'enable');
 assert.deepEqual(all[1].body,{model:'qwen3-tts-flash',input:{text:line,voice:'Serena',language_type:'Chinese'}});
 assert.deepEqual(Buffer.from(v.audio,'base64').subarray(44),pcm);assert.equal(v.seconds,.25);
 assert.equal(a.status().text.tokens,81);assert.equal(a.status().voice.characters,13);
 await assert.rejects(a.handle('voice',confirm(d)));assert.equal(all.length,2);
 assert.doesNotMatch(JSON.stringify([d,v,a.status()]),/invalid\.invalid|test-not-a-key|isolated-fixture/)
});
test('source text and TTS have separate quotas, strict responses, no automatic retries',async()=>{
 for(const obj of [{line,action:'openMic'},{line,action:'smile',url:'other'},{line:'请说出你的地址',action:'smile'},{line:'https://invalid.invalid',action:'nod'},{line:'把音量调低',action:'smile'}]){
  const a=createAssist({getKey:key,config:conf,transport:()=>response(draft(obj))});await assert.rejects(a.handle('draft',input()));assert.equal(a.status().voice.attempted,0)
 }
 for(const stream of [packet('%%%%'),packet('eHl6'),packet('',true),packet(pcm.toString('base64')),packet(pcm.toString('base64'))+packet('',true)+packet('',true)]){
  const a=createAssist({getKey:key,config:{...conf,text:'local',limitVoice:1},transport:()=>sse(stream)});
  const d=await a.handle('draft',input());await assert.rejects(a.handle('voice',confirm(d)));
  assert.equal(a.status().text.attempted,0);assert.equal(a.status().voice.attempted,1);assert.equal(a.status().voice.enabled,false)
 }
});
test('request cancellation, timeout and invalid-mode handling never leak raw provider diagnostics',async()=>{
 const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
 const delayed=()=>wait(80).then(()=>response(draft()));
 for(const run of ['cancel','timeout','throw','redirect']){
  const a=createAssist({getKey:key,config:conf,timeoutMs:run==='timeout'?35:480,transport:run==='throw'?()=>{throw Error('discard-request-secret')}:run==='redirect'?()=>new Response('secret',{status:302,headers:{location:'https://invalid.invalid'}}):delayed});
  const promise=a.handle('draft',input());if(run==='cancel')a.cancel('c1');
  await assert.rejects(promise,e=>e instanceof PublicError&&!/secret|invalid\.invalid/.test(e.message));
  assert.equal(a.status().text.passed,0);assert.equal(a.status().text.attempted,1);assert.equal(a.status().voice.attempted,0)
 }
});
test('remote key cannot reach model endpoints; refreshed master invalidates stale release',async t=>{
 const srv=makeServer({ai:createAssist(),clips:()=>null,art:()=>null});srv.listen(0,'127.0.0.1');await once(srv,'listening');
 t.after(()=>{srv.closeAllConnections();srv.close()});const root='http://127.0.0.1:'+srv.address().port;
 async function post(path,data,key='',code=200){const r=await fetch(root+'/api/'+path,{method:'POST',headers:{Origin:root,'Content-Type':'application/json','X-Desk-Token':key},body:JSON.stringify(data)});assert.equal(r.status,code);return r.json()}
 const owner=(await post('claim',{})).key;await post('frame',{frame:{phase:'idle'}},owner);const {code}=await post('pin',{},owner);
 const remote=(await post('pair',{code})).key;for(const route of ['status','draft','voice','cancel','mode'])await post('assist/'+route,{},remote,403);
 const next=(await post('claim',{fresh:true},owner)).key;assert.notEqual(next,owner);
 await post('unclaim',{},owner,403);await post('assist/status',{},next);await post('frame',{frame:{phase:'manual'}},next);await post('assist/draft',input(),next,409)
});
test('only operator-approved offline edits, no replacement in the TTS payload, ticket rotates, no paid dispatch',async()=>{
 let network=0; const a=createAssist({transport:()=>network++});
 const cfg=voice=>a.handle('mode',{text:'local',voice,systemVoice:'Serena'});
 const d=await a.handle('draft',input('edit1'));
 const revise=(d,line)=>a.handle('revise',{id:d.id,ticket:d.ticket,line});
 await assert.rejects(revise(d,'今天给你讲故事。'));
 await cfg('windows');
 const e=await a.handle('draft',input('edit2'));
 for(const value of ['接下来播你的故事。','微信联络吧。','手机号一二三四五。','<p>hi</p>'])await assert.rejects(revise(e,value));
 const f=await revise(e,'愿你今夜有个好梦。');assert.notEqual(f.ticket,e.ticket);assert.equal(f.line,'愿你今夜有个好梦。');
 await assert.rejects(a.handle('voice',confirm(e)));await assert.rejects(a.handle('voice',{...confirm(f),line:'未确认'}));
 await cfg('local');await assert.rejects(a.handle('voice',confirm(f)));assert.equal(network,0)
});
test('计费 · 丢弃的文字回复也记录上游用量，成功项不重复记账',async()=>{
 const replies=[{...draft({line:'未经验证123',action:'nod'}),usage:{total_tokens:300}},
   {...draft(),usage:{prompt_tokens:22,completion_tokens:7},choices:[]},draft()];
 const ai=createAssist({config:conf,getKey:key,transport:async()=>response(replies.shift())});
 await assert.rejects(ai.handle('draft',input('first')),/未通过/);assert.equal(ai.status().text.tokens,300);
 await assert.rejects(ai.handle('draft',input('second')),/不完整/);assert.equal(ai.status().text.tokens,329);
 await ai.handle('draft',input('third'));assert.equal(ai.status().text.tokens,410);assert.equal(ai.status().text.passed,1);
 ai.cancel()
});
