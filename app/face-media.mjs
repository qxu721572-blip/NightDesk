// Per-operation staging. Only the silent MP4 and the decoded portrait may be uploaded.
import {createReadStream} from 'node:fs';
import {stat,open,unlink,rmdir,mkdtemp,mkdir,realpath} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {PublicError} from './assist.mjs';
import {mediaBinary} from './bridge.mjs';

export const maxFile=5_000_000_000;
const sample='4b1979a6e3d0e6c1d406b7145fd4535254ef2cdddada2dd180168efd74aaf65c';
const probeHash='02264dfa4f56baaa31e443ece8aa16d397f6b008200e7fd184d22b9009e75fd3';
const run=promisify(execFile);
function fail(message){throw new PublicError(message,422)}
async function digest(file){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(file))hash.update(chunk);
 return hash.digest('hex')
}
async function first(file){
 const handle=await open(file,'r');
 try{const bytes=Buffer.alloc(12);await handle.read(bytes,0,12,0);return bytes}finally{await handle.close()}
}
export async function workspace(folder){
 if(!/^e:[\\/]/i.test(folder))fail('云端换脸需要 E 盘的控制台工作区。');
 await mkdir(folder,{recursive:true});
 if(!/^e:[\\/]/i.test(await realpath(folder)))fail('云端素材目录必须位于 E 盘。');
 const dir=await mkdtemp(join(folder,'.预制-'));
 return {dir,video:join(dir,'input.mp4'),photo:join(dir,'input.image'),clip:join(dir,'clip.mp4'),
  portrait:join(dir,'portrait.png'),result:join(dir,'result.part'),finished:join(dir,'finished.mp4')}
}
export async function removeFiles(...files){
 for(const file of files)try{await unlink(file)}catch(e){if(e.code!=='ENOENT')throw e}
}
export async function releaseFiles(paths){
 if(!paths)return;
 const {dir,...files}=paths;
 await removeFiles(...Object.values(files));
 await rmdir(dir)
}
async function tools(dir,signal){
 const ffmpeg=await mediaBinary(),probe=join(dirname(ffmpeg),'ffprobe.exe');
 if(await digest(probe).catch(()=>null)!==probeHash)fail('未找到已校验的 FFprobe 9.0.2，无法核对视频时长。');
 const {SystemRoot,WINDIR}=process.env;
 const options={cwd:dir,windowsHide:true,signal,env:{SystemRoot,WINDIR,TEMP:dir,TMP:dir}};
 const flags=['-v','error','-max_alloc','100000000','-protocol_whitelist','file'];
 async function inspect(file,output){
  const header=await first(file);
  if(header.toString('latin1',4,8)!=='ftyp'||header.toString('latin1',8,12)==='qt  ')fail('请使用 MP4 视频。');
  const {stdout}=await run(probe,[...flags,'-f','mov','-show_entries',
    'stream=codec_type,width,height,duration,codec_name:stream_disposition=attached_pic:format=duration','-of','json',file],options);
  const data=JSON.parse(stdout),video=data.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  if(!video)fail('文件没有可用的视频轨。');
  const {width,height}=video,seconds=Number(output?data.format.duration:video.duration??data.format.duration);
  if(!Number.isFinite(seconds)||seconds<=0||!width||!height)fail('无法识别视频时长或尺寸。');
  if(Math.max(width,height)>1920||Math.min(width,height)>1080)fail('云端换脸最高支持 1080P，请先缩小视频。');
  if(output&&(seconds>600||data.streams.length!==1))fail('成片须为不超过 10 分钟的单轨无声视频。');
  return {seconds,width,height,codec:video.codec_name}
 }
 const encode=(input,output)=>run(ffmpeg,['-nostdin','-n','-xerror','-filter_threads','2','-threads','2',...flags,...input,
    '-an','-sn','-dn','-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1','-threads','3',...output],options);
 async function silentClip(video,clip,short){
  const source=await inspect(video,false);
  if(!short&&source.seconds>600)fail('整段不能超过 10 分钟。可以先试前 10 秒。');
  const trim=short&&source.seconds>10;
  const codec=!trim&&source.codec==='h264'?['-c:v','copy']:
   ['-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','16'];
  await encode(['-f','mov','-i',video],['-map','0:V:0',...(trim?['-t','10']:[]),...codec,'-movflags','+faststart',clip]);
  const {seconds,width,height}=await inspect(clip,true);
  const size=(await stat(clip)).size;
  if(!size||size>maxFile)fail('静音片段超出 5 GB，请缩短视频。');
  return {seconds,width,height,size,sourceSeconds:source.seconds}
 }
 return {silentClip,encode}
}
export async function prepareFiles(paths,short,signal){
 const {dir,video,photo,clip,portrait}=paths;
 try{
  if(await digest(video)===sample)fail('随附动作视频仅限本机试播，请换成有云端授权的素材。');
  const header=await first(photo);
  const type=header.readUIntBE(0,3)===0xffd8ff?'mjpeg':header.toString('hex',0,8)==='89504e470d0a1a0a'?'png':'';
  if(!type)fail('云端正脸照片只支持 JPG 或 PNG。');
  const {silentClip,encode}=await tools(dir,signal);
  const clipInfo=await silentClip(video,clip,short);
  await encode(['-f','image2pipe','-c:v',type,'-i',photo],['-frames:v','1','-vf',
    "scale=w='min(1080,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease,format=rgb24",'-update','1',portrait]);
  return {...clipInfo,estimate:(clipInfo.seconds*0.8/60).toFixed(2)}
 }catch(e){
  if(e instanceof PublicError||signal.aborted)throw e;
  fail('本机处理失败。请检查 E 盘空间和文件，使用可播放的 MP4 和清晰的 JPG 或 PNG。')
 }finally{await removeFiles(video,photo)}
}
export async function prepareResult(paths,signal){
 try{
  const {silentClip}=await tools(paths.dir,signal);
  return await silentClip(paths.result,paths.finished,false)
 }catch(e){
  if(signal.aborted)throw e;
  fail('成片无法转换为无声 MP4。请检查 E 盘空间并用任务号核对云端结果，勿重复付费。')
 }finally{await removeFiles(paths.result)}
}
