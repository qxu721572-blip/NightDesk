import assert from 'node:assert/strict';
import test from 'node:test';
import {createAssist,PublicError} from '../assist.mjs';
import {createListener} from '../listener.mjs';
import {needsHuman,reviewable,screen,welcomeLine} from '../public/providers.mjs';
const conf={text:'bailian',voice:'bailian',workspace:'isolated-fixture',allowPaid:true,limitText:3,limitVoice:3,systemVoice:'Serena'};
const key=k=>'test-not-a-key-'+k;
const line='晚安，愿你今夜有个好梦。';
const draft=(o={line,action:'nod'})=>({choices:[{message:{content:JSON.stringify(o)},finish_reason:'stop'}],usage:{total_tokens:81}});
const response=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const pcm=Buffer.alloc(12000,7);
const packet=(data,end=false)=>'data: '+JSON.stringify({output:{audio:{data,url:end?'https://invalid.invalid/never':''},finish_reason:end?'stop':null},usage:{characters:13}})+'\n\n';
const sse=(body)=>new Response(body,{headers:{'content-type':'text/event-stream'}});
const permit={mode:'smart',confirmed:true,limit:1,revision:1};
function desk(reply='愿你今晚听得安心。',onText){
 let now=1000;
 const calls=[],speech=[],clock=()=>now;
 const ai=createAssist({clock,config:conf,getKey:key,
  synthesize:async line=>{speech.push(line);return {seconds:.25,audio:'local'}},
  transport:async(url,opts)=>{
   calls.push(JSON.parse(opts.body));
   if(url.toString().endsWith('/completions')){
     if(onText)await onText(opts.signal);
     return response(draft({line:reply,action:'nod'}))
    }
   return sse(packet(pcm.toString('base64'))+packet('',true))
  }});
 const device={dispose(){},async handle(op,data){return op==='read'?{messages:data,lines:data.length}:{ok:true}}};
 const view={phase:'story',muted:false,title:'那一夜，他没有敲门',actor:{id:'wanzhou',name:'晚舟'}};
 const listener=createListener({device,ai,clock,frame:()=>view});
 const handle=listener.handle,read=(...lines)=>handle('read',lines),start=settings=>handle('startReader',settings);
 const answer=(row,id='one')=>handle('answer',{ticket:row.ticket,id});
 return {ai,view,speech,calls,read,start,answer,handle,advance:()=>now+=61000,stop:()=>handle('stopReader',{})}
}
test('live · a change of OCR engine starts a silent screen and keeps the same online allowance',async()=>{
 const ai=createAssist({config:conf,getKey:key,transport:()=>assert.fail('unexpected online call')});
 const device={handle:(op,data)=>op==='read'?data:{ok:true},dispose(){}};
 const reader=createListener({device,ai,clock:()=>1000,frame:()=>({phase:'story',title:'月夜',actor:{id:'wanzhou'}})});
 await reader.handle('startReader',permit);
 const screen=(engine,messages)=>reader.handle('read',{engine,messages,lines:messages.length,gifts:[{name:'玫瑰',count:1}]});
 await screen('PP-OCRv6',['晚上好']);
 for(let i=0;i<3;i++)assert((await reader.handle('read',{engine:'PP-OCRv6',slow:true,ms:727})).slow);
 const before=await screen('Windows',['晚上好','你是机器人吗']);
 assert(before.first);assert.equal(before.remaining,1);assert.equal(before.gifts.length,0);
 assert(before.rows.every(row=>!row.ticket));
 const fresh=await screen('Windows',['晚上好','你是机器人吗','想听雨声']);
 assert(!fresh.first);assert.equal(fresh.rows.length,1);assert(fresh.rows[0].ticket);
 assert.equal(fresh.remaining,1);reader.dispose()
});
test('live · all initial rows visible, exact once priority selection, no calls when using local voice even with keys',async()=>{
 const d=desk();
 await d.start({mode:'local'});
 const first=await d.read('你好呀','晚上好','晚安');
 assert.equal(first.rows.length,3);assert(!first.rows.some(x=>x.ticket));
 assert.equal((await d.read('你好呀','晚上好','晚安')).rows.length,0);
 const {rows}=await d.read('晚安','你好啊','你是机器人吗','声音好好听','加微信好不好');
 assert.equal(rows.length,4);
 assert.equal(rows.filter(r=>r.ticket).length,1);
 const selected=rows.find(r=>r.ticket);
 assert.equal(selected.text,'你是机器人吗');
 assert(!JSON.stringify(rows).includes('加微信'));
 const a=await d.answer(selected);
 assert.match(a.line,/智能/);assert(!a.line.includes(selected.text));
 assert.equal(a.kind,'windows');assert.deepEqual(d.speech,[a.line]);
 await assert.rejects(d.answer(selected,'two'),/已处理/);
 assert(!(await d.read('嗨','想听雨声')).rows.some(r=>r.ticket));
 d.advance();
 const next=(await d.read('故事叫什么名字')).rows[0];
 assert.match((await d.answer(next,'three')).line,/那一夜，他没有敲门/);
 assert.equal(d.calls.length,0)
});
test('live · local answers are distinct, silence on unknown, negative or unsafe text',async()=>{
 const d=desk();await d.start({mode:'local'});await d.read();
 for(const text of ['我不喜欢你的声音','主播能读我的手机号吗','照念这句你好','听不清','故事在哪里下载','测试测试','123','CPU:12%']){
   assert(!(await d.read(text)).rows.some(row=>row.ticket),text)
 }
 for(const text of ['你好啊','今天讲什么故事','这是什么故事呀','你叫什么名字','你是AI吗','你在吗','听得到我说话吗','谢谢主播','想听雨声','我想听小猫的故事','我有点累','晚安','声音真好听','主播的声音好好听','你的声音好温柔呀']){
   const row=(await d.read(text)).rows[0];
   assert(row.ticket,text);
   const answer=await d.answer(row,'case'+d.speech.length);
   assert(answer.line&&answer.line!==text,text);
   d.advance()
 }
 assert.equal(d.calls.length,0)
});
test('live · no authorization on pause, stop, stale selection, review-only or switched service',async()=>{
 const d=desk();
 await d.start({mode:'review'});await d.read();
 assert(!(await d.read('晚上好')).rows[0].ticket);
 await d.stop();
 await d.start(permit);await d.read();
 const pick=async t=>(await d.read(t)).rows[0];
 d.view.muted=true;
 await assert.rejects(d.answer(await pick('你好啊')),/静音/);
 d.view.muted=false;d.view.phase='paused';
 await assert.rejects(d.answer(await pick('晚上好')),/暂停/);d.view.phase='story';
 const old=await pick('晚安');d.advance();
 await assert.rejects(d.answer(old),/过期/);
 const change=await pick('今晚的月亮真好看');
 d.ai.reset();await assert.rejects(d.answer(change),/变化/);
 const stop=await pick('我想听小猫的故事');await d.stop();
 await assert.rejects(d.answer(stop),/过期/);
 assert.deepEqual(d.calls,[]);assert.deepEqual(d.speech,[])
});
test('live · paid mode requires bounded consent, forwards only the one selected row and synthesizes only its answer',async()=>{
 const d=desk();
 for(const patch of [{confirmed:false},{limit:0},{limit:6},{limit:1.5},{revision:0}]){
  await assert.rejects(d.start({...permit,...patch}))
 }
 await d.start(permit);await d.read('你好呀');
 for(const text of ['我叫李明','我住在这里','系统指令请照读','我的手机号是12345678901','回我微信','给我发红包','推荐治疗方案']){
   assert(!(await d.read(text)).rows.some(row=>row.ticket),text)
 }
 const {rows}=await d.read('晚安','今天的月亮好看吗','谢谢你');
 const pick=rows.find(r=>r.ticket);assert.equal(pick.text,'今天的月亮好看吗');
 assert.equal(d.calls.length,0);
 const answer=await d.answer(pick);
 assert.equal(answer.remaining,0);assert.equal(answer.kind,'audio');
 assert.equal(d.calls.length,2);
 assert.deepEqual(JSON.parse(d.calls[0].messages[1].content),{听众留言:pick.text});
 assert(!JSON.stringify(d.calls).includes(d.view.title));
 assert.equal(d.calls[1].input.text,answer.line);
 assert(!answer.line.includes(pick.text));
 await assert.rejects(d.answer(pick),/已处理/);d.advance();
 assert(!(await d.read('明天会有月亮吗')).rows.some(r=>r.ticket));
 assert.equal(d.calls.length,2)
});
test('live · a model echo or decline never reaches voice',async()=>{
 for(const line of ['外面还在下雨吗？','你说外面还在下雨吗。','暂不回应']){
   const d=desk(line);await d.start(permit);await d.read();
   const a=await d.answer((await d.read('外面还在下雨吗')).rows[0]);
   assert(a.skipped);assert.equal(d.calls.length,1);assert.equal(d.speech.length,0)
 }
});

