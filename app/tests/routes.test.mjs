// Strictly synthetic. Every request has a local in-process adapter, never a real service.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAssist,PublicError} from '../assist.mjs';
import {chooseAddress,pinOptions} from '../network.mjs';
import {isOnline,baseInfo,PROBE_LINE} from '../public/routes.mjs';
import {randomBytes} from 'node:crypto';
const good=[{family:4,address:'93.184.216.34'}];
const resolver=async()=>good;
const tokens={text:randomBytes(24).toString('hex'),voice:randomBytes(24).toString('hex')};
const secretOK=async c=>Object.fromEntries(Object.entries(tokens).filter(([k])=>isOnline(c[k])));
const safe=value=>{const b=JSON.stringify(value);assert(!Object.values(tokens).some(t=>b.includes(t)));assert.doesNotMatch(b,/fake-authorization|serve-detail|qa-account/)};
const message='月光轻轻，愿你好梦。';
const comment=id=>({id,intent:'night',actor:'lili',fixture:'fixture-a'});
const voiceRequest=d=>({id:d.id,ticket:d.ticket,confirmed:true});
const pcm=Buffer.alloc(20480);for(let i=0;i<pcm.length;i+=2)pcm.writeInt16LE(Math.trunc(4096*Math.sin(i*Math.PI*333/24000)),i);
const response=(body,type='application/json')=>new Response(body,{headers:{'Content-Type':type}});
const chat=()=>response(JSON.stringify({choices:[{message:{content:JSON.stringify({line:message,action:'smile'})},finish_reason:'stop'}]}));
const raw=()=>response(pcm,'application/octet-stream');
const sse=()=>response('data: '+JSON.stringify({output:{audio:{data:pcm.toString('base64')},finish_reason:'stop'}})+'\n\n','text/event-stream');
const textRoutes={
 deepseek:{textModel:'deepseek-flash'},
 openai:{textModel:'gpt-5.4-mini'},
 gemini:{textModel:'gemini-3.5-flash-lite'},
 bailian:{textWorkspace:'qa-account'},
 custom:{textBase:'https://chat.example.org/v1',textAllowed:'chat.example.org',textModel:'company/model-1'}
};
const voiceRoutes={
 azure:{voiceRegion:'eastasia',voiceName:'zh-CN-XiaoxiaoNeural'},
 eleven:{voiceModel:'eleven_multilingual_v2',voiceName:'TEST1234567890abcdefgh'.slice(0,20)},
 bailian:{voiceWorkspace:'qa-account'},
 custom:{voiceBase:'https://speech.example.org/api/v1',voiceAllowed:'speech.example.org',voiceModel:'voice-v2',voiceName:'demo'}
};
const form=(text='deepseek',voice='azure')=>({text,voice,systemVoice:'Serena',allowPaid:true,limitText:3,limitVoice:3,...textRoutes[text],...voiceRoutes[voice]});
const configure=(ai,data)=>ai.configure(data,{promptKeys:secretOK});
const probe=(kind,id)=>({id,kind,confirmed:true});
const textURLs={deepseek:'https://api.deepseek.com/chat/completions',openai:'https://api.openai.com/v1/chat/completions',
 gemini:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',bailian:'https://qa-account.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions',custom:'https://chat.example.org/v1/chat/completions'};
const voiceURLs={azure:'https://eastasia.tts.speech.microsoft.com/cognitiveservices/v1',
 eleven:'https://api.elevenlabs.io/v1/text-to-speech/'+voiceRoutes.eleven.voiceName+'?output_format=pcm_24000',
 bailian:'https://qa-account.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',custom:'https://speech.example.org/api/v1/audio/speech'};
for(const text of Object.keys(textRoutes))for(const voice of Object.keys(voiceRoutes)){
 test('two independently authorized routes · '+text+' / '+voice,async()=>{
  const calls=[];
  const ai=createAssist({resolver,transport:(url,req,pin)=>{
   calls.push({url,req,pin});
   return calls.length===1?chat():voice==='bailian'?sse():raw()
  }});
  const s=await configure(ai,form(text,voice));safe(s);assert.equal(calls.length,0);
  assert.equal(s.text.verified,'untested');assert.equal(s.voice.verified,'untested');
  const d=await ai.handle('draft',comment('r1'));assert.equal(d.line,message);
  await assert.rejects(ai.handle('voice',{...voiceRequest(d),confirmed:false}));
  assert.equal(calls.length,1);
  const v=await ai.handle('voice',voiceRequest(d));safe([d,v,ai.status()]);
  assert.equal(calls.length,2);assert.deepEqual(Buffer.from(v.audio,'base64').subarray(44),pcm);
  assert.equal(calls[0].url,textURLs[text]);assert.equal(calls[1].url,voiceURLs[voice]);
  for(const [i,c] of calls.entries()){
    const {headers,body}=c.req;
    assert.equal(c.req.redirect,'error');assert.equal(c.req.credentials,'omit');assert.equal(c.req.method,'POST');
    assert(!JSON.stringify([c.url,body]).includes(tokens.voice));assert(!JSON.stringify([c.url,body]).includes(tokens.text));
    assert(!JSON.stringify(headers).includes(tokens[i?'text':'voice']));
    if((i?voice:text)==='custom')assert.deepEqual(c.pin,good[0]);
    if(i===0){
     assert(headers.Authorization==='Bearer '+tokens.text);
     const b=JSON.parse(body);assert.equal(b.stream,false);assert.equal(b.messages.length,2);
     assert.equal(b.messages[1].content,'听众向主持人道晚安。');
     assert.equal(b.response_format.type,['openai','gemini'].includes(text)?'json_schema':'json_object');
     assert.equal('enable_thinking' in b,text==='bailian');
     assert.equal('thinking' in b,text==='deepseek')
    }else if(voice==='azure'){
     assert(headers['Ocp-Apim-Subscription-Key']===tokens.voice);assert(!headers.Authorization);
     assert.equal(headers['X-Microsoft-OutputFormat'],'raw-24khz-16bit-mono-pcm');assert(headers['User-Agent']);
     assert.equal(headers['Content-Type'],'application/ssml+xml');assert(body.includes(message));assert(body.includes('zh-CN-XiaoxiaoNeural'))
    }else if(voice==='eleven'){
     assert(headers['xi-api-key']===tokens.voice);assert(!headers.Authorization);assert.deepEqual(JSON.parse(body),{text:message,model_id:'eleven_multilingual_v2'})
    }else{
     assert(headers.Authorization==='Bearer '+tokens.voice);
     if(voice==='custom')assert.deepEqual(JSON.parse(body),{model:'voice-v2',input:message,voice:'demo',response_format:'pcm'});
     else assert.equal(headers['X-DashScope-SSE'],'enable')
    }
  }
  assert.equal(ai.status().text.passed,1);assert.equal(ai.status().voice.passed,1)
 })
}
test('contracts · no malformed base, credentials in URL or internal service names accepted, no DNS while setting up',async()=>{
 const a=createAssist({resolver:()=>assert.fail(),transport:()=>assert.fail()});
 const c=form('custom','custom');const before=await configure(a,c);
 for(const value of [
 'http://api.example.org','https://example.org:1234/v1','https://example.org/../v1','https://example.org/v1?q=1',
 'https://me@example.org/v1','https://foo.example.org#key','https://127.0.0.1/v1','https://0x7f000001/','https://127.0.1',
 'https://[::1]/','https://localhost','https://example.internal','https://example.local','https://a.localhost',
 'https://a.nip.io/v1','https://a.sslip.io/v1','https://a.test/secret/v1','https://.example.org','https://a.example.org./v1',
 'https://x.example.org/%2f','https://example.org\\@else.example/v1','https://a.example.org/v1/audio/speech'
 ])assert.equal(baseInfo(value),null,value);
 for(const patch of [{textAllowed:true},{voiceAllowed:'different.example.org'},{voiceBase:'http://speech.example.org/v1'},{voiceModel:''},{textModel:'notes.txt\n'},{voiceName:'https://invalid.example'},{voice:'azure'},{textWorkspace:'old-id'}]){
   let n=0;await assert.rejects(a.configure({...c,...patch},{promptKeys:async()=>{n++;return tokens}}));
   assert.equal(n,0);assert.deepEqual(a.status(),before)
 }
 await assert.rejects(a.configure(form(),{promptKeys:async()=>({text:tokens.text,voice:tokens.text})}));
 assert.deepEqual(a.status(),before)
});
test('address pinning · validate all answers, including aliases, local adapters and IPv6',()=>{
 for(const address of ['0.0.0.0','10.4.5.6','100.64.0.2','127.0.0.2','169.254.169.254','172.31.255.254','192.168.1.1','192.0.2.33','198.18.1.1','203.0.113.2','224.0.0.3','255.255.255.255','::1','::','fe80::1','fc00::1','::ffff:10.0.1.2','::ffff:8.8.8.8','64:ff9b::a00:1','2001:db8::100','2002:1234::1','3fff::1']){
   assert.throws(()=>chooseAddress([...good,{address,family:address.includes(':')?6:4}],{}))
 }
 assert.throws(()=>chooseAddress(good,{local:good}));
 assert.throws(()=>chooseAddress([],{}));assert.throws(()=>chooseAddress([{family:6,address:'93.184.216.34'}],{}));
 const row=chooseAddress(good,{}),pin=pinOptions('qa.example.org',row);
 assert.equal(pin.agent,false);assert.equal(pin.rejectUnauthorized,true);assert.equal(pin.servername,'qa.example.org');
 pin.lookup('qa.example.org',{},(e,a,f)=>{assert.equal(e,null);assert.equal(a,row.address);assert.equal(f,row.family)});
 pin.lookup('other.example.org',{},e=>assert(e));
 assert.equal(chooseAddress([{family:6,address:'2606:4700:4700::1111'}],{}).family,6)
});
test('fixed tests · no raw input, no stale replay, no handoff ticket or unsolicited voice',async()=>{
 const calls=[];
 const ai=createAssist({resolver,transport:(url,req)=>{calls.push(req.body);return calls.length===1?chat():raw()}});
 await configure(ai,form());const data=probe('text','check1');
 for(const extra of [{raw:'任意原文'},{id:''},{confirmed:false},{kind:'other'}])await assert.rejects(ai.handle('test',{...data,...extra}));
 assert.equal(calls.length,0);assert.deepEqual(await ai.handle('test',data),{kind:'text',line:message});
 await assert.rejects(ai.handle('test',data));assert.equal(calls.length,1);
 const v=await ai.handle('test',probe('voice','check2'));
 assert(!('ticket'in v));assert(calls[1].includes(PROBE_LINE));assert(!calls[1].includes(message));
 assert.equal(ai.status().text.attempted,1);assert.equal(ai.status().voice.attempted,1);
 await assert.rejects(ai.handle('voice',{id:'check2',confirmed:true}))
});
test('last-resolved private IP or aborted DNS cannot dispatch a single byte of model data',async()=>{
 let hits=0,resolveLater,round=0;
 const a=createAssist({resolver:async()=>++round===1?good:round===2?[...good,{address:'192.168.0.100',family:4}]:new Promise(ok=>resolveLater=ok),
   transport:()=>{hits++;return chat()}});
 await configure(a,form('custom','custom'));assert.equal(round,0);
 await a.handle('test',probe('text','ok'));assert.equal(hits,1);
 await assert.rejects(a.handle('test',probe('text','bad')));assert.equal(hits,1);
 const p=a.handle('test',probe('text','cancel'));a.cancel();resolveLater(good);
 await assert.rejects(p);await new Promise(ok=>setImmediate(ok));assert.equal(hits,1)
});
test('bad PCM, provider errors, embedded containers and redirects are rejected without echo or retry',async()=>{
 for(const responseMaker of [()=>response(pcm,'audio/mpeg'),()=>response(Buffer.alloc(480002),'audio/pcm'),
   ()=>response(Buffer.concat([Buffer.from('RIFF'),pcm]),'audio/pcm'),()=>response(Buffer.alloc(1234),'audio/pcm'),
   ()=>response(Buffer.alloc(12001),'audio/pcm'),()=>new Response('serve-detail',{status:401}),
   ()=>new Response('serve-detail',{status:503}),()=>new Response('serve-detail',{status:302,headers:{location:'https://else.example.org/'}}),
   ()=>response(Buffer.concat([Buffer.from(tokens.voice),pcm]),'application/octet-stream')]){
   let sends=0;const a=createAssist({transport:()=>{sends++;return responseMaker()}});
   await configure(a,form());
   await assert.rejects(a.handle('test',probe('voice','bad')),e=>{safe(e.message);return e instanceof PublicError});
   assert.equal(sends,1);assert.equal(a.status().voice.verified,'failed')
 }
})
