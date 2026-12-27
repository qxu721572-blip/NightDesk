import {formats,formatFor} from './skill-plan.mjs';
import {parseBook,lookupFact,bookLimit} from './fact-book.mjs';
const $=id=>document.getElementById(id);
export function knowledge({radio:r,live,studio,director,put,bind,stories,el,notify},tip,download){
 const room=$('chatRoom'),f=$('factFormat'),scope=$('factProgram'),editor=$('factReply'),recordings=$('factClips');
 let rows=[],editing='',key='',busy=false,loadError='',asked='',recordKey='';
 f.replaceChildren(...formats.map(x=>new Option(x.name,x.id)));
 const roomKey=()=>'nightdesk-facts-01/'+room.value;
 function load(){
   if(key===roomKey())return;
   key=roomKey();editing='';asked='';loadError='';
   try{rows=parseBook(JSON.parse(localStorage.getItem(key)||'[]'))}
   catch{rows=[];loadError='本房间资料无法读取，已停止匹配。原始数据未覆盖。';notify(loadError)}
 }
 function entries(){
   load();
   if(loadError)throw Error(loadError);
   return rows.filter(x=>x.enabled).map(({source,...visible})=>visible)
 }
 const applicable=id=>rows.find(x=>x.id===id&&x.enabled&&x.format===r.format&&(!x.program||x.program===r.story.id));
 function voice(line,cloud){
   if(!line)return '可选已有短句';
   if(director.hasRecording(line)||studio.phrases.some(x=>director.acceptsPhrase(x)&&x.line===line))return '匹配本机录音';
   if(cloud&&director.status?.voice?.online)return '需授权在线配音';
   return !director.bankName&&director.windowsAllowed?'Windows 慧慧':'缺少同音色录音 · 待人工'
 }
 function voiceLabel(){
   const line=editor.value.trim();
   put('factVoice',voice(line,$('factCloud').checked));
   recordings.value=[...recordings.options].some(o=>o.value===line)?line:''
 }
 function choices(){
   const list=[...new Set([...(director.bankName?director.bank.lines:[]),...studio.phrases.filter(x=>director.acceptsPhrase(x)).map(p=>p.line)])];
   const id=JSON.stringify(list);
   if(recordKey!==id){
     recordKey=id;recordings.replaceChildren(new Option(list.length?'用本机原声回答…':'本机还没有短句',''),...list.map(x=>new Option(x,x)));
     recordings.disabled=!list.length
   }
   voiceLabel()
 }
 function programs(id){
   const list=[...new Map([...r.queue,...stories].filter(s=>s.id).map(x=>[x.id,x])).values()];
   scope.replaceChildren(new Option('本栏目全部节目',''),...list.map(x=>new Option(x.title,x.id)));
   if(id&&!list.some(x=>x.id===id))scope.add(new Option('原节目已移除',id));
   scope.value=id
 }
 function cards(){
   const container=$('bookCards');container.replaceChildren();
   const needle=$('factSearch').value.trim().toLowerCase();
   const visible=rows.filter(x=>[...x.asks,x.source,x.reply,formatFor(x.format).name].join(' ').toLowerCase().includes(needle));
   put('bookCount','本房间资料 · '+rows.length+' / '+bookLimit);
   put('bookSaved',loadError||'启用 '+rows.filter(x=>x.enabled).length+' 条');
   $('bookExport').disabled=!rows.length;
   for(const entry of visible){
     const b=el('button','');b.className='factCard';b.type='button';
     b.setAttribute('aria-pressed',String(entry.id===editing));
     const on=!!applicable(entry.id);
     const label=el('span',entry.enabled?on?'使用中':'其他范围':'已停用');
     label.dataset.on=String(on);
     const name=el('strong',entry.asks[0]);
     b.append(name,label,el('span',entry.reply),el('small',formatFor(entry.format).name+(entry.program?' · 指定节目':'')+' · '+entry.asks.length+' 种问法'+(entry.source?' · '+entry.source:'')));
     b.onclick=()=>{if(!busy)edit(entry)};container.append(b)
   }
   if(!visible.length)container.append(el('p',loadError||(!rows.length?'还没有答疑。先填一条已核实的回答，也可以点「填入示例」。':'没有匹配的资料。')))
 }
 function edit(item,question=''){
   editing=item?.id||'';tip('');asked='';put('factMatch','只匹配当前栏目和节目已启用的资料，不会出声或计费。');
   put('editHeading',item?'编辑答疑':'新增答疑');
   f.value=item?.format||r.format;
   programs(item?.program??(r.story.id&&['story','mystery','product'].includes(f.value)?r.story.id:''));
   $('factAsk').value=item?item.asks.join('\n'):question;editor.value=item?.reply||'';
   $('factSource').value=item?.source||'';$('factCloud').checked=!!item?.cloud;
   $('factDrop').hidden=!item;put('factDraft',item?.enabled?'停用这条':'存为停用');
   choices();cards()
 }
 function tryQuestion(quick=false){
   load();
   const q=$(quick?'studioAsk':'testAsk').value.trim(),item=lookupFact(rows,q,r.format,r.story.id);
   if(!quick)asked=q;
   put(quick?'studioMatch':'factMatch',loadError||(!q?'先输入一条问题。':item?'命中 · '+item.reply+'　'+voice(item.reply,item.cloud)+(item.source?'　来源 · '+item.source:''):
    '本栏目没有匹配的启用资料。请检查节目范围或补一行问法。'))
 }
 async function change(next,message){
   if(busy)return;
   if(loadError)return tip(loadError,true);
   if(key!==roomKey())return open();
   const previous=rows;
   let stored=false;
   try{
     busy=true;
     const checked=parseBook(next);
     localStorage.setItem(key,JSON.stringify(checked));stored=true;
     rows=checked;await live.synchronizeFacts(entries());
     if($('studioAsk').value.trim())tryQuestion(true);
     $('factSearch').value='';edit();tip(message)
   }catch(e){
     if(stored){
       rows=previous;
       try{localStorage.setItem(key,JSON.stringify(previous))}
       catch{loadError='无法恢复本机记录，请停止接入并核对资料。'}
     }
     tip(loadError||(e.name==='QuotaExceededError'?'本机空间不足，未保存。':e.message),true)
   }finally{busy=false}
 }
 function save(enabled){
   const item={id:editing||crypto.randomUUID(),format:f.value,program:scope.value,
     asks:$('factAsk').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),reply:editor.value.trim(),
     source:$('factSource').value.trim(),cloud:$('factCloud').checked,enabled};
   const message=enabled?'已保存并启用 · '+voice(item.reply,item.cloud)+'。只处理后续新提问。':'已保存为停用。';
   return change(editing?rows.map(x=>x.id===editing?item:x):[item,...rows],message)
 }
 function pending(){
   const items=live.state.rows.filter(x=>x.manual&&!x.filtered&&!x.urgent&&!x.spoken&&(!x.fact||applicable(x.fact))).slice(0,4);
   const box=$('openQuestions');box.replaceChildren();
   if(!items.length)return;
   box.append(el('strong','待核实 · 本机临时显示'));
   for(const item of items){
     const known=item.fact&&applicable(item.fact);
     const b=el('button',known?'缺录音 · '+known.reply:'补充问法 · '+item.text);
     b.onclick=()=>{edit(known,item.text);(known?recordings:editor).focus()};box.append(b)
   }
 }
 function open(){
   load();$('factSearch').value='';$('testAsk').value='';edit();pending()
 }
 bind('factNew',()=>{edit();$('factAsk').focus()});
 bind('factSave',()=>save(true));bind('factDraft',()=>save(false));
 bind('factDrop',()=>{if(editing&&confirm('删除本房间的这条答疑？不会删除原录音。'))return change(rows.filter(x=>x.id!==editing),'答疑已删除。')});
 $('factSearch').oninput=cards;editor.oninput=voiceLabel;$('factCloud').onchange=voiceLabel;
 recordings.onchange=()=>{if(recordings.value)editor.value=recordings.value;voiceLabel()};
 bind('factExample',()=>{
   edit();const product=r.format==='product',story=['story','mystery'].includes(r.format);
   $('factAsk').value=product?'有几个颜色\n有多少种颜色':story?'这是什么故事\n这篇叫什么':'怎么参与讨论\n可以提问吗';
   if(story&&r.story.id&&r.story.title.length<=22)editor.value='现在听的是“'+r.story.title+'”。';
   else if(!product)editor.value='可以在留言区提问。';
   $('factSource').value=product?'':story?'本机节目单':'本场互动安排';
   choices();tip(product?'请按正在介绍的款式填写真实信息和核对来源，再确认启用。':'请先听确认过的录音或核实原文，示例尚未启用。')
 });
 for(const quick of [false,true]){
   bind(quick?'studioTry':'factTry',()=>tryQuestion(quick));
   if(quick)$('studioAsk').oninput=()=>put('studioMatch','仅查本机资料，不发给模型，不播出。');
   $(quick?'studioAsk':'testAsk').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)tryQuestion(quick)}
 }
 bind('bookExport',()=>{
   if(rows.length)download('本房间答疑资料',{type:'nightdesk-book',version:1,items:rows});
   tip('导出包含资料原文及来源，仅供自己保管。')
 });
 bind('bookImport',()=>$('bookFile').click());
 $('bookFile').onchange=async e=>{
   const file=e.target.files[0],prior=key;e.target.value='';if(!file)return;
   try{
     if(file.size>196608)throw Error('请导入小于 192 KB 的答疑 JSON 文件。');
     const data=JSON.parse(await file.text());
     if(data.type!=='nightdesk-book'||data.version!==1||!Array.isArray(data.items)||!data.items.length)throw Error('请选择本软件导出的答疑资料。');
     if(prior!==roomKey())throw Error('房间已切换，请重新导入。');
     const copies=data.items.map(x=>({...x,id:crypto.randomUUID(),enabled:false,cloud:false}));
     await change([...copies,...rows],'已导入 '+copies.length+' 条，核对后逐条启用。在线配音均已关闭。')
   }catch(e){tip(e instanceof SyntaxError?'无法解析答疑资料。':e.message,true)}
 };
 return {open,entries,find:applicable,lookup:text=>!busy&&!loadError&&key===roomKey()&&lookupFact(rows,text,r.format,r.story.id),
   changed(){if(key!==roomKey())open();else{choices();cards();pending();if(asked)tryQuestion()}},pending}
}
