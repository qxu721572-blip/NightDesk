import {looks,chromaDefaults,peopleDefaults,defaultLight,pictureLayer,canSeparate,separationReady,separationState,retrySeparation} from './picture.mjs';

const toneKnobs=[['brightness','亮度',30,180],['contrast','对比度',30,180],['saturation','饱和度',0,200],['warmth','色温',-100,100]];
const keyKnobs=[['range','颜色容差',0,240],['spill','抑制溢色',0,100],['level','保留人像',10,90],['soft','边缘柔化',0,100],['light','匹配布景光',0,100]];
function effectSliders(rows){
 return rows.map(([k,title,min,max])=>`<label>${title}<input type="range" aria-label="${title}" data-ui="${k}" min="${min}" max="${max}"><output data-ui="${k}Value"></output></label>`).join('')
}
export const effectTabs=`<div class="fe-tabs" data-ui="tabs" role="group" aria-label="图层工具">
  <button type="button" data-ui="moveTab">位置</button>
  <button type="button" data-ui="toneTab">调色</button>
  <button type="button" data-ui="cutTab">抠像</button>
</div>`;
export const effectPanel=`<section data-ui="tones" hidden aria-label="画面调色">
 <div class="fe-looks" role="group" aria-label="调色预设">${Object.keys(looks).map((name,i)=>`<button type="button" data-look="${name}"><i class="fe-light-${i}"></i>${name}</button>`).join('')}</div>
 ${effectSliders(toneKnobs)}
 <div class="fe-compare"><button type="button" data-ui="compare" aria-pressed="false">对比原色</button><button type="button" data-ui="clearTone">还原调色</button></div>
</section>
<section data-ui="cuts" hidden aria-label="人物抠像">
 <div class="fe-keys" role="group" aria-label="抠像方式">
  <button type="button" data-ui="noCut">关闭</button><button type="button" data-ui="keyCut">色键抠像</button><button type="button" data-ui="personCut">自动人像</button>
 </div>
 <div class="fe-take" data-ui="keyBox" hidden><label>移除颜色 <input type="color" data-ui="keyColor" aria-label="移除颜色"></label><button type="button" data-ui="pick" aria-pressed="false">画面取色</button></div>
 ${effectSliders(keyKnobs)}
 <p class="fe-help" data-ui="cutHelp"></p>
</section>`;

