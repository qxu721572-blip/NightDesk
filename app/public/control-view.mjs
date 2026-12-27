// Only static markup and local line art. All room, programme and viewer text is assigned via textContent.
const paths={
 moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM14 5v6m4-9v12m4-8v4',
 studio:'M4 4h6v9H3V5a1 1 0 0 1 1-1Zm10 0h6a1 1 0 0 1 1 1v4h-7ZM3 17h7v3H4a1 1 0 0 1-1-1Zm11-4h7v6a1 1 0 0 1-1 1h-6Z',
 list:'M4 6h16M4 12h9M4 18h8m4-5 5 3.5-5 3.5Z',
 box:'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0 4h18',
 cue:'M5 3h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-4l-3 3-3-3H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h10M7 12h6',
 book:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14',
 face:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
 layers:'m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
 sliders:'M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10M8 4h4v4H8zm6 6h4v4h-4zm-8 6h4v4H6z',
 monitor:'M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm7 13v4m-4 0h8',
 shots:'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2ZM3 9h18M6 3l4 6m3-6 4 6m-7 0v12',
 sparkle:'M10 3c0 6 3 9 8 9-5 0-8 3-8 9 0-6-3-9-8-9 5 0 8-3 8-9Zm9-1v6m-3-3h6m-3 11v5m-2.5-2.5h5',
 chart:'M4 3v17h17M9 15v-4m5 4V6m5 9V9',
 back:'m9 5-7 7 7 7m-7-7h13q6 0 6 6v2',
 camera:'M3 7q0-2 2-2h9q2 0 2 2v10q0 2-2 2H5q-2 0-2-2Zm13 3 5-3v10l-5-3',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-4 0h8',
 chat:'M5 19H4a2 2 0 0 1-2-2V6q0-2 2-2h16q2 0 2 2v11q0 2-2 2h-9l-5 3v-3ZM7 10h.1m4.9 0h.1m4.9 0h.1',
 flag:'M5 22V4c6-4 9 4 15 0v11c-6 4-9-4-15 0',
 record:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-6 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 meter:'M3 10v4m4-8v12m5-16v20m5-14v8m4-6v4',
 wave:'M2 13h5l3-9 4 16 3-10 2 3h3',
 arrow:'M5 12h14m-6-6 6 6-6 6',
 chevron:'m9 6 6 6-6 6',
 add:'M5 12h14M12 5v14',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 menu:'M3 6h18M3 12h18M3 18h18',
 check:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6Zm-4 10 3 3 5-6',
 live:'M4.5 5a10 10 0 0 0 0 14m15 0a10 10 0 0 0 0-14M8 8a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8m-1.8 4a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 1 1 4.4 0Z',
 music:'M10 17V5l10-2v12M10 9l10-2M10 17a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Zm10-2a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Z',
 settings:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16'
};
const icon=name=>`<svg aria-hidden="true" class="ndIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
export {icon};
const slot=id=>`<i data-slot="${id}"></i>`;
const open=(key,content,style='')=>`<button type="button" data-open="${key}" class="${style}">${content}</button>`;
const nav=(title,rows)=>`<section><h3>${title}</h3>${rows.map(([id,image,label])=>open(id,icon(image)+label)).join('')}</section>`;
const routes=[
 ['Cam','camera','虚拟摄像头','airDelivery'],['Mic','mic','虚拟麦克风','airDelivery'],
 ['Scene','shots','镜头导播','showShots'],['Auto','sparkle','互动回应','airRules'],
 ['Mark','flag','AI 标识','airMark'],['Rec','record','本机录制','airOutput']
];
const links=routes.map(([key,image,label,target])=>open(target,`<i>${icon(image)}</i><span>${label}<b id="nd${key}"></b></span><em></em>`,'ndRoute')).join('');
const emptyArt=`<svg aria-hidden="true" width="112" height="85" viewBox="0 0 112 85" fill="none">
 <ellipse cx="55" cy="73" rx="34" ry="4" fill="#eeeae3"/>
 <path d="M20 38C7 4 89-9 94 38c14 43-80 47-74 0Z" fill="#faf1e7"/>
 <g stroke="#dcac8d" stroke-width="1.4" stroke-linejoin="round"><path d="M44 25q0-8 9-8h27q9 0 9 9v15q0 8-9 8h-2l1 10-14-10H53q-9 0-9-8Z" fill="#ffd6bf"/>
 <path d="M25 35q0-9 10-9h28q9 0 9 9v16q0 9-9 9H46L31 70l1-11q-7-1-7-8Z" fill="#fffdf8"/>
 <path d="M91 7v10m-5-5h10M13 46v7m-3.5-3.5h7" stroke-linecap="round"/></g>
 <g fill="#f27247"><circle cx="39" cy="43" r="2.5"/><circle cx="49" cy="43" r="2.5"/><circle cx="59" cy="43" r="2.5"/><circle cx="29" cy="13" r="2"/><circle cx="97" cy="45" r="1.5"/></g>
