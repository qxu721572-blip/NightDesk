// Launched on an isolated Win32 desktop by WindowQA. No visible-desktop fallback.
import {writeFileSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {format} from 'node:util';
import {requireTestDesktop} from './private-window.mjs';

const file=join(tmpdir(),'NightDesk-WindowQA.log');
writeFileSync(file,'Private desktop verification\n');
console.log=(...parts)=>appendFileSync(file,format(...parts)+'\n');
console.error=console.log;
try{
 requireTestDesktop();
 const name=process.env.STORY_WINDOW_CASE;
 if(name==='video')await import('./video-program.mjs');
 else if(name==='douyin'){process.argv.push('--show-window');await import('./douyin.mjs')}
 else if(['scenes','modes','interaction'].includes(name)){
   process.argv.push('--'+name);await import('./workbench.mjs')
 }else throw Error('Unknown test')
}catch(e){console.error('Failed',e.stack?.slice(0,1700));process.exitCode=1}
