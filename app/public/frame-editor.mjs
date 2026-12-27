import {basicLayers,bounds,clamp,compose,frameData,imageArt,layer,matchMode,wordsMode} from './framing.mjs';
import {effectTabs,effectPanel,effectTools,matteWarning} from './editor-effects.mjs';
import {packFrame,unpackFrame,localLayout} from './frame-pack.mjs';

// Keep the inactive slots as packed files. Decoding all six sets of stickers on startup
// would reserve image memory for scenes that might never go on air.
const presets=['开场','主讲','互动'];
export async function frameShortcuts({prefix='',current,marked,apply,notify}){
 const buttons=Array.from(document.querySelectorAll('[data-frame-shortcuts]'));
 const key=(shape,i)=>prefix+'shortcut/'+shape+'/'+i;
 const slots={};
 for(const shape of ['landscape','portrait']){
   slots[shape]=await Promise.all(presets.map((_,i)=>frameData(key(shape,i))))
 }
 let active,busy=false;
 function show(shape){
   if(!shape||active===shape)return;
   active=shape;
   for(const wrap of buttons){
     wrap.hidden=!slots[shape].some(Boolean);
     wrap.replaceChildren();
     slots[shape].forEach((file,i)=>{
       if(!file)return;
       const b=document.createElement('button');
       b.type='button';b.textContent=presets[i];b.title='切换为'+presets[i]+'布局';
       b.onclick=async()=>{
         if(busy)return;
         busy=true;
         try{
           const items=await unpackFrame(file,shape);
           if(current()!==shape)throw Error('画幅已切换，请重新选择。');
           if(marked())items.find(l=>l.kind==='tag').hidden=false;
           await apply(shape,items,wordsMode(items));
           notify('已切换到'+presets[i]+'布局。')
         }catch(e){notify('切换失败。'+e.message)}
         finally{busy=false}
       };
       wrap.append(b)
     })
   }
 }
 return {
   show,
   read:(shape,i)=>slots[shape][i],
   async set(shape,i,file){
     await frameData(key(shape,i),file);
     slots[shape][i]=file;
     active=null;show(current())
   }
 }
}

