# NightDesk 0.5.3 预览 2 · 直播控制台

用一份节目录音和一段主持人视频做本机试播。可直接使用已有成片，在本机试读并对口型，也可以先预制换脸，再核对节目声音和画面。控制台可把信号送给本机的直播软件，对外开播由使用者操作。

**[下载 Windows 64 位控制台](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.2/NightDesk-0.5.3-Preview.2-Windows.zip)**　·　[试播与虚拟设备说明](直播控制台说明.md)　·　[版本说明及校验值](https://github.com/qxu721572-blip/NightDesk/releases/tag/v0.5.3-preview.2)　·　[稳定版](https://github.com/qxu721572-blip/NightDesk/releases/latest)

## 第一次试播

1. 完整解压 Windows 包，双击外层的 **启动直播控制台.exe**。把自己的录音或原声视频拖到「当前节目」。
2. 已有主持人成片时，可将一份录音和一段成片一起导入。也可进入「换脸与口型」，选择离线试播或云端预制。请使用有权合成与播出的素材。云端服务需另行授权，可能产生费用。
3. 试读后点「接入并核对开播」。仅在本机检查时关闭确认页，再点「继续播放」。要送至其他软件，可按[设备说明](直播控制台说明.md)单独注册本机采集源并核对收流。**Esc 用于急停**。

通用包内含本机人像分割、面部特征定位和文字识别所需的通用组件，不附带个人音色、人像、录音、云端凭证或声卡驱动。

## 其他下载

手机端沿用预览 1 的独立下载。手机导播和 Windows 工作台支持交换布局包，人物、背景和节目素材需要在各自设备上选择。

| 使用场景 | 下载 | 打开方式 |
| --- | --- | --- |
| Windows 旧版 | [自由布局预览包](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk-0.5.3-Preview-Windows.zip) | 解压后双击外层的「启动功能预览.exe」，首次横屏，和日常版分开保存 |
| Android 10 及以上 | [安卓 APK](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk.apk) | 本地试用签名，核对来源后安装。直推需要设备编码支持和当场的平台授权 |
| iPhone | [Scriptable 导入包](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk.scriptable) | 安装 [Scriptable](https://apps.apple.com/cn/app/scriptable/id1405459188)，从「文件」导入后在应用内打开。此版本没有独立 IPA |
| 免安装试用 | [单文件手机版](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk.html) | 保存后用支持脚本的浏览器打开 |
| 自行部署网页 | [离线网页包](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk-Web.zip) | 将解压后的 web 目录放在自己的 HTTPS 站点下 |

[版本说明与校验文件](https://github.com/qxu721572-blip/NightDesk/releases/tag/v0.5.3-preview.1) · [预览使用说明](功能预览说明.md) · [手机指南](mobile/README.md) · [Windows 稳定版](https://github.com/qxu721572-blip/NightDesk/releases/latest)

## 布局与手机导播

- **摆画面**　点「画面布局」或手机上的「布局」。拖动主持人、标题、字幕、贴图和特效，调大小、镜像、透明度、前后顺序。横竖屏各自保存。
- **播的时候切换**　在「布局包」中把当前预览存到开场、主讲或互动。主控会出现相应快切键。切换时保留已打开的 AI 标识，节目和配乐继续。
- **换设备**　导出 .ndlayout，再去另一端的相同画幅导入。只带摆位、文字和贴图。背景、主持人和节目在本机选择。
- **独立播放**　手机可导入本机音视频、选择配乐、设置定时欢迎、切换相机、开启麦克风、短录及手动触发灯光特效。只关闭本机监听仍能录制和直接推送节目声。采集屏幕和设备声时须保留监听。

![手机导播的节目单和播放控制](docs/mobile-0.5.3.png)

## Windows 原工作台

![直播模式实测。左边是节目预览，中间是停顿倒计时和本机模型拟答，右边是模拟留言与本场计数](docs/nightdesk-0.5.png)

[语音包格式与安装](app/README.md#本机语音包) · [原工作台验收](NightDesk-0.5.3-本机验收.md)

需要固定音色时，在「话术与规则」关闭 Windows 慧慧。这里也能逐条删除欢迎录音、清空默认话术。增强识别连续三帧较慢且没有结果时，会自动改用 Windows 文字识别。

1. **选故事**　旧版布局预览解压后双击「启动功能预览.exe」，稳定版使用「启动夜读电台.exe」。拖入故事录音或成片，也可以先用免费示例。升级用户可在顶栏切到简易模式。
2. **选画面**　选「纯景电台」和自己的背景，或者选择一位角色。点「本机彩排 30 秒」，听回放，检查声音、画面和回应。
3. **选平台**　选择本机、抖音、B 站或视频号。点「进入直播模式」看开播检查。直播工具只采集「NightDesk 节目画面」，共享互动窗口前请自己核对范围。对外开播仍由你在平台端操作。

[操作手册](app/README.md) · [角色包说明](角色包示例/角色导入说明.txt) · [开发交接](AI交接索引.md)

## 从备播到复盘

- 在「中控技能」选择栏目。支持主动主持、定时欢迎、临时托管和本机短句文件。真实留言优先，求助交给人工。
- 在「资料与复盘」填写核实过的问答并试问。直播模式从右侧「资料库」编辑，从顶栏「播出监看」看节目电平和答疑播完次数。
- 播放列表默认顺序循环。要在最后一篇停下，切为「播完停止」。平台关播仍需在平台端操作。
- 只有独立送声且接收端已选对来源时，才适合关闭本机监听。使用另一台设备核对观众听到的实际声音。

## 使用范围

- 默认免费本机规则。进场点名、空闲闲聊和可选 Qwen 本机模型均默认关闭。在线文字、语音和主控助手按各自配置使用，可能产生费用。
- 主控与直播画面分开。默认纯画面，使用合成语音或虚拟形象时请在平台核对并完成相应声明。求助提醒需要主持人亲自处理。
- 公屏来自用户选定窗口的本机文字识别，可能漏读或误读。多房间只用于编排来源和互动分流，不能登录或代开多路平台直播。

## 从源码复核

安装 Node.js 24 后，在 `app` 目录运行 `node --test "tests/*.test.mjs"`。基础测试不需要模型、平台账号或付费接口。

Windows 直接试用请下载上方的完整压缩包。源码归档不包含可执行组件。要从源码核对控制台，可用 PowerShell 在源码根目录运行以下命令。将 `-Package` 换为实际下载的 ZIP 路径。脚本检查原包校验值，只提取运行依赖，不会安装设备。

```powershell
.\tools\prepare-windows.ps1 -Package .\NightDesk-0.5.3-Preview.2-Windows.zip
$env:STORY_RADIO_PORT='27637'
.\app\runtime\node.exe .\app\server.mjs --layout-preview --control-desk --open
```

虚拟设备注册和送流请使用完整 Windows 包的目录结构。[手机与布局预览构建](mobile/BUILD.md)沿用之前的版本。

[MIT](LICENSE) 适用于 NightDesk 自有代码，包括代码绘制的晚舟和山岚。**栖月·窗边夜读.ndrole** 中的视频、用户素材和第三方组件另有权利范围，见 [第三方许可](第三方许可.txt)。
