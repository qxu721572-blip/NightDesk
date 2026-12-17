// SHA-256 pins for the published Windows build. Do not trust hashes from an imported pack.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {PublicError} from './assist.mjs';

export const ocrFiles={
 "Microsoft.ML.OnnxRuntime.dll": "38c2d0211c9fa9d95a97f9ea1a944f6925bdbad59c894d3094502fdaa107d225",
 "onnxruntime_providers_shared.dll": "7a71dbee513692aeb0bd2346a50ae0edd28c8b34defc17254605a29e81c60569",
 "onnxruntime.dll": "7788f3f38e9a339003f7d7e1bf47f928287cf409bb5273273149e1282fbf503f",
 "PP-OCRv6_det_small.onnx": "090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f",
 "PP-OCRv6_rec_small.onnx": "6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884",
 "RapidReader.exe": "f8049f1f286ef1ae357e0d0f8d08a52106c40e6f5099459134e64d6e7601f880",
 "System.Buffers.dll": "c65fff603b283dc966d1a8b730c11d5e5e750e8021bd24640612f6cc3f2c6fb7",
 "System.Memory.dll": "11590d8bb3b12f29f4202b3ef8593229a5cd6debb61e76cba9ac5493a82ee382",
 "System.Numerics.Vectors.dll": "17924e5dc87e0d6229d2dd0bcfc1fdfabd820901b13a68baa89fcb80c4d1a67f",
 "System.Runtime.CompilerServices.Unsafe.dll": "bfc8f02a96934786ca5a0514a3b657021c12542e215e94b78fdcc74bfeffe3d3"
};
export const cpuFiles={
 "ggml-base.dll": "05a93d7aa3104cbacc3655250dd63c3bea7e5b761621fe84d62d6a69ee7852b4",
 "ggml-cpu-alderlake.dll": "55de057235b0e1988366c31411fb8d4ed3c87b8d59d64ddea788dff584dddeea",
 "ggml-cpu-cannonlake.dll": "52c457be3d12af4b676c412d97494335268cc29f85c43a37d543d0bf108f07cf",
 "ggml-cpu-cascadelake.dll": "7830971aed8f2f3946b0e157eef17bc65e9f228365f56b71f2f605ccfa09f29a",
 "ggml-cpu-cooperlake.dll": "88a5a82388447ed96abc2cb74960f27ca38248754e3b22a4e03d7563028946b3",
 "ggml-cpu-haswell.dll": "9f970584209c9c1ac3a01f9fcc14b62b42fb01ffd95e379ce1adfdeb2b10f942",
 "ggml-cpu-icelake.dll": "c5b1f01b5cf8dd26cbcf4dd61150a1a5f79722647bd48fe3070b33d2d5d54091",
 "ggml-cpu-ivybridge.dll": "9a6d2501fac0fca604c93a1aea9b7114534671831faf7902a3e255703b70503e",
 "ggml-cpu-piledriver.dll": "2ebcb04403ce80aa61a1fe7238c6228c5d00551f43d8e99fa67d4c39b8725165",
 "ggml-cpu-sandybridge.dll": "62205937b2eee074fa22b2cc1b124138609592b9fd3942006ee4d98359ca6e0c",
 "ggml-cpu-sapphirerapids.dll": "017f11faeab9a478ce9042a6c4076cfc53691d0c455272c3e3c881d0b8b2d6c2",
 "ggml-cpu-skylakex.dll": "d38301cd8f90a38e1fa864c4f915d77bc80609862c5793bb790d9d95a2d81e04",
 "ggml-cpu-sse42.dll": "f9dc5eb7db8bd489346a9789c7049aba18526bcade3006635f96628d183613cc",
 "ggml-cpu-x64.dll": "5ddb48cdf5858c36017059cdf01d88b79647bc11d474aa8ad351e2e4a4a4688a",
 "ggml-cpu-zen4.dll": "0d7c07e482dc7d57889d5e91803f45d111b60ee37b0462c025cc5f42337436bc",
 "ggml.dll": "2d5e54434b1cf940f00b83b1ef9c147ee371a038ffb087f74d8fe9ede052dcaa",
 "libomp.dll": "1e4222f195d84e7355109d778e751dfe3c085e42c947f7fe3d7853181329dd40",
 "llama-common.dll": "46fa89ce156c68ef50ae1a52037ee20a63c83f04c1796b2b8e1043211193a8cf",
 "llama-completion-impl.dll": "faef6e49b936cf61b244f424deeb7e74167e470d4883fbfc42bf345826878754",
 "llama-completion.exe": "1c8f9989c85f7afd709427ac63a4a50429a6128b9f25e367345d79f23fbe2149",
 "llama.dll": "137ab0a8f5678dc49f94856a7048153e9fd4c2a2bec311b1341244821a5d6f7b",
 "mtmd.dll": "2ccc8be436594631476653fa7029e27831bbf6f85b84a9eeb0024cd3148a4c99"
};
export const models={
 '0.5b':{file:'qwen2.5-0.5b-instruct-q4_k_m.gguf',bytes:491400032,sha:'74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db'},
 '1.5b':{file:'qwen2.5-1.5b-instruct-q4_k_m.gguf',bytes:1117320736,sha:'6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'}
};
const checked=new Map();
export async function verifyFiles(root,files,signal){
 for(const [filename,sha] of Object.entries(files)){
   signal?.throwIfAborted();
   const url=new URL(filename,root);
   let info;
   try{info=await stat(url)}catch{throw new PublicError('本机组件不完整，缺少 '+filename+'。',503)}
   const stamp=[sha,info.size,info.mtimeMs,info.ctimeMs,info.ino].join(':');
   if(checked.get(url.href)===stamp)continue;
   const hash=createHash('sha256');
   for await(const bytes of createReadStream(url,{signal}))hash.update(bytes);
   if(hash.digest('hex')!==sha)throw new PublicError(filename+' 校验未通过，请重新解压原始组件。',503);
   checked.set(url.href,stamp)
 }
}
export function desktopEnv(){
 const env={};
 for(const k of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramFiles','ProgramData','SystemDrive','ProgramFiles(x86)'])if(process.env[k])env[k]=process.env[k];
 return env
}
