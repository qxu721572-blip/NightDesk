// Loopback-only desk. Optional server-side providers are isolated in assist.mjs. No shell commands from requests.
import http from 'node:http';
import {createDesktop} from './desktop.mjs';
import {loadVoiceBank} from './voice-bank.mjs';
import {formatFor} from './public/skill-plan.mjs';
import {createListener} from './listener.mjs';
import {createBridge} from './bridge.mjs';
import {createAssist,PublicError} from './assist.mjs';
import {roleLibrary} from './roles.mjs';
import {CHUNK} from './public/rolepack.mjs';
import {TEXT,isOnline,routeKeys} from './public/routes.mjs';
import {sessionChannel,installedVault,dataFolder,windowsVault} from './session.mjs';
import {readFileSync,statSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {randomBytes,randomInt,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';

const HERE=dirname(fileURLToPath(import.meta.url));
// Machine-local setup is deliberately omitted from the portable source archive.
let original='';
try{original=readFileSync(join(HERE,'sample-folder.local.txt'),'utf8').trim()}catch{}
if(!/^[a-z]:[\\/]/i.test(original))original='';
function silvermoon(){
 try{
  const p=readFileSync(join(HERE,'lili-image.local.txt'),'utf8').trim();
  if(!/^[a-z]:[\\/]/i.test(p)||statSync(p).size!==1944253)return null;
  const data=readFileSync(p);
  return createHash('sha256').update(data).digest('hex')==='6b543bbe8207b135b525ef9b6d673e655f09de8a280fb7f048a1800883b927f9'?data:null
 }catch{return null}
}
const known=[
 '7BD7D6EF2E8D58C45D9F3F8C81E6F4C7BB93C92F05B27D891BBA8B61197BBE48',
 '1E883071E27849EF188DD1DBD565E9126EBC898138A1C5492C3CF05E58B34EA0',
 '8D0CDDEBA9FC7B2DC1E72EE0DF5BBD7CFA020CC4D065F06BC92E8455340F26EA',
 '799169A8474ED0AF296EE3D6A6C19BE1E384AAADB61280EB2062F1A1BF33FA7F',
 '7736B8A59AAFFFC956C65BA130921E989AD9036262717C9492BBA9AA0168EDE5',
 '931BB3D01670FC6F5E874B2D309EE8D264F31E8265F0227C97237E7016F684A0',
 '166355D6FB2EC4366E3796BF74A356C5D73612ADE8BD82BC09AC3094AF9D76E3',
 '81A53F45A5462109632EE822A335D8F1FAA7F10EAB366D4BAB6ADEA604B1F2A5',
 'DEA8FAA1ABA1A187DF3CCDAE0B172CF9C0B34D9274F65D41895973674C0EB90A'
];
// Only the nine already synthesized local fixtures. Never serve a path supplied by the caller.
function localClip(i){
  if(!original)return null;
  try {
    const file=join(original,'line'+i+'.wav');
    if(statSync(file).size>400000) return null;
    const b=readFileSync(file);
    return createHash('sha256').update(b).digest('hex').toUpperCase()===known[i]?b:null;
  }catch{return null}
}
const pages=new Map([['/','index.html'],['/stage','stage.html'],['/remote','remote.html'],['/output','out.html']]);
for(const file of ['framing.mjs','lights.mjs','frame-pack.mjs','frame-editor.mjs','frame-editor.css','fact-book.mjs','broadcast-log.mjs','insights.mjs','insights.css','knowledge.mjs','cue-desk.mjs','music.mjs','music/waterlight.mp3','music/lantern.mp3','music/sundown.mp3','skills.mjs','skill-plan.mjs','desk-tools.css','sound-desk.mjs','livemode.mjs','livemode.css','audition.mjs','air-panel.mjs','liveguide.mjs','vendor/driver.js.mjs','vendor/driver.css','assistant-actions.mjs','assistant-panel.mjs','assistant-commands.mjs','assistant-settings.mjs','assistant.css','workbench.css','workbench.mjs','shelf.mjs','scene-groups.mjs','scenes.mjs','scripts.mjs','stills.mjs','radio.css','stage.css','app.mjs','core.mjs','sound.mjs','film.mjs','packs.mjs','portrait.mjs','companion.mjs','storage.mjs','providers.mjs','director.mjs','studio.mjs','archive.mjs','stagefeed.mjs','mix.mjs','out.mjs','trial.mjs','operator.mjs','mouth.mjs','onboard.mjs','onboard.css','channels.mjs','rooms.mjs','routes.mjs','wizard.mjs','keys.mjs','alerts.mjs','interaction.mjs','crop.mjs','live.mjs','welcome.mjs','rolepack.mjs','movies.mjs']) pages.set('/'+file,file);
const type={'mp3':'audio/mpeg','html':'text/html; charset=utf-8','css':'text/css; charset=utf-8','mjs':'text/javascript; charset=utf-8'};
const secret=()=>randomBytes(24).toString('base64url');
const clean=(v,n=80)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,'').slice(0,n):'';
const num=(v,m=1)=>Number.isFinite(v)?Math.min(m,Math.max(0,v)):0;
function card(x,keys) {
  const result={}; for(const key of keys)result[key]=clean(x?.[key],52); return result;
}
// Only staged text, visual parameters, and transport facts. No incoming comment or device/account data.
export function staged(s){
  return {
    actor:card(s?.actor,['id','name','hair','iris','coat','accent','cut']),
    scene:card(s?.scene,['id','name','sky','sky2','glow','style']),
    phase:clean(s?.phase,16),action:clean(s?.action,18),status:clean(s?.status,24),
    title:clean(s?.title,60),caption:clean(s?.caption,140),source:clean(s?.source,40),
    mode:clean(s?.mode,20),part:num(s?.part,9999),count:num(s?.count,9999),
    progress:num(s?.progress),next:num(s?.next,36000),elapsed:num(s?.elapsed,36000),duration:num(s?.duration,36000),
    mouth:num(s?.mouth),muted:!!s?.muted,canSkip:!!s?.canSkip
  }
}
// Companion actions are a short allow-list computed by the active desk. Never forward raw comments.
function choices(src){
 const out={};
 for(const kind of ['cast','scene','select']){
  const rows=Array.isArray(src?.[kind])?src[kind]:[];
  const valid=kind==='select'?/^c[1-9]\d{0,9}$/:/^[a-z][a-z0-9-]{1,30}$/;
  out[kind]=rows.filter(x=>typeof x?.id==='string'&&valid.test(x.id)).slice(0,16)
    .map(x=>({id:x.id,name:kind==='select'?(['小满','小猫','雨声','晚安','陪伴'].includes(x.name)?x.name:'陪伴'):clean(x.name,28)}))
 }
 return out
}
export function makeServer({clock=Date.now,clips=localClip,ai=createAssist({clock}),assistant=createAssist({clock,timeoutMs:45000}),art=silvermoon,promptKeys,desktop:device=createDesktop(),voiceBank,roleFolder,roleSample,attention=()=>{}}={}){
  const movies=roleFolder?roleLibrary(roleFolder,roleSample):null;
  const bridge=createBridge();
  let channel,format='story',program='';
  let owner='', operator='', last=0, frame=null, remote='', pin='', expires=0, tries=0, commands=[], serial=0, remoteLast=0, pending=null, menu=choices();
  const bank=voiceBank?.error?null:voiceBank;
  const desktop=createListener({device,ai,clock,bank,frame:()=>fresh()?{...frame,format,program}:null});
  function clearRemote(){remote='';pin='';expires=0;tries=0;commands=[];remoteLast=0}
  function unclaim(){movies?.clear();desktop.dispose();bridge.interrupt('主控已离开');ai.reset();assistant.reset();menu=choices();owner='';operator='';frame=null;pending=null;last=0;clearRemote()}
  function fresh(){return !!owner && !!frame && clock()-last<=3500}
  const srv=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy',req.url==='/'?'same-origin':'no-referrer');
    res.setHeader('X-DNS-Prefetch-Control','off');
    res.setHeader('Permissions-Policy',req.url==='/'?'camera=(), microphone=(self), geolocation=()':'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'");
    const send=(code,data,mime='application/json; charset=utf-8')=>{
      res.writeHead(code,{'Content-Type':mime});res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    };
    const fail=(code,msg)=>send(code,{error:msg});
    try{
      const host='127.0.0.1:'+srv.address().port, origin='http://'+host;
      if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!==host || (req.headers.origin && req.headers.origin!==origin) ||
         ['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return fail(403,'仅限本机同源访问');
      const path=req.url;
      if(owner && clock()-last>12500)unclaim();
      if(remote && clock()-remoteLast>30*60*1000)clearRemote();
      if(req.method==='GET'){
        if(path.startsWith('/program/')){
          if(fresh()&&!['stopped','manual','ended','error'].includes(frame.phase)&&bridge.connect(req,res,origin))return;
          return fail(404,'没有可供此窗口读取的媒体。')
        }
        if(path.startsWith('/video/')){
          if(owner&&movies?.video(path,req,res))return;
          return fail(404,'没有可供此窗口读取的角色文件。')
        }
        const file=pages.get(path);
        if(file) return send(200,readFileSync(join(HERE,'public',file)),type[file.split('.').pop()]);
        if(path==='/favicon.ico'){res.writeHead(204);return res.end()}
        if(path==='/api/health')return send(200,{app:'night-desk-radio',local:true,version:2,build:'0.5.3'});
        if(path==='/portrait/lili.png'){const b=art?.();return b?send(200,b,'image/png'):fail(404,'未载入已确认的主持原画')}
        if(path==='/api/view')return send(200,{live:fresh(),frame:fresh()?frame:null});
        const match=/^\/sample\/([0-8])\.wav$/.exec(path);
        if(match){const b=clips(+match[1]);return b?send(200,b,'audio/wav'):fail(404,'本机试音不可用')}
        return fail(404,'没有该资源');
      }
      const native=path.startsWith('/api/desktop/'),operation=native?path.slice('/api/desktop/'.length):'';
      const role=path.startsWith('/api/roles/'),roleOp=role?path.slice('/api/roles/'.length):'',roleChunk=roleOp==='chunk';
      const controller=()=>owner&&req.headers['x-desk-token']===owner&&req.headers['x-operator-proof']===operator;
      const media=path==='/api/bridge/chunk'||operation==='frame'||operation==='read';
      if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!==((media||roleChunk)?'application/octet-stream':'application/json'))return fail(403,'仅接受同源 JSON 指令');
      // Same-origin companion windows do not receive a main-document Referer or operator capability.
      if((native||role||path==='/api/claim'||path.startsWith('/api/assistant/')||path.startsWith('/api/assist/')||path.startsWith('/api/bridge/'))&&
         (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'||
          (native||role||req.headers['sec-fetch-site'])&&req.headers.referer!==origin+'/'))return fail(403,'请使用电脑端主控页');
      if(role&&(!movies||!controller()))return fail(403,'本机视频库仅供原主控操作。');
      const mediaOK=()=>controller()&&fresh()&&
        !['stopped','manual','ended','error'].includes(frame.phase)&&!commands.some(c=>['stop','take','pause'].includes(c.action));
      if(media&&!mediaOK())return fail(403,'仅限主控本机节目内容');
      let chunks=[],size=0;
      for await(const buf of req){if((size+=buf.length)>(roleChunk?CHUNK:native&&media?3200000:media?1600000:['startReader','facts'].includes(operation)?131072:12000))return fail(413,'指令过大');chunks.push(buf)}
      if(role){
        if(!controller())return fail(403,'请回到原主控。');
        const body=Buffer.concat(chunks);
        const payload=roleChunk?body:JSON.parse(body.toString('utf8'));
        if(!payload||typeof payload!=='object'||Array.isArray(payload))return fail(400,'角色指令格式错误。');
        if(roleOp==='remove'&&(!fresh()||frame.actor.id===payload.id))return fail(409,'请先换出正在使用的角色，稍后再移除。');
        try{return send(200,movies.handle(roleOp,payload,req))}
        catch(e){
          if(e instanceof PublicError)return fail(e.status,e.message);
          if(e.code==='ENOSPC')return fail(507,'本机素材盘空间不足。');
          return fail(503,'本机角色库读写失败，请检查文件占用和目录权限。')
        }
      }
      if(native){
        if(!controller())return fail(403,'请在原主控窗口操作。');
        if(operation==='bankWelcome')return bank?send(200,bank.welcomes):fail(404,'未安装本机语音包。');
        if(operation==='attention'){
          attention();
          return send(200,{ok:true})
        }
        // Pausing or acknowledging a host-only alert uses no media and cannot start playback.
        if(!['close','stopReader','pauseReplies','resumeReplies','windows','modelStatus','modelCheck','facts'].includes(operation)&&!mediaOK())return fail(409,'主控未就绪。请解除急停、恢复节目或重新连接。');
        const raw=Buffer.concat(chunks);
        const payload=media?raw:JSON.parse(raw.toString('utf8'));
        if(!payload||typeof payload!=='object'||Array.isArray(payload))return fail(400,'桌面指令格式错误。');
        if(operation==='answer'){
          const session=owner;
          res.on('close',()=>{if(!res.writableEnded&&session===owner&&typeof payload.id==='string')desktop.cancel(payload.id)})
        }
        try{return send(200,await desktop.handle(operation,payload))}
        catch(err){return fail(err instanceof PublicError?err.status:503,err instanceof PublicError?err.message:'本机组件不可用，请检查软件包。')}
      }
      if(media){
        try{return send(200,await bridge.chunk(req.headers['x-program-id'],req.headers['x-program-seq'],Buffer.concat(chunks),mediaOK))}
        catch(e){return fail(e instanceof PublicError?e.status:409,'节目源已断开，请检查状态。')}
      }
      const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!data||typeof data!=='object'||Array.isArray(data))return fail(400,'指令格式错误');
      const key=req.headers['x-desk-token'];
      const authorized=owner && key===owner;
      if(path==='/api/claim'){
        if(owner && !authorized)return fail(409,'已有主控，请返回原窗口');
        if(!owner||data.fresh){
          if(owner){movies?.clear();desktop.dispose();bridge.interrupt('主控已切换');ai.reset();assistant.reset();clearRemote();frame=null;pending=null}
          channel??=sessionChannel();ai.restore();assistant.restore();
          owner=secret();operator=secret()
        }
        last=clock();return send(200,{key:owner,operator,spki:channel.publicSpki,layoutPreview:process.argv.includes('--layout-preview'),videos:!!movies,portrait:!!art?.(),samples:known.map((_,i)=>i).filter(i=>!!clips(i)),voiceBank:bank?.info,voiceError:voiceBank?.error});
      }
      if(path==='/api/pair'){
        if(!fresh() || !pin || clock()>=expires || tries>=5)return fail(403,'配对码已失效，请从电脑重新生成');
        tries++;
        if(data.code!==pin)return fail(403,'配对码不正确');
        pin='';remote=secret();remoteLast=clock();return send(200,{key:remote});
      }
      if(path==='/api/control'||path==='/api/monitor'){
        if(!remote||remote!==key)return fail(403,'未配对或授权已撤销');
        remoteLast=clock();
        if(path==='/api/monitor')return send(200,{live:fresh(),frame:fresh()?frame:null,pending:fresh()?pending:null,menu:fresh()?menu:null});
        if(!fresh())return fail(409,'主控不在线');
        if(!['pause','resume','skip','take','stop','mute','approve','cast','scene','select'].includes(data.action))return fail(403,'此操作只能在主控完成');
        if(Object.hasOwn(menu,data.action)&&(!menu[data.action].some(x=>x.id===data.id)||['stopped','manual'].includes(frame.phase)))return fail(409,'当前选项失效，请刷新状态');
        if(data.action==='approve' && (!pending||!pending.ready||pending.id!==data.id))return fail(409,'这条回复已过期');
        if(commands.some(x=>x.action==='stop')&&data.action!=='stop')return fail(409,'急停正在执行');
        const duplicate=commands.find(x=>x.action===data.action&&x.id===clean(data.id,52)&&clock()-x.at<2200);
        if(duplicate)return send(202,{ticket:duplicate.ticket});
        if(['stop','take'].includes(data.action))desktop.stopMedia();
        if(['pause','mute','skip'].includes(data.action))desktop.interrupt();
        if(['stop','take','pause'].includes(data.action))bridge.interrupt('已暂停或接管，本机节目源已断开。');
        if(['stop','take'].includes(data.action)){commands=[];ai.abortSetup();ai.cancel();assistant.cancel()}
        else if(commands.length>=6||commands.some(x=>x.action==='stop'||x.action==='take'))return fail(429,'上一条控制指令仍在处理');
        commands.push({action:data.action,id:clean(data.id,52),ticket:++serial,at:clock()});
        return send(202,{ticket:serial});
      }
      if(!authorized)return fail(403,'仅限主控');
      if(path.startsWith('/api/bridge/')){
        if(!operator||req.headers['x-operator-proof']!==operator)return fail(403,'仅限主控');
        const op=path.slice('/api/bridge/'.length);
        if(!['status','start','stop','probe'].includes(op))return fail(404,'没有此操作');
        const cancel=()=>{if(!res.writableEnded&&owner===key&&['start','probe'].includes(op))bridge.interrupt('准备中断')};res.once('close',cancel);
        try{
          const result=await bridge.handle(op,data,{origin,valid:()=>!res.destroyed&&mediaOK()});
          if(!owner||key!==owner)return fail(403,'主控会话已更换');
          return send(200,result)
        }catch(e){return fail(e instanceof PublicError?e.status:503,e instanceof PublicError?e.message:'编码器不可用，请选择独立节目窗。')}
      }
      if(path.startsWith('/api/assistant/')){
        if(!controller())return fail(403,'助手仅供当前电脑主控使用。');
        const op=path.slice('/api/assistant/'.length),status=assistant.status(),rev=status.revision;
        const valid=()=>controller()&&assistant.status().revision===rev;
        const info=async()=>{
          const {text,revision,memory}=assistant.status();
          const options=(await assistant.handle('options',{revision})).text[text.mode]||{};
          return {text,revision,options,remembered:!!memory.active.text,storage:memory.enabled,error:memory.error}
        };
        try{
          if(op==='status')return send(200,await info());
          if(req.headers['x-radio-revision']!==String(rev))return fail(409,'助手设置已更改，请重新打开面板。');
          if(op==='configure'){
            const {sealed,...settings}=data;
            const {remember,reuse,...route}=settings;
            if(!Object.hasOwn(TEXT,route.text)||!isOnline(route.text)||typeof remember!=='boolean'||typeof reuse!=='boolean'||
              Object.keys(route).some(k=>k!=='text'&&!routeKeys('text').includes(k)))return fail(422,'请选择助手专用的文字服务。');
            if(reuse&&(sealed||!status.memory.active.text||route.text!==status.text.mode))return fail(409,'请重新填写此服务的助手密钥。');
            let key;
            if(!reuse){
              if(!sealed||Object.keys(sealed).length!==1||!sealed.text)return fail(422,'请在助手设置里填写独立的 API 密钥。');
              try{key=channel.unlock(sealed,operator,rev,'assistant-config',settings)}
              catch{return fail(422,'助手密钥未通过本机解密，请重新填写。')}
            }
            await assistant.configure({...route,voice:'off',systemVoice:'Serena',remember,allowPaid:true,reuse:reuse?{text:'saved'}:{}},
              {valid,promptKeys:async()=>key});
            if(!controller())return fail(403,'主控已切换。');
            return send(200,await info())
          }
          if(op==='forget'){
            if(data.confirmed!==true)return fail(403,'请确认清除助手配置。');
            assistant.forget();return send(200,await info())
          }
          if(op!=='ask')return fail(404,'未知助手操作。');
          if(!fresh()||['manual','stopped','error'].includes(frame.phase)||commands.some(c=>['stop','take'].includes(c.action)))
            return fail(409,'主控未就绪、接管或急停中，请先处理现场。');
          if(req.headers['x-cost-confirmed']!=='assistant'||req.headers['x-radio-mode']!==status.text.mode)
            return fail(403,'请确认本次助手 API 请求，可能计费。');
          res.once('close',()=>{if(!res.writableEnded&&valid()&&typeof data.id==='string')assistant.cancel(data.id)});
          const plan=await assistant.askAssistant(data);
          if(!valid())return fail(409,'本次助手会话已结束。');
          return send(200,{...plan,service:await info()})
        }catch(e){return fail(e instanceof PublicError?e.status:502,e instanceof PublicError?e.message:'助手请求未完成，未自动重试。')}
      }
      if(path.startsWith('/api/assist/')){
       const op=path.slice('/api/assist/'.length);
       if(!['status','draft','voice','cancel','mode','trial','revise','configure','forget','abandon','test','voices','options'].includes(op))return fail(404,'未知接口');
       if(['draft','voice'].includes(op)&&req.headers['x-radio-mode']&&req.headers['x-radio-mode']!==ai.status()[op==='draft'?'text':'voice'].mode)return fail(409,'模型设置已变化，请重新检查后再试');
       if(['draft','voice','trial','revise','test'].includes(op)){
         if(op==='test'&&(frame?.canSkip||!['text','voice'].includes(data.kind)))return fail(409,'请先完成正在准备的回复并选择要测试的接口。');
         if(!fresh()||['manual','stopped','ended','error'].includes(frame.phase)||commands.some(x=>x.action==='stop'||x.action==='take'))return fail(409,'主控状态不允许准备新语音');
         res.on('close',()=>{if(!res.writableEnded&&key===owner){if(op==='trial')ai.cancel();else if(typeof data.id==='string')ai.cancel(data.id)}})
       }
       try{
         const proof=req.headers['x-operator-proof'];
         if(op!=='status'&&(!operator||proof!==operator))return fail(403,'此操作只允许当前主控窗口');
         if(['draft','voice','test'].includes(op)){
            const k=op==='test'?data.kind:op==='draft'?'text':'voice',s=ai.status();
            if(s[k].online&&(req.headers['x-radio-mode']!==s[k].mode||req.headers['x-cost-confirmed']!==k||
              req.headers['x-radio-revision']!==String(s.revision)))return fail(403,'尚未确认本次可能计费的调用。')
         }
          if(op==='forget'||op==='abandon'){
           if(Object.keys(data).length)return fail(422,'操作不应包含设置');
           if(op==='abandon'){ai.abortSetup();return send(200,ai.status())}
           return send(200,ai.forget())
         }
         if(op==='configure'||op==='voices'){
           if(op==='voices'&&req.headers['x-cost-confirmed']!=='voices')return fail(403,'请先确认读取 Breeze 音色。');
           const rev=ai.status().revision;
           const valid=()=>owner===key&&operator===proof&&fresh()&&
              !['stopped','manual','reply'].includes(frame.phase)&&!frame.canSkip&&
              !commands.some(c=>c.action==='take'||c.action==='stop')&&ai.status().revision===rev;
           if(!valid()||req.headers['x-radio-revision']!==String(rev))return fail(409,'主控状态或设置已改变，请结束待播回复并重新检查。');
           const check=new AbortController();res.on('close',()=>{if(!res.writableEnded)check.abort()});
           const {sealed,...settings}=data;
           let supply=promptKeys;
           if(sealed!==undefined){
             let values;
             try{values=channel.unlock(sealed,proof,rev,op,settings)}
             catch{return fail(422,'密钥无法解密，可能已切换主控。请重新粘贴。')}
             supply=async()=>values
           }
           const result=await ai[op](settings,{promptKeys:supply,signal:check.signal,valid});
           if(!owner||key!==owner)return fail(403,'主控会话已更换');
           return send(200,result)
         }
         const result=await ai.handle(op,data,format);
         if(!owner||key!==owner)return fail(403,'主控会话已更换');
         return send(200,result)
       }catch(e){if(e instanceof PublicError)return fail(e.status,e.message);return fail(502,'本条互动已取消，不自动重试')}
      }
      switch(path){
        case '/api/unclaim':unclaim();return send(200,{ok:true});
        case '/api/pin':
          clearRemote(); pin=String(randomInt(100000,1000000));expires=clock()+120000;
          return send(200,{code:pin,seconds:120});
        case '/api/revoke':clearRemote();return send(200,{ok:true});
        case '/api/frame':
          if(['stopped','manual','error','ended'].includes(data.frame?.phase)||data.frame?.phase==='paused'&&['story','reply'].includes(frame?.phase))bridge.interrupt('暂停、接管或节目结束，编码已断开。');
          format=formatFor(data.format).id;program=clean(data.program,40);
          frame=staged(data.frame);menu=choices(data.menu); last=clock();if(['manual','stopped','error'].includes(frame.phase)){ai.abortSetup();assistant.cancel()}if(['manual','ended','stopped','error'].includes(frame.phase)){ai.cancel();desktop.stopMedia()}
          if(frame.phase==='paused'||frame.muted)desktop.interrupt();
          pending=data.pending?{id:clean(data.pending.id,52),text:clean(data.pending.text,105),ready:!!data.pending.ready}:null;
          commands=commands.filter(x=>x.ticket>num(data.ack,Number.MAX_SAFE_INTEGER)&&clock()-x.at<2200);
          const wake=device.awake?.(data.keepAwake===true&&['story','reply'].includes(frame.phase));
          return send(200,{commands,paired:!!remote,wake});
        default:return fail(404,'没有该操作')
      }
    }catch{if(!res.headersSent)fail(400,'本机数据不可用')}
  });
  srv.requestTimeout=5000;srv.headersTimeout=5000;srv.keepAliveTimeout=2500;
  const expiry=setInterval(()=>{if(owner&&clock()-last>12500)unclaim()},1000);expiry.unref();
  srv.once('close',()=>{clearInterval(expiry);unclaim()});
  return srv
}

