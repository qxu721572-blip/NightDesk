# 夜读电台 NightDesk 0.5.3 技术交接

**验收范围为本机排练。** 主控用原生 JavaScript，Node.js 在回环地址提供服务。Windows 64 位包内含 Node.js 24.22.0 与许可证、启动器、本机助手的源码及程序和识别组件。无需 npm install。未打包本机配置、密钥、原画或个人录音。启动器和本机助手未做商业签名。

## 0.5.3 本机布景与播控

- local-set.mjs 从本机账户数据目录的「本机布景」读取可选配置。room.json 的 name、id、actor 分别为显示名、背景标识、视频角色标识。wide.png 与 tall.mp4 共用一个背景，需取得主控和操作员凭据才能读取。原角色库必须仍有该角色。cast.ndrole 为布景专用动作，角色导出保持原包。
- 可选 welcomes 顺序存放 archive.mjs 根据原录音及字幕计算的短句标识。第一个用 cast.ndrole 的 welcome 槽，其余用 welcome-2.ndrole 至 welcome-10.ndrole 中的单个 welcome 槽。roles.mjs 沿用清单、文件头与范围请求校验。film.mjs 只把播放中的录音标识交给本机画面，排队顺序与显示字幕不决定配套动作。
- 本机可选的 motion.json 第 3 版和 speech.webp 须与原角色、欢迎顺序、配套动作及横版原图匹配，校验失败会提示并保留旧动作。图片仅由当前主控持操作员凭据请求。切换到纯景或关闭随声口型时释放解码图。个人素材不随代码分发。
- voice-shapes.mjs 在当前人声片段内计算短时能量和频带分布，估计 14 种口型。room-motion.mjs 按角色动作的已显示帧选择位置，讲述和接话跟随人声时钟，欢迎语用预制的说话与闭口两条表情轨。静音只换口型，背景音乐与监听音量不作驱动。该技术不做文字转写、摄像头面捕或任意视频口型重建。
- studio 的 StageFeed 让编辑器、节目画布与输出窗口复用 framing.mjs 的合成。人声表情与原角色在同一图层合成，沿用该层的位置和调色。专用布景、同一角色的导入背景和通用布局分开保存，分别区分横竖屏。随声口型角色的本机录像优先选 VP9，保留已有录制码率和容量限制。编码桥沿用原格式。导出含调色或抠像的布局时使用第 2 版，旧布局仍可读。
- 「本机抠像」目录放在 app 同级。只有 mask-worker.mjs 的策略允许编译本机 WebAssembly，连接限本站。组件文件按固定清单查找，不下载远程模型。person-matte.mjs 让预览和节目共用一项进行中的推理，空闲后回收工作线程。加载失败时保持人物层隐藏，报告错误。
- 监看和复盘按本机播放时钟观察实际动作、配置类别与调色参数。异常开始和解除按次写入提醒。记录中不写入图层名、字幕、短句标识或素材路径。复盘只观察本机，平台观看数据仍需手填。

## 0.5.2 可选语音包

- voice-bank.mjs 启动时从程序外层的固定路径读取一份本机语音包，只保存经校验的短句和音频。公开目录不提供该文件。主控取得索引，按需请求音频。点名走单独的本机票据，普通短句接口不读点名表。
- archive.mjs 根据原包内容指纹替换播放缓冲，保留录音库原件与规则编号。内置欢迎选项使用同一套移除记录。监听器先匹配当前角色，再决定是否需要在线轮次，自动回答仍通过短句审核、冷却和接管检查。

## 0.5.3 新增的运行路径

