// The model may propose exactly one of these actions. Execution stays in the main desk.
export const intervals=[1,3,5,10,15,20,30,60];
export const pages={
 materials:'素材库',roles:'数字人形象',chat:'实时弹幕',welcome:'定时欢迎',scripts:'话术与规则',
 services:'回复与配音',window:'节目画面',rooms:'房间管理',audio:'混音',output:'输出与录制',
 save:'节目备份与恢复',health:'试播体检',channels:'采集指南',assistant:'助手 API 设置'
};
export const settings={
 'mark-on':'开启 AI 标识','mark-off':'关闭画面内的 AI 标识','captions-on':'开启字幕','captions-off':'关闭字幕',
 'mute-on':'设为总静音','mute-off':'取消总静音',pause:'暂停节目',
 'host':'改为主讲','listen':'改为陪听','portrait':'改为竖屏 9:16','landscape':'改为横屏 16:9',
 'welcome-off':'关闭定时欢迎','welcome-on':'开启定时欢迎',
 ...Object.fromEntries(intervals.map(n=>['welcome-'+n,'开启定时欢迎，每 '+n+' 分钟一次']))
};
export const drafts={story:'故事草稿',greeting:'欢迎语草稿',reply:'回复草稿'};
export const actions={none:'只回答',...Object.fromEntries(Object.entries(pages).map(([k,v])=>['go-'+k,'打开'+v])),...settings,...drafts};
export const symptoms={
 节目:['待机','播放中','暂停','已结束','接管或急停','播放异常'],
 故事:['未就绪','原声视频','音频'],形象:['仅布景','插画','照片','动作视频'],
 弹幕:['未接入','选取范围','仅看留言','本机自动','在线自动'],
 声音:['总静音','未静音'],节目窗:['已打开','未打开'],
 欢迎:['关闭',...intervals.map(n=>n+'分钟')],画面:['纯画面','含标识','含字幕','标识和字幕'],
 回复:['等待停顿','暂停互动','空闲']
};
export function privateInput(value){
 return /(?:sk[-_]|gh[pousr]_|github_pat_|AIza|Bearer\s+|brz_|AKIA|xox[baprs]-)[\w./+=-]{6,}|[\w+/=-]{35,}|(?:密码|密钥|验证码|口令|api\s*key)\s*[:=：]\s*\S+|(?:https?:\/\/|www\.)\S+|1[3-9]\d{9}|\b[\w.+-]+@[\w.-]+\.\w+/i.test(value)
}