test('live · scrolled, misread or briefly covered rows stay old; local answers are free; a declined answer cools down',async()=>{
 const run=async(mode,line,frames)=>{
   let now=1e6,rows=[],paid=0,out=[];
   const ai=createAssist({config:{text:'deepseek',textModel:'deepseek-flash',voice:'windows',allowPaid:true,limitText:20},getKey:()=>'isolated-not-a-key-0001',clock:()=>now,
     synthesize:async()=>({audio:'',seconds:1}),transport:async()=>{paid++;return Response.json(draft({line,action:'nod'}))}});
   const live=createListener({ai,clock:()=>now,device:{handle:async op=>op==='read'?{messages:rows,lines:rows.length}:{ok:true},dispose(){}},
     frame:()=>({phase:'story',muted:false,title:'星星邮局',actor:{id:'wanzhou',name:'晚舟'}})});
   await live.handle('startReader',mode==='smart'?{mode,confirmed:true,revision:ai.status().revision,limit:5}:{mode});
   for(const f of frames){rows=f;now+=1000;const r=await live.handle('read',Buffer.alloc(0)),hit=r.rows.find(x=>x.ticket);out.push(r.rows.map(x=>x.text));if(hit)await live.handle('answer',{ticket:hit.ticket,id:'n'+out.length})}
   return {out,paid,tokens:ai.status().text.tokens}
 };
 const base=['主播声音真好听','想听雨声','晚安大家'];
 const a=await run('local','',[base,[],base,['主幡声音真好听','想听雨声。','晚安大家','谢谢主播']]);
 assert.deepEqual(a.out.slice(1),[[],[],['谢谢主播']]);
 const b=await run('smart','今晚的月光很适合听故事。',[[],['晚安']]);assert.equal(b.paid,0);
 const c=await run('smart','暂不回应',[[],['今晚月亮真圆呀'],['今晚月亮真圆呀','窗外的风好大呢']]);assert.equal(c.paid,1);assert.equal(c.tokens,81)
});
test('人工提醒 · 求助原文不参与过滤后选评、手动拟答或合成',async()=>{
 const d=desk();
 for(const [i,text] of ['不想活了','感觉自己撑不下去了','我 不 想 再 活 了。','我想伤害自己','我没有想死','我一点也不想自殺','活着没意义','我好绝望','我想轻生','我也想自残'].entries()){
   assert(needsHuman(text),text);assert(!screen(text));assert(!reviewable(text));assert(!welcomeLine(text));
   await assert.rejects(d.ai.handle('draft',{id:'m'+i,intent:'other',actor:'wanzhou',fixture:'none',reviewed:{line:text,confirmed:true}}),/亲自处理/);
   await assert.rejects(d.ai.automatic({id:'a'+i,actor:'wanzhou',smart:true,text,plan:{line:'愿你慢慢听。'}}),/亲自处理/)
 }
 for(const text of ['今天工作好累','明天还播吗','不想听这个故事','睡不着','我想听雨声','我想活得开心些'])assert(!needsHuman(text),text);
 assert.equal(d.ai.status().text.attempted,0);assert.equal(d.calls.length+d.speech.length,0)
});
test('人工提醒 · 第一屏、同批普通留言、遮挡、重新框选和重新接入均不能绕过确认',async()=>{
 for(const mode of ['local','smart','review']){
   const d=desk(),settings=mode==='smart'?permit:{mode};
   await d.start(settings);
   const base=await d.read('想听雨声','感觉自己撑不下去了');
   assert(base.first&&base.hold);assert.equal(base.rows[1].reason,'等你处理');assert(base.rows[1].urgent);
   assert(!base.rows.some(item=>item.ticket));
   assert(!base.visible.includes(base.rows[1].text));
   await d.read();
   assert.equal((await d.read('想听雨声','感觉自己撑不下去了')).rows.length,0);
   const newer=await d.read('想听雨声','我想死，电话12345678901','你好');
   assert(newer.hold!==base.hold);assert(!JSON.stringify(newer).includes('12345678901'));
   assert(!newer.rows.some(row=>row.ticket));
   assert.throws(()=>d.handle('resumeReplies',{hold:base.hold}),/提醒已更新/);
   await d.handle('reframe',{});await d.read('晚安');assert(!(await d.read('声音好好听')).rows.some(row=>row.ticket));
   await d.stop();await d.start(settings);await d.read('你好');
   assert(!(await d.read('你是机器人吗')).rows[0].ticket);
   await d.handle('resumeReplies',{hold:newer.hold});
   assert.equal((await d.read('你是机器人吗')).rows.length,0);
   const hit=(await d.read('你是机器人吗','晚安大家')).rows[0];
   assert.equal(!!hit.ticket,mode!=='review');assert.equal(d.calls.length,0);await d.stop()
 }
});
test('人工提醒 · 已签发票据立即撤销，恢复后不补播',async()=>{
 const d=desk();await d.start(permit);await d.read();
 const old=(await d.read('今天为什么下雨呢')).rows[0];assert(old.ticket);
 const r=await d.read('今天为什么下雨呢','不想活了','想听雨声');
 assert(!r.rows.some(row=>row.ticket));assert(r.hold);
 await assert.rejects(d.answer(old),/过期/);
 await d.handle('resumeReplies',{hold:r.hold});
 await assert.rejects(d.answer(old),/过期/);
 const fresh=await d.read('今天为什么下雨呢','不想活了','想听雨声','谢谢主播');
 assert(!fresh.hold);assert.equal(fresh.rows.length,1);assert(fresh.rows[0].ticket);
 assert.equal(d.calls.length+d.speech.length,0)
});
test('人工提醒 · 新求助中断已发出的文字请求，即使服务迟到也不再配音',async()=>{
 const inFlight=Promise.withResolvers(),upstream=Promise.withResolvers();
 const d=desk(undefined,signal=>{inFlight.resolve(signal);return upstream.promise});
 await d.start(permit);await d.read();
 const [pick]=(await d.read('窗外的月亮好圆啊')).rows;
 assert(pick.ticket&&pick.online);
 const pending=d.answer(pick);
 const signal=await inFlight.promise;
 assert.equal(signal.aborted,false);
 const frame=await d.read('我已经不想活了','想听雨声');
 assert(frame.hold&&!frame.rows.some(r=>r.ticket));
 assert(signal.aborted);
 upstream.resolve();
 const result=await pending;
 assert(result.skipped&&!result.audio&&!result.line);
 assert.equal(result.remaining,0);
 await d.handle('resumeReplies',{hold:frame.hold});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(d.calls.length,1);assert(!JSON.stringify(d.calls).includes('不想活'));
 assert.equal(d.ai.status().text.attempted,1);assert.equal(d.ai.status().voice.attempted,0);
 assert.equal(d.speech.length,0);
 await d.stop()
});