- 主控由 livemode.mjs 连接口播台、配乐、监听、主持技能和直播中心。skill-plan.mjs 提供栏目、口播解析与声音匹配。skills.mjs 负责空闲排句、相同节目去重和临时托管。附加短句只参加本机排播。API 文字中控与本机模型使用选定栏目的内置指导。主控助手仍单独配置。
- knowledge.mjs 按来源房间保存已核实的问答，向 listener.mjs 提交启用条目，省略来源。两端入口使用 fact-book.mjs 的同一解析器。提问先经求助、隐私、身份与首屏处理，再匹配当前节目和栏目。编辑生效时废止未用的答疑票据。录音命中优先，明示允许的在线配音使用同一轮次预算。节目及栏目与主控心跳一起送到服务端，保持观众画面协议不变。
- insights.mjs 采样 mix.output 节目总线，broadcast-log.mjs 区分接收、选中和正常播完。记录节目活动时间与按自然经过时间划分的分钟窗口。暂停、切篇和静音使用播放器已有事件。记录本机最近十场、最多六十条提醒。只在本机保留计数和手填字段。
- BroadcastAwake.cs 由 desktop.mjs 在播放期间按需启用，标准输入关闭后退出。浏览器与连接断开后按原主控租约释放。应用未修改 Windows 电源计划。mix.mjs 将监听与录制总线分开，sound-desk.mjs 控制独立设备。录制轨信号只说明本机输出。
- tools/render-beds.py 从合成参数制作三条循环配乐。桌面版 public/music 还提供 WSOS 的 CC0 钢琴曲 Quiet Keys，按发布方清单截取一轮并离线编码，来源与制作参数见根目录第三方许可.txt。可选语音包为同一节目配置开场提问时，在对应短句加 cueFor 字段，值是节目标题。每个标题只用一次。

## 运行入口

- app.mjs 持有单份 Radio、Sound、Studio 和主控租约。public/livemode.mjs 管理三种界面与侧栏，air-panel.mjs 呈现待播句和公屏。页面模式只改变显示与布局，始终保留原有 preview 和节目播放器。audition.mjs 在本机录制试播、自动回放并在关闭时撤销临时链接。liveguide.mjs 使用随包的 Driver.js，首次接入以真实授权、选区与识别结果推进。
- public/scene-groups.mjs 管理图片与静音视频的顺序，scenes.mjs 管理换景。纯景模式下原声成片只出声音。预览与节目窗共享当前背景。sound.mjs 对低采样率 PCM WAV 尽量按源采样率解码。已导入的音频仍会解码入内存，多篇长音频会增加总占用。
- public/interaction.mjs 管理进场、闲聊、时段与本场计数。进场点名默认关闭。ReaderRows.cs 与 listener.mjs 只向主控发短时票据。点名使用本机语音，名单以外用通用欢迎语。求助时取消自动互动。local-model.mjs 只为可处理的短留言按次启动 CPU 子进程，不监听端口。local-components.mjs 固定文件大小或 SHA-256，校验在运行前完成。
- 仅在 Windows 桌面测试时使用 tests/WindowQA.cs 和 tests/CheckProgram.cs。前者创建隔离桌面并调用 tests/hosted-test.mjs，后者在启动实际节目窗前核对隔离状态。没有切换输入桌面的步骤。禁止去掉这一检查来复测。具体入口见 [AI 交接索引](../AI交接索引.md)。

## 0.4.2 主控助手和形象库

- 主控的 assistant-panel、assistant-settings 和 assistant-commands 负责交互、服务设置与确认。助手不参与节目帧、手机遥控和自动选评。固定状态枚举与可建议的操作定义见 public/assistant-actions.mjs。网页只用纯文本展示结果，修改设置仍走原有控件。
- 本机服务在 /api/assistant/ 下提供 status、configure、ask 和 forget。验证当前主控身份，配置密钥用独立用途的会话信封传递。助手有独立的 createAssist 实例，独立的主控助手加密存储、请求计数与取消机制。状态和操作者请求不会成为节目文本。直播的 /api/assist/ 不使用助手凭据。
- assistant.mjs 校验问题、状态和模型建议，adapters.mjs 分离助手与直播回答格式。额外验证可在 Windows 的 app 目录运行 tests/assistant-browser.mjs 和 tests/cast-library.mjs，需 Playwright、浏览器和发行包本机组件。助手验证仅在服务商网络层使用模拟响应。
- 移除内置形象后，主控按当前浏览器的移除清单过滤形象和示例视频，「仅布景」可独立渲染预览、节目和录制画面。移除操作保留包内示例。原声视频仍保留片内人物。

## 0.4.1 主控分工

