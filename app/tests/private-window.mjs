import {spawnSync} from 'node:child_process';

export function requireTestDesktop(){
 const probe=process.env.ND_WINDOW_PROBE;
 if(!probe||spawnSync(probe,['--verify-desktop'],{windowsHide:true,timeout:4000}).status!==0)
   throw Error('原生窗口验证只允许在隔离测试桌面运行，请用 WindowQA 启动。')
}
