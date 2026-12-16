import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from '../server.mjs';
import {once} from 'node:events';
async function hub(t){
 let now=12000;
 const srv=makeServer({clock:()=>now,clips:()=>null});srv.listen(0,'127.0.0.1');await once(srv,'listening');
 t.after(()=>{srv.closeAllConnections();srv.close()});assert.equal(srv.address().address,'127.0.0.1');
 const root='http://127.0.0.1:'+srv.address().port;
 const get=p=>fetch(root+p);
 async function post(path,data={},key='',code=200,origin=root){
  const resp=await fetch(root+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Desk-Token':key,origin},body:JSON.stringify(data)});
  assert.equal(resp.status,code,path+' '+resp.status);return resp.json()
 }
 const owner=(await post('claim')).key;
 const frame={actor:{name:'x',voice:'forbid',id:'actor'},title:'n',caption:'shown',incomingComment:'forbid',account:'forbid',phase:'idle',mouth:1.5,scene:{name:'rain'},privateFile:'forbid'};
 const pulse=(ack=0)=>post('frame',{frame,ack,pending:{id:'row1',text:'private draft',ready:true}},owner);
 await pulse();
 const pair=async()=>{const {code}=await post('pin',{},owner);return (await post('pair',{code})).key};
 return {get,post,owner,pulse,pair,advance:n=>now+=n}
}
test('stage and routes are isolated; no untrusted origin, role bypass, file path, or key in public data',async t=>{
 const {get,post,owner,pair}=await hub(t);
 const r=await get('/api/view'),v=await r.json();assert.equal(v.live,true);assert.equal(v.frame.mouth,1);
 assert.doesNotMatch(JSON.stringify(v),/forbid|private draft/);assert.equal(r.headers.get('cache-control'),'no-store');
 assert.match(r.headers.get('permissions-policy'),/microphone=\(\)/);
 for(const p of ['/','/stage','/remote','/app.mjs','/radio.css'])assert.equal((await get(p)).status,200);
 for(const p of ['/server.mjs','/package.json','/sample/9.wav','/sample/0.wav','/api/pin','/asset'])assert.equal((await get(p)).status,404);
 await post('claim',{},'',409);await post('pin',{},'',403);await post('pin',{},owner,403,'https://invalid.invalid');
 const remote=await pair();await post('pin',{},remote,403);await post('control',{action:'stream'},remote,403);
 await post('control',{action:'approve',id:'old'},remote,409);await post('frame',{},remote,403);
 assert.equal((await post('monitor',{},remote)).pending.text,'private draft')
});
test('stop cannot be demoted to takeover, repeated actions are idempotent, old device revoked',async t=>{
 const {post,pulse,owner,pair}=await hub(t);const key=await pair();
 const control=(action,code=202)=>post('control',{action},key,code);
 await control('pause');await control('take');const stop=await control('stop');
 await control('take',409);await control('resume',409);assert.equal((await control('stop')).ticket,stop.ticket);
 const sent=await pulse();assert.deepEqual(sent.commands.map(c=>c.action),['stop']);assert.equal((await pulse(stop.ticket)).commands.length,0);
 await post('revoke',{},owner);await control('pause',403);await post('monitor',{},key,403)
});
test('timeouts hide stale projection and discard late commands; no stale approvals',async t=>{
 const {get,post,owner,pulse,pair,advance}=await hub(t);const k=await pair();
 await post('control',{action:'approve',id:'row1'},k,202);advance(2400);assert.equal((await pulse()).commands.length,0);
 advance(4000);const view=await (await get('/api/view')).json();assert.deepEqual(view,{live:false,frame:null});
 await post('control',{action:'resume'},k,409);advance(9000);await post('frame',{},owner,403);await post('monitor',{},k,403);
 assert.notEqual((await post('claim')).key,owner)
});
test('pairing PIN expires and cannot be reused',async t=>{
 const {post,owner,pulse,advance}=await hub(t);const expired=(await post('pin',{},owner)).code;
 for(let i=0;i<11;i++){advance(11000);await pulse()}
 await post('pair',{code:expired},'',403);
 const {code}=await post('pin',{},owner);assert.match(code,/^\d{6}$/);await post('pair',{code});await post('pair',{code},'',403);
 const rotated=(await post('pin',{},owner)).code;for(let i=0;i<5;i++)await post('pair',{code:'000000'},'',403);await post('pair',{code:rotated},'',403);
});

test('paired selection only uses current whitelisted role, scene or local topic; none are exposed on the public stage',async t=>{
 const {post,get,owner,pair}=await hub(t);const remote=await pair();
 const pulse=(phase='idle')=>post('frame',{frame:{phase},menu:{cast:[{id:'lili',name:'小璃璃',licence:'private-data'}],scene:[{id:'moon',name:'月夜'}],
 select:[{id:'c10',name:'private-data',text:'private-data'}],text:'private-data'}},owner);
 await pulse();const m=(await post('monitor',{},remote)).menu;
 assert.deepEqual(m.select,[{id:'c10',name:'陪伴'}]);assert.doesNotMatch(JSON.stringify(m),/private-data/);
 assert.doesNotMatch(JSON.stringify(await (await get('/api/view')).json()),/menu|c10|private-data/);
 for(const action of ['select','cast','scene']){
  await post('control',{action,id:'not-active'},remote,409);await post('control',{action,id:m[action][0].id},remote,202)
 }
 assert.equal((await pulse('stopped')).commands.length,3);
 await post('control',{action:'cast',id:'lili'},remote,409)
});