</svg>`;

export const rail=`<aside id="ndRail" class="ndUi" aria-label="控制台导航">
 <div class="ndBrand"><i>${icon('moon')}</i><span>NightDesk<small>夜读电台</small></span><button id="ndCloseMenu" aria-label="收起导航">×</button></div>
 <button id="ndRoom" data-open="airLook"><i>${icon('face')}</i><span><strong id="ndHost"></strong><small id="ndRoomName"></small></span>${icon('chevron')}</button>
 <nav aria-label="直播工具">
  ${nav('工作区',[['current','live','直播控制台'],['studioQueue','list','节目单'],['studioAsset','box','导入素材']])}
  ${nav('直播制作',[['faceStudio','face','换脸与口型'],['quickLayout','layers','画面布局'],['airRules','chat','互动规则']])}
  ${nav('直播管理',[['airOutput','monitor','输出与录制'],['studioServices','sparkle','AI 配置'],['studioReview','chart','场次复盘']])}
 </nav>
 <div class="ndBase">${open('layout',icon('settings')+'原工作台','ndOld')}${open('airBack',icon('back')+'返回备播')}</div>
</aside>`;
export const top=`<div id="ndTop" class="ndUi">
 <button id="ndMenu" aria-label="展开导航" aria-expanded="false" aria-controls="ndRail">${icon('menu')}</button>
 <div id="ndTitle">
  <h1>直播控制台</h1><span id="ndState" class="ndPill"></span>
  <span id="ndEngine" class="ndPill"></span><time id="ndTime"></time>
  <div class="ndRun">${open('check',icon('check')+'播前检查','ndPlain')}${open('airDelivery',icon('camera')+'<span>虚拟设备<small id="ndEncoderClock" hidden></small></span>','ndPlain')}
  <button id="ndPlay" type="button"></button></div>
 </div>
 ${slot('panic05')}
</div>`;
export const previewHead=`<div class="ndPreviewTitle ndUi">
 <h2>${icon('monitor')} 节目预览</h2>
 <div id="ndAspect" role="group" aria-label="画幅"><button data-aspect="portrait">竖屏</button><button data-aspect="landscape">横屏</button></div>
