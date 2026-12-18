# 预览构建说明

在源码根目录执行。以下例子使用 PowerShell 7、Node.js 24 和仓库外的 E 盘工作目录。测试签名随构建机器保留，不进入包或源码。配乐位于 app/public/music，源脚本在 tools/render-beds.py。

## 手机网页与 iPhone 导入文件

```powershell
node .\mobile\build.mjs E:\NightDeskBuild\mobile
```

单文件、Scriptable 和 web 目录都从相同模块生成。构建器内联三个配乐和样式，检查脚本语法并生成按内容区分的离线缓存版本。请直接改 mobile 下的源码或 app/public 中的共享图层模块，不手改导出文件。

## Android 预览签名

将编译器、平台文件、签名工具放入仓库外的专用工具目录。本轮构建工具如下。

| 目录相对路径 | 文件来源 |
| --- | --- |
| jdk/bin | [Adoptium Temurin 21](https://adoptium.net/temurin/releases/?version=21) 的 Windows x64 JDK，本轮使用 21.0.13.1 |
| android.jar | [Android 35 公共 SDK](https://android.googlesource.com/platform/prebuilts/sdk/+/refs/heads/main/35/public/) |
| aapt/aapt2.exe | [Google Maven 的 AAPT2 8.7.3-12006047](https://dl.google.com/dl/android/maven2/com/android/tools/build/aapt2/8.7.3-12006047/aapt2-8.7.3-12006047-windows.jar) 解压所得 |
| r8.jar | [R8 8.7.18](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.7.18/r8-8.7.18.jar)，执行 D8 |
| apksig.jar | [apksig 8.7.3](https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/8.7.3/apksig-8.7.3.jar) |

```powershell
pwsh -File .\mobile\android\build.ps1 -Tools E:\NightDeskBuild\tools -Output E:\NightDeskBuild\mobile -Node node
```

脚本先生成手机网页，再编译原生活动和发送模块，最后生成 NightDesk.apk 并验证 v2、v3 签名。首次构建在工具目录的 install-signature 下生成本地试用证书，密码由 Windows 当前用户加密保存。今后使用同一签名升级，保留这个目录，不要把它交给用户或上传。应用包名 io.nightdesk.mobile，最低 API 29，目标 API 35。编译时有兼容旧版 Android 界面接口的弃用提示。

## Windows 功能预览

需要[本版 Windows 预览 ZIP](https://github.com/qxu721572-blip/NightDesk/releases/download/v0.5.3-preview.1/NightDesk-0.5.3-Preview-Windows.zip) 或维护者原版 0.5.3 通用 ZIP，以及 .NET Framework 4.x 编译器。不能用私人安装目录替代。脚本先核验原包 SHA-256，只复用该包的通用运行时、素材与未变文件。再加入本轮的源码、界面和说明。输出文件名必须尚未被占用。

```powershell
pwsh -File .\tools\build-layout-preview.ps1 -Package E:\NightDeskBuild\NightDesk-0.5.3-Preview-Windows.zip -Stage E:\NightDeskBuild\stage -Zip E:\NightDeskBuild\NightDesk-Preview.zip
```

顶层预览启动程序编译时启用 TOPLEVEL 和 PREVIEW，端口 27635。只在这个预览模式中首次默认横屏。常规程序和日常地址不变。源码目录需要运行时和识别组件时，在仓库根目录执行 `.\tools\prepare-windows.ps1 -Package .\NightDesk-0.5.3-Preview-Windows.zip`。两个脚本只接受已登记校验值的 ZIP，自行重编译的启动器会改变压缩包校验值。
