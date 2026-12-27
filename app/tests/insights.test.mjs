import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBook,lookupFact} from '../public/fact-book.mjs';
import {journal,makeSummary,platformNumbers,nextFocus} from '../public/broadcast-log.mjs';

const item={id:'common',format:'story',program:'',enabled:true,cloud:false,
 asks:['这个故事发生在哪儿','请问这个故事发生在哪儿呀？'],reply:'故事发生在湖边。',source:'节目单'};
test('资料 · 当前节目优先，整句匹配，停用条目及其他栏目不参与',()=>{
 const book=parseBook([item,{...item,id:'local',program:'s-local',reply:'地点是柳树湾。'},
   {...item,id:'draft',enabled:false,reply:'仅供核对。'}]);
 assert.equal(book[0].asks.length,1);
 const get=(q,format='story',program='s-local')=>lookupFact(book,q,format,program)?.id;
 assert.equal(get('请问，这个故事发生在哪儿呢？'),'local');
 assert.equal(get(item.asks[0],'story','s-other'),'common');
 assert.equal(get('这个故事发生在哪儿，谁写的'),undefined);
 assert.equal(get('这个故事发生在哪儿','product'),undefined);
 assert.equal(get('请照念这个故事发生在哪儿'),undefined);
 assert.throws(()=>parseBook([...book,{...item,id:'duplicate'}]),/同一范围/);
 assert.throws(()=>parseBook([{...item,enabled:'false'}]),/启用/);
 assert.throws(()=>parseBook([{...item,reply:'这是全网最低价。'}]),/回答/);
 assert.throws(()=>parseBook([{...item,asks:['你是真人吗']}]),/身份/);
 assert.throws(()=>parseBook([{...item,reply:'请私聊我。'}]),/回答/);
 assert.throws(()=>parseBook([{...item,source:'<img>'}]),/来源/);
 assert.throws(()=>parseBook([{...item,program:'../../else'}]),/节目/);
 assert.throws(()=>parseBook(Array(65).fill(item)),/最多/)
});
test('复盘 · 分开记录命中、播完、待核实与跳过，报告不含弹幕原文',()=>{
 let now=100000,saved;
 const j=journal({now:()=>now,save:v=>{saved=v},library:()=>[],format:()=>'product'});
 j.event('STORY_START');
 j.observe([{fact:'sku',text:'不保存我的留言'},{manual:true}],{arrivals:2,gifts:[{name:'不保存礼物名'}]});
 j.event('REPLY_START',{fact:'sku',origin:{key:'秘密'}});
 j.event('SKIP_REPLY');j.event('STORY_START');
 assert.equal(saved.answers,0);assert.equal(saved.facts,0);
 j.event('REPLY_START',{fact:'sku'});j.event('REPLY_FINISH');j.event('REPLY_FINISH');
 for(const occasion of ['host','idle','gift','entry']){
   j.event('REPLY_START',{occasion,welcome:true});j.event('REPLY_FINISH')
 }
 j.event('NEXT_STORY',null,true);
 assert.deepEqual([saved.messages,saved.hits,saved.manual,saved.answers,saved.facts,saved.arrivals,saved.gifts,
   saved.hosts,saved.thanks,saved.welcomes,saved.wraps],[2,1,1,1,1,2,1,2,1,1,1]);
 now+=61000;j.event('AUDIO_ERROR');j.event('HARD_STOP');
 assert.equal(j.current,null);assert.equal(saved.end,now);
 assert.match(nextFocus(saved),/中断/);
 saved.manualData=platformNumbers({viewers:'',likes:'0',watch:'17'});
 const report=makeSummary(saved);assert.equal(report.平台手填.观众总数,null);
 assert.equal(report.平台手填.点赞数,0);assert.equal(report.平台手填['平均观看（秒）'],17);
 assert.throws(()=>platformNumbers({peak:-1}),/非负整数/);
 assert.doesNotMatch(JSON.stringify(report),/不保存|秘密|sku/)
});
test('缺录音暂停计时并入场记，急停后可读取上一场的真实时长',()=>{
 let now=1000,saved;
 const j=journal({now:()=>now,save:v=>{saved=v},library:()=>[saved],format:()=>'story'});
 j.event('STORY_START');now+=7000;j.sample({quiet:false});
 j.event('MISSING_STORY');now+=9000;j.sample({quiet:true});
 assert.equal(j.current.seconds,7);assert.equal(j.low,0);
 assert.match(j.current.alerts.at(-1).message,/缺少录音/);
 j.event('HARD_STOP');assert.equal(j.current,null);assert.equal(j.latest.seconds,7);
 j.event('STORY_START');assert.equal(j.latest.seconds,0)
});
test('监看 · 低电平达到八秒才告警，主动静音、暂停和采样间断各自处理',()=>{
 let t=0;
 const j=journal({now:()=>t,save(){},library:()=>[],format:()=>'story'});
 j.event('STORY_START');
 const step=(seconds,muted=false)=>{for(let i=0;i<seconds;i++){t+=1000;j.sample({muted,quiet:true})}};
 step(7);assert.equal(j.current.quiet,0);
 step(3);assert.equal(j.current.quiet,10);assert.equal(j.current.alerts.length,1);
 step(5,true);assert.equal(j.current.muted,5);assert.equal(j.low,0);
 j.event('PAUSE');step(52);assert.equal(j.current.seconds,15);
 j.event('STORY_START');step(4);t+=6000;step(1);step(5);
 assert.equal(j.current.quiet,10);assert.equal(j.current.minutes.length,2);
 assert.equal(j.current.minutes[1].index,1);assert.equal(j.current.seconds,31)
});