- public/index.html 和 workbench.css 负责桌面三栏、横向队列及小屏折行。app.mjs 装配原播放器、声音、素材库、窗口和专业控制。public/workbench.mjs 管理对话框、来源选择、手动留言和回应进度。节目画面只由角色、场景和指定的画面文字选项组成。
- 故事视频和角色视频分两条路径。前者以 local-story 保存单条原片和时间点，故事包 v1 仅对此类增加 video=true。旧版无法识别新增的故事视频条目，原有录音和角色包的格式保持不变。短片可在本机临时解码音轨定位停顿。超过 96 MiB 或 20 分钟不预解码，手动时间点仍有效。
- public/film.mjs 管理本机原片的对象地址，同一时间只保留当前节目的播放元素。画面用同一个 video 的帧，音轨只经 MediaElementAudioSourceNode 进入故事混音总线。暂停和恢复以 video.currentTime 为准。插话时保留原片位置，角色预览和实际节目都通过同一动作解析选择视频。原片及 DOM 元素不进主控心跳。删除副本和关闭主控释放对象地址。
- public/shelf.mjs 管理拖放、波形和视频封面、图片角色、点击切换、排序及背景音乐。录音与背景音乐共用解码与磁盘事务，按 local-story 与 background-audio 区分，只有前者进入节目队列。public/stills.mjs 校验 JPG 或 PNG 原件并创建本机图片对象，画面传递只引用编号。public/archive.mjs 可读取原第 2 版备份，并支持可选的图片角色和音乐。旧软件不支持含新增字段的备份。
- public/scripts.mjs 负责 TXT 和 CSV 导入、规则优先级、来源限制和动作。public/live.mjs 在首次基线之后挑选本批命中最高优先级的本地规则，使用前核对本机状态、时间和冷却。规则命中由本机执行，不把任意规则文本送入付费接口。未命中才沿用原来的选评凭据与计费限制。切角和故事排队只修改相应的编排，语音沿用原单声道调度逻辑。
- public/rooms.mjs 以账号位和平台标明留言来源。不同房间相同内容不合并。开始识别后固定本次来源，停止后才可换房间。房间标签由主持人选择，不鉴别平台身份。仍为一路真实节目和一个共享窗口。不会代发评论。
- 标签、当前背景音乐、人设备注、专属问候、来源选择、话术和规则保存在浏览器本地。它们和在线密钥均不写入节目备份。视频角色按单独的 .ndrole 包转移。

## 运行路径

- 根目录「启动夜读电台.exe」由 app/NightDesk.cs 构建。它从自身目录寻找 app/runtime/node.exe，工作目录固定为 app，运行 server.mjs --managed。等服务报告就绪再打开本机页面，退出时通过标准输入结束子进程。--self-check 加临时端口可无浏览器验收启停。另有 app/启动故事电台.cmd，可通过 STORY_RADIO_PORT 改备用端口，默认 27634。只绑定 IPv4 127.0.0.1，校验 Host、Origin、同源 JSON 与限量二进制图片、会话令牌和静态文件名单。模型仅走官方预设或操作员明确授权的兼容基址。同一用户的本机进程不属于此安全边界。
- 主控 /：浏览器锁加服务端租约，状态约 175 ms 一次。超过 3.5 s 不再给观看页报在线；12.5 s 超时后清理主控、远程权限和待审请求。刷新轮换令牌，延迟旧页退出不能清掉新会话。栏目和进度保存在该浏览器来源的 IndexedDB / localStorage，不是项目文件夹。
- /stage 只读展示。/remote 用一次性配对码换当前远端权限；2 分钟、最多 5 次、可撤销；不活动超过 30 分钟清空。远端操作携带单调票号，重复合并，2.2 s 过期。只从主控菜单选角色/布景和本地固定主题，绝不包含原始留言与系统密钥。急停不能被其他命令降级；主控自己随时可操作。
- 视频包由 public/rolepack.mjs 定义。索引后存放原始视频。public/movies.mjs 验证首帧并按 4 MiB 分段发送至本机回环服务，roles.mjs 校验主控、动作、偏移、容量与格式。完成后原子改名，在同一用户数据目录保存。播放和导出用临时访问令牌并支持 Range。只取视频画面，原件中的音轨会保留在角色包内。角色包需单独导出。配对端与普通舞台无权获取视频地址。
- /output 不能独自取得画音。只有从主控开出的同源子窗口可取得主控克隆的 MediaStream；窗口中明确启用后切换本地节目监听，关闭恢复。独立本机录制由主控 MediaRecorder 输出 WebM。展示源与媒体源均不是直播推流地址。
- 双路禁用或失联，已解码音频和人工命令仍由本页执行。需要服务的功能包括远控、静音投影、模型拟答、系统合成；原声故事和预录短句没有这些依赖。断开主控页本身不会由后台擅自继续播放。每次刷新/切页均不主动开麦。

## 执行规则

