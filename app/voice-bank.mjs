import {readFileSync,statSync} from 'node:fs';
import {welcomeLine} from './public/providers.mjs';

// Optional private sidecar outside the web root. No paths from the manifest
// are opened. Only the six standard PCM header fields used by the player are accepted.
function duration(audio){
 if(typeof audio!=='string'||audio.length>650000)throw Error();
 const b=Buffer.from(audio,'base64'),size=b.length-44;
 if(size<5760||size>480000||size%2||b.toString('base64')!==audio||
    b.toString('ascii',0,4)!=='RIFF'||b.readUInt32LE(4)!==b.length-8||
    b.toString('ascii',8,16)!=='WAVEfmt '||b.readUInt32LE(16)!==16||
    b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==24000||
    b.readUInt32LE(28)!==48000||b.readUInt16LE(32)!==2||b.readUInt16LE(34)!==16||
    b.toString('ascii',36,40)!=='data'||b.readUInt32LE(40)!==size)throw Error();
 return size/48000
}
export function loadVoiceBank(file){
 try{
   const stat=statSync(file,{throwIfNoEntry:false});
   if(!stat)return null;
   if(!stat.isFile()||stat.size>64*1024*1024)throw Error();
   const {type,version,name,actors,clips}=JSON.parse(readFileSync(file,'utf8'));
   if(type!=='nightdesk-voice'||version!==1||typeof name!=='string'||!/^[\p{Script=Han}]{1,8}$/u.test(name)||
      !Array.isArray(actors)||!actors.length||actors.length>16||!actors.every(a=>typeof a==='string'&&/^[a-z][a-z0-9-]{1,30}$/.test(a))||
      !Array.isArray(clips)||!clips.length||clips.length>240)throw Error();
   const bank=new Map(),names=new Map(),cues={},welcomes=[],previous=[];
   for(const {line,audio,welcome,oldId,nickname,cueFor} of clips){
     if(!welcomeLine(line)||bank.has(line)||names.has(line))throw Error();
     const clip={kind:'recording',audio,seconds:duration(audio)};
     if(nickname){
       if(!/^欢迎[\p{Script=Han}]{2}$/u.test(line)||welcome)throw Error();
       names.set(line,clip);
       continue
     }
     bank.set(line,clip);
      if(cueFor!==undefined){
        if(!welcomeLine(cueFor)||Object.hasOwn(cues,cueFor))throw Error();
        cues[cueFor]=line
      }
     if(welcome){
       if(welcomes.length>=10||!actors.includes('nd-backdrop')||oldId&&!/^r-[0-9a-f]{20}$/.test(oldId))throw Error();
       welcomes.push({line,file:{name:'voice-'+(welcomes.length+1)+'.wav',bytes:audio}});
       previous.push(oldId||'')
     }
   }
   const applies=id=>actors.includes(id);
   return {
     info:{name,actors,lines:[...bank.keys()],greetings:welcomes.map(x=>x.line),names:names.size,previous,cues},
     welcomes:{type:'nightdesk-welcome',version:1,lines:welcomes},
     host:id=>applies(id)?name:'',
     get:(id,line)=>applies(id)?bank.get(line):undefined,
     greet:(id,alias)=>applies(id)?names.get('欢迎'+alias):undefined
   }
 }catch{
   return {error:'本机语音包格式或录音不正确，未启用。请重新放入完整的 voice.ndvoice 后重启。'}
 }
}