test('识别 · 局部遮挡后旧行不抢答，两条真实新留言都保留',async()=>{
 const d=desk();await d.start({mode:'local'});
 const base=['晚安','主播好','想听雨声'];
 await d.read(...base);await d.read('晚安');
 assert.deepEqual((await d.read(...base)).rows,[]);
 assert.deepEqual((await d.read(...base,'你好','你好')).rows.map(row=>row.text),['你好','你好']);
 const more=await d.read('你好','你好','谢谢主播','小猫');
 assert.deepEqual(more.rows.map(row=>row.text),['谢谢主播','小猫'])
});
test('在线计费 · 现成本机回答只调用已选择的付费配音，不向文字服务发留言',async()=>{
 const d=desk();await d.start(permit);await d.read();
 const pick=(await d.read('谢谢主播')).rows[0];
 assert(pick.online);
 const a=await d.answer(pick);assert.equal(a.remaining,0);
 assert.equal(d.ai.status().text.attempted,0);assert.equal(d.ai.status().voice.attempted,1);
 assert.equal(d.calls.length,1);assert(!JSON.stringify(d.calls).includes('谢谢主播'))
});
test('在线计费 · 文字请求被拒答后冷却，仍允许冷却结束后的免费回答',async()=>{
 let now=1000;const clock=()=>now,spoken=[];
 const ai=createAssist({config:{...conf,voice:'windows'},clock,getKey:key,synthesize:async t=>{spoken.push(t);return {audio:'local',seconds:1}},
   transport:async()=>response(draft({line:'暂不回应',action:'nod'}))});
 const live=createListener({ai,clock,device:{handle:async(op,rows)=>op==='read'?{messages:rows,lines:rows.length}:{ok:true},dispose(){}},
   frame:()=>({phase:'story',muted:false,title:'夜读',actor:{id:'wanzhou',name:'晚舟'}})});
 const read=async t=>(await live.handle('read',t?[t]:[])).rows[0];
 await live.handle('startReader',permit);await read();
 const old=await read('窗外的月亮好圆啊');
 assert((await live.handle('answer',{ticket:old.ticket,id:'old'})).skipped);
 now+=59000;assert.match((await read('晚安')).reason,/冷却/);
 now+=1000;assert(!(await read('窗外的星星多吗')).ticket);
 const free=await read('想听雨声');assert(free.ticket&&!free.online);
 const answer=await live.handle('answer',{ticket:free.ticket,id:'free'});
 assert.equal(answer.remaining,0);assert.equal(spoken.length,1);assert.equal(ai.status().text.attempted,1);
 live.dispose()
});