// A draft can switch sources during a broadcast. Never put the unkeyed source on the program canvas.
export function effectTools({ui,selected,change,source,saveStep,draw}){
 let tab='move',comparing=false,picking=false;
 const looksUI=Array.from(ui.tones.querySelectorAll('[data-look]'));
 const press=(button,on)=>button.setAttribute('aria-pressed',String(on));
 const picture=()=>selected().kind==='image'?selected().art:source().host;
 function display(){
   const l=selected(),tone=l.tone||looks['原色'],cut=l.cut;
   for(const [i,[k]] of toneKnobs.entries()){
     ui[k].value=tone[i];
     ui[k+'Value'].value=i===3?(tone[i]>0?'+':'')+tone[i]:tone[i]+'%'
   }
   for(const button of looksUI)press(button,looks[button.dataset.look].every((n,i)=>tone[i]===n));
   for(const [k] of keyKnobs){
     const light=k==='light';
     ui[k].parentElement.hidden=light?cut?.mode!=='person'||!source().relight:cut?.[k]===undefined;
     if(!ui[k].parentElement.hidden){
       ui[k].value=cut[k]??defaultLight;
       ui[k+'Value'].value=ui[k].value+(light?'%':'')
     }
   }
   if(cut?.mode==='key')ui.keyColor.value=cut.color;
   press(ui.compare,comparing);press(ui.pick,picking);
   ui.compare.textContent=comparing?'看调色效果':'对比原色';
   ui.pick.textContent=picking?'取消取色':'画面取色'
 }
 function sync(){
   const l=selected(),src=picture(),hasTone=pictureLayer(l),hasCut=hasTone&&l.kind!=='back';
   if(!hasTone||!hasCut&&tab==='cut')tab='move';
   picking=comparing=false;
   ui.tabs.hidden=!hasTone;ui.cutTab.hidden=!hasCut;
   for(const [id,panel] of [['move','position'],['tone','tones'],['cut','cuts']]){
     press(ui[id+'Tab'],tab===id);ui[panel].hidden=tab!==id
   }
   for(const field of [ui.cuts,ui.tones].flatMap(group=>Array.from(group.querySelectorAll('button,input'))))field.disabled=l.locked;
   ui.compare.disabled=!l.tone;ui.clearTone.disabled=l.locked||!l.tone;
   ui.keyBox.hidden=l.cut?.mode!=='key';
   ui.personCut.hidden=l.kind!=='host';
   ui.personCut.disabled=l.locked||!canSeparate()||!src||!!src.paint||l.hidden;
   ui.pick.disabled=l.locked||!src||l.hidden;
   press(ui.noCut,!l.cut);press(ui.keyCut,l.cut?.mode==='key');press(ui.personCut,l.cut?.mode==='person');
   display()
 }
 function show(which){tab=which;sync();draw()}
 ui.moveTab.onclick=()=>show('move');ui.toneTab.onclick=()=>show('tone');ui.cutTab.onclick=()=>show('cut');
 for(const button of looksUI)button.onclick=()=>change(l=>{
   if(button.dataset.look==='原色')delete l.tone;
   else l.tone=looks[button.dataset.look].slice()
 });
 ui.compare.onclick=()=>{comparing=!comparing;display();draw()};
 ui.clearTone.onclick=()=>change(l=>delete l.tone);
 ui.noCut.onclick=()=>change(l=>delete l.cut);
 ui.keyCut.onclick=()=>{if(selected().cut?.mode!=='key')change(l=>{l.cut={...chromaDefaults}})};
 ui.personCut.onclick=()=>{
   retrySeparation(picture());
   if(selected().cut?.mode!=='person')change(l=>{l.cut={...peopleDefaults}})
 };
 ui.pick.onclick=()=>{picking=!picking;display();draw()};
 function field(k,edit){
   let changing=false;
   ui[k].oninput=()=>{
     if(!changing)saveStep();
     changing=true;comparing=picking=false;
     edit(selected(),ui[k].value);
     display();draw()
   };
   ui[k].onchange=()=>{changing=false}
 }
 for(const [i,[k]] of toneKnobs.entries())field(k,(l,v)=>{
   l.tone=(l.tone||looks['原色']).slice();l.tone[i]=Number(v);
   ui.compare.disabled=ui.clearTone.disabled=false
 });
 for(const [k] of keyKnobs)field(k,(l,v)=>l.cut={...l.cut,[k]:Number(v)});
 field('keyColor',(l,v)=>l.cut={...l.cut,color:v});
 return {
   sync,get picking(){return picking},
   take(pixel){
     const color='#'+Array.from(pixel.slice(0,3),x=>x.toString(16).padStart(2,'0')).join('');
     change(l=>{l.cut={...l.cut,color}})
   },
   preview(layers,sources){
     const l=selected();
     if(tab==='cut'){
       let help;
       if(l.cut?.mode==='key')help='先取背景色，再调容差。边缘发绿时，提高抑制溢色。';
       else if(l.cut?.mode==='person'){
         help=separationState(sources.host);
         if(sources.relight&&separationReady(sources.host)){
           help+=layers.slice(0,layers.indexOf(l)).some(v=>v.kind==='back'&&!v.hidden&&v.alpha>0)&&sources.back?
             '。匹配布景的明暗和色温，调到 0 可对比原光线。':'。需将可见背景放在主持人下方才能匹配光线。'
         }
       }
       else if(l.kind==='image')help='纯色底图可用色键移除底色。透明贴图可直接叠加。';
       else if(!canSeparate())help='当前设备可用色键抠像。自动人像需安装本机人像组件。';
       else if(!sources.host||sources.host.paint)help='请先选择人物照片或动作视频。';
       else if(sources.paired)help='当前角色已带透明背景。建议保持关闭，保留发丝和衣袖。';
       else help='纯色幕布用色键，普通真人照片或视频用自动人像。仅在本机处理。';
       if(help!==ui.cutHelp.textContent)ui.cutHelp.textContent=help
     }
     if(picking)return [{...l,alpha:1,tone:null,cut:null}];
     return comparing?layers.map(v=>v===l?{...l,tone:null}:v):layers
   }
 }
}
export function matteWarning(layers,sources){
 const l=layers.find(item=>item.kind==='host');
 if(!l.hidden&&l.cut?.mode==='person'&&!separationReady(sources.host))return separationState(sources.host);
 return ''
}
