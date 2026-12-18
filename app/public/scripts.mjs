import {screen,welcomeLine} from './providers.mjs';
const $=id=>document.getElementById(id);
const storageKey='nightdesk-talk-01';
const groups={answer:'回应',bridge:'转场',end:'结束语',welcome:'欢迎语'};
const labels={say:'说一句',recording:'原声短句',story:'排到下一篇',actor:'切换角色',group:'轮播话术'};
const motion={nod:'点头',smile:'微笑',page:'翻页',speak:'说话'};
const examples={
 answer:['慢慢听，不用急着回答。','谢谢你在这个安静的晚上来听故事。'],
 bridge:['翻过这一页，我们去听下一个故事。','夜还很长，再陪你听一小段。'],
 end:['今晚的故事讲完了，愿你有个好梦。','晚安，明天再见。']
};
const defaults=()=>({
 lines:structuredClone(examples),auto:{bridge:false,end:false},
 rules:[['晚安 / 好梦','愿这个故事陪你做个好梦。','smile'],['雨声 / 下雨','就让雨声陪着我们慢慢听。','nod'],['小猫 / 橘猫','听到你们在惦记小猫了。','page']].map(([words,value,move],i)=>({
   words,value,move,id:crypto.randomUUID(),on:false,priority:9-i,type:'say',room:''
 }))
});
const terms=s=>s.normalize('NFKC').toLowerCase().split(/[/、,|，\n]+/u).map(v=>v.trim()).filter(Boolean);
const cleanLines=s=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function checkLines(lines){
 if(lines.length>50)throw Error('每个分类最多 50 句。');
 const index=lines.findIndex(s=>!welcomeLine(s));
 if(index!==-1)throw Error('第 '+(index+1)+' 句不适用。请用 2 至 32 个字、中文标点，避开联系方式。')
}
function checkRule(rule){
 const list=terms(rule.words);
 if(!list.length||list.length>12||list.some(v=>v.length>20||!screen(v)))throw Error('用斜杠分开 1 至 12 个关键词，每个最多 20 字。');
 if(!Number.isInteger(rule.priority)||rule.priority<1||rule.priority>99)throw Error('优先级请填 1 至 99。');
 if(!Object.hasOwn(labels,rule.type)||!Object.hasOwn(motion,rule.move)||!rule.value)throw Error('请选择要执行的动作和素材。');
 if(rule.type==='say')checkLines([rule.value]);
 if(rule.type==='group'&&!Object.hasOwn(examples,rule.value))throw Error('请选择一个话术分类。')
}
export function matchRule(rules,text,room){
 const raw=screen(text)?.text;
 if(!raw||/不要|不想|不喜欢|别放|别播|别叫|不爱听/.test(raw))return null;
 const value=raw.toLowerCase();
 return rules.find(rule=>rule.on&&(!rule.room||rule.room===room)&&terms(rule.words).some(word=>value.includes(word)))||null
}
function csvCells(line){
 const cells=[];let field='',quoted=false;
 for(let i=0;i<line.length;i++){
   const c=line[i];
   if(c==='"'){
     if(quoted&&line[i+1]==='"'){field+='"';i++}else quoted=!quoted
   }else if(c===','&&!quoted){cells.push(field.trim());field=''}
   else field+=c
 }
 if(quoted)throw Error('CSV 引号不完整。每条短句占一行。');
 cells.push(field.trim());return cells
}
export function readTextFile(raw,csv,defaultGroup){
 const rows=cleanLines(raw.replace(/^\uFEFF/,''));
 if(!rows.length)throw Error('文件里没有短句。');
 const result={answer:[],bridge:[],end:[],welcome:[],rules:[]};
 for(const [i,row] of rows.entries()){
   const fields=csv?csvCells(row):[row],first=fields[0];
   if(!i&&csv&&['关键词','分类','话术','内容'].includes(first))continue;
   const group=Object.keys(groups).find(k=>groups[k]===first||k===first);
   if(fields.length===1){result[defaultGroup].push(first);continue}
   if(group&&fields.length===2){result[group].push(fields[1]);continue}
   if(csv&&fields.length<=3){
     const rule={words:first,value:fields[1],priority:Number(fields[2]||5),type:'say',move:'nod',room:'',id:crypto.randomUUID(),on:false};
     checkRule(rule);result.rules.push(rule);continue
   }
   throw Error('第 '+(i+1)+' 行格式不对。请按示例分列。')
 }
 for(const name in groups)checkLines(result[name]);
 if(!Object.values(result).some(list=>list.length))throw Error('文件中只有表头，请添加内容。');
 return result
}
export function scriptBook(env){
 const {el,button,put,bind,notify,sheet,radio:r,director,sound,stories,actors,phrases,playable,planner,choose,live,shelf}=env;
 const book=defaults(),presets=book.rules.map(x=>({...x})),indexes={answer:0,bridge:0,end:0};
 let current='rules',work=null,preparingEnd='',closed=false,cueKey='',lastRule=-Infinity,revision=0,shown='';
 try{
   const saved=JSON.parse(localStorage.getItem(storageKey));
   if(saved){
     for(const k in examples)checkLines(saved.lines[k]);
     for(const rule of saved.rules)checkRule(rule);
     book.lines=saved.lines;book.rules=saved.rules;
     for(const k in book.auto)book.auto[k]=saved.auto?.[k]===true
   }
 }catch{notify('话术设置无法读取，已停用自定义规则。')}
 function persist(){
   book.rules.sort((a,b)=>b.priority-a.priority);
   localStorage.setItem(storageKey,JSON.stringify(book));revision++;
   refresh()
 }
 const sourceList=type=>{
   if(type==='recording')return phrases.filter(p=>director.acceptsPhrase(p)).map(p=>[p.id,p.line]);
   if(type==='story')return stories.filter(playable).map(s=>[s.id,s.title]);
   if(type==='actor')return actors.map(a=>[a.id,a.name]);
   if(type==='group')return Object.keys(examples).map(k=>[k,groups[k]]);
   return []
 };
 const target=rule=>rule.type==='say'?rule.value:sourceList(rule.type).find(([v])=>v===rule.value)?.[1];
 function editor(rule){
   const editing=!!rule;
   const item=rule||{id:crypto.randomUUID(),words:'',value:'',type:'say',priority:5,move:'nod',room:'',on:true};
   sheet({title:editing?'编辑关键词规则':'新增关键词规则',html:
     '<label>触发词<input id="ruleWords" required maxlength="160" placeholder="例如，月亮 / 星星 / 星空"></label>'+
     '<div class="sheetGrid"><label>执行动作<select id="ruleType"></select></label><label>优先级<input id="rulePriority" type="number" min="1" max="99" required></label></div>'+
     '<label>本机合成短句<input id="ruleLine" maxlength="32" placeholder="角色要说的话，最多 32 个字"></label>'+
     '<label>选择素材<select id="ruleTarget"></select></label><p class="note" id="ruleHelp"></p>'+
     '<div class="sheetGrid"><label>适用房间<select id="ruleRoom"></select></label><label>插画表情<select id="ruleMotion"></select></label></div>'+
     '<label class="check"><input type="checkbox" id="ruleOn">启用这条规则</label><p class="note">仅对新留言生效。视频角色说话时播放回应片段。文字不发给平台，规则不调用付费模型。</p>',
     open(){
       const kind=$('ruleType'),line=$('ruleLine'),dest=$('ruleTarget'),room=$('ruleRoom'),move=$('ruleMotion');
       $('ruleWords').value=item.words;$('rulePriority').value=item.priority;$('ruleOn').checked=item.on;
       for(const [key,text] of Object.entries(labels))kind.add(new Option(text,key));
       for(const [key,text] of Object.entries(motion))move.add(new Option(text,key));
       room.add(new Option('全部房间',''));
       for(const o of planner.list())room.add(new Option(o.name,o.id+'@'+o.platform));
       room.value=item.room;move.value=item.move;kind.value=item.type;
       if(item.type==='say')line.value=item.value;
       if(room.selectedIndex===-1){room.add(new Option('原房间已移除',item.room));room.value=item.room}
       kind.onchange=()=>{
         const say=kind.value==='say';
         line.parentElement.hidden=!say;dest.parentElement.hidden=say;
         move.parentElement.hidden=['story','actor'].includes(kind.value);
         if(!say){
           dest.replaceChildren(...sourceList(kind.value).map(([v,t])=>new Option(t,v)));
           if(kind.value===item.type)dest.value=item.value
         }
         const help={say:director.bankName?'语音包按整句匹配，等下个自然停顿再说。':'使用 Windows 慧慧，等下个自然停顿再说。',actor:'预约到下一段切换，原声故事会继续。',story:'将指定故事移至下一篇，不打断当前播放。',recording:'仅可选用当前角色的预录短句。',group:'按顺序从所选分类中取一句，用本机语音播放。'};
         put('ruleHelp',!say&&!dest.length?'还没有可用素材。请先导入对应的故事或当前角色短句。':help[kind.value])
       };
       kind.onchange()
     },
     remove:editing?()=>{book.rules=book.rules.filter(x=>x!==rule);persist()}:null,
     submit(){
       const type=$('ruleType').value;
       const next={id:item.id,words:$('ruleWords').value.trim(),value:type==='say'?$('ruleLine').value.trim():$('ruleTarget').value,
        type,priority:+$('rulePriority').value,room:$('ruleRoom').value,move:$('ruleMotion').value,on:$('ruleOn').checked};
       checkRule(next);
       if(editing)Object.assign(item,next);else book.rules.push(next);
       persist();notify('规则已保存在本机。')
     }
   })
 }
 function refresh(){
   const key=[revision,director.windowsAllowed,r.actor.id,...planner.list().map(s=>s.id+s.platform+s.alias),...phrases.map(p=>p.id),...stories.map(s=>s.id+playable(s)),...actors.map(a=>a.id)].join('/');
   if(key!==shown){
     shown=key;
     const enabled=book.rules.filter(x=>x.on).length;
     put('ruleState',enabled+' / '+book.rules.length+' 条启用');
     $('ruleList').replaceChildren(...book.rules.map(item=>{
       const n=el('div',null,'ruleGrid'),toggle=el('input'),label=el('span',item.words),to=target(item);
       const room=item.room&&planner.list().find(x=>x.id+'@'+x.platform===item.room);
       const action=el('span',!to?'检查素材':item.room&&!room?'检查房间':labels[item.type]);
       if(item.type==='say'&&director.hasRecording(to))action.textContent='本机录音';
       else if(!director.windowsAllowed&&(item.type==='say'||item.type==='group'&&!director.bankName))action.textContent=director.bankName?'未收录':'慧慧已关';
       label.title=item.words+(room?' · '+room.name:'');
       action.title=to||'请重新选择';action.className=!to||item.room&&!room?'warn':'ruleAction';
       toggle.type='checkbox';toggle.checked=item.on;toggle.setAttribute('aria-label','启用 '+item.words);
       toggle.onchange=env.wrap(()=>{item.on=toggle.checked;persist()});
       n.append(toggle,label,action,el('span',String(item.priority)),button('编辑',()=>editor(item),false,'thin'));
       return n
     }))
   }
   const empty=!book.lines[current]?.length,off=!director.canSpeak;
   $('autoCue').disabled=empty||off;
   $('clearLines').disabled=!$('scriptLines').value.trim();
   $('tryLine').disabled=empty||off||!!work||r.busy||r.muted||env.locked();
   $('sendLineToAir').disabled=empty||off||!!work||r.phase!=='story'||r.muted||r.canSkip;
   for(const id of ['tryLine','sendLineToAir'])$(id).title=off?'慧慧已关闭，文字不会转成语音。':empty?'请先填写一句话。':'';
 }
 const voiceLabel=()=>director.bankName?director.bankName+' · 按整句匹配录音':director.windowsAllowed?'Windows 慧慧 · 免费':'慧慧已关 · 仅存文字';
 function switchTab(group){
   current=group;
   const rules=group==='rules';
   $('ruleBook').hidden=!rules;$('lineBook').hidden=rules;put('scriptStatus','');
   for(const b of $('scriptNav').children)b.setAttribute('aria-pressed',String(b.dataset.script===current));
   if(rules)return;
   $('autoCueBox').hidden=group==='answer';$('autoCue').checked=!!book.auto[group];
   $('scriptLines').value=book.lines[group].join('\n');
   put('lineSaved',voiceLabel());
   refresh();
   put('lineCount',book.lines[group].length+' 句');
   put('lineTip',group==='answer'?'每行一句，在关键词规则里选择「轮播话术」。':'每行一句，'+(group==='end'?'最后一篇':'两篇之间')+'有空闲停顿时轮播。')
 }
 function saveLines(){
   const lines=cleanLines($('scriptLines').value);checkLines(lines);
   book.lines[current]=lines;indexes[current]=0;
   if(!lines.length)stopGroup(current);
   checkEnding();persist();put('lineCount',lines.length+' 句');put('lineSaved',director.canSpeak?'已在本机保存':'已保存 · 慧慧已关');put('scriptStatus','')
 }
 function stopGroup(group){
   if(Object.hasOwn(book.auto,group))book.auto[group]=false;
   if(group===current)$('autoCue').checked=false;
   if(work?.group===group)halt();
   if(r.pending?.script===group)r.skip()
 }
 function clearDefaults(){
   if($('lineSaved').textContent==='未保存'||$('welcomeSaved').classList.contains('warn'))throw Error('请先处理尚未保存的文字。');
   const keep=book.rules.filter(rule=>!presets.some(p=>['type','words','value','priority','move','room'].every(k=>p[k]===rule[k])));
   const next={},removed=book.rules.length-keep.length;
   let count=live.clearDefaultWelcomes();
   for(const k in examples){
     next[k]=book.lines[k].filter(line=>!examples[k].includes(line));
     count+=book.lines[k].length-next[k].length
   }
   if(!count&&!removed){notify('已经没有默认话术。');return}
   if(!confirm('移除与默认内容相同的 '+count+' 句文字和 '+removed+' 条关键词规则？包括欢迎、回应、转场和结束语。其他文字、规则和原声录音保留。'))return;
   for(const k in examples){
     if(next[k].length===book.lines[k].length)continue;
     stopGroup(k);indexes[k]=0
   }
   book.lines=next;book.rules=keep;persist();
   live.clearDefaultWelcomes(true);switchTab(current);sound.cancelPreview();
   notify('已清空默认话术，其他内容已保留。')
 }
 function nextLine(group){
   const all=book.lines[group];
   if(!all?.length)throw Error('请先填写「'+groups[group]+'」短句。');
   return all[indexes[group]%all.length]
 }
 function advance(group){indexes[group]=(indexes[group]+1)%Math.max(1,book.lines[group].length)}
 function halt(){
   if(work){work.abort();work=null;preparingEnd=''}
   if(cueKey&&r.pending?.clip?.key!==cueKey&&r.reply?.clip?.key!==cueKey){sound.buffers.delete(cueKey);cueKey=''}
 }
 async function playLine(group,preview=false,automatic=false){
   if(work||r.canSkip||env.locked()||r.muted||director.configuring||!env.ready())throw Error('请先结束其他互动或解除静音。');
   if(preview?r.busy:r.phase!=='story')throw Error(preview?'请暂停故事后试听。':'请先开始播放故事。');
   const story=r.story,actor=r.actor,line=nextLine(group);
   director.requireLocal(line);
   const task=work=new AbortController();
   task.windows=!director.hasRecording(line);
   task.group=group;preparingEnd=automatic?group:'';
   put('scriptStatus','正在准备本机声音…');refresh();
   try{
     if(preview)await sound.unlock();
     const data=await live.speech(line,task.signal);
     const decoded=await sound.decode(Uint8Array.from(atob(data.audio),c=>c.charCodeAt(0)).buffer);
     if(task!==work||closed)return;
     if(decoded.duration>10.01||Math.abs(decoded.duration-data.seconds)>.02)throw Error('短句超过十秒或声音长度异常。');
     if(r.canSkip||r.muted||actor!==r.actor||story!==r.story||(preview?r.busy:r.phase!=='story'))throw Error('节目状态已变化，本句未播放。');
     const id='desk-'+crypto.randomUUID();sound.buffers.set(id,decoded);
     if(preview){sound.preview(id);sound.buffers.delete(id);put('scriptStatus','正在试听 · '+line);return}
     cueKey=id;
     director.queueRecorded({actor:actor.id,key:id,line,script:group,atEnd:automatic,windows:task.windows,original:!task.windows});
     put('scriptStatus','已排入 · '+line)
   }catch(e){if(work===task){put('scriptStatus',e.message);notify(e.message)}}
   finally{if(work===task){work=null;preparingEnd=''}refresh()}
 }
 const nextGroup=()=>r.nextIndex>=0?'bridge':'end';
 function cancelEnding(reason){
   if(!preparingEnd&&!r.pending?.atEnd)return;
   if(preparingEnd)halt();
   if(r.pending?.atEnd)r.skip();
   put('scriptStatus',reason)
 }
 function checkEnding(){
   const group=preparingEnd||(r.pending?.atEnd&&r.pending.script);
   if(group&&(!book.auto[group]||group!==nextGroup()))cancelEnding('已取消原来的篇末话术，按当前节目单播放。')
 }
 function onEvent(e){
   if(e.type==='WINDOWS_VOICE_CHANGE'||e.type==='ACTOR_SWITCH'){
     if(!director.windowsAllowed&&work?.windows)halt();
     if(current!=='rules'&&$('lineSaved').textContent!=='未保存'){
       put('lineSaved',voiceLabel());
       put('scriptStatus','')
     }
   }
   if(preparingEnd||r.pending?.atEnd)checkEnding();
   if(e.type==='REPLY_START'&&r.reply?.script)advance(r.reply.script);
   const stopped=['HARD_STOP','CUE','HUMAN_TAKEOVER','PROGRAM_END','ACTOR_SWITCH','AUDIO_ERROR','PAUSE'].includes(e.type)||e.type==='MUTE'&&r.muted;
   if(stopped&&work){halt();put('scriptStatus','节目状态已变化，本句未播放。')}
   if(stopped&&r.pending?.script)r.skip();
   if(cueKey&&!work&&r.pending?.clip?.key!==cueKey&&r.reply?.clip?.key!==cueKey){sound.buffers.delete(cueKey);cueKey=''}
 }
 function tick(){
   refresh();
   if(closed||live.manualHold||live.captureMode==='review'||!director.canSpeak||live.pendingHuman||r.phase!=='story'||r.muted||work||r.canSkip||r.swap||r.part!==r.story.clips.length-1||!r.clip.canReply)return;
   const group=nextGroup(),left=r.clip.duration-r.position();
   if(!book.auto[group]||!book.lines[group].length||left>20||director.block()||r.active.scriptTried===group)return;
   r.active.scriptTried=group;
   playLine(group,false,true).catch(e=>put('scriptStatus',e.message))
 }
 function match(g){
   if(!g||g.done)return null;
   const hit=matchRule(book.rules,g.text,g.origin?.room);
   if(hit)return hit;
   const hello=shelf.hello();
   if(g.topic==='hello'&&hello&&(director.windowsAllowed||director.hasRecording(hello)))return {type:'say',value:hello,priority:0,move:'smile',words:'角色问候'};
   return null
 }
 function execute(g,rule){
   if(!g||!rule||r.phase!=='story'||g.done||!r.groups.includes(g))throw Error('请在播放中使用新留言。');
   if(r.canSkip||r.muted||director.configuring||r.swap)throw Error('有其他互动、切换或静音，未执行本条。');
   const blocked=director.block();if(blocked)throw Error(blocked);
   const time=r.now();
   if(time-lastRule<60000)throw Error('规则冷却中，本条不重复执行。');
   const value=rule.value,kind=rule.type,to=target(rule);
   if(!to)throw Error('规则关联素材缺失或与当前角色不匹配。');
   if(kind==='actor'||kind==='story'){
     if(kind==='actor'){
       const actor=actors.find(a=>a.id===value);
       if(actor===r.actor)throw Error('已是当前角色。');
       choose(actor,'segment')
     }else{
       const story=stories.find(s=>s.id===value);
       if(story===r.story)throw Error('已经在播放这篇故事。');
       shelf.queueStory(story,true)
     }
     g.done=true;g.reason=labels[kind]+' · '+to;g.line='本条仅调整编排。';
     lastRule=time;r.tell('RULE_APPLY');return g.reason
   }
   const line=kind==='group'?nextLine(value):to;
   if(kind!=='recording')director.requireLocal(line);
   g.motion=rule.move;g.ruleTitle='命中「'+rule.words+'」';
   if(kind==='recording'){
     const p=phrases.find(x=>x.id===value);
     const duration=sound.length(p.key);
     if(!duration||duration>10.01)throw Error('短句录音不可用。');
     Object.assign(g,{line,automatic:true,recorded:true,ready:true,reason:'规则命中 · 等待停顿',label:'规则 · 原声短句',status:'预录短句',clip:{key:p.key,start:0,speed:1,duration}});
     if(!r.approve(g.id))throw Error('互动已经失效，未播放。')
   }else{
     if(kind==='group')g.script=value;
     director.automatic(g,async(id,signal)=>({kind:'windows',...await live.speech(line,signal),id,line,action:rule.move}),!director.hasRecording(line))
   }
   lastRule=time;return ''
 }
 for(const b of $('scriptNav').children)b.onclick=()=>switchTab(b.dataset.script);
 $('scriptLines').oninput=()=>{
   try{saveLines()}catch(e){put('lineSaved','未保存');put('scriptStatus',e.message)}
 };
 $('autoCue').onchange=env.wrap(()=>{
   if(!book.lines[current].length){$('autoCue').checked=false;throw Error('请先填写一句话。')}
   book.auto[current]=$('autoCue').checked;checkEnding();persist()
 });
 bind('clearDefaults',clearDefaults);
 bind('clearLines',()=>{
   if(!confirm('清空「'+groups[current]+'」里的所有文字，包括自己添加的句子？其他分类和原声录音保留。'))return;
   $('scriptLines').value='';saveLines();sound.cancelPreview()
 });
 bind('tryLine',()=>playLine(current,true));
 bind('sendLineToAir',()=>playLine(current));
 bind('addRule',()=>editor());
 bind('importLines',()=>$('scriptFile').click());
 $('scriptFile').onchange=env.wrap(async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   if(file.size>1024*1024)throw Error('话术文件较大，请拆成 1 MB 以内再导入。');
   const csv=/\.csv$/i.test(file.name),raw=await file.text();
   sheet({title:'导入话术与规则',html:
     '<label>未分类短句存入<select id="importCategory"></select></label><p class="note">TXT 每行一句。CSV 可按「分类,话术」或「关键词,回复,优先级」分列。新规则默认关闭。</p><p id="scriptImportSummary"></p><ol id="scriptImportPreview"></ol>',
     open(){
       const choice=$('importCategory');
       for(const [k,name] of Object.entries(groups))choice.add(new Option(name,k));
       choice.value=$('welcomeEditor').open?'welcome':current==='rules'?'answer':current;
       choice.onchange=()=>{
         $('sheetError').textContent='';$('sheetApply').disabled=false;
         try{
           const parsed=readTextFile(raw,csv,choice.value);
           put('scriptImportSummary',Object.entries(parsed).filter(([,a])=>a.length).map(([name,items])=>(groups[name]||'规则')+' '+items.length+' 条').join(' · '));
           $('scriptImportPreview').replaceChildren(...cleanLines(raw).slice(0,5).map(s=>el('li',s)))
         }catch(err){put('sheetError',err.message);$('sheetApply').disabled=true}
       };choice.onchange()
     },apply:'合并到本机',
     submit(){
       const parsed=readTextFile(raw,csv,$('importCategory').value),next={};
       for(const k in examples){next[k]=[...new Set([...book.lines[k],...parsed[k]])];checkLines(next[k])}
       if(parsed.welcome.length)live.addWelcome(parsed.welcome);
       book.lines=next;
       for(const rule of parsed.rules)if(!book.rules.some(x=>x.type===rule.type&&x.words===rule.words&&x.value===rule.value))book.rules.push(rule);
       persist();
       const tab=Object.keys(examples).find(k=>parsed[k].length);
       if(parsed.welcome.length)$('welcomeEditor').open=true;
       switchTab(parsed.rules.length?'rules':tab||current);notify('已合并到本机话术库。新规则启用后生效。')
     }
   })
 });
 function appendReplies(values){
   if($('lineSaved').textContent==='未保存')throw Error('请先处理话术区未保存的更改。');
   const lines=[...new Set([...book.lines.answer,...values])];checkLines(lines);
   if(lines.length===book.lines.answer.length)throw Error('这些回复已在话术库中。');
   const previous=book.lines.answer;book.lines.answer=lines;
   try{persist()}catch(e){book.lines.answer=previous;throw e}
   switchTab('answer')
 }
 switchTab('rules');refresh();
 return {appendReplies,match,execute,onEvent,tick,refresh,yieldToViewer:()=>cancelEnding('有新互动，本篇不再插播自动话术。'),dispose(){closed=true;halt()}}
}