1. public/packs.mjs、storage.mjs、archive.mjs 分开处理角色、场景、故事包 v1 和私人备份 v2。时间戳须递增并完整覆盖每个文件。单条录音无手动编排和字幕时可按各声道 20 毫秒能量窗口找出至少半秒的停顿，在中点标记，最多 120 段。重导保留本机导出的故事编号，缺录音时留住队列和进度。完整备份导出和导入采用相同的 45 MiB 音视频及图片原件、512 MiB 音频解码限制，每篇录音 230 MiB。先校验再用单个添加事务导入，同编号不覆盖。模型、评论、原画与缓存不进备份。
2. core.mjs 的 Radio 只允许一条主讲进度。当前 active.ticket 才能 finish；跳过、急停、接管、切角均使旧回复失效。正常 STORY_FINISH 才跨段；只有允许回应的停顿会插播，未标记篇末不把待播带往下篇。位置来自媒体时钟，按样本边界取整。非用户授权绝不替换原声。
3. director.mjs 和 operator.mjs 允许人工选评、仅发主题或核对后发送一条短留言。仅合并相同内容。可修订本机慧慧及在线语音的待合成文字，服务端更换票据，确认后才合成。过期、错过停顿、换角色、接管和急停时不补播。评论无法触发工具，复盘不含原文。语音耗时从确认算到音轨就绪。
4. sound.mjs、mix.mjs、stagefeed.mjs 将原声和回复接入人声分析。环境、动作音效、陪听旁白和主控监听不驱动嘴型。真人麦克风须显式启用。晚舟、山岚的预制图层在节目画布分层绘制，录制目标为横屏 1280×720 或竖屏 720×1280，30 fps。没有已校验的小璃璃原画时，新环境使用晚舟。小璃璃默认静态，mouth.mjs 只在用户临时提供两张授权透明图时显示口型。主控与静音页通过同源 BroadcastChannel 传递临时图层，不写入本机素材库。
5. trial.mjs：仅接受 0–8 的固定本机句号索引和显式确认；不读取录音、评论或密钥。LocalVoice.exe 由同包 LocalVoice.cs 编译，依赖 Windows .NET System.Speech 与 Microsoft Huihui Desktop（zh-CN）。speech.mjs 启动前比对 SHA-256：591b33f5733a5be9d9b1736b772f8d8cdff90e5210af79716827103828be7e47。无命令参数，无 SSML，直接通过匿名管道接收短文本并返回单声道 PCM WAV。编译产物未作商业签名。不要为此修改系统防护或执行策略。
6. 源工程本机授权试音仅通过可选 sample-folder.local.txt 指向的固定九条哈希校验文件；lili-image.local.txt 指向已锁定原画，浏览器也可以独立校验。同名不同内容拒绝。发布包故意没有这两个路径文件。录制结果会包含当前画面中实际展示的形象与节目音轨，不能当匿名日志分发。

## 可选模型

