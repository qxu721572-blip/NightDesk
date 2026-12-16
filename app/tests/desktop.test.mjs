import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {sessionChannel} from '../session.mjs';
import {sealFields} from '../public/keys.mjs';
import {additions} from '../public/live.mjs';
import {screen} from '../public/providers.mjs';
import {makeServer} from '../server.mjs';
import {createDesktop} from '../desktop.mjs';

test('desktop · stationary rows, repeated comments and a scrolling panel',()=>{
 assert.deepEqual(additions(['甲','乙'],['甲','乙']),[]);
 assert.deepEqual(additions(['甲','乙'],['乙','丙']),['丙']);
 assert.deepEqual(additions(['你好啊'],['你好啊','你好啊']),['你好啊']);
 assert.equal(screen('你好啊！').topic,'hello');
 assert.notEqual(screen('你好，我想听小猫的故事。').topic,'hello');
 assert.equal(screen('你好，加微信'),null)
});
test('desktop · only the active main controller can use or read a captured region',async t=>{
 const srv=makeServer();
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 t.after(()=>{srv.closeAllConnections();srv.close()});
 const origin='http://127.0.0.1:'+srv.address().port;
 const post=(path,data={},key='',proof='',ref='/')=>fetch(origin+'/api/'+path,{method:'POST',
   headers:{origin,referer:origin+ref,'x-desk-token':key,'x-operator-proof':proof,
   'Content-Type':Buffer.isBuffer(data)?'application/octet-stream':'application/json'},
   body:Buffer.isBuffer(data)?data:JSON.stringify(data)});
 const {key,operator}=await (await post('claim')).json();
 assert((await post('frame',{frame:{phase:'idle'}},key)).ok);
 const {code}=await (await post('pin',{},key)).json();
 const remote=(await (await post('pair',{code})).json()).key;
 for(const principal of ['',remote,key])assert.equal((await post('desktop/read',Buffer.from('image'),principal)).status,403);
 assert.equal((await post('desktop/close',{},key,operator,'/remote')).status,403);
 assert((await post('desktop/close',{},key,operator)).ok);
 assert.equal((await post('desktop/open',{layout:'fake'},key,operator)).status,400);
 assert.equal((await post('desktop/open',{layout:'portrait',shortSide:9000},key,operator)).status,400);
 assert.equal((await post('desktop/read',Buffer.from('image'),key,operator)).status,409);
 assert((await post('frame',{frame:{phase:'stopped'}},key)).ok);
 assert.equal((await post('desktop/startReader',{},key,operator)).status,409);
 // The UI can receive an urgent message before the next frame switches back to story.
 for(const phase of ['manual','stopped','ended','error']){
   assert((await post('frame',{frame:{phase}},key)).ok);
   assert.equal((await post('desktop/pauseReplies',{},remote,operator)).status,403);
   assert.equal((await post('desktop/pauseReplies',{},key)).status,403);
   const paused=await post('desktop/pauseReplies',{},key,operator);
   assert.equal(paused.status,200,phase);
   const {hold}=await paused.json();assert(hold);
   assert((await post('frame',{frame:{phase}},key)).ok);
   assert.equal((await post('desktop/resumeReplies',{hold:hold+1},key,operator)).status,409);
   assert((await post('desktop/resumeReplies',{hold},key,operator)).ok);
   assert.equal((await post('desktop/startReader',{},key,operator)).status,409);
 }
 const desk=createDesktop();await assert.rejects(desk.handle('hello',{}),/识别留言/);
});
test('settings · encrypted input is bound to one operator, action, revision and target',async()=>{
 const channel=sessionChannel(),proof=randomBytes(24).toString('hex'),key=randomBytes(20).toString('hex');
 const data={voice:'breeze',limitVoice:5};
 const {sealed}=await sealFields({voice:key},channel.publicSpki,proof,3,'configure',data);
 assert(!JSON.stringify(sealed).includes(key));
 assert(channel.unlock(sealed,proof,3,'configure',data).voice===key);
 for(const other of [['different',3,'configure',data],[proof,4,'configure',data],[proof,3,'voices',data],[proof,3,'configure',{...data,voice:'bailian'}]]){
   assert.throws(()=>channel.unlock(sealed,...other))
 }
});
