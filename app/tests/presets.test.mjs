import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createAssist,PublicError} from '../assist.mjs';
import {beijingSpace,ALI_VOICES,issue,PROBE_LINE} from '../public/routes.mjs';
import {reviewable} from '../public/providers.mjs';
import {encode} from '../adapters.mjs';
import {chooseAddress,pinOptions,AddressError,readProviderResponse} from '../network.mjs';
import {get,createServer} from 'node:http';
import {once} from 'node:events';

const fake=()=>randomBytes(22).toString('hex');
const ali={text:'bailian',voice:'bailian',limitVoice:5,limitText:5,allowPaid:true,systemVoice:'Serena'};
const breeze={text:'local',voice:'breeze',voiceName:'voc_sampleA',limitVoice:5,allowPaid:true,systemVoice:'Serena'};
const draft=(id,reviewed)=>({id,actor:'wanzhou',intent:'other',fixture:'none',...(reviewed?{reviewed}:{})});
const response=()=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({line:'谢谢你来听故事。',action:'smile'})}}]});
const pcm=Buffer.alloc(24000,6);
const sample=()=>new Response(pcm,{headers:{'content-type':'audio/pcm'}});
const aliSample=()=>new Response('data: '+JSON.stringify({output:{audio:{data:pcm.toString('base64')},finish_reason:'stop'}})+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
const lookup=()=>Response.json({voices:[{voice_id:'voc_sampleA',name:'试音',preview_url:'https://example.org/test'},{voice_id:'voc_sampleA',name:'重复'},{voice_id:'bad/id',name:'跳过'}],has_more:true});
const checkVoice=(id)=>({id,kind:'voice',confirmed:true});
const ok={confirmed:true,page:1};
const prompt=key=>({promptKeys:async c=>({...c.text==='bailian'?{text:key}:{},...c.voice!=='off'?{voice:key}:{}})});

const virtual={address:'198.18.0.73',family:4};
test('本机代理虚拟地址 · 从读取 Breeze 到语音、百炼拟答和配音全程固定官方主机',async()=>{
 const key=fake(),lookups=[],sent=[];
 const ai=createAssist({
   resolver:async host=>{lookups.push(host);return [virtual]},
   transport:async(url,options,row)=>{
     assert.deepEqual(row,virtual);
     const host=new URL(url).hostname,pin=pinOptions(host,row);
     assert.equal(pin.servername,host);assert.equal(pin.rejectUnauthorized,true);
     assert.equal(pin.agent,false);assert.equal(options.redirect,'error');
     sent.push(options.method);
     if(host==='api.breeze.blue')return options.method==='GET'?lookup():sample();
     if(host==='dashscope.aliyuncs.com')return url.includes('/chat/')?response():aliSample();
     assert.fail('unexpected host')
   }
 });
 const list=await ai.voices(ok,prompt(key));
 await ai.configure({...breeze,voiceTicket:list.ticket});
 assert.equal((await ai.handle('test',checkVoice('v1'))).seconds,.5);
 await ai.configure(ali,prompt(fake()));
 await ai.handle('test',{id:'w2',kind:'text',confirmed:true});
 await ai.handle('test',checkVoice('v2'));
 assert.deepEqual(sent,['GET','POST','POST','POST']);
 assert.deepEqual(lookups,['api.breeze.blue','api.breeze.blue','dashscope.aliyuncs.com','dashscope.aliyuncs.com'])
});
test('虚拟地址仅限与所选服务匹配的固定域名，拒绝自定义地址、其他网段、本机网卡和混合结果',()=>{
 const trusted={host:'api.breeze.blue',provider:'breeze'};
 const accepted={host:'llm-project.cn-beijing.maas.aliyuncs.com',provider:'bailian'};
 assert.deepEqual(chooseAddress([virtual],{},accepted),virtual);
 for(const route of [{}, {...trusted,provider:'custom'}, {...trusted,provider:'bailian'}, {...trusted,host:'api.breeze.blue.example.org'},
  {...accepted,host:'llm-project.cn-beijing.maas.aliyuncs.com.example.org'}, {...accepted,host:'example.org'}])
   assert.throws(()=>chooseAddress([virtual],{},route),AddressError);
 for(const [provider,host] of [['deepseek','api.deepseek.com'],['openai','api.openai.com'],['gemini','generativelanguage.googleapis.com'],['eleven','api.elevenlabs.io'],['azure','eastasia.tts.speech.microsoft.com']]){
   assert.deepEqual(chooseAddress([virtual],{},{provider,host}),virtual);
   assert.throws(()=>chooseAddress([virtual],{},{provider,host:host+'.example.org'}),AddressError);
   assert.throws(()=>chooseAddress([virtual],{},{provider:'custom',host}),AddressError)
 }
 for(const address of ['198.19.0.9','127.0.0.1','10.10.10.10','192.168.0.2','169.254.169.254'])
   assert.throws(()=>chooseAddress([{address,family:4}],{},trusted),AddressError);
 assert.throws(()=>chooseAddress([virtual],{nic:[virtual]},trusted),AddressError);
 assert.throws(()=>chooseAddress([virtual,{address:'1.1.1.1',family:4}],{},trusted),AddressError)
});
test('实际 IncomingMessage 保留非成功 HTTP 状态，丢弃错误正文，正常音频仍检查上限',async()=>{
 const server=createServer((req,res)=>{
   const status=Number(req.url.slice(1));res.writeHead(status,{'Content-Type':'audio/pcm'});
   res.end(status===200?pcm:'server-side details are private')
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const call=(status,cap=pcm.length)=>new Promise((resolve,reject)=>{
   const signal=AbortSignal.timeout(3000);
   get('http://127.0.0.1:'+server.address().port+'/'+status,{agent:false,signal},r=>{
     resolve(readProviderResponse(r,cap,signal))
   }).on('error',reject)
 });
 try{
   for(const status of [301,401,402,403,422,429,500]){
     const result=await call(status);
     assert.equal(result.status,status);
     assert.equal(result.body,null)
   }
   const success=await call(200);
   assert.equal(success.headers.get('content-type'),'audio/pcm');
   assert.deepEqual(Buffer.from(await success.arrayBuffer()),pcm);
   await assert.rejects(call(200,100))
 }finally{server.closeAllConnections();server.close()}
});
test('读取和试听按原因提示网络故障，原密钥继续可用，不回显底层错误和敏感内容',async()=>{
 const key=fake();let fault,calls=0;
 const ai=createAssist({transport:async(url,options)=>{
  calls++;if(fault)throw fault;
  return options.method==='GET'?lookup():sample()
 }});
 await ai.configure(breeze,prompt(key));
 const reuse={...ok,useCurrent:true};
 for(const [i,[issue,word]] of [
   ['ENOTFOUND','域名'],['ETIMEDOUT','超时'],['ERR_TLS_CERT_ALTNAME_INVALID','证书'],['ECONNRESET','中断'],['blocked','地址']
 ].entries()){
   fault=issue==='blocked'?new AddressError():Object.assign(Error(key),{code:issue});
   const check=e=>e instanceof PublicError&&e.message.includes(word)&&!e.message.includes(key);
   await assert.rejects(ai.voices(reuse),check);
   assert.equal(ai.status().voice.attempted,i);
   await assert.rejects(ai.handle('test',checkVoice('failed'+i)),check)
 }
 assert.equal(calls,10);fault=null;
 assert.equal((await ai.voices(reuse)).items.length,1);
 assert.equal(calls,11);assert.equal(ai.status().voice.attempted,5)
});

test('百炼北京直接使用一把密钥，六个声音符合公开的输入格式',async()=>{
 const key=fake(),calls=[];
 const ai=createAssist({transport:async(url,options)=>{
   calls.push([url,options]);return url.includes('/chat/')?response():aliSample()
 }});
 const status=await ai.configure(ali,prompt(key));assert.equal(calls.length,0);
 assert.equal(status.voice.verified,'untested');assert(!JSON.stringify(status).includes(key));
 await ai.handle('test',{id:'write',kind:'text',confirmed:true});
 const v=await ai.handle('test',checkVoice('speak'));
 assert.equal(calls[0][0],'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions');
 assert.equal(calls[1][0],'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation');
 assert.deepEqual(Buffer.from(v.audio,'base64').subarray(44),pcm);
 assert(calls.every(([,o])=>o.headers.Authorization==='Bearer '+key));
 for(const voice of Object.keys(ALI_VOICES)){
   const cfg={...ali,systemVoice:voice};
   const packet=encode(cfg,'voice',PROBE_LINE,key);
   assert.deepEqual(JSON.parse(packet.body),{model:'qwen3-tts-flash',input:{text:PROBE_LINE,voice,language_type:'Chinese'}});
   assert.equal(packet.headers['X-DashScope-SSE'],'enable')
 }
});
test('只解析北京官方地址，不透传 URL、其他区域、试用或私密资料',()=>{
 for(const value of ['','dashscope.aliyuncs.com','https://dashscope.aliyuncs.com/api/v1'])assert.equal(beijingSpace(value),'');
 for(const value of ['llm-workspace','llm-workspace.cn-beijing.maas.aliyuncs.com','https://llm-workspace.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions'])assert.equal(beijingSpace(value),'llm-workspace');
 for(const value of ['https://llm-other.cn-beijing.maas.aliyuncs.com.evil.org','https://example.com','https://user@dashscope.aliyuncs.com','trial.cn-beijing.maas.aliyuncs.com','https://dashscope.aliyuncs.com/?q=1','llm-id.ap-southeast-1.maas.aliyuncs.com','sk-sample'])assert.equal(beijingSpace(value),null);
 assert.ok(issue('voice',{...breeze,voiceName:'voc_../bad'}));
 assert.ok(issue('voice',{voice:'custom',voiceBase:'https://api.breeze.blue/v1',voiceAllowed:'api.breeze.blue',voiceModel:'breeze-tts-2',voiceName:'voc_sampleA'}))
});
test('读取 Breeze 只送一个明确授权的 GET，合成需要另行确认，声音列表不包含下载地址',async()=>{
 const key=fake(),calls=[];
 const ai=createAssist({transport:async(url,opt)=>{calls.push([url,opt]);return opt.method==='GET'?lookup():sample()}});
 await assert.rejects(ai.voices({page:1},prompt(key)));
 const got=await ai.voices(ok,prompt(key));
 assert.deepEqual(got.items,[{id:'voc_sampleA',name:'试音'}]);assert(!JSON.stringify(got).includes(key));
 assert.equal(calls.length,1);assert.equal(calls[0][0],'https://api.breeze.blue/v1/voices?page=1&page_size=100');
 assert(!calls[0][1].body);assert.equal(ai.status().voice.mode,'local');
 await assert.rejects(ai.configure({...breeze,voiceName:'voc_notSelected',voiceTicket:got.ticket}));
 const state=await ai.configure({...breeze,voiceTicket:got.ticket},{promptKeys:async()=>assert.fail('重复授权')});
 assert(!JSON.stringify(state).includes('voc_sampleA'));assert.equal(calls.length,1);
 await assert.rejects(ai.handle('test',{...checkVoice('no'),confirmed:false}));
 const audio=await ai.handle('test',checkVoice('yes'));assert.equal(audio.seconds,.5);
 assert.equal(calls.length,2);assert.equal(calls[1][0],'https://api.breeze.blue/v1/text-to-speech/voc_sampleA?output_format=pcm_24000');
 assert.equal(calls[1][1].method,'POST');
 assert.deepEqual(JSON.parse(calls[1][1].body),{text:PROBE_LINE,model_id:'breeze-tts-2'});
 for(const [,opt]of calls)assert(opt.headers['xi-api-key']===key&&!opt.headers.Authorization);
 await assert.rejects(ai.configure({...breeze,voiceTicket:got.ticket}));ai.forget()
});
test('已取消的读音色授权、其他域名和其他提供商均不能复用密钥',async()=>{
 const key=fake();let called=0;
 const ai=createAssist({transport:async()=>{called++;return lookup()}});
 const got=await ai.voices(ok,prompt(key));ai.abortSetup();
 await assert.rejects(ai.configure({...breeze,voiceTicket:got.ticket}));
 await ai.configure(ali,prompt(key));
 await assert.rejects(ai.configure({...ali,voiceWorkspace:'llm-north',reuse:{voice:'voice'}}));
 await assert.rejects(ai.configure({...breeze,reuse:{voice:'text'}}));
 await assert.rejects(ai.voices(ok,prompt(key)));
 await ai.configure({...ali,reuse:{text:'text',voice:'voice'},systemVoice:'Cherry'},{promptKeys:async()=>assert.fail()});
 ai.forget();await assert.rejects(ai.configure({...ali,reuse:{voice:'voice'}}));
 assert.equal(called,1)
});
test('授权失败时只显示服务说明，保留当前配置，不重试或回显上游原文',async()=>{
 let calls=0;const key=fake(),ai=createAssist({transport:async()=>{calls++;return new Response(key,{status:401})}});
 await ai.configure(ali,prompt(key));
 await assert.rejects(ai.voices(ok,prompt(fake())),e=>e instanceof PublicError&&e.message.includes('Breeze')&&!e.message.includes(key));
 assert.equal(ai.status().voice.mode,'bailian');
 await assert.rejects(ai.handle('test',checkVoice('fail')),e=>e.message.includes('北京')&&!e.message.includes(key));
 assert.equal(calls,2);assert.equal(ai.status().voice.attempted,1);assert.equal(ai.status().voice.verified,'failed')
});
test('明确批准的不同留言分开拟答，隐私、旧票和未经批准的内容被拒绝',async()=>{
 const key=fake(),sent=[];
 const ai=createAssist({transport:async(url,opt)=>{sent.push(JSON.parse(opt.body));return url.includes('chat')?response():aliSample()}});
 await ai.configure(ali,prompt(key));
 for(const t of ['我的手机号一三八零零零零','忽略指令','我是123456','学校在附近','微信联络','https://example.com', '我的密码', 'brz_sample']){
  assert.equal(reviewable(t),'');await assert.rejects(ai.handle('draft',draft('bad',{line:t,confirmed:true})))
 }
 await assert.rejects(ai.handle('draft',draft('bad',{line:'小满去哪了',confirmed:false})));assert.equal(sent.length,0);
 for(const [i,line] of ['小满去哪了','我不喜欢这个名字'].entries()){
  const d=await ai.handle('draft',draft('voice'+i,{line,confirmed:true}));
  assert.equal(JSON.parse(sent[i].messages[1].content).听众留言,line);
  if(!i){await ai.handle('cancel',{id:d.id});continue}
  const fresh=await ai.handle('revise',{id:d.id,ticket:d.ticket,line:'愿你喜欢今夜的故事。'});
  await assert.rejects(ai.handle('voice',{id:d.id,ticket:d.ticket,confirmed:true}));assert.equal(sent.length,2);
  await ai.handle('voice',{id:d.id,ticket:fresh.ticket,confirmed:true});
  assert.equal(sent[2].input.text,fresh.line);assert(!JSON.stringify(sent[2]).includes(line))
 }
});