</div>`;
export const previewFoot=`<div id="ndTrackDock" class="ndUi">
 <div id="ndBar"><span id="ndPicture"></span>
 <button id="ndTrackToggle" aria-controls="ndTracks" aria-expanded="false" title="素材进度与镜头控制">素材</button>
 ${open('quickLayout',icon('layers')+'布局')}${open('showShots',icon('shots')+'导播')}</div>
 <section class="ndPanel" id="ndTracks" aria-label="当前画面与素材">
  <div class="ndRow"><h2>素材进度</h2>${open('showShots','<span id="ndShot"></span>'+icon('chevron'),'ndLink')}</div>
  ${slot('playClocks')}${slot('bedPosition')}
  <div class="ndRow ndTrackOps">${slot('shotLock')}${slot('sceneForward')}${open('airLook','换画面')}</div>
 </section>
 </div>
 <div id="ndMix" class="ndUi ndPanel">
  <div class="ndRow"><h2>${icon('meter')} 节目声音</h2>${slot('studioDb')}${open('studioMix','混音'+icon('chevron'),'ndLink')}</div>
  ${slot('studioPeak')}
  <div id="ndSliders"><label for="studioStory">人声</label>${slot('studioStory')}${slot('studioStoryValue')}
   <button id="ndBed" data-open="airMusic" aria-label="选择伴奏">伴奏${icon('chevron')}</button>${slot('bedVolume')}${slot('bedVolumeValue')}</div>
  <div class="ndSoundKeys">${slot('airMonitor')}${slot('airMute')}</div>
 </div>`;
export const flow=`<section id="ndFlow" class="ndUi" aria-label="节目与控制">
 <section id="ndNow" class="ndPanel">
  <div class="ndRow"><h2><i class="ndPulse"><i></i><i></i><i></i><i></i></i>当前节目</h2><span id="ndSeq"></span>${open('studioQueue','节目单'+icon('chevron'),'ndLink')}</div>
  <input type="file" id="ndFiles" multiple hidden aria-label="同时选择节目声音、动作视频和照片">
  <div id="ndEmpty">
   <button id="ndDrop" type="button">${icon('box')}<strong id="ndEmptyTitle"></strong><span id="ndEmptyHelp"></span></button>
   <button id="ndDemo">用随附录音试播 ${icon('arrow')}</button>
  </div>
  <div id="ndPlaying" hidden>
   <h3 id="ndStory"></h3><p id="ndCaption"></p>
   <div class="ndTrack"><div class="ndProgressLine">${slot('airProgress')}<div id="ndCuts" aria-hidden="true"></div></div><span id="ndProgress"></span></div>
   <div class="ndTiming"><span id="ndElapsed"></span><button id="ndParts" title="查看节目分段与可插话停顿"><span id="ndPause"></span>${icon('chevron')}</button></div>
  </div>
  <div class="ndLine">${slot('line05')}</div>
  <div id="ndPrepare" hidden>
   <button id="ndPresenter" aria-haspopup="dialog">${icon('face')}<span id="ndPresenterName">换脸与口型</span></button>
   <button id="ndLaunch" aria-haspopup="dialog">开播确认 ${icon('arrow')}</button>
  </div>
  <div class="ndOps">${slot('airTake')}${slot('airAway')}${open('airCue','口播台','ndPlain')}</div>
 </section>
 <div class="ndStats">
  <div><span id="ndDurationTitle">本场播出</span><strong id="ndDuration"></strong></div>
  <div><span title="本次接入后收到的新留言，包含播放前收到的留言">接入留言</span><strong id="ndMessages"></strong></div>
  <div><span title="本次接入中完整播完的观众回答">已接话</span><strong id="ndAnswers"></strong></div>
 </div>
 <section id="ndPipes" class="ndPanel">
  <div class="ndRow"><h2>运行状态</h2>${open('airWatch','<span id="ndWatchLabel">播出监看</span>'+icon('arrow'),'ndLink')}</div>
  <div class="ndRoutes">${links}</div>
 </section>
</section>`;
export const inbox=`<section id="ndInbox" class="ndPanel ndUi">
 <div class="ndRow"><h2>${icon('chat')} 现场互动</h2>${slot('airPanel')}</div>
 <div id="ndFilters" role="group" aria-label="消息筛选">${slot('ndAll')}${slot('ndWaiting')}${slot('ndSpoken')}<button aria-pressed="false" id="ndJournal">场记</button></div>
 <div id="ndStream">
  <div id="ndNoMessages">${emptyArt}<strong id="ndInboxTitle"></strong><p id="ndInboxText"></p></div>
  ${slot('airRows')}
  <ol id="ndEntries" hidden aria-label="本机场记"></ol>
 </div>
 <div class="ndReader"><span id="ndChatState" class="ndPill"></span>${slot('airSuspend')}</div>
 <div id="ndTools" class="ndRow">
  <div role="group" aria-label="接话工具"><button id="ndPhrases" aria-pressed="true" aria-controls="ndLines">原声短句</button><button id="ndTryReply" aria-pressed="false" aria-controls="ndReply">本机试答</button></div>
  ${open('airSkills','中控技能'+icon('chevron'),'ndLink')}${open('airFacts','资料库'+icon('chevron'),'ndLink')}
 </div>
 <div class="ndReply" id="ndReply" hidden>
  <div class="ndAsk">${slot('studioAsk')}${slot('studioTry')}</div>
  ${slot('studioMatch')}${slot('studioAnswer')}
 </div>
 <div id="ndLines">${slot('shortcuts05')}</div>
</section>`;