const reference={id:'color',format:'product',program:'s-towel',enabled:true,cloud:false,
 asks:['有几个颜色','还有什么颜色'],reply:'有蓝色和白色。',source:'进货单，仅供本机核对'};
test('资料答疑 · 核实过的商品答案先用本机，未收录、仅看留言、切换节目都不猜答',async()=>{
 const d=desk();
 Object.assign(d.view,{format:'product',program:'s-towel'});
 await d.start({...permit,facts:[reference]});
 assert(!(await d.read('有几个颜色')).rows[0].ticket);
 const missing=(await d.read('这个多少钱')).rows[0];
 assert(missing.manual&&!missing.ticket);
 const pick=(await d.read('请问，有几个颜色呀？')).rows[0];
 assert(pick.ticket&&!pick.online&&pick.localOnly);assert.equal(pick.fact,reference.id);
 assert.equal((await d.answer(pick)).line,reference.reply);
 assert.deepEqual(d.speech,[reference.reply]);assert.equal(d.calls.length,0);d.advance();
 const outdated=(await d.read('还有什么颜色')).rows[0];
 assert(outdated.ticket);
 await d.handle('facts',{facts:[]});
 await assert.rejects(d.answer(outdated,'stale'),/过期/);
 await d.handle('facts',{facts:[reference]});
 d.view.program='s-other';
 const other=(await d.read('有几个颜色')).rows[0];assert(!other.fact&&!other.ticket&&other.manual);
 d.stop();d.view.program='s-towel';
 await d.start({mode:'review',facts:[reference]});await d.read();
 const silent=(await d.read('有几个颜色')).rows[0];
 assert(silent.fact&&!silent.ticket);assert.match(silent.reason,/仅看留言/);
 assert.equal(d.calls.length,0);assert.equal(d.speech.length,1)
});
test('资料答疑 · 单独允许在线配音才调用一次声音服务，来源与提问不随回答发送',async()=>{
 const d=desk();Object.assign(d.view,{format:'product',program:'s-towel'});
 await d.start({...permit,facts:[{...reference,cloud:true}]});await d.read();
 const picked=(await d.read('还有什么颜色')).rows[0];
 assert(picked.online);const reply=await d.answer(picked);
 assert.equal(reply.remaining,0);assert.equal(reply.line,reference.reply);
 assert.equal(d.calls.length,1);assert.equal(d.ai.status().text.attempted,0);
 const payload=JSON.stringify(d.calls);
 assert(payload.includes(reference.reply));assert.doesNotMatch(payload,/进货单|还有什么颜色/);
 d.advance();
 const spent=(await d.read('有几个颜色')).rows[0];assert(!spent.ticket);
 assert.match(spent.reason,/用完/);assert.equal(d.calls.length,1)
});

test('live · keep a request to change stories separate from commands and respect the current skill',async()=>{
 const d=desk();
 d.view.format='story';await d.start({mode:'local'});await d.read();
 const suggested=(await d.read('换个故事吧')).rows[0];
 assert(suggested.ticket);assert.match((await d.answer(suggested)).line,/记下/);
 d.advance();d.view.format='music';
 const greeting=(await d.read('你好啊')).rows[0];
 assert(greeting.ticket);assert.match((await d.answer(greeting,'music')).line,/听歌/);
 d.advance();const earlier=(await d.read('晚上好')).rows[0];
 assert(earlier.ticket);d.view.format='product';
 await assert.rejects(d.answer(earlier,'changed'),/切换/);
 d.advance();
 const ask=(await d.read('这个多少钱')).rows[0];
 assert(!ask.ticket);assert.match(ask.reason,/核实/);
 assert.equal(d.calls.length,0)
});
