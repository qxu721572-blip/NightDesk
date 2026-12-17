import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createAssist} from '../assist.mjs';
import {createListener} from '../listener.mjs';
import {loadVoiceBank} from '../voice-bank.mjs';

function wav(length=12000){
 const b=Buffer.alloc(44+length);
 b.write('RIFF');b.writeUInt32LE(length+36,4);b.write('WAVEfmt ',8);
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(length,40);
 return b.toString('base64')
}
const audio=wav(),actor={id:'nd-backdrop',name:'仅布景'};
const line='我在这里，陪你慢慢听。';
const manifest={type:'nightdesk-voice',version:1,name:'小溪',actors:[actor.id],clips:[
 {line:'晚上好，欢迎你。',audio,welcome:true},{line,audio},{line:'我是小溪，今晚陪你听故事。',audio},
 {line:'欢迎山月',audio,nickname:true}
]};
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'nd-voice-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'voice.ndvoice');
 const install=data=>{writeFileSync(file,JSON.stringify(data));return loadVoiceBank(file)};
 return {file,install}
}
test('voice bank · optional, scoped, malformed or duplicate audio is never partially mounted',t=>{
 const {file,install}=setup(t);
 assert.equal(loadVoiceBank(file),null);
 const bank=install(manifest);
 assert.equal(bank.info.lines.length,3);
 assert.equal(bank.welcomes.lines.length,1);
 assert.equal(bank.get(actor.id,line).seconds,.25);
 assert.equal(bank.get('other',line),undefined);
 assert.equal(bank.get(actor.id,'欢迎山月'),undefined);
 assert.equal(bank.greet(actor.id,'山月').kind,'recording');
 assert(!JSON.stringify(bank.info).includes('山月'));
 for(const extra of [{line,audio},{line:'雨落了。',audio:'bad'},{line:'雨落了。',audio:wav(480002)},
    {line:'试试。',audio,nickname:true},{line:'雨落了。',audio,oldId:'bad',welcome:true}]){
   const bad=install({...manifest,clips:[...manifest.clips,extra]});
   assert.ok(bad.error);assert.equal(bad.info,undefined)
 }
});
function room(t){
 const bank=setup(t).install(manifest),calls=[];
 let now=1000;
 const clock=()=>now,view={title:'月夜',phase:'story',actor};
 const ai=createAssist({clock,config:{text:'bailian',voice:'bailian',workspace:'isolated-fixture',allowPaid:true,limitText:3,limitVoice:3,systemVoice:'Serena'},
   getKey:()=> 'unused-offline-key',transport:async()=>{calls.push('network');throw Error()},synthesize:async()=>{calls.push('voice');throw Error()}});
 const reader=createListener({bank,ai,clock,frame:()=>view,device:{dispose(){},handle:(op,data)=>op==='read'?data:{ok:true}},
   synthesize:async()=>{calls.push('name');throw Error()}});
 t.after(()=>{reader.dispose();assert.deepEqual(calls,[])});
 return {ai,view,call:reader.handle,step:()=>{now+=61000},read:(messages=[],joins=[])=>reader.handle('read',{messages,joins,lines:messages.length})}
}
test('voice bank · selected recorded answer retains safety, cooldown, actor, ticket and paid budget',async t=>{
 const {ai,view,call,read,step}=room(t);
 await call('startReader',{mode:'smart',confirmed:true,limit:1,revision:1});
 await read();
 const row=(await read(['你在吗'])).rows[0];
 assert(row.recording&&!row.online);
 const result=await call('answer',{ticket:row.ticket,id:'first'});
 assert.equal(result.remaining,1);
 assert.equal(result.kind,'recording');
 assert.equal(result.audio,audio);
 assert.equal(result.line,line);
 await assert.rejects(call('answer',{ticket:row.ticket,id:'dup'}),/过期/);
 assert.match((await read(['你在吗','你叫什么名字'])).rows[0].reason,/冷却/);
 step();
 const selected=(await read(['你叫什么名字','主播叫什么'])).rows.find(r=>r.ticket);
 assert(selected.recording);
 view.actor={id:'wanzhou',name:'晚舟'};
 await assert.rejects(call('answer',{ticket:selected.ticket,id:'other'}),/切换/);
 assert.equal(ai.status().voice.attempted,0);assert.equal(ai.status().text.attempted,0);
});
test('voice bank · local nickname still requires opt-in and a fresh single-use arrival ticket',async t=>{
 const {call,read}=room(t);
 const joins=[{name:'山月',key:'once'}];
 await call('startReader',{mode:'local'});await read();
 assert.equal((await read([],joins)).nameTicket,undefined);
 await call('stopReader',{});
 await call('startReader',{mode:'local',names:true});await read();
 const {nameTicket:ticket}=await read([],joins);
 assert(ticket);
 const response=await call('sayName',{ticket,recorded:true});
 assert.equal(response.audio,audio);
 assert(!JSON.stringify(response).includes('山月'));
 await assert.rejects(call('sayName',{ticket,recorded:true}),/普通欢迎/);
 await assert.rejects(async()=>call('recording',{line:'欢迎山月'}),/没有匹配/)
});
