// Run with Node 22+ and a dedicated output folder. This only reads the listed first-party resources.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const here=dirname(fileURLToPath(import.meta.url)),pub='../app/public/';
const get=(path,encoding='utf8')=>readFile(join(here,path),encoding);
if(!process.argv[2])throw Error('请指定输出目录。');
const dest=resolve(process.argv[2]),site=join(dest,'web');
if(dest===here||site===here)throw Error('请在源码目录外生成。');
await mkdir(site,{recursive:true});
const modules=[pub+'picture.mjs',pub+'framing.mjs',pub+'lights.mjs',pub+'frame-pack.mjs',pub+'editor-effects.mjs',pub+'frame-editor.mjs','lake.mjs','icons.mjs','platforms.mjs','audio.mjs','record.mjs','whip.mjs','phone.mjs','mobile.mjs'];
const scores={};
for(const key of ['waterlight','lantern','sundown']){
 const mp3=await get(pub+'music/'+key+'.mp3',null);
 scores[key]='data:audio/mpeg;base64,'+mp3.toString('base64')
}
const css=await get(pub+'frame-editor.css')+'\n'+await get('mobile.css');
const code=(await Promise.all(modules.map(m=>get(m)))).join('\n;\n')
 .replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'')
 .replace(/^const musicPath=.+;$/m,()=> 'const musicPath=key=>tracks[key];');
if(!code.includes('key=>tracks[key]'))throw Error('请刷新打包用的配乐入口。');
// Bundled modules share one scope. Classic script parsing silently replaces an earlier function of the same name.
const functions=new Set();
for(const [,name] of code.matchAll(/^(?:async )?function\s+(\w+)\s*\(/gm)){
 if(functions.has(name))throw Error('手机导播合并时出现同名函数 '+name);
 functions.add(name)
}
new vm.Script(code);
const html=(await get('index.html'))
 .replace(/<link rel="stylesheet".+\n<link rel="stylesheet".+/,()=>'<style>'+css+'</style>')
 .replace('<script type="module" src="./mobile.mjs"></script>',()=>'<script>\n(()=>{\n"use strict";\nconst tracks='+JSON.stringify(scores)+';\n'+code+'\n})();\n</script>');
if(html.includes('src="./mobile.mjs"')||html.includes('rel="stylesheet"'))throw Error('仍有外部资源。');
const standalone=html.replace(/^<link rel="(manifest|apple-touch-icon)".+\n/gm,'').replace("if(navigator.serviceWorker&&location.protocol==='https:')","if(false)");
const userScript=(await get('iphone.mjs')).replace('"__EMBEDDED_NIGHTDESK__"',()=>JSON.stringify(standalone));
new vm.Script('(async()=>{'+userScript+'})');
const packaged={always_run_in_app:true,icon:{color:'teal',glyph:'moon'},name:'NightDesk 手机导播',script:userScript};
await writeFile(join(dest,'NightDesk.html'),standalone);
await writeFile(join(dest,'NightDesk.scriptable'),JSON.stringify(packaged));
await writeFile(join(site,'index.html'),html);
const hash=createHash('sha256').update(html);
for(const file of ['app.webmanifest','icon-192.png','icon-512.png']){
 await copyFile(join(here,file),join(site,file));
 hash.update(await get(file,null))
}
const id=hash.digest('hex').slice(0,14);
const sw=(await get('sw.js')).replace('BUILD_ID',id);
new vm.Script(sw);
await writeFile(join(site,'sw.js'),sw);
await copyFile(join(here,'../LICENSE'),join(dest,'LICENSE'));
await copyFile(join(here,'README.md'),join(dest,'README.md'));
console.log('NightDesk Mobile',id,Buffer.byteLength(standalone),'bytes');