const template=`<form class="fe-shell" method="dialog">
 <header class="fe-head"><div><strong>画面编辑</strong><small data-ui="aspect"></small></div><span class="fe-info">仅在预览中调整</span><button data-ui="compareFrame" type="button" aria-haspopup="dialog">同帧对比</button><button data-ui="cancel" type="button">取消</button><button data-ui="apply" class="fe-ok" type="button">应用并保存</button></header>
 <div class="fe-grid">
  <section class="fe-stage">
   <div class="fe-tools"><button type="button" data-ui="undo">撤销</button><button type="button" data-ui="guides" aria-pressed="true">参考线</button><button type="button" data-ui="resetAll">复原全部</button><button type="button" data-ui="fileMenu" aria-expanded="false" title="保存快切、导入或导出布局包">布局包</button>
    <div class="fe-transfer" data-ui="transfer" hidden>
     <div>保存快切后可在主控直接切换，保留已开启的 AI 标识。保存当前画幅的摆位、调色、抠像、贴图和文字。</div>
     <div data-ui="slots" class="fe-slots"></div>
     <button type="button" data-ui="pack">导出布局</button><button type="button" data-ui="load">载入布局</button>
     <input hidden type="file" data-ui="layoutFile">
    </div>
   </div>
   <div class="fe-bay"><div class="fe-screen"><canvas tabindex="0" data-ui="frame" aria-label="拖动所选图层，方向键微调，按住 Shift 加速"></canvas><div data-ui="cross"></div><div data-ui="box"><i></i></div></div></div>
   <div data-ui="status" class="fe-note" role="status"></div>
  </section>
  <section class="fe-control">
   <div class="fe-add"><button type="button" data-ui="photo">＋ 贴图</button><button type="button" data-ui="newText">＋ 文字</button><input hidden type="file" data-ui="file" accept="image/png,image/jpeg,image/webp"></div>
   <div data-ui="list" class="fe-list" aria-label="图层，从前到后"></div>
   <div class="fe-detail">
    <div class="fe-row"><strong data-ui="title"></strong><button type="button" data-ui="visible"></button><button type="button" data-ui="lock"></button><button type="button" data-ui="remove">移除</button></div>
    ${effectTabs}
    <div data-ui="position">
    <div data-ui="copy"><input data-ui="text" maxlength="60" type="text" aria-label="显示文字" placeholder="输入要显示的文字"></div>
    <div data-ui="shade"><label>文字颜色 <input type="color" data-ui="color" aria-label="文字颜色"></label></div>
    <label>大小<input data-ui="zoom" type="range" min="15" max="300"><output data-ui="scale"></output></label>
    <label>左右<input data-ui="left" type="range" min="0" max="1000"><output data-ui="posX"></output></label>
    <label>上下<input data-ui="top" type="range" min="0" max="1000"><output data-ui="posY"></output></label>
    <label data-ui="turn">旋转<input data-ui="angle" type="range" min="-180" max="180" value="0"><output data-ui="degrees"></output></label>
    <label>不透明<input data-ui="alpha" type="range" min="5" max="100"><output data-ui="opacity"></output></label>
    <div class="fe-stack"><button type="button" data-ui="mirror" aria-pressed="false">镜像</button><button type="button" data-ui="up">上一层</button><button type="button" data-ui="down">下一层</button><button type="button" data-ui="center">居中</button><button type="button" data-ui="reset">复位</button></div>
    </div>
    ${effectPanel}
   </div>
  </section>
 </div>
</form>`;
const cloneFrame=items=>items.map(l=>({...l}));
const pct=n=>Math.round(n*100)+'%';
export function editFrame({layout,items,source,mode,apply,compare,shortcuts,defaults,exportFile=localLayout}){
 const modal=document.createElement('dialog');
 modal.className='frameEdit';modal.setAttribute('aria-label','画面布局');modal.innerHTML=template;
 document.body.append(modal);
 const ui=Object.fromEntries(Array.from(modal.querySelectorAll('[data-ui]'),n=>[n.dataset.ui,n]));
 const form=modal.querySelector('form'),screen=modal.querySelector('.fe-screen'),canvas=ui.frame;
 const wide=layout==='landscape',w=canvas.width=wide?1280:720,h=canvas.height=wide?720:1280;
 screen.classList.add(wide?'is-wide':'is-tall');
 ui.aspect.textContent=wide?'横屏 16∶9':'竖屏 9∶16';
 const c=canvas.getContext('2d',{alpha:false}),history=[];
 let layers=matchMode(cloneFrame(items||basicLayers()),mode),index=1,drag,timer,pending=false,error='',fresh=false;
 const selected=()=>layers[index],geometry=l=>bounds(l,source(),w,h);
 const saveStep=()=>{history.push({layers:cloneFrame(layers),index,fresh});if(history.length>24)history.shift();ui.undo.disabled=false;fresh=false};
 const message=t=>{if(ui.status.textContent!==t)ui.status.textContent=t};
 const effects=effectTools({ui,selected,source,saveStep,change,draw});
 function finish(){
   clearInterval(timer);modal.remove()
 }
 modal.addEventListener('close',finish,{once:true});
 modal.oncancel=e=>{if(pending)e.preventDefault()};
 ui.cancel.onclick=()=>{if(!pending)modal.close()};
 ui.compareFrame.onclick=()=>{
   const pair=document.createElement('dialog');
   pair.className='fe-pair';pair.setAttribute('aria-label','同帧构图对比');
   pair.innerHTML=`<header><strong>同帧对比</strong><span>仅主控定格 · 节目继续</span><button type="button">返回编辑</button></header>
    <div><figure><figcaption>当前节目</figcaption><canvas></canvas></figure>
    <figure><figcaption>待应用</figcaption><canvas></canvas></figure></div>`;
   const pens=Array.from(pair.querySelectorAll('canvas'),n=>{n.width=w;n.height=h;return n.getContext('2d',{alpha:false})});
   try{compare(...pens,layers)}catch(e){message(error=e.message);return}
   pair.querySelector('button').onclick=()=>pair.close();
   pair.onclose=()=>pair.remove();
   modal.append(pair);pair.showModal()
 };
 form.onsubmit=e=>e.preventDefault();
 function draw(){
   const sources=source(),l=selected(),r=bounds(l,sources,w,h);
   compose(c,effects.preview(layers,sources),sources,true);
   const warning=matteWarning(layers,sources);
   ui.apply.disabled=!!warning||effects.picking;
   ui.box.hidden=l.hidden;
   ui.box.style.transform='rotate('+(l.angle||0)+'deg)';
   if(!l.hidden)Object.assign(ui.box.style,{left:pctPrecise((r.cx-r.w/2)/w),top:pctPrecise((r.cy-r.h/2)/h),width:pctPrecise(r.w/w),height:pctPrecise(r.h/h)});
   canvas.style.cursor=effects.picking?'crosshair':l.locked?'not-allowed':drag?'grabbing':'grab';
   if(effects.picking){message('在预览里点一下要移除的底色。');return}
   if(warning){message(warning);return}
   const absent=l.kind==='host'&&!sources.host?'当前为纯景，出镜后沿用此位置。':
    l.kind==='glow'&&!sources.glow?'有礼物特效时在此区域播放。':
    l.kind==='sub'&&!sources.sub?'仅预览字幕位置。有真实字幕时才会上屏。':'';
   const tip=l.kind==='back'?'背景始终铺满画面。放大后可拖动取景。':'拖动图层移动，右下角缩放。方向键可微调。';
   message(error||(l.hidden?'此层已隐藏。':l.locked?'已锁定，解锁后可移动。':absent||tip))
 }
 function pctPrecise(n){return n*100+'%'}
 function numbers(){
   const l=selected(),r=geometry(l);
   ui.zoom.min=l.kind==='back'?100:15;ui.zoom.value=l.scale*100;ui.scale.value=pct(l.scale);
   ui.left.value=1000*r.cx/w;ui.top.value=1000*r.cy/h;ui.posX.value=pct(r.cx/w);ui.posY.value=pct(r.cy/h);
   ui.angle.value=l.angle||0;ui.degrees.value=(l.angle||0)+'°';
   ui.alpha.value=l.alpha*100;ui.opacity.value=pct(l.alpha)
 }
 function choose(n){
   index=n;error='';
   const l=selected();
   ui.list.replaceChildren(...layers.map((item,i)=>{
     const option=document.createElement('button');option.type='button';
     option.textContent=(item.kind==='text'?item.text||'文字':item.name)+(item.locked?' · 锁定':item.hidden?' · 隐藏':'');
     option.className=item.hidden?'is-hidden':'';option.setAttribute('aria-pressed',String(i===index));
     option.onclick=()=>choose(i);return option
   }).reverse());
   ui.title.textContent=l.kind==='image'?'贴图':l.name;
   ui.visible.textContent=l.hidden?'显示':'隐藏';ui.visible.disabled=l.locked;
   ui.lock.textContent=l.locked?'解锁':'锁定';ui.remove.hidden=!['text','image'].includes(l.kind);
   ui.turn.hidden=l.kind==='back';
   ui.mirror.hidden=!['image','host','back'].includes(l.kind);ui.mirror.setAttribute('aria-pressed',String(!!l.flip));
   ui.copy.hidden=l.kind!=='text';ui.text.value=l.text||'';
   ui.shade.hidden=!['text','tag','sub'].includes(l.kind);ui.color.value=l.color||(l.kind==='tag'?'#fff0c7':'#fffaf1');
   for(const k of ['left','top','zoom','alpha','center','reset','remove','color','text','angle','mirror'])ui[k].disabled=l.locked;
   ui.undo.disabled=!history.length;
   ui.up.disabled=l.locked||!index||index===layers.length-1;
   ui.down.disabled=l.locked||index<2;
   effects.sync();numbers();draw()
 }
 function change(f){saveStep();f(selected());choose(index)}
 ui.lock.onclick=()=>change(l=>l.locked=!l.locked);
 ui.visible.onclick=()=>change(l=>l.hidden=!l.hidden);
 ui.mirror.onclick=()=>change(l=>l.flip=!l.flip);
 ui.center.onclick=()=>change(l=>{l.x=l.y=.5});
 ui.remove.onclick=()=>change(()=>{layers.splice(index,1);index=Math.min(index,layers.length-1)});
 function reorder(delta){change(()=>{const [l]=layers.splice(index,1);index+=delta;layers.splice(index,0,l)})}
 ui.up.onclick=()=>reorder(1);ui.down.onclick=()=>reorder(-1);
 ui.undo.onclick=()=>{const entry=history.pop();layers=entry.layers;fresh=entry.fresh;choose(entry.index)};
 ui.reset.onclick=()=>change(l=>{
   const base=(defaults?defaults():basicLayers()).find(t=>t.kind===l.kind)||layer(l.kind,l.name);
   Object.assign(l,{x:base.x,y:base.y,scale:base.scale,alpha:1});delete l.color;delete l.angle;delete l.flip
 });
 ui.resetAll.onclick=()=>{saveStep();layers=matchMode(defaults?defaults():basicLayers(),mode);fresh=!defaults;choose(1)};
 ui.guides.onclick=()=>{ui.cross.hidden=!ui.cross.hidden;ui.guides.setAttribute('aria-pressed',String(!ui.cross.hidden))};
 ui.newText.onclick=()=>{saveStep();layers.push({...layer('text','文字',.5,.23),text:'节目标题'});choose(layers.length-1);ui.text.select()};
 const showTransfer=on=>{
   ui.transfer.hidden=!on;ui.fileMenu.setAttribute('aria-expanded',String(on));
   if(on)for(const card of ui.slots.querySelectorAll('canvas'))card.preview()
 };
 ui.fileMenu.onclick=()=>showTransfer(ui.transfer.hidden);
 form.addEventListener('pointerdown',e=>{if(e.target!==ui.fileMenu&&!ui.transfer.contains(e.target))showTransfer(false)});
 function setSlots(){
   if(!shortcuts)return;
   ui.slots.replaceChildren(...presets.map((name,i)=>{
     const file=shortcuts.read(layout,i);
     const line=document.createElement('div');
     if(file){
       const card=document.createElement('canvas');
       card.width=wide?112:63;card.height=wide?63:112;line.append(card);
       card.preview=async()=>{
         try{
           const items=await unpackFrame(file,layout);
           if(!card.isConnected||ui.transfer.hidden)return;
           const sources=source();
           compose(card.getContext('2d'),items,sources);
           card.title=name+' · '+ui.aspect.textContent+(!sources.host?' · 当前无人物':'')
         }catch(e){card.replaceWith(document.createTextNode('不可用'));message(error=e.message)}
       }
     }
     const label=document.createElement('strong');label.textContent=name;line.append(label);
     function option(text,fn){
       const button=document.createElement('button');button.type='button';button.textContent=text;
       button.setAttribute('aria-label',(file?text:'存为')+name+'布局');
       button.onclick=async()=>{
         if(pending)return;
         try{await fn()}
         catch(e){showTransfer(false);message(error='操作未完成。'+e.message)}
       };
       line.append(button)
     }
     const save=async packed=>{
       pending=true;form.inert=true;
       try{
         await shortcuts.set(layout,i,packed);setSlots();showTransfer(false);
         message(error=packed?'已存为“'+name+'”。主控现在可以一键切换。':'已移除“'+name+'”快切。当前节目未改变。')
       }finally{pending=false;form.inert=false}
     };
     if(file)option('预览',async()=>{showTransfer(false);await previewPack(file)});
     option(file?'覆盖':'存入当前布局',()=>{
       if(layers.some(l=>l.kind==='text'&&!l.text.trim()))throw Error('请先填写或移除空白文字。');
       if(!file||confirm('用当前预览替换“'+name+'”布局？'))return save(packFrame(layout,layers))
     });
     if(file)option('移除',()=>{if(confirm('移除“'+name+'”快切？当前节目和原素材保留。'))return save(null)});
     return line
   }))
 }
 ui.slots.hidden=!shortcuts;setSlots();
 async function previewPack(f){
   const restored=await unpackFrame(f,layout);
   if(!modal.open||pending)return;
   saveStep();layers=restored;choose(layers.length-1);
   message(error='已载入预览，应用后才会替换当前布局。')
 }
 ui.load.onclick=()=>ui.layoutFile.click();
 ui.layoutFile.onchange=async()=>{
   const f=ui.layoutFile.files[0];ui.layoutFile.value='';if(!f)return;
   showTransfer(false);
   try{await previewPack(f)}catch(e){message(error=e.message)}
 };
 ui.pack.onclick=async()=>{
   showTransfer(false);
   if(layers.some(l=>l.kind==='text'&&!l.text.trim())){message(error='导出前请填写文字或移除空白文字层。');return}
   try{await exportFile(packFrame(layout,layers));message(error='已发起导出。请在设备上确认文件是否保存。')}
   catch(e){message(error=e.name==='AbortError'?'已取消导出。':e.message)}
 };
 ui.photo.onclick=()=>ui.file.click();
 ui.file.onchange=async()=>{
   const file=ui.file.files[0];ui.file.value='';if(!file)return;
   try{
     const art=await imageArt(file);
     if(!modal.open||pending)return;
     saveStep();layers.push({...layer('image',file.name,.74,.26),art,file});choose(layers.length-1)
   }catch(e){message(error=e.message)}
 };
 for(const [k,edit] of Object.entries({
   left:(l,v)=>l.x=v/1000,top:(l,v)=>l.y=v/1000,alpha:(l,v)=>l.alpha=v/100,zoom:(l,v)=>l.scale=v/100,
   angle:(l,v)=>l.angle=Number(v),text:(l,v)=>l.text=v,color:(l,v)=>l.color=v
 })){
   const field=ui[k];let started=false;
   field.oninput=()=>{
     if(!started)saveStep();started=true;
     edit(selected(),field.value);
     if(k==='text')ui.list.querySelector('[aria-pressed=true]').textContent=field.value||'文字';
     numbers();draw()
   };
   field.onchange=()=>{started=false}
 }
 function point(e){
   const r=canvas.getBoundingClientRect();
   return {x:(e.clientX-r.left)*w/r.width,y:(e.clientY-r.top)*h/r.height,unit:w/r.width}
 }
 function move(l,x,y){
   l.x=clamp(x/w,0,1);l.y=clamp(y/h,0,1);
   const r=geometry(l);l.x=r.cx/w;l.y=r.cy/h
 }
 function insideBox(p,r,l,corner=false){
   const angle=(l.angle||0)*Math.PI/180,dx=p.x-r.cx,dy=p.y-r.cy;
   const x=dx*Math.cos(angle)+dy*Math.sin(angle),y=dy*Math.cos(angle)-dx*Math.sin(angle);
   return corner?Math.hypot(x-r.w/2,y-r.h/2)<18*p.unit:Math.abs(x)<r.w/2&&Math.abs(y)<r.h/2
 }
 canvas.onpointerdown=e=>{
   if(!e.isPrimary||pending)return;
   const p=point(e),corner=geometry(selected());
   if(effects.picking){
     if(insideBox(p,corner,selected()))effects.take(c.getImageData(Math.floor(p.x),Math.floor(p.y),1,1).data);
     return
   }
   const edge=!selected().hidden&&!selected().locked&&insideBox(p,corner,selected(),true);
   if(!edge){
     const s=source();
     const hit=layers.findLastIndex(l=>{
       if(l.hidden||l.locked||!['text','image','sub'].includes(l.kind)&&!s[l.kind])return false;
       return insideBox(p,bounds(l,s,w,h),l)
     });
     const a=selected();
     const inside=!a.hidden&&!a.locked&&a.kind!=='back'&&insideBox(p,corner,a);
     if(!inside){if(hit<0)return;choose(hit)}
   }
   const l=selected(),r=geometry(l);if(l.locked||l.hidden)return;
   drag={p,r,edge,l,k:l.scale,id:e.pointerId,moved:false};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true})
 };
 canvas.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const q=point(e),{p,r,edge,k,l}=drag;
   if(!drag.moved){if(Math.hypot(q.x-p.x,q.y-p.y)<2*p.unit)return;saveStep();drag.moved=true}
   if(edge){
     l.scale=clamp(k*Math.hypot(q.x-r.cx,q.y-r.cy)/Math.max(1,Math.hypot(p.x-r.cx,p.y-r.cy)),l.kind==='back'?1:.15,3);
     move(l,r.cx,r.cy)
   }else move(l,r.cx+q.x-p.x,r.cy+q.y-p.y);
   numbers();draw()
 };
 canvas.onlostpointercapture=()=>{drag=null};
 canvas.onkeydown=e=>{
   const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!d||selected().locked||effects.picking)return;
   e.preventDefault();const r=geometry(selected()),n=e.shiftKey?10:1;
   if(!e.repeat)saveStep();move(selected(),r.cx+n*d[0],r.cy+n*d[1]);numbers();draw()
 };
 ui.apply.onclick=async()=>{
   if(pending)return;
   if(layers.some(l=>l.kind==='text'&&!l.text.trim())){message(error='请填写文字或移除空白文字层。');return}
   pending=true;form.inert=true;
   try{await apply(fresh?null:layers,wordsMode(layers));modal.close()}
   catch(e){message(error='未应用。'+e.message)}
   finally{pending=false;form.inert=false}
 };
 modal.showModal();choose(source().host?layers.findIndex(l=>l.kind==='host'):0);timer=setInterval(draw,100)
}