- public/routes.mjs 定义服务目录、域名与字段格式。public/wizard.mjs、onboard.mjs 提供单页快捷配置与保留的自由搭配向导。director.mjs 的费用确认不会暂停主控心跳。服务端校验字段和修订号。仅改一路时另一条路不接受新配置，取消不覆盖旧配置。计数按进程和通道累计。
- public/keys.mjs 在主控页把遮挡输入框中的密钥以 WebCrypto RSA-OAEP（3072 位，SHA-256）加密给本次服务进程。标签绑定操作者、配置版本、动作、配置与输入项。server.mjs 在主控鉴权后交由 session.mjs 解封。密钥不出现在命令行、请求 URL、回执、浏览器存储、备份或日志中。输入、解密和实际 HTTPS 请求仍在受信任进程的内存里处理。无法保证对垃圾回收堆逐字节擦除。请保护操作系统账户、浏览器和剪贴板。
- 生产启动器为 createAssist 传入 installedVault()。记住时，LocalVault.exe 通过匿名管道接收数据，使用 ProtectedData.CurrentUser 保护当前路线、服务选项及密钥，临时文件先加密再同目录替换。主控从版本文件夹旁「夜读电台本机数据」的当前用户目录读取 services.dpapi。首次可从同级旧版或「旧版归档」按 0.3.3、0.3.2 顺序读取，加密保存后启用。显式清除会写标记，防止再次沿用。打开已记住的服务不会自动试用或发送内容。切换、退出与清除分开处理。损坏或其他账户的文件不覆盖，须显式清除才可重新保存。网络、配对与模型仍有独立权限检查。参考 [Microsoft DataProtectionScope](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.dataprotectionscope?view=netframework-4.8.1)。
- assist.mjs 校验主控、操作证明、同源与费用确认后调用 adapters.mjs。文字发送预设主题、角色和可选的已审核短留言，校验 JSON 的 line 与 action。语音只读本次票据对应的短句。试写和试听走 test 路径，不获得待播票据。授权与内容、服务商及配置修订号绑定，没有静默换服务。
- OpenAI /v1/chat/completions、Gemini /v1beta/openai/chat/completions 用 JSON schema；DeepSeek /chat/completions 关闭思考，百炼北京 /compatible-mode/v1/chat/completions 和自定义 Chat 走 JSON 对象。每种请求只发送该服务的选项。自定义中控地址仅接受显式确认的公网 HTTPS 域名及 /v1、/api/v1 或 /openai/v1 基址；路径为空补 /v1。不兼容任意 API 聚合接口。
- 语音：百炼北京 qwen3-tts-flash 只解析以 stop 结束的 SSE 内嵌 PCM，不下载返回 URL。Azure Speech 向区域端点发 SSML，Ocp-Apim-Subscription-Key 头、raw-24khz-16bit-mono-pcm。ElevenLabs 使用 xi-api-key、/v1/text-to-speech/{voice_id}?output_format=pcm_24000。自定义为 OpenAI Audio Speech 的 Bearer /audio/speech + response_format=pcm，非 Realtime。各路非流式 PCM 只接受约定的二进制响应，24 kHz 16 位小端单声道，≤10 秒；不解释第三方指令，不向下游透传外部地址。音色授权由操作者核对。
- 百炼默认使用北京公共地址 dashscope.aliyuncs.com，也支持指定空间的北京专属地址。两路相同北京预设可在主控页共用同一把密钥。复用仅限被允许的官方预设，专属地址及兼容接口需重填相应密钥。
- Breeze 使用 api.breeze.blue，主动请求音色列表时只向固定 /v1/voices 发 GET，每页 100 项，本次最多 20 次。暂存密钥与可选编号绑定，五分钟后失效。选定列表项可用本次凭证，无需再次输入。合成走 /v1/text-to-speech/{voice_id}?output_format=pcm_24000，使用 xi-api-key 和 breeze-tts-2。
- network.mjs 对列表使用 GET，对模型调用使用 POST。服务端组装 HTTPS 请求，检查域名、443、全部 A/AAAA 答案、特殊地址与本机网卡。锁定一个通过校验的地址，保留原域名 SNI 和证书校验，不跟随重定向，不从环境变量取代理。校验长度、类型与完成标志，失败不重试，不回显上游原文。
- 0.4.1 对 Breeze、百炼北京、DeepSeek、OpenAI、Gemini、Azure 和 ElevenLabs 的内置服务兼容透明代理分配的单个 198.18.0.0/16 IPv4 地址。仅接受程序选定的服务与已构建的官方域名一致的情形，包括符合既有校验规则的北京专属域名。本机网卡、含虚拟地址的混合回答、其他保留地址及自定义服务仍按原限制拒绝。参考 [代理 DNS 配置](https://wiki.metacubex.one/config/dns/)。
- 实际 HTTP 响应先保留状态再丢弃非成功正文，避免主动销毁连接时收到的 aborted 事件覆盖状态。测试包含本机 HTTP 回环和已注入的虚拟地址解析，网络故障采用预定义提示，不展示上游错误正文、地址或密钥。
- makeServer({ai,promptKeys}) 和 createAssist({transport,resolver}) 是内部测试注入口；生产启动器不读取假上游地址、不提供注入 API。注入 transport 时，提供的测试 resolver 与生产使用同一地址校验。自定义地址缺少测试 resolver 时直接拒绝。测试路径无真实网络回退。主控可在本机状态页区分隔离测试和真实服务。实际价格、服务有效性、账号权限与地区需要本人另验。
- 官方资料
  - https://help.aliyun.com/zh/model-studio/base-url
  - https://help.aliyun.com/zh/model-studio/non-realtime-tts-user-guide
  - https://docs.breezeblue.ai/api-reference/voices/list-voices
  - https://docs.breezeblue.ai/api-reference/text-to-speech/convert-text-to-speech
  - https://api-docs.deepseek.com/
  - https://api-docs.deepseek.com/guides/json_mode
  - https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/
  - https://developers.openai.com/api/docs/deprecations
  - https://ai.google.dev/gemini-api/docs/openai
  - https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech
  - https://elevenlabs.io/docs/api-reference/text-to-speech/convert
  - https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope
  - https://help.aliyun.com/zh/model-studio/qwen-structured-output
  - https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/
  - https://help.aliyun.com/zh/model-studio/qwen-tts-api
  - https://help.aliyun.com/zh/model-studio/qwen-tts-voice-list

## Windows 节目画面与留言

- 首页、节目输出与采集指南复用 public/live.mjs。自适应按桌面等比缩放。固定尺寸的短边仅接受 540、720 或 1080，长边为短边的 16/9。ProgramWindow.cs 为超出工作区的固定竖屏明确声明窗口边界，desktop.mjs 根据实际客户区回执核对两个维度。JPEG 每帧上限 3.2 MB，最多约 20 帧/秒，上一帧完成才会传下一帧。浏览器后台节流和桌面负载可能降低帧率。原生窗口不发声，直播工具单独采集主控音频。备用网页、编码交接与原生窗口互斥。
- DOM 预览和画布输出都按 portrait.mjs 中的 frameWords 选择文字。默认空，标识和真实字幕需主动启用。角色预览和加载故障提示不写入源画面。预览横屏底图由小画布复用当前视频帧或角色层缩小生成，避免再次解码。独立窗口按指定尺寸绘制，网页、WebM 和编码桥均按画幅采用 1280×720 或 720×1280。视频循环、动作切换和录制沿用正常媒体时钟。
- rooms.mjs 只保存跨平台方案与各单平台方案的账号备注和素材编号。分流按方案和账号位定位。文字跟随来源，语音范围按共享节目分组。本机试填使用 providers.mjs 中的筛选和 LocalText，不触发正式留言、模型、语音或发送接口。每次只允许载入一套故事与角色。
- public/live.mjs 仅接受单个窗口视频轨。用户点击接入并选定窗口后，宽高比不超过 1.16 的独立面板建议整窗，横向主窗按平台建议聊天区。首次需确认，之后沿用同平台相对位置，任意一边变化超过 8% 要重新确认。主控本地预览，约每秒对变化的区域发一帧 PNG 至回环服务。整窗跟随尺寸变化，自选区域遇到尺寸改变需重新框选。调整区域会重新建立已有行基准，沿用原次数限制。
- 优先使用 reader/RapidReader.exe 和 PP-OCRv6，每次接入复用识别进程。首帧预热不计入超时。热运行超过 300 毫秒但含识别结果的帧继续交给解析器。慢且无结果时保留上次成功的画面指纹和留言。连续三次这样的空帧之后改用 Windows 识别，成功帧重置计数。切换引擎后建立新的首屏基线，保留在线轮次和冷却时间。启动失败时也明确显示备用引擎。备用 MessageReader.exe 使用 Windows 简体中文 OCR，按昵称分隔符提取内容，过滤常见系统行，返回行数、留言正文及相对纵向范围。当整窗识别已找出留言、最后一个文字框下方仍有一块包含笔画的未识别区域时，MessageReader 在本机只对这块尾部再识别一次。保留原行，新增行仍须符合昵称与冒号格式，坐标映射回原选区。desktop.mjs 只保留末尾 16 条。主控可查看绿框和逐条处理理由。当前画面中的留言会继续显示，离开画面的留言最迟在首次识别 60 秒后过期。评论区只存最近 8 组供手动处理。颜色、字号、换行、重复昵称和滚动可能影响识别。
- listener.mjs 对原始识别行先调用 needsHuman。第一屏求助同样提醒，整批不签发凭证，立即撤销旧凭证和在途自动任务。解除须匹配最新提醒编号，重框和重新接入不会解除。stopMedia 只释放媒体，接管、急停、出错、节目结束仍可确认提醒。释放整个主控会话时，dispose 才重置提醒编号对应的暂停状态。assist.mjs 在执行手动拟答、自动回应和合成前拦截求助文本。
- public/alerts.mjs 只在主控显示提醒和更新标题。发给启动器的请求只用空对象，server.mjs 校验主控身份后向本机管道写固定信号。NightDesk.cs 调用 FlashWindowEx。提醒无音轨，不写入节目、日志或备份。
- 第一帧普通行不自动回答。public/providers.mjs 用行序列与文字相似度对齐。listener.mjs 保留至多 12 帧，复核 60 秒内的重现行与底部被截断的行，空白帧不重置基线。每一批只给排名最高的一条发短期、一次性的内部凭证，浏览器不能用任意字符串替代。选择本机时按意图生成固定短句。选择在线 AI 时，主控本次须明确同意轮次、服务版本和费用提示。文字模型只收选中的简短中文留言，不收截图。现成本机文案跳过文字请求，配合本机声不占在线轮次，在线语音只接收回复。计数在解析回答前读取服务商返回的用量，缺少 total_tokens 时取可用的输入与输出之和。模型拒答也冷却一分钟。复读、拒答和超限不会进入节目。模型判断及文字筛选都可能出错。
- 自动回应与手动拟答共享 director.mjs 的单音轨与取消逻辑。在当前故事允许的段末播放。自动回复至少间隔一分钟，并尊重更长的手动设置。暂停、静音、停止接入、换角、接管、急停时撤销未播的自动回答。模型复用各服务的限次及计数，单场同意最多 5 轮，仍受每个服务剩余次数约束。停止后不沿用本次在线授权。
- public/storage.mjs 在导入写入时申请浏览器长期保存，拒绝和失败会在素材库与备份区显式提示。roles.mjs 在首次进入已授权的视频素材库时清理本程序命名的临时文件，仅处理文件名为点号、40 个小写十六进制字符及 .part 后缀的普通文件。启动器自检不扫描用户库。
- Windows 慧慧开关保存在主控浏览器。关停时取消本机生成任务和已入队的系统语音，清除本次生成的示例缓存。原声规则和已授权的在线语音互相独立。总开关属于播放偏好，不修改操作系统。
- public/welcome.mjs 单独管理定时欢迎。浏览器保存开关、间隔、0–10 句中文、来源和选中的预录编号。预录沿用 studio.savePhrase 和短句库，按角色筛选和用户勾选顺序播放，缺少本角色录音时不合成替代。不上传文案。只在本机播放原声且未静音时累计时间。文字模式到时由 LocalVoice.exe 合成，原声模式直接引用已选音轨，借用短句排队逻辑，实际开始播放才轮换。未播放的欢迎让位于新选中的留言。暂停时试听走监听轨，排练中的试播会进入节目轨。
- /api/desktop/ 仅由有主控和操作凭证的同源主页面调用。图片只经回环接口与本机管道，不写磁盘或发送给模型。停止、接管、关闭主控和租约过期释放助手。没有账号登录，也没有读取平台私有接口。

## 平台及本机接线

- channels.mjs 只引用官方 HTTPS 说明和客户端入口，用户点击才会打开。页面不收取平台身份、观看链接、推流地址和推流码。抖音、B 站和微信视频号使用同一个原生节目窗口，备用网页仅在节目输出的高级区，账号、客户端支持与推流权限始终标未核验。
- 可选 bridge.mjs 不提供外部端点。每次发起均核对主控、现场和确认标志；执行前核验 WinGet 版 Gyan FFmpeg 9.0.2-full_build 文件长度与 SHA-256。节目源只在 127.0.0.1 通过不可猜的临时路径提供给单一非浏览器客户端。未领取两分钟作废，已连接最长两小时自动结束，主控离开、暂停、接管、急停、结束、断流或反压超限均关闭。请勿将临时节目源贴到公网；本机媒体源和实际推流凭据不同。程序不替操作员关闭外部编码器。
- 只有领取后，主控才将节目流的 VP8/Opus WebM 片段送入受控编码器。输入仅限匿名管道、输出 H.264 + AAC FLV，经检查送给本机唯一读取者。录制、编码桥与独立窗口共享节目轨，编码桥和独立节目窗口互斥。回环自检只用合成信号，临时端口固定本机，拒绝任意外部地址。OBS 和 FFmpeg 都不在包内。
- 参考：https://channels.weixin.qq.com/ 、https://cloud.tencent.cn/document/product/1639/129840 、https://streamingtool.douyin.com/docs/guide_live 、https://ffmpeg.org/ffmpeg-protocols.html 。官方推流工具与权限可变，按实际账号核实。

## 可重跑验收

在解压后的 app 目录执行 `runtime\node.exe --test tests/*.test.mjs`。覆盖快捷设置、百炼公共和专属域名、Breeze 音色和语音请求、服务组合、短样、计数、地址过滤、错误保密、事件回放、换角、队列、停顿、租约、远端权限、故障和取消。仅使用本机回环和隔离的协议样本，不读取用户密钥，不请求真实模型。后文命令中的 node 都可以用 runtime\node.exe。

以下可选开发验收要求已有 Playwright / Chromium（可通过 STORY_PLAYWRIGHT 指定本机 Playwright 模块，STORY_CHROME 指定浏览器程序）：

- node tests/workbench.mjs 验证真实应用在多宽度的布局，素材拖入与排序、图片角色、音乐、短句、话术、房间来源和规则。用合成聊天窗口交给 Windows 中文文字识别与本机慧慧，再检查段末插话、急停、跨资料库备份恢复、转场与结束语。运行要求 Windows 中文识别与慧慧，不连接实际平台。
- node tests/wizard.mjs 在实际页面以隔离的上游响应和真实的页内掩码输入框验证百炼与 Breeze 快捷配置、自由搭配、单路修改、留言确认、试听、急停和窄屏。
- node tests/persistence.mjs 使用随机测试值与临时目录，实测 Windows 加密、进程重启、缓存复用、服务隔离和从旧版、归档目录自动恢复。验证成功后在新位置独占创建，不改写旧文件。
- node tests/listener.mjs 以可控的识别结果验证接入、显示、优先级、受控播出、去重、冷却、窄屏和停止。加 --smart 使用隔离的文字和语音上游，核对实际发出的文字和轮次。
- node tests/listener.mjs --rejected 模拟收到不合格的付费回答，验证用量、静默提示和零重试。node tests/workbench.mjs --alerts 覆盖第一帧求助、同批不处理、人工恢复、取消待播、节目静音样本、标识开关、对话框 Esc、存储提示和断开共享。
- node tests/workbench.mjs --soak 让视频角色、三篇合成测试音与 Windows 识别连续排练 7,260 秒。--soak-smoke 为短检。只在测试环境用，勿连接真实房间。
- node tests/recorded.mjs 验证欢迎语录音导入、时长校验、换角色、勾选顺序、重新打开和三次轮播，确认没有模型或语音合成调用。
- node tests/welcome.mjs 导入 184 秒合成测试音，编排 17 段，使用真实 Windows 中文识别和本机语音，核对欢迎让位、顺序、暂停和取消。加 --full-minute 实际等待两个间隔。
- node tests/rooms.mjs 检查真实编排表单、平台方案隔离、来源去向、切换载入、宽窄布局、持久化和无额外网络访问。tests/video-program.mjs 在隔离桌面配合窗口探针和纯色素材测试三平台入口、固定分辨率、四动作与像素。
- node tests/douyin.mjs 在本地 Chromium 里用可控视频轨代替人工共享选窗。用 Windows OCR 和慧慧验证识别、去重与段末回应。默认只检查画布交付，--show-window 仅能在核验后的隔离桌面运行。测试不连接直播客户端。
- node tests/portable.mjs 在干净解压目录验证一次性端口、默认角色、原声播放、手动编排、自动停顿、重载恢复及急停。加 --windows 后验证本机慧慧九句固定演练、段末回应及重载后不保存示例音频。
- node tests/operator.mjs：需要本机慧慧，实跑配对端白名单、改稿、静音提词、频率与匿名复盘，不调用外网。
- node tests/studio.mjs：需要 ffprobe、ffmpeg，写入独立 evidence 目录，使用自造音测预录短句、原声恢复、独立画音窗、WebM 与备份往返。不可把有形象的试录作为公共测试附件。

- node tests/channel.mjs：与主控同一条单次媒体源，在本机由独立 FFmpeg 经 127.0.0.1 RTMP 送到第二个 FFmpeg，分别解码两端的画音。使用自造测试音和无图占位。确认重复读取拒绝、暂停/急停使临时地址失效。需要匹配哈希的 Windows FFmpeg 和 ffprobe。
- node tests/layers.mjs：灰板和彩色矩形占位，核对授权、尺寸和透明边、独立画面像素及撤下，不读取用户原图，不证明专属口型美术效果。
- node tests/mouth.mjs：约六分钟的动态示意角色排练，单台本机浏览器录制 WebM，以非人声合成测试音验证陪听、主讲、预录互动与雨声。只为研发验收使用；不测用户自备嘴型素材。

未验收：真实直播伴侣选窗和弹幕源、云端真实调用与消费、真麦克风设备、局域网或手机实机、OBS 实际捕获、抖音、B 站或视频号平台权限与推流、外部素材商业许可、长录直存实机与两小时丢帧指标。短样、接口替身和计划书指标不能替代这些验证。
