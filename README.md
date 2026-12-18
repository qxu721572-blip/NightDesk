# NightDesk 0.5.3 功能预览 · 自由布局与手机导播

把预录节目、主持人、音乐、互动插播和图层组合到同一画面。Windows 面向完整直播工作台，手机可以独立编排与播放节目。**本版提供安装包和源码，尚未在手机真机或三个平台做公开直播验收。**

## 下载

| 使用场景 | 下载 | 打开方式 |
| --- | --- | --- |
| Windows 64 位 | [Windows 功能预览包](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk-0.5.3-Preview-Windows.zip) | 解压后双击外层的「启动功能预览.exe」，首次横屏，和日常版分开保存 |
| Android 10 及以上 | [安卓 APK](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk.apk) | 本地试用签名，核对来源后安装。直推需要设备编码支持和当场的平台授权 |
| iPhone | [Scriptable 导入包](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk.scriptable) | 安装 [Scriptable](https://apps.apple.com/cn/app/scriptable/id1405459188)，从「文件」导入后在应用内打开。此版本没有独立 IPA |
| 免安装试用 | [单文件手机版](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk.html) | 保存后用支持脚本的浏览器打开 |
| 自行部署网页 | [离线网页包](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk-Web.zip) | 将解压后的 web 目录放在自己的 HTTPS 站点下 |

[版本说明与校验文件](https://github.com/qxu721572-blip/NightDesk/releases/tag/v0.5.3-preview.1) · [预览使用说明](功能预览说明.md) · [手机指南](mobile/README.md) · [Windows 稳定版](https://github.com/qxu721572-blip/NightDesk/releases/latest)

## 新版操作

- **摆画面**　点「画面布局」或手机上的「布局」。拖动主持人、标题、字幕、贴图和特效，调大小、镜像、透明度、前后顺序。横竖屏各自保存。
- **播的时候切换**　在「布局包」中把当前预览存到开场、主讲或互动。主控会出现相应快切键。切换时保留已打开的 AI 标识，节目和配乐继续。
- **换设备**　导出 .ndlayout，再去另一端的相同画幅导入。只带摆位、文字和贴图。背景、主持人和节目在本机选择。
- **独立播放**　手机可导入本机音视频、选择配乐、设置定时欢迎、切换相机、开启麦克风、短录及手动触发灯光特效。只关闭本机监听仍能录制和直接推送节目声。采集屏幕和设备声时须保留监听。

![手机导播的节目单和播放控制](docs/mobile-0.5.3.png)

## Windows 直播工作台

![直播模式实测。左边是节目预览，中间是停顿倒计时和本机模型拟答，右边是模拟留言与本场计数](docs/nightdesk-0.5.png)

[语音包格式与安装](app/README.md#本机语音包) · [本版验收](NightDesk-0.5.3-本机验收.md)

需要固定音色时，在「话术与规则」关闭 Windows 慧慧。这里也能逐条删除欢迎录音、清空默认话术。增强识别连续三帧较慢且没有结果时，会自动改用 Windows 文字识别。

1. **选故事**　预览版解压后双击「启动功能预览.exe」，稳定版使用「启动夜读电台.exe」。拖入故事录音或成片，也可以先用免费示例。升级用户可在顶栏切到简易模式。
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

Windows 运行时和识别组件随通用包提供。源码复核可用 PowerShell 运行 `.\tools\prepare-windows.ps1 -Package .\NightDesk-0.5.3-Preview-Windows.zip`。脚本核对 SHA-256，不会下载或自动运行程序。随后可执行 `.\app\runtime\node.exe .\app\server.mjs --layout-preview --open`。手机与 Windows 的构建步骤见[构建说明](mobile/BUILD.md)。

[MIT](LICENSE) 适用于 NightDesk 自有代码，包括代码绘制的晚舟和山岚。**栖月·窗边夜读.ndrole** 中的视频、用户素材和第三方组件另有权利范围，见 [第三方许可](第三方许可.txt)。
