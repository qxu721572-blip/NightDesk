import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {mediaKit} from '../mediakit.mjs';
import {sessionChannel} from '../session.mjs';
import {sealFields} from '../public/keys.mjs';
import {makeServer} from '../server.mjs';

const task='amk-tool-face-swap-video-8001';
const secret=()=>randomBytes(16).toString('hex');
const json=body=>Response.json({success:true,...body});
test('云端预制 · 仅主控、同源及备播状态下接受预制指令，急停终止等待',async t=>{
 let calls=0,resets=0;
 const cloud={run(){calls++;return {ok:true}},reset(){resets++}};
 const srv=makeServer({cloud,clips:()=>null});
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 t.after(()=>{srv.closeAllConnections();srv.close()});
 const origin='http://127.0.0.1:'+srv.address().port;
 const post=(path,data={},extra={})=>fetch(origin+'/api/'+path,{method:'POST',headers:{origin,'Content-Type':'application/json',...extra},body:JSON.stringify(data)});
 const {key,operator}=await (await post('claim')).json();
 const auth={'x-desk-token':key,'x-operator-proof':operator,referer:origin+'/'};
 const frame=phase=>post('frame',{frame:{phase}},auth);
 const begin=(headers=auth)=>post('face-cloud/begin',{},headers).then(r=>r.status);
 assert.equal(await begin(),409);await frame('paused');
 assert.equal(await begin({...auth,referer:origin+'/output'}),403);
 assert.equal(await begin({...auth,'x-operator-proof':''}),403);
 assert.equal(await begin({...auth,origin:'https://example.org'}),403);
 assert.equal(await begin(),200);await frame('story');assert.equal(await begin(),409);
 await frame('stopped');assert.equal(await begin(),409);
 assert.equal(calls,1);assert.equal(resets,2);
 for(const name of ['mediakit','face-cloud','face-media'])assert.equal((await fetch(origin+'/'+name+'.mjs')).status,404)
});
test('云端预制 · 密钥绑定本次动作、任务与估价，不能复用于其他服务',async()=>{
 const c=sessionChannel(),owner=secret(),value=secret(),data={id:secret(),consent:true,estimate:'0.13'};
 const {sealed}=await sealFields({media:value},c.publicSpki,owner,1,'face-submit',data);
 assert.equal(c.unlock(sealed,owner,1,'face-submit',data).media,value);
 for(const op of ['voice','configure','face-recover'])assert.throws(()=>c.unlock(sealed,owner,1,op,data));
 assert.throws(()=>c.unlock(sealed,owner,1,'face-submit',{...data,estimate:'8.00'}))
});
test('云端预制 · 两份独立二进制上传，一次带凭证提交，密钥不随签名地址发送',async()=>{
 const token=secret(),key=secret(),signal=new AbortController().signal,file=fileURLToPath(import.meta.url);
 let slots=0,puts=0,charged=0;
 const service=mediaKit({transport:async(url,req)=>{
  if(req.method==='PUT'){
   puts++;assert.equal(new URL(url).hostname,'tob-upload-y.volcvod.com');
   assert(!JSON.stringify(req.headers).includes(key));assert.equal(req.headers['x-test'],String(puts));
   assert.equal(req.headers['content-type'],puts===1?'video/mp4':'image/png');assert.equal(req.upload.file,file);
   return new Response(null,{status:204})
  }
  assert.equal(req.headers.Authorization,'Bearer '+key);
  assert.equal(new URL(url).origin,'https://mediakit.cn-beijing.volces.com');
  if(url.endsWith('/request-media-upload-url')){
   slots++;return json({result:{method:'PUT',upload_headers:[{key:'X-Test',value:String(slots)}],
    upload_url:'https://tob-upload-y.volcvod.com/'+slots,file_id:'mediakit://f'+slots}})
  }
  assert(url.endsWith('/tools/face-swap-video'));assert.equal(charged,1);
  assert.deepEqual(JSON.parse(req.body),{client_token:token,video_url:'mediakit://f1',face_mappings:[{target_face_url:'mediakit://f2'}]});
  return json({task_id:task})
 }});
 assert.equal(await service.submit({clip:file,portrait:file},key,token,signal,()=>charged++),task);
 assert.equal(puts,2);assert.equal(charged,1)
});
test('云端预制 · 任务失败、过期、不匹配或非法下载地址均不取片，不回显服务端内容',async()=>{
 const key=secret(),signal=new AbortController().signal;
 let calls=0;
 for(const fields of [{status:'failed',error:{message:key}},{task_id:task+'2'},{expires_at:1},
  {result:{video_url:'https://volces.com.example.org/video'}},{result:{video_url:'http://localhost/video'}}]){
  const service=mediaKit({transport:async(url,req)=>{
   calls++;assert(url.endsWith('/tasks/'+task));assert.equal(req.method,'GET');
   return json({task_id:task,status:'completed',result:{video_url:'https://example.volcvideo.com/video'},...fields})
  }});
  await assert.rejects(service.query(task,key,'unused',signal),e=>e.status===502&&!e.message.includes(key))
 }
 assert.equal(calls,5)
})
