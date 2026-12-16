import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';
import {createAssist} from '../assist.mjs';
import {sealFields} from '../public/keys.mjs';
import {encode} from '../adapters.mjs';
import {TEXT} from '../public/routes.mjs';

const fixture='assistant-not-live-fixture';
const settings={text:'deepseek',textModel:TEXT.deepseek.models[0],limitText:3,remember:true,reuse:false};
const respond=plan=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(plan)}}],usage:{total_tokens:31}}),{headers:{'Content-Type':'application/json'}});
test('assistant operations have their own proof, envelope, request budget, storage and no live commands',async t=>{
 const requests=[];
 let record;
 const vault={write:r=>{record=structuredClone(r)},read:()=>structuredClone(record),erase:()=>{record=null}};
 const assistant=createAssist({vault,transport:async(url,opts)=>{
   requests.push({url,body:JSON.parse(opts.body),auth:opts.headers.Authorization});
   if(requests.length===2)return respond({action:'run-anything',answer:'untrusted'});
   if(requests.length===3)return respond({action:'none',answer:fixture});
   return respond({action:'welcome-3',answer:'建议每三分钟欢迎一次。'})
 }});
 const ai=createAssist({config:{text:'bailian',voice:'local',limitText:2,allowPaid:true},getKey:()=> 'live-not-assistant-key',transport:()=>assert.fail('Unexpected live request')});
 const srv=makeServer({ai,assistant,clips:()=>null,art:()=>null});
 srv.listen(0,'127.0.0.1');await once(srv,'listening');t.after(()=>{srv.close();srv.closeAllConnections()});
 const origin='http://127.0.0.1:'+srv.address().port;
 const headers={origin,referer:origin+'/','Content-Type':'application/json','sec-fetch-site':'same-origin'};
 async function post(path,body={},code=200,extra={}){
   const r=await fetch(origin+'/api/'+path,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
   const v=await r.json();
   assert.equal(r.status,code,path+' '+(v.error||''));assert(!JSON.stringify(v).includes(fixture));return v
 }
 const c=await post('claim',{fresh:true});headers['x-desk-token']=c.key;
 await post('assistant/status',{},403);
 headers['x-operator-proof']=c.operator;
 const ready=()=>post('frame',{frame:{phase:'idle'},ack:0});
 await ready();
 const live=await post('assist/status');
 const s=await post('assistant/status');
 assert(!s.text.online);
 headers['x-radio-revision']=String(s.revision);
 const seal=op=>sealFields({text:fixture},c.spki,c.operator,s.revision,op,settings);
 await post('assistant/configure',await seal('configure'),422);
 const setup=await post('assistant/configure',await seal('assistant-config'));
 assert.equal(setup.remembered,true);assert.equal(setup.text.attempted,0);
 assert.equal(requests.length,0);
 const ask={id:'a1',message:'把欢迎改成每三分钟',context:{弹幕:'未接入'}};
 await post('assistant/ask',ask,409);
 headers['x-radio-revision']=String(setup.revision);
 headers['x-radio-mode']='deepseek';
 await post('assistant/ask',ask,403,{'x-cost-confirmed':'text'});
 headers['x-cost-confirmed']='assistant';
 await post('assistant/ask',ask,403,{referer:origin+'/remote'});
 await post('assistant/ask',{...ask,context:{消息:'不能发送原文'}},422);
 await post('assistant/ask',{...ask,message:'我的密码：测试内容'},422);
 await post('assistant/ask',{...ask,message:'我不想活了'},422);
 assert.equal(requests.length,0);
 const result=await post('assistant/ask',ask);
 assert.equal(result.action,'welcome-3');
 assert.equal(requests[0].auth,'Bearer '+fixture);
 assert.equal(requests[0].body.model,settings.textModel);
 assert.equal(requests[0].body.response_format.type,'json_object');
 assert.deepEqual((await ready()).commands,[]);
 await post('assistant/ask',ask,409);
 await post('assistant/ask',{...ask,id:'a2'},502);
 await post('assistant/ask',{...ask,id:'a3'},502);
 await post('assistant/ask',{...ask,id:'a4'},409);
 const status=await post('assistant/status');
 assert.equal(status.text.attempted,3);assert.equal(status.text.passed,1);assert.equal(status.text.tokens,62);
 assert.equal(requests.length,3);
 assert.deepEqual(await post('assist/status'),live);
 await post('assistant/forget',{confirmed:true});assert.equal(record,null);
 assert.deepEqual(await post('assist/status'),live)
});
test('assistant output format stays separate from live structured replies',()=>{
 for(const provider of ['bailian','deepseek','openai','gemini','custom']){
   const cfg={text:provider,textModel:TEXT[provider].models?.[0]||'sample',textBase:'https://example.org/v1',textAllowed:'example.org'};
   const body=helper=>JSON.parse(encode(cfg,'text',[],fixture,helper).body);
   assert.notDeepEqual(body(false),body(true));
   if(['openai','gemini'].includes(provider)){
     assert.deepEqual(body(true).response_format.json_schema.schema.required,['answer','action']);
     assert.deepEqual(body(false).response_format.json_schema.schema.required,['line','action'])
   }
 }
})
