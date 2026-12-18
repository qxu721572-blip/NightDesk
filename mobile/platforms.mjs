const platforms={
 wx:['微信视频号','从微信的视频号开播页选择获准的直播形式。若只有摄像头入口，不能直接选本页。获准外部推流的账号，可在视频号助手获取该场的地址和密钥。','视频号助手','https://channels.weixin.qq.com/'],
 dy:['抖音','打开抖音的开直播页或官方直播伴侣 App。查看当前直播类型是否允许屏幕采集和设备声音。仅有手机摄像头权限时，本页无法直接发出节目。','抖音直播伴侣','https://streamingtool.douyin.com/docs/guide_d3z4b8of'],
 bili:['哔哩哔哩','从哔哩哔哩 App 的直播入口开播。按实际获准分区选择可用的屏幕采集，或在直播中心查看外部推流资格。','哔哩哔哩开播说明','https://www.bilibili.com/blackboard/era/OuVFAGGnFeJyhQmS.html']
};
const guides=[['手机屏幕采集','https://guide.prismlive.com/mobile/guides/features/screencast/using-screencast'],['自定义 RTMP','https://guide.prismlive.com/mobile/guides/streaming/rtmp/using-custom-rtmp'],['iPhone · Moblin','https://github.com/eerimoq/moblin'],['安卓 · Vivid','https://github.com/thoser666/Vivid']];
export function platformGuide(key,area,links){
 const [name,guide,text,url]=platforms[key];
 const h=document.createElement('h2'),p=document.createElement('p');
 h.textContent=name+'开播';p.textContent=guide;area.replaceChildren(h,p);
 links.replaceChildren(...[[text,url],...guides].map(([title,href])=>{
   const a=document.createElement('a');a.textContent=title+' ↗';a.href=href;a.target='_blank';a.rel='noreferrer noopener';
   return a
 }))
}
