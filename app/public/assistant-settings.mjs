import {TEXT,baseInfo,beijingSpace,beijingHost,issue} from './routes.mjs';
import {sealFields,validKey} from './keys.mjs';

const $=id=>document.getElementById(id);
const vendors=['deepseek','bailian','openai','gemini','custom'];
// Only the assistant's own status and sealed input are used here.
export function assistantSettings({auth,feedback,showSettings,available}){
 const vendor=$('helperVendor'),key=$('helperKey'),model=$('helperModel'),base=$('helperBase');
 const remember=$('helperRemember'),budget=$('helperBudget'),form=$('helperSettings');
 const customModel=$('helperCustomModel'),space=$('helperSpace');
 let state,busy=false,dirty=false,request=null;
 vendor.replaceChildren(...vendors.map(name=>new Option(TEXT[name].name,name)));
 async function call(op,payload={},signal){
   const {owner,operator,spki}=auth(),revision=state?.revision||0;
   if(op==='configure'&&!payload.reuse){
     const fields={text:key.value.trim()};key.value='';
     payload=await sealFields(fields,spki,operator,revision,'assistant-config',payload)
   }
   const timeout=AbortSignal.timeout(op==='ask'?50000:9000);
   const res=await fetch('/api/assistant/'+op,{method:'POST',credentials:'same-origin',cache:'no-store',
     signal:signal?AbortSignal.any([timeout,signal]):timeout,
     headers:{'Content-Type':'application/json','x-desk-token':owner,'x-operator-proof':operator,
       'x-radio-revision':String(revision),'x-radio-mode':state?.text.mode||'','x-cost-confirmed':op==='ask'?'assistant':''},
     body:JSON.stringify(payload)});
   const reply=await res.json();
   if(!res.ok)throw Error(reply.error||'主控未能处理助手请求。');
   return reply
 }
 function canReuse(){
   if(!state?.remembered||state.text.mode!==vendor.value)return false;
   const opt=state.options;
   if(vendor.value==='custom')return baseInfo(base.value.trim())?.base===baseInfo(opt.textBase)?.base;
   if(vendor.value==='bailian')return beijingSpace(space.value)===(opt.textWorkspace||'');
   return true
 }
 function destination(){
   const item=TEXT[vendor.value],host=vendor.value==='custom'?baseInfo(base.value.trim())?.host:
     vendor.value==='bailian'?beijingHost(beijingSpace(space.value)):null;
   $('helperDestination').textContent=host?'助手请求仅发送至 '+host+'。':item.tip;
   const reuse=canReuse();
   key.placeholder=reuse?'已加密保存，留空可沿用':'粘贴助手专用的 API Key';
   key.required=!reuse&&(!state?.text.online||dirty)
 }
 function fields(){
   const current=state?.text.mode===vendor.value,options=current?state.options:{},item=TEXT[vendor.value];
   const custom=vendor.value==='custom';
   key.value='';base.value=options.textBase||'';space.value=options.textWorkspace||'';
   model.replaceChildren(...(item.models||[]).map(v=>new Option(v,v)));
   if(current&&!custom&&options.textModel){
     if(!item.models.includes(options.textModel))model.add(new Option(options.textModel,options.textModel));
     model.value=options.textModel
   }
   customModel.value=custom?options.textModel||'':'';
   $('helperBaseRow').hidden=$('helperCustomModelRow').hidden=!custom;
   $('helperSpaceRow').hidden=vendor.value!=='bailian';
   $('helperModelRow').hidden=custom;
   $('helperKeyLink').hidden=!item.console;
   if(item.console)$('helperKeyLink').href=item.console;else $('helperKeyLink').removeAttribute('href');
   destination()
 }
 function reflect(){
   const t=state?.text,on=t?.online;
   $('helperProvider').textContent=on?t.provider+' · '+t.model+(t.verified==='ok'?' · 已连接':t.verified==='failed'?' · 上次失败':' · 未测试'):
     state?'本机指南 · 未连接助手 API':'正在读取助手设置';
   $('helperCost').textContent=on?'仅发送本次问题和勾选的状态。可能计费 · 本次已用 '+t.attempted+'/'+t.budget+' 次，已记录 '+t.tokens+' token。':
     '本机查询免费。使用独立 API 后可生成文案、理解更多问题。';
   $('helperTest').disabled=busy||!state||!dirty&&on&&!t.enabled;
   $('helperTest').textContent=on&&!dirty?'测试连接 · 1 次':'保存并测试 · 1 次';
   $('helperForget').hidden=!on&&!state?.error;
   $('helperForget').disabled=busy;
   $('helperSave').disabled=busy||!state;
   $('helperConfig').disabled=busy;
   $('helperSend').textContent=on?(t.enabled?'发送 · 1 次':'查看 API 设置'):'本机查询';
   $('helperSend').disabled=busy||!state;
   $('helperSend').hidden=!!request;
   $('helperCancel').hidden=!request;
   $('helperShare').disabled=!on||busy;
   for(const el of form.querySelectorAll('input,select'))el.disabled=busy;
   remember.disabled=busy||!state?.storage||!!state.error;
   $('helperRememberLabel').hidden=!state?.storage;
   $('helperBudget').min=String(Math.min(20,(t?.attempted||0)+1))
   $('helperRememberNote').hidden=remember.disabled||remember.checked;
   $('helperUsed').textContent=t?.attempted?'本次启动已用 '+t.attempted+' 次。':''
 }
 function edit(){
   const t=state?.text;
   vendor.value=t?.online?t.mode:'deepseek';
   budget.value=String(t?.budget||10);
   remember.checked=!!state?.storage&&!state.error&&(!t?.online||state.remembered);
   dirty=false;fields();reflect()
 }
 function changed(){
   dirty=true;destination();reflect()
 }
 form.oninput=changed;
 vendor.onchange=()=>{fields();changed()};
 form.addEventListener('invalid',e=>{if($('helperAdvanced').contains(e.target))$('helperAdvanced').open=true},true);
 form.onsubmit=async e=>{
   e.preventDefault();
   if(busy||!state)return;
   const test=e.submitter===$('helperTest');
   if(test&&state.text.online&&!dirty)return probe();
   const saved=await run(async()=>{
     const name=vendor.value,options={text:name,textModel:name==='custom'?customModel.value.trim():model.value,limitText:+budget.value,remember:remember.checked,reuse:!key.value.trim()&&canReuse()};
     if(name==='custom'){
       const info=baseInfo(base.value.trim());
       if(!info)throw Error('请输入公网 HTTPS 服务地址，例如 https://api.example.com/v1。');
       options.textBase=info.base;options.textAllowed=info.host
     }
     if(name==='bailian'){
       const id=beijingSpace(space.value);
       if(id===null)throw Error('请留空使用百炼北京公共地址，或填写北京业务空间。');
       if(id)options.textWorkspace=id
     }
     const error=issue('text',options);
     if(error)throw Error(error[1]);
     if(!options.reuse&&!validKey(key.value.trim()))throw Error('请填写服务商提供的完整助手 API Key。');
     state=await call('configure',options);
     dirty=false;
     if(test)edit();else showSettings(false);
     feedback(state.remembered?'助手已加密保存，尚未发起请求。':'助手设置仅本次有效，重新启动会沿用此前保存的设置。');
     return true
   });
   if(test&&saved)await probe()
 };
 $('helperForget').onclick=()=>{
   if(busy||!confirm('清除这台电脑保存的助手 API 设置和密钥？直播中控和配音保持不变。'))return;
   void run(async()=>{state=await call('forget',{confirmed:true});edit();feedback('已清除助手设置。直播中控和配音未改动。')})
 };
 function probe(){return ask('请只回答“连接正常”，action 使用 none。',undefined,true)}
 async function run(fn){
   if(busy)return;
   busy=true;reflect();feedback('');
   try{return await fn()}
   catch(e){feedback(e.name==='TimeoutError'?'助手请求超时，未自动重试。':e.name==='TypeError'?'主控连接中断，请检查启动器是否仍在运行。':e.message,true)}
   finally{busy=false;reflect()}
 }
 async function ask(message,context,probe=false){
   if(busy||!state?.text.online)return;
   if(!state.text.enabled){showSettings(true);feedback(state.text.reason,true);return}
   if(!available())return;
   const ctrl=request=new AbortController();
   return run(async()=>{
     feedback(probe?'正在测试助手连接…':'正在询问 '+state.text.provider+'…');
     try{
       const result=await call('ask',{id:crypto.randomUUID(),message,context},ctrl.signal);
       state=result.service;
       if(ctrl.signal.aborted)throw Error();
       if(probe)feedback('连接成功 · 已用 '+state.text.attempted+'/'+state.text.budget+' 次');
       else feedback('');
       return result
     }catch(e){
       try{state=await call('status')}
       catch{state=null;throw Error('无法核实助手用量，请重新打开助手。已发出的请求可能计费。')}
       if(ctrl.signal.aborted)throw Error('已停止等待，已发出的请求仍可能计费。');
       throw e
     }finally{request=null}
   })
 }
 const cancel=()=>request?.abort();
 $('helperCancel').onclick=cancel;
 return {ask,edit,cancel,get busy(){return busy},get online(){return !!state?.text.online},
   get blocked(){return state?.text.online&&!state.text.enabled?state.text.reason:''},
   refresh:()=>run(async()=>{state=await call('status');if(state.error)feedback(state.error,true)}),
   clear(){cancel();key.value=''}
 }
}
