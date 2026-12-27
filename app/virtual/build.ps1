# Build the Windows x64 capture components into an existing local preview package. No registration here.
param([Parameter(Mandatory)][string]$Zig,[Parameter(Mandatory)][string]$Output,[Parameter(Mandatory)][string]$BuildCache)
$ErrorActionPreference='Stop'
$Output=[IO.Path]::GetFullPath($Output)
$BuildCache=[IO.Path]::GetFullPath($BuildCache)
if(!$Output.StartsWith('E:\') -or !$BuildCache.StartsWith('E:\')){throw 'Use E: for the package and cache.'}
$runtime=Join-Path $Output 'NightDesk-0.5.3\app'
if(!(Test-Path -LiteralPath "$runtime\server.mjs")){throw 'Missing package app directory.'}
$bin=Join-Path $runtime 'virtual'
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$env:TEMP=$env:TMP=$env:TMPDIR=Join-Path $BuildCache 'temp'
$env:ZIG_GLOBAL_CACHE_DIR=Join-Path $BuildCache 'zig-global'
$env:ZIG_LOCAL_CACHE_DIR=Join-Path $BuildCache 'zig-local'
foreach($dir in $bin,$env:TEMP){[void][IO.Directory]::CreateDirectory($dir)}
$common=@('-target','x86_64-windows-gnu','-O2','-fno-exceptions','-fno-rtti','-nostdlib++','-fno-sanitize=all','-lole32','-luuid')
Push-Location -LiteralPath $PSScriptRoot
try{
 & $Zig c++ @common -c Publish.cpp -o "$BuildCache\Publish.obj"
 if($LASTEXITCODE){throw 'Cannot compile publisher.'}
 & $Zig c++ @common "$BuildCache\Publish.obj" -lwindowscodecs -o "$BuildCache\NightDeskPublisher.exe"
 if($LASTEXITCODE){throw 'Cannot link publisher.'}
 & $Zig c++ @common -Wno-dll-attribute-on-redeclaration -shared NightDeskDevices.cpp -lstrmiids -o "$BuildCache\NightDeskDevices.dll"
 if($LASTEXITCODE){throw 'Cannot build filters.'}
 foreach($name in 'NightDeskDevices.dll','NightDeskPublisher.exe'){
  Copy-Item -LiteralPath "$BuildCache\$name" -Destination $bin -Force
 }
 $flags=@('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/reference:System.Windows.Forms.dll')
 & $compiler @flags "/out:$Output\注册虚拟设备.exe" Setup.cs
 if($LASTEXITCODE){throw 'Registration tool build failed.'}
 & $compiler @flags /define:REMOVE "/out:$Output\注销虚拟设备.exe" Setup.cs
 if($LASTEXITCODE){throw 'Unregister tool build failed.'}
 & $compiler @flags /define:TOPLEVEL,PREVIEW,DIRECTOR,DEVICES /reference:System.Drawing.dll "/out:$Output\启动虚拟设备预览.exe" "$runtime\NightDesk.cs"
 if($LASTEXITCODE){throw 'Launcher build failed.'}
}finally{Pop-Location}
