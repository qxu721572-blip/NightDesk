// Local benchmark, never sends screen data off this machine.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {createListener} from '../listener.mjs';
import {tmpdir} from 'node:os';
const {chromium}=createRequire(import.meta.url)(process.env.STORY_PLAYWRIGHT);
const root=process.env.ND_PROOF||tmpdir();
const names='山月 晚风 星河 小鱼 云舟 知夏 木木 阿宁 圆圆 青柠'.split(' ');
const comments='想听雨声 主播声音真好听 今天工作好累啊 晚安大家 这个故事叫什么名字 睡不着怎么办 小猫好可爱 你是机器人吗 谢谢主播陪伴 明天还播吗 刚来，讲到哪了 外面下雨了，好安静 主播晚上好 狐狸后来怎么样了 能不能讲慢一点 喜欢这个声音 我先睡了，好梦 这本书哪里能买到 听着听着就困了 窗外的月亮好圆 今晚讲几个故事呀 第一次来，很喜欢 背景音乐真舒服 孩子也在听 再讲一个吧 好想去海边 冬天最适合听故事 小王子讲过吗 声音好温柔 真的很治愈'.split(' ');
const browser=await chromium.launch({headless:true,executablePath:process.env.STORY_CHROME,args:['--no-first-run','--disable-background-networking','--mute-audio','--disable-sync','--disable-gpu']});
const page=await browser.newPage();
const fixtures=await page.evaluate(({comments,names})=>{
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d');canvas.width=480;canvas.height=520;
 const cases=[];
 for(const size of [15,17,19,22,24]){
   g.font=size+'px Microsoft YaHei';g.textBaseline='top';
   for(let n=0;n<(size===24?2:23);n++){
     g.fillStyle='#201f1f';g.fillRect(0,0,480,520);
     const texts=size===24?['山月来了','轻风进入了直播间','小明送出玫瑰 ×1','灯火：送出玫瑰x1','月光：好想听故事','阿宁：你是机器人吗','小王：欢迎大家','云舟：你好啊']:comments.slice(n,n+8);
     for(const [i,line] of texts.entries()){
       const top=30+((n+8)*3)%7+i*size*2.1,who=size===24?'':names[(n+i)%10]+'：';
       g.fillStyle='#79d5ec';g.fillText(who,14,top);g.fillStyle='white';g.fillText(line,16+g.measureText(who).width,top);
     }
     cases.push({size,n,texts,png:canvas.toDataURL().split(',')[1]});
   }
 }
 return cases
},{names,comments});
await browser.close();
const han=s=>s.normalize('NFKC').replace(/[^\u4e00-\u9fff]/g,'');
const list=process.argv[2]==='quick'?fixtures.filter(f=>f.n<2):fixtures;
for(const file of (process.argv[2]==='rapid'?['reader/RapidReader.exe']:['MessageReader.exe','reader/RapidReader.exe'])){
 // Feed each real OCR result to the production listener without the latency cutoff.
 let now=0,observed;
 const device={handle(op){if(op==='read')return observed},dispose(){}};
 const reader=createListener({device,clock:()=>now,frame:()=>({})});await reader.handle('startReader',{mode:'review'});
 const child=spawn(resolve(file),['--names'],{windowsHide:true,stdio:['pipe','pipe','inherit']});
 const lines=createInterface({input:child.stdout,crlfDelay:Infinity});const results=[];
 try{
 for(const f of list){
   const data=Buffer.from(f.png,'base64'),len=Buffer.alloc(4);len.writeUInt32LE(data.length);
   const start=performance.now(),next=once(lines,'line');
   child.stdin.write(len);child.stdin.write(data);
   const [response]=await next;
   if(!response.startsWith('OK '))throw Error('OCR failed '+response.slice(0,55));
   const ms=Math.round(performance.now()-start);
   const rows=Buffer.from(response.split(' ')[2],'base64').toString('utf8').split('\n').filter(Boolean);
   const cells=rows.filter(t=>/^\d/.test(t)).map(r=>r.split('\t'));
   const texts=cells.map(c=>c[1]);
   observed={messages:texts,bands:cells.map(c=>c[0].split(',').map(Number)),lines:Number(response.split(' ')[1])};
   now+=1000;
   if(f.n===0)await reader.handle('reframe');
   const {first,rows:newRows}=await reader.handle('read',data);
   const given=f.texts.map(han),old=given.slice(0,-1);
   const fresh=first?[]:newRows.map(item=>han(item.text));
   const repeats=fresh.filter(s=>old.includes(s)).length;
   const good=fresh.includes(given.at(-1));
   const extra=fresh.filter(s=>!given.includes(s)).length;
   const missed=f.texts.filter(t=>!texts.some(g=>han(g)===han(t)));
   const rawWrong=texts.filter(t=>!f.texts.some(g=>han(g)===han(t)));
   results.push({size:f.size,n:f.n,ms,repeats,good,extra,ok:f.texts.length-missed.length,missed,rawWrong,texts});
   if(f.n===0&&f.size===24)console.log(file,'join and gift rows',rows.filter(t=>/^(join|gift)\t/.test(t)).length);
 }
 for(const size of [15,17,19,22]){
   const arr=results.filter(t=>t.size===size),t=arr.map(t=>t.ms).sort((a,b)=>a-b);
   console.log(file,size,'exact',arr.reduce((sum,r)=>sum+r.ok,0),'/',arr.length*8,'incorrect',arr.reduce((sum,r)=>sum+r.rawWrong.length,0),'previous-as-new',arr.reduce((sum,r)=>sum+r.repeats,0),'other-unexpected',arr.reduce((sum,r)=>sum+r.extra,0),'new-detected',arr.filter(r=>r.good).length,'/',arr.length-1,'p50',t[Math.floor(t.length*.5)],'p95',t[Math.floor(t.length*.95)]);
 }
 await writeFile(resolve(root,'bench-'+(file.includes('RapidReader')?'rapid':'windows')+'.json'),JSON.stringify(results,null,1));
 }finally{child.stdin.end();lines.close();child.kill();reader.dispose()}
}
