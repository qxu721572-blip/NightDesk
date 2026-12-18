import {paintMovie,releaseMovie} from './movies.mjs';
import {isStill,paintStill,stillURL,paintMotion,scenery} from './stills.mjs';
import {videoId} from './rolepack.mjs';
import {showLips} from './mouth.mjs';
import {library} from './storage.mjs';
let localArtURL='';
export async function authorizeArt(file){
 if(!file||file.size!==1944253)throw Error('仅能使用已确认银月 III 原始 PNG');
 const bytes=await file.arrayBuffer();const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(digest!=='6b543bbe8207b135b525ef9b6d673e655f09de8a280fb7f048a1800883b927f9')throw Error('原画校验不符，未更换任何形象');
 if(localArtURL)URL.revokeObjectURL(localArtURL);
 localArtURL=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));return localArtURL
}
export async function preparePortrait(file){
 if(file)await authorizeArt(file);
 const image=new Image();
 image.src=localArtURL||'/portrait/lili.png';
 try{await image.decode()}catch{return false}
 return image.naturalWidth===1672&&image.naturalHeight===941
}
// All artwork is fixed local SVG. Imported packs provide checked palette values and text nodes only.
const template='<svg viewBox="0 0 360 640" role="img" aria-label="窗边读书的电台主人" xmlns="http://www.w3.org/2000/svg">'+
'<g class="skyLayer"><rect width="360" height="640" fill="var(--sky)"/><path d="M0 82 Q180 -40 360 82 V410 H0Z" fill="var(--sky2)"/>'+
'<circle cx="257" cy="173" r="75" fill="var(--glow)" opacity=".12"/><circle cx="257" cy="173" r="51" fill="var(--glow)" opacity=".15"/><circle cx="257" cy="173" r="39" fill="#fff1d1"/>'+
'<g fill="var(--sky)" opacity=".7"><path d="M0 263 44 210 70 234 127 190 188 242 222 206 340 278 360 248 V400 H0Z"/><path d="M0 304 88 256 124 274 213 225 286 278 360 225 V430 H0Z"/></g>'+
'<g fill="#132035" opacity=".7"><path d="M0 269h42v43h43v-16h25v36h148v-36h43v-26h39v28h20v120H0Z"/></g>'+
'<path d="M5 306h16m32 23h6m12 5h9m198-18h12m24-30h17m-16 17h6m16 42h12" stroke="#ffdc92" stroke-width="5"/>'+
'</g><g class="drops" stroke="#fff" stroke-width="1.3" opacity=".27">'+Array.from({length:38},(_,i)=>'<path d="M'+(i*109%400)+' '+(i*97%322)+' l-6 24"/>').join('')+'</g>'+
'<g class="windowLayer" fill="#101925" opacity=".75"><rect y="365" width="360" height="45"/><rect x="75" y="38" width="6" height="332"/><rect x="299" y="38" width="6" height="332"/><rect y="224" width="360" height="5"/></g>'+
'<g class="reader">'+
'<path class="long" fill="var(--hair)" d="M95 253q-14 115-36 144c28 29 67 20 121 18s104 16 129-28c-51-37-23-152-76-190Z"/>'+
'<path d="M78 468q-5-96 51-110l51-13 51 13q54 14 51 110" fill="var(--coat)"/>'+
'<path d="M153 326h54v34l-27 30-27-30" fill="#efb599"/><path d="M146 348l34 31 34-31 11 10-45 58-45-58" fill="#ffe5cb"/>'+
'<path d="M125 358l11 43 44 17-43-64m98 4-11 43-44 17 43-64" fill="#151b32" opacity=".38"/>'+
'<g class="face"><path d="M95 318C80 230 104 176 176 175s99 53 90 143l-30 32-51-28-53 30Z" fill="var(--hair)"/>'+
'<ellipse cx="180" cy="275" rx="68" ry="72" fill="#ffdbc6"/><ellipse cx="115" cy="295" rx="9" ry="13" fill="#fcc9ac"/><ellipse cx="245" cy="295" rx="9" ry="13" fill="#fcc9ac"/>'+
'<path fill="var(--hair)" d="M93 302q-17-128 84-132 104 2 86 140l-13-37-11 45-6-70-15-21 10 32-45-38q0 20-32 39l10-30q-36 43-44 52l5 44Z"/>'+
'<path d="M108 238q9-39 49-51m48 5q31 12 38 32" fill="none" stroke="#ffddb3" stroke-width="4" stroke-linecap="round" opacity=".32"/>'+
'<path fill="var(--accent)" d="M241 228l5 11 10 4-10 4-5 12-5-12-11-4 11-4Z"/>'+
'<path d="M133 267q10-6 24-3m46 0q14-3 24 3" fill="none" stroke="var(--hair)" stroke-width="3" stroke-linecap="round"/>'+
'<g class="blink">'+[0,1].map(i=>'<g transform="translate('+(i?360:0)+' 0) scale('+(i?-1:1)+' 1)"><path d="M131 280q15-10 29 0v9q-20 13-29-9" fill="#fff6f1"/><ellipse cx="148" cy="285" rx="8.5" ry="11" fill="var(--iris)"/><ellipse cx="148" cy="282" rx="6" ry="8.2" fill="#392d40"/><circle cx="145" cy="280" r="3.4" fill="white"/><path d="M127 274l8 3q15-9 27 3-23-5-29 6Z" fill="#443045"/></g>').join('')+'</g>'+
'<g fill="#ff9f9a" opacity=".42"><ellipse cx="138" cy="301" rx="13" ry="5"/><ellipse cx="222" cy="301" rx="13" ry="5"/></g>'+
'<path d="M178 299l3 2" stroke="#cd8a77" stroke-width="2"/><path class="smile" d="M172 314q8 4 16 0" stroke="#a55354" stroke-width="2" stroke-linecap="round" fill="none"/><ellipse class="jaw" cx="180" cy="315" rx="7" ry="6" fill="#8f434e"/>'+
'<path d="M108 305v13m144-13v13" stroke="#eac187" stroke-width="2"/><circle cx="108" cy="321" r="4" fill="#ffdb90"/><circle cx="252" cy="321" r="4" fill="#ffdb90"/></g></g>'+
'<g class="deskLayer"><path d="M0 451h360v190H0Z" fill="#151d29"/><path d="M0 451h360v20H0Z" fill="#895f51"/>'+
'</g><g class="book"><path d="M72 392q60-4 108 19 48-23 108-19l-9 70-99 14-99-14Z" fill="#ffefcf"/><path d="M67 394l113 22 113-22-9 72-104 14-104-14Z" fill="var(--accent)"/><path d="M72 401l108 22 108-22-8 60-100 14-100-14Z" fill="#6b4044"/><path d="M180 421v55" stroke="#411f31" stroke-width="8"/><path d="M231 424l6 11 10 3-10 4-5 10-5-10-10-4 10-3Z" fill="#efc180"/>'+ 
'<path fill="#ffdbc6" d="M70 433q-15-22 20-15l12 10-10 22H75m215-17q15-22-20-15l-12 10 10 22h17"/>'+
'</g><g class="lampLayer" fill="#ffc07b"><circle cx="24" cy="401" r="73" opacity=".07"/><circle cx="24" cy="401" r="60" opacity=".1"/><path d="M15 345h24l17 42H-2Z"/><rect x="24" y="385" width="6" height="65"/><rect y="447" x="5" width="44" height="5"/></g></svg>';
const fallback={hair:'#303550',iris:'#eab778',coat:'#315555',accent:'#efb071',sky:'#14223d',sky2:'#40687c',glow:'#fbbe81'};
export function spokenLine(v){
 const line=v?.phase==='story'||v?.phase==='reply'?v.caption?.trim():'';
 return line&&!/^第\s*\d+\s*段$/.test(line)?line:''
}
export function frameWords(v){
 const mode=v?.overlay;
 return {mark:mode==='mark'||mode==='both'?'AI 辅助':'',caption:mode==='caption'||mode==='both'?spokenLine(v):''}
}
function label(root,name,value){
 let node=root.querySelector('.'+name);
 if(!value){node?.remove();return}
 if(!node){node=document.createElement('div');node.className=name;root.append(node)}
 if(node.textContent!==value)node.textContent=value
}
function overlay(root,v){
 const words=frameWords(v);
 label(root,'flag',words.mark);label(root,'vcaption',words.caption)
}
export function paint(root,v){
 if(v?.film){
   paintMotion(root,v);
   if(v.film.parentNode!==root){
     delete root.dataset.scenery;root.style.removeProperty('background-image');
     releaseMovie(root);root.replaceChildren(v.film);
     root.dataset.movie=root.dataset.film='true';delete root.dataset.still;
   }
   root.dataset.wide=String(v.film.videoWidth>v.film.videoHeight);
   const problem=document.getElementById(root.id+'Problem');
   if(problem)problem.textContent=v.film.error?'故事视频无法加载，请检查原片。':'';
   return overlay(root,v)
 }
 if(root.dataset.film){
   delete root.dataset.film;delete root.dataset.movie;delete root.dataset.lili
 }
 const a=v?.actor||{},s=v?.scene||{},c={...a,...s};
 root.dataset.backdrop=String(a.id==='nd-backdrop');
 if(a.movie&&root.style.getPropertyValue('--actor-zoom')!==String(a.zoom||1))root.style.setProperty('--actor-zoom',a.zoom||1);
 const picture=scenery(s)?stillURL(s.id):null;
 if(picture||s.style==='none'){
   const background=picture?'url("'+picture+'")':'none';
   if(root.dataset.scenery!==s.id){root.dataset.scenery=s.id;root.style.backgroundImage=background}
 }else if(root.dataset.scenery){
   delete root.dataset.scenery;root.style.removeProperty('background-image')
 }
 const silver=a.id==='lili',movie=!!a.movie||videoId(a.id),still=isStill(a.id)?a.id:'';
 if(root.dataset.lili!==String(silver)||!!root.dataset.movie!==movie||(root.dataset.still||'')!==still){
  releaseMovie(root);
  const problem=document.getElementById(root.id+'Problem');
  if(problem)problem.textContent='';
  root.dataset.lili=String(silver);root.innerHTML=template;
  delete root.dataset.wide;root.dataset.still=still;
  if(movie||still)root.querySelector('svg').remove();
  if(still)paintStill(root,still);
  if(silver){
    root.querySelector('svg').remove();
    const pic=document.createElement('div');pic.className='liliPortrait';
    const img=new Image();img.alt='';img.decoding='async';pic.append(img);root.append(pic);
    const miss=()=>{
      if(!root.contains(pic))return;
      pic.classList.add('unavailable');img.remove();
      if(problem)problem.textContent='小璃璃原画未载入，请到角色页检查素材。'
    };
    img.onerror=async()=>{img.onerror=miss;try{const saved=await library('get','_lili-art');img.src=await authorizeArt(saved?.file)}catch{miss()}};img.onload=()=>{if(img.naturalWidth!==1672||img.naturalHeight!==941)miss()};
    img.src=localArtURL||'/portrait/lili.png'
  }
 }
 paintMotion(root,v);
 if(movie)paintMovie(root,v);
 if(silver)showLips(root,v?.mouth||0);
 for(const k of Object.keys(fallback)){const value=/^#[a-f0-9]{6}$/i.test(c[k])?c[k]:fallback[k];if(root.style.getPropertyValue('--'+k)!==value)root.style.setProperty('--'+k,value)}
 root.dataset.cut=a.cut==='bob'?'bob':'long';root.dataset.sky=s.style==='rain'?'rain':'moon';
 if(root.dataset.action!==v?.action)root.dataset.action=v?.action||'idle';
 root.style.setProperty('--jaw',Math.max(0,Math.min(1,Number(v?.mouth)||0)));
 overlay(root,v)
}
export function stamp(seconds){const t=Math.max(0,Math.floor(seconds||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
export async function call(path,data=null,key=''){
 const opt={signal:AbortSignal.timeout(1900),cache:'no-store'};
 if(data!==null){opt.method='POST';opt.headers={'Content-Type':'application/json','x-desk-token':key};opt.body=JSON.stringify(data)}
 let result;
 try{result=await fetch('/api/'+path,opt)}catch{throw Error('本机服务暂时断开')}
 const json=await result.json();
 if(!result.ok){const err=Error(json.error||'本地服务异常');err.code=result.status;throw err}
 return json
}
