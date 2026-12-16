// Safe, non-secret catalogue. The server independently validates all inputs.
export const TEXT={
  local:{name:'本机规则',short:'免费 · 不需要账号'},
  deepseek:{name:'DeepSeek',short:'用 DeepSeek 开放平台的密钥',models:['deepseek-flash','deepseek-v4-pro'],
    tip:'用 DeepSeek 开放平台的 API Key，不是聊天软件密码。先用 Flash 即可。',
    console:'https://platform.deepseek.com/api_keys',doc:'https://api-docs.deepseek.com/'},
  openai:{name:'OpenAI',short:'用开发者平台的 API 密钥',models:['gpt-5.4-mini','gpt-6-luna'],
    tip:'在 OpenAI 开发者平台的项目里找 API keys。ChatGPT 订阅不等于 API 余额。',
    console:'https://platform.openai.com/api-keys',doc:'https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/'},
  gemini:{name:'Google Gemini',short:'用 Google AI Studio 的密钥',models:['gemini-3.5-flash-lite','gemini-3.6-flash'],
    tip:'打开 Google AI Studio，选择项目，查看 API 密钥。这里不使用 Google 账号密码或 Vertex AI。',
    console:'https://aistudio.google.com/apikey',doc:'https://ai.google.dev/gemini-api/docs/openai'},
  bailian:{name:'阿里云百炼 · 北京',short:'北京区密钥即可',models:['qwen3.5-flash','qwen-plus'],
    tip:'用百炼北京区的 API Key。已有专属地址可在高级设置里粘贴。',
    console:'https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key',doc:'https://help.aliyun.com/zh/model-studio/get-api-key'},
  custom:{name:'其他兼容服务',short:'仅 OpenAI Chat Completions',
    tip:'向服务商确认支持 OpenAI Chat Completions、Bearer 密钥、JSON 对象和非流式回答。不是普通聊天链接，也不是 Responses、Claude Messages 或本机服务。'},
  off:{name:'不用中控',short:'只插入自己的预录短句'}
};
export const VOICE={
  windows:{name:'Windows 慧慧',short:'免费 · 使用本机中文音色'},
  local:{name:'已有试音',short:'免费 · 只读能匹配的录音'},
  breeze:{name:'Breeze',short:'用自己的音色读回复',models:['breeze-tts-2'],
    tip:'选择有权使用的声音。故事仍用你的原声。',console:'https://breezeblue.ai/app/developer/api-keys',doc:'https://docs.breezeblue.ai/api-reference/text-to-speech/convert-text-to-speech'},
  azure:{name:'微软 Azure 语音',short:'用语音资源所在区域和密钥',
    tip:'到 Azure 门户，打开“语音”资源 →「密钥和终结点」。选择它显示的区域，不是你住的地方。稍后输入该资源的密钥 1 或 2。这里只支持全球公有云的下列区域。',
    console:'https://portal.azure.com/',doc:'https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/rest-text-to-speech'},
  bailian:{...TEXT.bailian,models:['qwen3-tts-flash'],doc:'https://help.aliyun.com/zh/model-studio/qwen-tts-api'},
  eleven:{name:'ElevenLabs',short:'用自己有权使用的声音 ID 和密钥',models:['eleven_multilingual_v2','eleven_flash_v2_5'],
    tip:'在 Voices 中找到有使用权的声音，点更多选项复制 Voice ID。API Key 在 Developers → API Keys，须有文字转语音权限。不会上传录音、训练或克隆声音。',
    console:'https://elevenlabs.io/app/developers/api-keys',doc:'https://elevenlabs.io/docs/api-reference/text-to-speech/convert'},
  custom:{name:'其他兼容服务',short:'仅 OpenAI Audio Speech',
    tip:'先确认服务商支持 OpenAI Audio Speech、Bearer 密钥和 response_format=pcm（24 kHz、16 位小端、单声道）。不是 Realtime，不能只返回 MP3 或下载链接。这不是 OpenAI 官方语音预设。'},
  off:{name:'不读回复',short:'只看文字提词'}
};
export const AZURE_REGIONS={eastasia:'东亚',southeastasia:'东南亚',japaneast:'日本东部',koreacentral:'韩国中部',australiaeast:'澳大利亚东部',centralindia:'印度中部',eastus:'美国东部',eastus2:'美国东部 2',westus:'美国西部',westus2:'美国西部 2',westus3:'美国西部 3',southcentralus:'美国中南部',canadacentral:'加拿大中部',westeurope:'西欧',northeurope:'北欧',uksouth:'英国南部',francecentral:'法国中部',germanywestcentral:'德国中西部',swedencentral:'瑞典中部',brazilsouth:'巴西南部'};
export const AZURE_VOICES={'zh-CN-XiaoxiaoNeural':'晓晓 · 女声','zh-CN-YunxiNeural':'云希 · 男声','zh-CN-XiaoyiNeural':'晓伊 · 女声','zh-CN-YunjianNeural':'云健 · 男声'};
export const ALI_VOICES={Serena:'苏瑶 · 温柔女声',Seren:'小婉 · 舒缓女声',Cherry:'芊悦 · 明快女声',Andre:'安德雷 · 沉稳男声',Ethan:'晨煦 · 温暖男声',Neil:'阿闻 · 播音男声'};
export const BREEZE_HOST='api.breeze.blue';
export const breezeId=v=>typeof v==='string'&&/^voc_[A-Za-z0-9_-]{4,44}$/.test(v);
export const BEIJING_HOST='dashscope.aliyuncs.com';
export const beijingHost=space=>space?space+'.cn-beijing.maas.aliyuncs.com':BEIJING_HOST;
export const all={text:TEXT,voice:VOICE};
export const isOnline=m=>['deepseek','openai','gemini','bailian','azure','eleven','breeze','custom'].includes(m);
export const nameOf=(k,m)=>all[k]?.[m]?.name||'未选择';
export const titleOf=k=>k==='text'?'中控':'语音';
export const spendLimit=k=>k==='text'?'limitText':'limitVoice';
export const keyLike=v=>/^(?:sk[-_]|brz_|bearer|AIza|AKIA|gsk_|rk[-_]|ghp_|eyJ|xox[baprs]-|https?:)|[a-zA-Z0-9_-]{36,}/i.test(v);
const modelId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,58}(?:\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,58})?$/.test(v)&&!v.includes('..')&&!keyLike(v);
const voiceId=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!keyLike(v);
const workspace=v=>typeof v==='string'&&/^[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?$/.test(v)&&!/^(?:sk-|bearer|https?[-:])/i.test(v);
// An empty field selects the shared Beijing service. Never forward pasted URLs.
export function beijingSpace(value){
 const s=value.trim();
 if(!s)return '';
 if(workspace(s)&&!keyLike(s))return s;
 const match=/^(?:https:\/\/)?(?:(?:([a-z0-9-]{1,62})\.cn-beijing\.maas)|dashscope)\.aliyuncs\.com(?::443)?(?:\/(?:compatible-mode\/v1(?:\/chat\/completions)?|api\/v1(?:\/services\/aigc\/multimodal-generation\/generation)?)?)?\/?$/i.exec(s);
 if(!match)return null;
 if(!match[1])return '';
 const id=match[1].toLowerCase();
 return workspace(id)&&!keyLike(id)&&id!=='trial'?id:null
}
export function baseInfo(v){
 // Accept only the documented literal forms, not normalization tricks, user info, keys, IPs or private suffixes.
 if(typeof v!=='string'||v.length>210)return null;
 const m=/^https:\/\/([a-z0-9.-]+)(?::443)?(\/(?:api\/|openai\/)?v1)?\/?$/i.exec(v);
 if(!m||v!==v.trim())return null;
 const host=m[1].toLowerCase(),parts=host.split('.');
 if(host.length>144||parts.length<2||!(/^[a-z]{2,24}$/).test(parts.at(-1)))return null;
 if(parts.some(x=>!(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/).test(x)||x.startsWith('xn--')||keyLike(x)))return null;
 if(/(?:^|\.)(?:localhost|local|lan|internal|intranet|corp|home|localdomain|invalid|onion|arpa|svc|cluster|alt|localhost\.direct|nip\.io|sslip\.io|localtest\.me)$/i.test(host))return null;
 if(!['/v1','/api/v1','/openai/v1'].includes(m[2]||'/v1'))return null;
 try{if(new URL(v).hostname!==host)return null}catch{return null}
 return {host,base:'https://'+host+(m[2]||'/v1')}
}
export const routeKeys=k=>[k+'Workspace',k+'Model',k+'Base',k+'Allowed',spendLimit(k),...(k==='voice'?['voiceName','voiceRegion']:[])];
export function issue(k,cfg,{preview=false}={}){
 const mode=cfg[k],provider=all[k][mode],voice=k==='voice',field=k+'Model';
 if(!Object.hasOwn(all[k],mode))return [k,'请选择一个服务商。'];
 const allowed=new Set(isOnline(mode)?[spendLimit(k)]:[]);
 if(mode==='bailian')allowed.add(k+'Workspace');
 if(isOnline(mode)&&mode!=='azure')allowed.add(field);
 if(mode==='custom'){allowed.add(k+'Base');allowed.add(k+'Allowed')}
 if(mode==='azure')allowed.add('voiceRegion');
 if(voice&&['azure','eleven','breeze','custom'].includes(mode))allowed.add('voiceName');
 if(routeKeys(k).some(key=>Object.hasOwn(cfg,key)&&!allowed.has(key)))return [k,'包含不属于当前服务商的字段，请重选。'];
 if(!isOnline(mode))return;
 if(mode==='bailian'&&Object.hasOwn(cfg,k+'Workspace')&&(!workspace(cfg[k+'Workspace'])||cfg[k+'Workspace']==='trial'||keyLike(cfg[k+'Workspace'])))return [k+'Workspace','请粘贴北京专属地址或空间 ID。用默认北京地址请留空。'];
 if(mode==='breeze'&&!breezeId(cfg.voiceName))return ['breezeVoice','请从列表选择声音，或粘贴以 voc_ 开头的音色编号。'];
 if(mode==='azure'){
  if(typeof cfg.voiceRegion!=='string'||!Object.hasOwn(AZURE_REGIONS,cfg.voiceRegion))return ['voiceRegion','请按微软「密钥和终结点」页选区域。'];
  if(typeof cfg.voiceName!=='string'||!Object.hasOwn(AZURE_VOICES,cfg.voiceName))return ['azureVoice','请选择一个可用的普通话声音。']
 }
 if(mode==='eleven'&&(typeof cfg.voiceName!=='string'||!/^[A-Za-z0-9]{20}$/.test(cfg.voiceName)||keyLike(cfg.voiceName)))return ['elevenVoice','请在 Voices 复制获授权的 20 位 Voice ID，不是音色名字或密钥。'];
 if(mode==='custom'){
  const info=baseInfo(cfg[k+'Base']);
  if(!info)return [k+'Base','只填服务商的公网 HTTPS 基址，例如 https://api.example.com/v1。不要附密钥、端口、参数或接口名。'];
  if(voice&&info.host===BREEZE_HOST)return [k+'Base','请直接选 Breeze，已经为你配好模型和语音地址。'];
  if(voice&&info.host==='api.openai.com')return [k+'Base','OpenAI 旧版语音接口将于 2027 年 1 月 6 日停用。这里仅接第三方兼容协议，不支持 Realtime。'];
  if(!preview&&cfg[k+'Allowed']!==info.host)return [k+'Allowed','请核对并授权该服务商的准确域名。'];
  if(voice&&!voiceId(cfg.voiceName))return ['voiceName','请填服务商给你的音色标识，只用英文、数字、短横线或下划线。']
 }
 if(mode!=='azure'){
  const value=cfg[field]===undefined&&['bailian','breeze'].includes(mode)?provider.models[0]:cfg[field];
  if(!modelId(value))return [field,'请从服务商的模型列表复制模型 ID，不是密码、密钥或网址。'];
  if(voice&&mode!=='custom'&&!provider.models.includes(value))return [field,'请选择该语音服务商支持的模型。'];
 }
}
export const PROBE_LINE='你好，这是一条语音测试。';
export const PROBE_TOPIC='听众向主持人道晚安。';
