# NightDesk 0.5.3 开发交接

## 通用布局与手机导播预览

布局数据与绘制在 app/public/framing.mjs，编辑与快切在 frame-editor.mjs，跨端布局包在 frame-pack.mjs。桌面节目输出在 stagefeed.mjs，编码器在 bridge.mjs。手机复用相同的布局和灯光模块。导入包只交换当前画幅的图层、文字及贴图。个人音频、主持人和背景文件不在其中。

预览专用启动器由 tools/build-layout-preview.ps1 从已校验的基础包和列出的源码生成。预览版端口 27635，首次横屏。原有 27634 启动方式不变。Windows 预览由最外层「启动功能预览.exe」进入。手机端从 mobile/build.mjs 与 mobile/android/build.ps1 生成，编译工具和试用签名必须置于仓库外。真机、平台和账号能力仍待核对。不要提交签名、设备存储、推流参数或用户文件。


公开仓库提供通用软件和源码。可选语音包仅在用户本机加载。不要把输出目录、用户的夜读电台本机数据、浏览器资料、模型或个人媒资提交到源码仓库。

本机验收见同目录 NightDesk-0.5.3-本机验收.md。先跑程序测试，再用隔离资料验证真实播放器和文字识别。直播平台表现需要现场核对。

语音包入口在 app/voice-bank.mjs。主控按内容挂载欢迎语，服务端在 app/listener.mjs 匹配并在 app/assist.mjs 保留短句审核。录音命中不扣在线轮次。

## 从问题定位

以下路径相对 `app/`。先确认启动窗口和页面的构建版本相同。

| 现象或操作 | 首先查看 | 相关验证 |
| --- | --- | --- |
| 资料保存、答疑授权与范围 | public/knowledge.mjs、fact-book.mjs、live.mjs、listener.mjs | tests/insights.test.mjs、tests/listener.test.mjs |
| 监看信号与场次复盘 | public/insights.mjs、broadcast-log.mjs、mix.mjs | tests/insights.test.mjs |
| 栏目、主持与托管 | public/skills.mjs、skill-plan.mjs、welcome.mjs | tests/skills.test.mjs |
| 口播、配乐、独立监听与防息屏 | public/cue-desk.mjs、music.mjs、sound-desk.mjs、desktop.mjs、BroadcastAwake.cs | 本机短录和播出监看 |
| 启动、端口、版本、控制权 | NightDesk.cs、server.mjs、session.mjs、LocalVault.cs | tests/portable.mjs、tests/persistence.mjs |
| 简易、专业、直播与开播检查 | public/index.html、app.mjs、livemode.mjs、livemode.css、air-panel.mjs | tests/modes.mjs |
| 引导、试播、回放 | public/liveguide.mjs、audition.mjs、trial.mjs、stagefeed.mjs | 首次启动试播，保存并解码 WebM |
| 故事、停顿、欢迎、接管 | public/core.mjs、sound.mjs、storage.mjs、welcome.mjs、live.mjs | tests/welcome.mjs、tests/host-alerts.mjs |
| 画面组、纯景、角色视频 | public/scene-groups.mjs、scenes.mjs、movies.mjs、portrait.mjs、shelf.mjs、archive.mjs、服务端 roles.mjs | tests/scene-cycle.mjs、tests/scenes.mjs、tests/roles.mjs |
| 节目窗、窗口发现、选区 | ProgramWindow.cs、WindowList.cs、desktop.mjs、public/crop.mjs | tests/video-program.mjs、tests/douyin.mjs |
| 文字识别、进场和求助 | RapidReader.cs、MessageReader.cs、ReaderRows.cs、listener.mjs、public/interaction.mjs、alerts.mjs | tests/ocr-compare.mjs、tests/listener.mjs、tests/interaction.test.mjs |
| 免费与可选本机接话 | public/providers.mjs、local-model.mjs、local-components.mjs、speech.mjs | tests/on-air.mjs，需本机扩展 |
| 付费接话和语音 | public/director.mjs、onboard.mjs、assist.mjs、adapters.mjs、network.mjs | tests/assist.test.mjs、tests/wizard.mjs、tests/operator.mjs |
| 主控助手的独立 API | assistant.mjs、server.mjs、assist.mjs、public/assistant-settings.mjs | tests/assistant.test.mjs、tests/persistence.mjs |
| 主控助手的导航及草案 | public/assistant-panel.mjs、assistant-commands.mjs、assistant-actions.mjs、assistant.css | tests/assistant-browser.mjs |

同一格中以 public/ 开头的前端文件均在 public/。单独的后端文件在 app/。演播过程只保留一个节目播放器和一份主控状态。切模式不要迁移预览节点。主控助手与接话分别保存配置、统计请求。已用 tokens 在筛掉回答前统计。

## 复核方式

1. 在 app 目录用 Node.js 24 执行 `node --test "tests/*.test.mjs"`。仓库工作流只跑这一套。基础测试不需要 Windows 可执行文件。
2. 要运行整套应用，从仓库根目录执行 `.\tools\prepare-windows.ps1 -Package .\NightDesk-0.5.3-Windows.zip`。脚本要求对应 SHA-256，有不同版本的文件会停止。基础 ZIP 已包含启动所需的组件。需要本机生成时才另外提供「本机模型」目录，具体文件见 local-components.mjs。
3. 本机试验请在独立数据目录、不同回环端口和临时浏览器资料下执行。设置临时目录与浏览器缓存到试验盘。用独立副本的 `启动夜读电台.exe --self-check 31867` 可执行不打开界面的启动自检。参数端口应空闲。勿用日常服务做测试。
4. 实际页面使用 Playwright、Chromium、Windows 慧慧和对应媒体夹具。STORY_PLAYWRIGHT 与 STORY_CHROME 指向本机安装。ND_ROLE_MEDIA 指向测试视频所在目录。tests/ocr-compare.mjs 对相同合成图分别执行两个引擎。tests/workbench.mjs 的 --cycle、--alerts 分别检查画面组和求助。
5. 原生窗口只在隔离测试桌面运行。用 .NET Framework 4.x 的 x64 C# 编译器分别编译 tests/CheckProgram.cs 和 tests/WindowQA.cs，前者引用 System.Drawing.dll。ND_WINDOW_PROBE 指向 CheckProgram.exe，STORY_WINDOW_CASE 为 modes、scenes、video、douyin 或 interaction。在 app 目录运行 WindowQA.exe，结果在 TEMP 下 NightDesk-WindowQA.log。逐项运行并分别保留结果。interaction 使用本机模型，ND_MODEL_VARIANT 可选 0.5b 或 1.5b。若当前桌面校验失败应停止，不要关闭校验。
6. 真实平台数据、真实服务账单、录音与动作的语义匹配不能由合成测试证明。若要使用外部服务或转发观众信息，请先明确授权范围。仓库不存放私有测试证据。

[本机验收记录](NightDesk-0.5.3-本机验收.md) · [详细架构及旧版协议](app/ARCHITECTURE.md) · [许可范围](第三方许可.txt)
