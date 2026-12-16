// Optional, temporary mouth layers. No face editing, persistence, external calls or motion capture.
// Coordinates are in the approved 1672×941 sheet; the output window crops its front to (0,5,388,491).
const frame=Object.freeze({x:184,y:148,w:24,h:16}), bus='radio-local-mouth-v2';
let pair=null,version=0,route=null;
const degree=v=>v>.48?2:v>.1?1:0;
const mark=(element,v)=>{const level=degree(v);element.dataset.mouth=String(level);return level};
function release(){if(pair)for(const p of pair)p.bitmap.close();pair=null}
async function decode(blob){
 if(!(blob instanceof Blob)||blob.size<48||blob.size>98240)throw Error('请选择两张 96 KB 内的透明静态 PNG');
 const a=new Uint8Array(await blob.arrayBuffer()),v=new DataView(a.buffer);
 if([137,80,78,71,13,10,26,10].some((n,i)=>a[i]!==n)||String.fromCharCode(...a.slice(12,16))!=='IHDR')throw Error('口型图必须是静态 PNG');
 const w=v.getUint32(16),h=v.getUint32(20);
 if(![24,48,96].includes(w)||h*3!==w*2)throw Error('透明层尺寸应为 24×16、48×32 或 96×64');
 let ended=false;
 for(let i=8;i+12<=a.length;){
  const t=String.fromCharCode(...a.slice(i+4,i+8)),len=v.getUint32(i);i+=len+12;
  if(i>a.length||['acTL','fcTL','fdAT','eXIf'].includes(t))throw Error('请使用未旋转的静态 PNG');
  if(t==='IEND'){ended=i===a.length;break}
 }
 if(!ended)throw Error('PNG 文件不完整');
 const bitmap=await createImageBitmap(blob),c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);
 const bytes=ctx.getImageData(0,0,w,h).data;let pixels=0,edge=false;
 for(let i=0;i<w*h;i++)if(bytes[4*i+3]>0){
   pixels++;if(i<w||i>=w*(h-1)||i%w===0||i%w===w-1)edge=true
 }
 if(!pixels||edge||pixels>w*h*.72||w!==bitmap.width||h!==bitmap.height){bitmap.close();throw Error('请保留透明背景和一圈透明边，不能遮挡整块脸部')}
 return {bitmap,blob,w,bytes}
}
async function setPair(files){
 const rev=++version;
 if(!files?.length){release();return}
 if(files.length!==2)throw Error('须各选择一张半开、张口透明图');
 let left,right;
 try{
  left=await decode(files[0]);right=await decode(files[1]);
  if(left.w!==right.w||!left.bytes.some((v,i)=>v!==right.bytes[i]))throw Error('半开与张口须为同尺寸且内容不同的透明图');
  if(version!==rev)throw Error('素材已变更');
  release();pair=[left,right]
 }catch(e){left?.bitmap.close();right?.bitmap.close();throw e}
}
function connect(){
 if(!route&&typeof BroadcastChannel!=='undefined')route=new BroadcastChannel(bus);
 return route
}
export function receiveLayers(){
 const channel=connect();if(!channel)return;
 channel.onmessage=e=>{if(e.data?.op==='state')setPair(e.data.files).catch(()=>release())};
 channel.postMessage({op:'listen'});
 addEventListener('pagehide',()=>{release();route?.close();route=null},{once:true})
}
export function drawLips(ctx,value){
 const n=degree(value);if(!pair||!n)return;
 ctx.drawImage(pair[n-1].bitmap,92+frame.x/388*536,280+(frame.y-5)/491*678,frame.w/388*536,frame.h/491*678)
}
export function showLips(root,value){
 const holder=root.querySelector('.liliPortrait');if(!holder)return;
 const base=holder.querySelector('img');
 let c=holder.querySelector('.liliMouth');
 if(!pair||base?.naturalWidth!==1672||base.naturalHeight!==941){c?.parentElement?.remove();return}
 if(!c){
   const group=document.createElement('span');group.className='lipBounds';
   holder.querySelector('.lipBounds')?.remove();
   c=document.createElement('canvas');c.className='liliMouth';c.width=96;c.height=64;
   group.append(c);holder.append(group)
 }
 const n=mark(c,value);c.hidden=!n;
 if(n){const ctx=c.getContext('2d');ctx.clearRect(0,0,96,64);ctx.drawImage(pair[n-1].bitmap,0,0,96,64)}
}
export function mouthControls({bind,notify,radio}){
 const $=id=>document.getElementById(id);
 let files=[],serial=0;
 const channel=connect();
 const send=()=>channel?.postMessage({op:'state',files:pair?files:[]});
 if(channel)channel.onmessage=e=>{if(e.data?.op==='listen')send()};
 function reset(){
  serial++;files=[];setPair(null);send();$('lipHalf').value=$('lipOpen').value='';$('lipRights').checked=false;
  $('lipPreview').getContext('2d').clearRect(0,0,192,64);$('lipStatus').textContent='未启用 · 原画保持静态';$('unloadLips').disabled=true;
  document.querySelectorAll('.liliMouth').forEach(c=>c.remove())
 }
 bind('loadLips',async()=>{
  if(radio.busy||['stopped','manual'].includes(radio.phase))throw Error('请先暂停节目并退出接管');
  if(!$('lipRights').checked)throw Error('请先确认这两层图的使用权，并同意仅在本次演练中叠加');
  const rev=++serial,next=[$('lipHalf').files[0],$('lipOpen').files[0]];
  await setPair(next);
  if(rev!==serial||!pair)return;
  if(!next.every((f,i)=>f===$(['lipHalf','lipOpen'][i]).files[0])||!$('lipRights').checked||radio.busy||['stopped','manual'].includes(radio.phase)){reset();throw Error('状态已改变，请重新确认')}
  files=next;send();
  const c=$('lipPreview').getContext('2d');c.clearRect(0,0,192,64);
  for(const [i,p] of pair.entries())c.drawImage(p.bitmap,96*i,0,96,64);
  $('lipStatus').textContent='半开 / 张口两层已临时载入。只对有已确认底图的小璃璃生效。'+(channel?'':'此浏览器不支持同步到另开的静音页。');
  $('unloadLips').disabled=false;notify('已载入本机口型层，未修改原画')
 });
 for(const id of ['lipHalf','lipOpen'])$(id).onchange=()=>{$('lipRights').checked=false};
 bind('unloadLips',()=>{reset();notify('已撤下口型层')});
 addEventListener('pagehide',()=>{files=[];release();send();route?.close();route=null},{once:true})
}