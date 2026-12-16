import {actions} from './public/assistant-actions.mjs';
import {baseInfo,isOnline,all,beijingHost,BREEZE_HOST} from './public/routes.mjs';

export function modelOf(c,k){
 if(c[k]==='azure')return 'Azure Speech · '+c.voiceRegion;
 return c[k+'Model']??all[k][c[k]]?.models?.[0]
}
export function target(c,k){
 const m=c[k];
 if(!isOnline(m))throw new Error('not online');
 const text=k==='text',op=text?'/chat/completions':'/audio/speech';
 if(m==='bailian')return 'https://'+beijingHost(c[k+'Workspace']??c.workspace)+
  (text?'/compatible-mode/v1/chat/completions':'/api/v1/services/aigc/multimodal-generation/generation');
 if(m==='custom'){
  const safe=baseInfo(c[k+'Base']);if(!safe||safe.host!==c[k+'Allowed'])throw new Error('not authorized');
  return safe.base+op
 }
 if(text){
  if(m==='openai')return 'https://api.openai.com/v1'+op;
  if(m==='deepseek')return 'https://api.deepseek.com'+op;
  if(m==='gemini')return 'https://generativelanguage.googleapis.com/v1beta/openai'+op
 }else{
  if(m==='breeze')return 'https://'+BREEZE_HOST+'/v1/text-to-speech/'+c.voiceName+'?output_format=pcm_24000';
  if(m==='azure')return 'https://'+c.voiceRegion+'.tts.speech.microsoft.com/cognitiveservices/v1';
  if(m==='eleven')return 'https://api.elevenlabs.io/v1/text-to-speech/'+c.voiceName+'?output_format=pcm_24000'
 }
 throw new Error('invalid pairing')
}
const schema={type:'json_schema',json_schema:{name:'radio_reply',strict:true,
 schema:{type:'object',properties:{line:{type:'string'},action:{type:'string',enum:['smile','nod']}},
 required:['line','action'],additionalProperties:false}}};
const assistantSchema={type:'json_schema',json_schema:{name:'nightdesk_suggestion',strict:true,
 schema:{type:'object',properties:{answer:{type:'string'},action:{type:'string',enum:Object.keys(actions)}},
 required:['answer','action'],additionalProperties:false}}};
function chat(c,messages,assistant){
 const model=modelOf(c,'text');
 const format=['gemini','openai'].includes(c.text)?(assistant?assistantSchema:schema):{type:'json_object'};
 const p={model,messages,stream:false,response_format:format};
 switch(c.text){
  case 'deepseek':return {...p,thinking:{type:'disabled'},max_tokens:assistant?1600:168};
  case 'openai':return {...p,max_completion_tokens:assistant?2000:192,...(/^gpt-(?:5\.4-mini|6-luna)(?:-|$)/.test(model)?{reasoning_effort:'none'}:{})};
  case 'gemini':return {...p,max_tokens:assistant?2048:512,reasoning_effort:'low'};
  case 'bailian':return {...p,max_tokens:assistant?1600:144,temperature:0.55,enable_thinking:false};
  case 'custom':return {...p,max_tokens:assistant?1600:192};
  default:throw new Error('wrong chat')
 }
}
const escapeXML=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 .replaceAll('"','&quot;').replaceAll("'","&apos;");
export function encode(c,k,value,key,assistant=false){
 const m=c[k],url=target(c,k),text=k==='text',aliyun=m==='bailian';
 const headers={'Content-Type':'application/json','Accept':text?'application/json':aliyun?'text/event-stream':'application/octet-stream, audio/pcm, audio/raw'};
 if(m==='azure')headers['Ocp-Apim-Subscription-Key']=key;
 else if(m==='eleven'||m==='breeze')headers['xi-api-key']=key;
 else headers.Authorization='Bearer '+key;
 let body;
 if(text)body=JSON.stringify(chat(c,value,assistant));
 else if(m==='azure'){
   headers['Content-Type']='application/ssml+xml';headers['User-Agent']='NightDeskRadio';
   headers['X-Microsoft-OutputFormat']='raw-24khz-16bit-mono-pcm';
   body='<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-CN"><voice name="'+escapeXML(c.voiceName)+'">'+escapeXML(value)+'</voice></speak>'
 }else if(m==='eleven'||m==='breeze'){
   body=JSON.stringify({text:value,model_id:modelOf(c,k)})
 }else if(aliyun){
   headers['X-DashScope-SSE']='enable';
   body=JSON.stringify({model:modelOf(c,k),input:{text:value,voice:c.systemVoice,language_type:'Chinese'}})
 }else if(m==='custom'){
   body=JSON.stringify({model:modelOf(c,k),input:value,voice:c.voiceName,response_format:'pcm'})
 }else throw new Error('wrong speech');
 return {url,headers,body,cap:text?30000:aliyun?960000:480000}
}
