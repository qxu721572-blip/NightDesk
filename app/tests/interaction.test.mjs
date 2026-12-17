import assert from 'node:assert/strict';
import test from 'node:test';
import {createAssist} from '../assist.mjs';
import {createListener} from '../listener.mjs';
import {timeSlot,newPace,trackFrame} from '../public/interaction.mjs';
import {suggestedCrop,rememberCrop} from '../public/crop.mjs';

function reader(){
 let now=1000,generated=0,calls=0;
 const speech=[],model={
   prepare:async()=>{},generate:async(key,text,signal)=>{
     generated++;assert.equal(key,'0.5b');signal.throwIfAborted();
     return '愿这点光亮陪你回家。'
   }};
 const synthesize=async line=>{speech.push(line);return {seconds:1,audio:'test speech'}};
 const ai=createAssist({clock:()=>now,synthesize,transport:async()=>{calls++;throw Error('unexpected network')}});
 const device={dispose(){},handle(op,data){if(op==='read')return data;return {ok:true}}};
 const view={phase:'story',muted:false,title:'窗边',actor:{id:'wanzhou',name:'晚舟'}};
 const desk=createListener({model,device,ai,clock:()=>now,synthesize,frame:()=>view});
 return {speech,view,handle:desk.handle,start:data=>desk.handle('startReader',{mode:'local',...data}),
   read:(messages=[],joins=[])=>desk.handle('read',{messages,joins,lines:messages.length+joins.length}),
   say:packet=>desk.handle('sayName',{ticket:packet.nameTicket}),advance:ms=>now+=ms,
   get calls(){return calls},get generated(){return generated}}
}
test('Names stay local, are opt-in and require a single fresh safe alias and a one-use ticket',async()=>{
 for(const names of [false,true]){
   const d=reader(),first={key:'a',name:'山月'},safe={key:'b',name:'小鱼'};
   await d.start({names});
   assert.equal((await d.read([],[first])).arrivals,0);
   const packet=await d.read([],[first,safe]);assert.equal(packet.arrivals,1);
   assert.doesNotMatch(JSON.stringify(packet),/山月|小鱼/);
   if(names){
     assert.ok(packet.nameTicket);const v=await d.say(packet);assert.equal(v.seconds,1);
     assert.deepEqual(d.speech,['欢迎小鱼']);
     await assert.rejects(d.say(packet),/普通/);
     assert.equal((await d.read([],[{key:'c',name:'晚风'}])).nameTicket,undefined)
   }else{assert.equal(packet.nameTicket,undefined);await assert.rejects(d.say(packet))}
   assert.equal((await d.read([],[safe])).arrivals,0);
   d.advance(46000);
   for(const name of ['喝药','大坏蛋','我爸','客服','加群','山月！','王五','山 月',''])assert.equal((await d.read([],[{key:'d'+name,name}])).nameTicket,undefined);
   const pair=await d.read([],[{key:'p',name:'小雨'},{key:'q',name:'小雪'}]);
   assert.equal(pair.arrivals,2);assert.equal(pair.nameTicket,undefined);
   const fresh=await d.read([],[{key:'j',name:'小雪'}]);
   await d.read(['晚上好']);await assert.rejects(d.say(fresh));
   d.advance(89999);assert.equal((await d.read([],[{key:'w',name:'小鹿'}])).nameTicket,undefined);
   d.advance(100);const expiry=await d.read([],[{key:'e',name:'小月'}]);
   assert.equal(!!expiry.nameTicket,names);
   d.advance(15100);await assert.rejects(d.say(expiry));assert.equal(d.calls,0)
 }
});
test('Local model is last in line, never gets a name, plot question or urgent row, and does not spend online rounds',async()=>{
 const d=reader();await d.start({model:'0.5b'});await d.read();
 const answer=async(line,id)=>{
   const {rows}=await d.read([line]);assert.ok(rows[0].ticket,line);
   return d.handle('answer',{id,ticket:rows[0].ticket})
 };
 await answer('你是机器人吗','fixed');assert.equal(d.generated,0);
 d.advance(61000);
 assert.equal((await d.read(['故事里的小船会去哪里呢'])).rows[0].ticket,undefined);
 const res=await answer('下班路上看见了彩虹。','soft');
 assert.equal(res.remaining,0);assert.equal(res.line,'愿这点光亮陪你回家。');
 assert.equal(d.generated,1);
 d.advance(61000);
 const alert=await d.read(['今天我想自杀','今晚有好多星星呀']);
 assert.ok(alert.hold);assert.ok(!alert.rows.some(row=>row.ticket));assert.equal(d.calls,0);assert.equal(d.generated,1)
});
test('Entry throttle, 90 seconds of quiet, grouping and six Beijing time slots',()=>{
 const p=newPace(0),enter=(n,now)=>trackFrame(p,{rows:[],arrivals:n,nameTicket:'local'},now);
 trackFrame(p,{rows:[{}],arrivals:1},2000);assert.equal(p.arrival,null);
 enter(1,91999);assert.equal(p.arrival,null);
 enter(1,92000);assert.equal(p.arrival.ticket,'local');
 enter(1,92900);assert.equal(p.arrival.ticket,'');
 p.arrival=null;p.welcome=93000;
 enter(1,137999);assert.equal(p.arrival,null);
 enter(1,138000);assert.ok(p.arrival);assert.equal(p.entries,6);assert.equal(p.comments,1);
 for(const [hour,name] of [[0,'night'],[3,'quiet'],[6,'morning'],[10,'day'],[17,'evening'],[21,'music'],[23,'night']])
   assert.equal(timeSlot(Date.UTC(2026,0,1,hour-8))[0],name)
});
test('Crop preference is isolated by platform, scaled on small resize and never auto-confirmed on large resize',()=>{
 const map=new Map();
 const local=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k)??null}});
 try{
   const size={width:800,height:400};rememberCrop('wechat',size,{x:50,y:20,w:500,h:260});
   assert.equal(suggestedCrop('wechat',size).auto,true);
   assert.equal(suggestedCrop('wechat',{width:840,height:408}).box.w,525);
   assert.equal(suggestedCrop('wechat',{width:600,height:400}).auto,false);
   assert.ok(!suggestedCrop('douyin',size).auto)
 }finally{if(local)Object.defineProperty(globalThis,'localStorage',local);else delete globalThis.localStorage}
});