export function launch({ai}={}){
  const requested=Number(process.env.STORY_RADIO_PORT||(process.argv.includes('--layout-preview')?27635:27634));
  if(!Number.isInteger(requested)||requested<1024||requested>65535)throw Error('本机端口参数不合法');
  const port=requested,url='http://127.0.0.1:'+port+'/';
  const server=makeServer({ai:ai??createAssist({vault:installedVault()}),
    voiceBank:loadVoiceBank(join(HERE,'..','本机语音','voice.ndvoice')),
    assistant:createAssist({vault:windowsVault(join(dataFolder(),'主控助手')),timeoutMs:45000}),roleFolder:join(dataFolder(),'角色视频'),
    attention:()=>{if(process.argv.includes('--managed'))console.log('NIGHTDESK_ATTENTION')},
    roleSample:join(HERE,'..','角色包示例','栖月·窗边夜读.ndrole')});
  server.on('error',err=>{if(err.code==='EADDRINUSE')console.log('NIGHTDESK_BUSY');console.error(err.code==='EADDRINUSE'?'端口已在使用。若已经启动，请返回原窗口；不要重复打开。':'启动失败：'+err.message);process.exitCode=1});
  server.listen(port,'127.0.0.1',()=>{
    console.log('\n  NightDesk · 夜读电台 · 本机排练 0.5.3   '+url+'\n  未连接视频号，不会推流。关闭此窗口可停止本地服务。\n  同一账户请只开一个主控浏览器。\n');
    if(process.argv.includes('--managed')){
      // Closing the launcher's private pipe ends the loopback service and releases the session.
      const stop=()=>{if(server.listening){server.close();server.closeAllConnections()}};
      process.stdin.once('end',stop);process.stdin.once('error',stop);process.stdin.resume();
      console.log('NIGHTDESK_READY')
    }
    if(process.argv.includes('--open') && process.platform==='win32' && !process.env.STORY_TEST_NO_OPEN){
      const child=spawn(join(process.env.SystemRoot||'C:/Windows','System32','rundll32.exe'),['url.dll,FileProtocolHandler',url],{detached:true,stdio:'ignore',windowsHide:true,env:{SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,WINDIR:process.env.WINDIR,USERPROFILE:process.env.USERPROFILE}});
      child.on('error',()=>console.log('请手动打开 '+url));child.unref()
    }
  })
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)launch();
