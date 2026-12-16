#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory)][string] $Package)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$zip = (Resolve-Path -LiteralPath $Package).ProviderPath
$expected = '51c0041e5a48a3ebc1771686b1ea69695d28cd69f003cb898348c8fb6d27d8d7'
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) {
    throw '校验值不一致。请使用 NightDesk-0.4.2-Windows.zip 原始发行包。'
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$programs = @(
    '启动夜读电台.exe',
    'app/LocalVoice.exe', 'app/LocalVault.exe', 'app/MessageReader.exe',
    'app/ProgramWindow.exe', 'app/runtime/node.exe'
)
foreach ($part in @('app', 'app/runtime')) {
    $dir = Get-Item -LiteralPath (Join-Path $root $part)
    if (!$dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "源码目录无法使用：$part"
    }
}
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    $queue = @()
    foreach ($name in $programs) {
        $entry = $archive.GetEntry("NightDesk-0.4.2/$name")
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
        $destination = Join-Path $root ($entry.FullName.Substring('NightDesk-0.4.2/'.Length))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $destination, $false)
    }
    Write-Host "6 个组件已就绪，本次补齐 $($queue.Count) 个。请双击根目录的「启动夜读电台.exe」。"
} finally {
    $archive.Dispose()
}
