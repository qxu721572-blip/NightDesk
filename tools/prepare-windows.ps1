#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory)][string] $Package)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$zip = (Resolve-Path -LiteralPath $Package).ProviderPath
$expected = '7f968687cbb6a22d33fe9c928710d37415bd0adc9b014d0cd1502c50ad3c409b'
$actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
$preview = $actual -eq '12ef558be825e7f69fb8b0e9220c76c95d6dcdc25f263cd3f5085db5ffa08848'
$consolePackage = $actual -eq '41afbfc0dd5905c3598f4068d947ff0b7fa19b2ffb8280d04f41a51d46f6c04a'
if (!$consolePackage -and !$preview -and $actual -ne $expected) {
    throw '校验值不一致。请使用原始 0.5.3 Windows ZIP 或预览 1、预览 2 的官方 Windows 压缩包。'
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$programs = @(
    'app/LocalVoice.exe', 'app/LocalVault.exe', 'app/MessageReader.exe',
    'app/ProgramWindow.exe', 'app/WindowList.exe', 'app/BroadcastAwake.exe', 'app/runtime/node.exe'
)
if (!$preview -and !$consolePackage) { $programs += '启动夜读电台.exe' }
$dirs = @('app','app/runtime','app/reader','app/reader/licenses')
if ($consolePackage) {
    $dirs += '本机抠像'
    foreach ($item in @('LICENSE','NOTICE','来源.txt','换脸与口型来源.txt','vision_bundle.mjs',
            'vision_wasm_module_internal.js','vision_wasm_module_internal.wasm','face_landmarker.task','selfie_segmenter.tflite')) {
        $programs += '本机抠像/' + $item
    }
}
foreach ($part in $dirs) {
    $path = Join-Path $root $part
    if (($part.StartsWith('app/reader') -or $part -eq '本机抠像') -and !(Test-Path -LiteralPath $path)) {
        [IO.Directory]::CreateDirectory($path) | Out-Null
    }
    $dir = Get-Item -LiteralPath $path
    if (!$dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "源码目录无法使用：$part"
    }
}
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    $prefix = if ($consolePackage) { 'NightDesk-直播控制台/NightDesk-控制台/' } elseif ($preview) { 'NightDesk-布局预览/NightDesk-0.5.3/' } else { 'NightDesk-0.5.3/' }
    $readerFiles = '^' + [regex]::Escape($prefix) + 'app/reader/(?:licenses/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$'
    $queue = @()
    foreach ($item in $archive.Entries) {
        if ($item.FullName -match $readerFiles) {
            $programs += $item.FullName.Substring($prefix.Length)
        }
    }
    foreach ($name in $programs) {
        $entry = $archive.GetEntry($prefix + $name)
        if ($null -eq $entry) { throw "缺少组件：$name" }
        $target = Join-Path $root $name
        if (Test-Path -LiteralPath $target) {
            $inputStream = $entry.Open()
            try { $hash = (Get-FileHash -InputStream $inputStream -Algorithm SHA256).Hash }
            finally { $inputStream.Dispose() }
            if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $hash) {
                throw "已有不同版本，已停止。请先检查此文件：$target"
            }
            continue
        }
        $queue += $entry
    }
    foreach ($entry in $queue) {
        $destination = Join-Path $root ($entry.FullName.Substring($prefix.Length))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $destination, $false)
    }
    Write-Host "$($programs.Count) 个组件及许可文件已就绪，本次补齐 $($queue.Count) 个。"
    if ($consolePackage) { Write-Host '$env:STORY_RADIO_PORT = 27637'; Write-Host '.\app\runtime\node.exe .\app\server.mjs --layout-preview --control-desk --open' }
    elseif ($preview) { Write-Host '在源码根目录运行 .\app\runtime\node.exe .\app\server.mjs --layout-preview --open' }
    else { Write-Host '请双击根目录的「启动夜读电台.exe」。' }
} finally {
    $archive.Dispose()
}
