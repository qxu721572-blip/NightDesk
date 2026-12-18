import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,rehearsal} from '../public/audition.mjs';

const source=()=>({id:'imported',clips:[{key:'original',start:0,duration:32,canReply:false}]});

test('a rehearsal without a reply does not insert a synthetic pause into the program',()=>{
 const story=source();
 const full=auditionPlan(story),plain=auditionPlan(story,false);
 assert.equal(full.at,0);
 assert.equal(full.story.clips[0].duration,14);
 assert.equal(plain.at,-1);
 assert.deepEqual(plain.story.clips,story.clips);
 assert.equal(story.clips[0].duration,32);
 assert.equal(story.clips[0].canReply,false);
});

function desk(t,{speech,phrases=[],deferStop=false,playReplay,voiceLevel=.7}={}){
 t.mock.timers.enable({apis:['setInterval','setTimeout']});
 const tracks=[],events=[],queued=[],errors=[],nodes=new Map(),buffers=new Map(),clicks=new Map(),pendingStops=[];
 let starts=0,attempts=0;
 const node=id=>{
   if(!nodes.has(id))nodes.set(id,{id,hidden:true,textContent:'',removeAttribute(n){delete this[n]}});
   return nodes.get(id);
 };
 const dialog=Object.assign(node('testRoom'),{open:false,showModal(){this.open=true},close(){this.open=false}});
 const video=Object.assign(node('testReplay'),{videoWidth:64,pause(){},load(){},async play(){
   if(playReplay)return playReplay(this);
   this.onloadeddata?.()
 }});
 const doc={getElementById:node,createElement(){return {getContext(){return {
   drawImage(){},getImageData(){return {data:Uint8Array.from([40,0,0,255])}}
 }}}}};
 class Recorder extends EventTarget{
   static isTypeSupported(){return true}
   state='inactive';mimeType='video/webm';
   start(){this.state='recording';starts++}
   stop(){
     this.state='inactive';
     const complete=()=>{
       this.ondataavailable?.({data:new Blob(['fixture'])});
       this.dispatchEvent(new Event('stop'))
     };
     if(deferStop)pendingStops.push(complete);else complete()
   }
 }
 const original=new Map(['document','window','MediaRecorder'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 Object.assign(globalThis,{document:doc,window:{MediaRecorder:Recorder},MediaRecorder:Recorder});
 const story=source(),queue=[story],r={
   get story(){return this.queue[this.index]},queue,index:0,actor:{id:'test'},phase:'paused',part:0,offset:2,auto:true,
   interrupt(){},tell(kind){events.push(kind)},
   play(){this.phase='story';testMode.event({type:'STORY_START'});return true}
 };
 const feed={live:null,ensure(){this.live={clone(){return {getTracks(){return [{stop(){tracks.push(1)}}]}}}}},cleanup(){this.live=null}};
 const studio={feed,phrases,trial:{cancel(){},async prepare(){throw Error('Unexpected sample preparation')}}};
 const sound={buffers,mix:{},unlock:async()=>{},decode:async()=>({}),quiet(){},length:()=>1,mouth:()=>voiceLevel,
   master:{connect(){},disconnect(){}},ctx:{createAnalyser:()=>({getFloatTimeDomainData(samples){samples.fill(.02)}})}};
 const director={acceptsPhrase:p=>p.actor===r.actor.id,queueRecorded(reply){
   queued.push(reply);r.reply=reply;r.phase='reply';testMode.event({type:'REPLY_START'})
 }};
 const live={state:{connected:false},async speech(...args){attempts++;return speech(...args)}};
 const testMode=rehearsal({radio:r,studio,sound,director,live,playable:()=>true,notify:m=>errors.push(m),
   bind:(id,f)=>clicks.set(id,f),put:(id,s)=>node(id).textContent=s,ready:()=>true});
 t.after(()=>{
   testMode.dispose();
   for(const [key,desc] of original){if(desc)Object.defineProperty(globalThis,key,desc);else delete globalThis[key]}
 });
 const settle=async()=>{for(let i=0;i<5;i++)await Promise.resolve()};
 const finish=async()=>{t.mock.timers.tick(30001);await settle()};
 const completeStop=async()=>{assert(pendingStops.length);pendingStops.shift()();await settle()};
 return {testMode,r,queue,node,dialog,video,queued,errors,tracks,events,clicks,feed,finish,settle,completeStop,get starts(){return starts},get attempts(){return attempts}};
}

test('missing local voice does not block 30-second program rehearsal; report does not certify replies',async t=>{
 const d=desk(t,{speech:async()=>{throw Error('本机声音不可用')}});
 await d.testMode.start();
 assert.equal(d.attempts,1);
 assert.equal(d.starts,1);
 assert.equal(d.dialog.open,true);
 assert.equal(d.r.auto,false);
 assert.equal(d.queued.length,0);
 await d.finish();
 assert.equal(d.video.hidden,false);
 assert.match(d.node('testAudio').textContent,/检测到节目声音/);
 assert.match(d.node('testImage').textContent,/有节目画面/);
 assert.match(d.node('testReply').textContent,/未测试互动回复/);
 assert.deepEqual(d.testMode.last,{sound:true,reply:false,picture:true,id:'imported'});
 assert.equal(d.r.queue,d.queue);
 assert.equal(d.r.offset,2);
 assert.equal(d.r.auto,true);
 assert.equal(d.feed.live,null);
 assert.deepEqual(d.tracks,[1]);
 assert.deepEqual(d.errors,[]);
 d.clicks.get('testCancel')();
 assert.equal(d.dialog.open,false);
 assert.equal(d.node('testSave').href,undefined);
});

test('music alone does not certify the program narration or the reply',async t=>{
 const d=desk(t,{speech:async()=>{throw Error('no reply')},voiceLevel:0});
 await d.testMode.start();await d.finish();
 assert.match(d.node('testAudio').textContent,/没有检测到节目原声/);
 assert.deepEqual(d.testMode.last,{sound:false,reply:false,picture:true,id:'imported'})
});

test('an existing local recording is used without attempting voice synthesis',async t=>{
 const original={actor:'test',key:'local',line:'本机原声'};
 const d=desk(t,{phrases:[original],speech:async()=>assert.fail('unexpected voice request')});
 await d.testMode.start();
 assert.equal(d.attempts,0);
 assert.equal(d.starts,1);
 assert.deepEqual(d.queued,[{...original,occasion:'trial'}]);
 await d.finish();
 assert.match(d.node('testReply').textContent,/已播出一句回复/);
 assert.equal(d.testMode.last.reply,true);
});

test('cancel while preparing an optional reply cannot start recording after the request ends',async t=>{
 const d=desk(t,{speech:(_line,signal)=>new Promise((_,reject)=>{
   signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
 })});
 const pending=d.testMode.start();
 await Promise.resolve();
 assert.equal(d.attempts,1);
 d.clicks.get('testCancel')();
 await pending;
 assert.equal(d.starts,0);
 assert.equal(d.dialog.open,false);
 assert.equal(d.r.phase,'paused');
 assert.deepEqual(d.errors,[]);
});

test('the first delayed recorder stop cannot show replay over a newly reopened rehearsal',async t=>{
 const d=desk(t,{deferStop:true,phrases:[{actor:'test',key:'local',line:'本机原声'}]});
 await d.testMode.start();
 await d.finish();
 assert.match(d.node('testState').textContent,/正在打开本机回放/);
 d.clicks.get('testCancel')();
 d.r.queue=[{...source(),id:'second'}];
 await d.testMode.start();
 assert.equal(d.starts,2);
 const before=d.node('testState').textContent;
 await d.completeStop();
 assert.equal(d.node('testState').textContent,before);
 assert.equal(d.video.hidden,true);
 assert.equal(d.node('testSave').href,undefined);
 assert.equal(d.testMode.last,null);
 await d.finish();
 await d.completeStop();
 assert.equal(d.video.hidden,false);
 assert.equal(d.testMode.last.id,'second');
 assert.deepEqual(d.tracks,[1,1]);
 assert.deepEqual(d.errors,[]);
});

test('callbacks from a previously closed replay cannot change the new replay or its report',async t=>{
 let rejectOld;
 const d=desk(t,{phrases:[{actor:'test',key:'local',line:'本机原声'}],playReplay:video=>{
   if(!rejectOld)return new Promise((_,reject)=>{rejectOld=reject});
   video.onloadeddata?.()
 }});
 await d.testMode.start();
 await d.finish();
 const oldReady=d.video.onloadeddata,oldError=d.video.onerror;
 assert.equal(typeof rejectOld,'function');
 d.clicks.get('testCancel')();
 d.r.queue=[{...source(),id:'second'}];
 await d.testMode.start();
 await d.finish();
 assert.equal(d.testMode.last.id,'second');
 const before=d.node('testState').textContent;
 const url=d.node('testSave').href;
 oldReady();oldError();rejectOld(Error('old play interrupted'));await d.settle();
 assert.equal(d.testMode.last.id,'second');
 assert.equal(d.node('testState').textContent,before);
 assert.equal(d.node('testSave').href,url);
 assert.deepEqual(d.errors,[]);
});

test('a duplicate start with the same dialog open does not invalidate its pending replay',async t=>{
 const d=desk(t,{deferStop:true,phrases:[{actor:'test',key:'local',line:'本机原声'}]});
 await d.testMode.start();
 await d.finish();
 await d.testMode.start();
 assert.equal(d.starts,1);
 await d.completeStop();
 assert.equal(d.video.hidden,false);
 assert.equal(d.testMode.last.id,'imported');
});
