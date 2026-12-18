#Requires -Version 7
# Standalone preview. Only files from the pinned portable archive and named source files enter this package.
param(
 [Parameter(Mandatory=$true)][string] $Package,
 [Parameter(Mandatory=$true)][string] $Stage,
 [Parameter(Mandatory=$true)][string] $Zip
)
$ErrorActionPreference='Stop'
$repo=Split-Path -Parent $PSScriptRoot
$Package=(Resolve-Path -LiteralPath $Package).Path
$digest=(Get-FileHash -LiteralPath $Package).Hash
$preview=$digest -eq '12ef558be825e7f69fb8b0e9220c76c95d6dcdc25f263cd3f5085db5ffa08848'
if(!$preview -and $digest -ne '7F968687CBB6A22D33FE9C928710D37415BD0ADC9B014D0CD1502C50AD3C409B'){
 throw 'Expected the unmodified 0.5.3 Windows base or v0.5.3-preview.1 Windows release archive.'
}
$Zip=[IO.Path]::GetFullPath($Zip)
if(Test-Path -LiteralPath $Zip){throw 'Choose a new ZIP filename.'}
$job=Join-Path $Stage ('preview-'+[guid]::NewGuid().ToString('N').Substring(0,12))
$dir=Join-Path $job 'NightDesk-布局预览'
$homeDir=Join-Path $dir 'NightDesk-0.5.3'
foreach($d in @($dir,"$job\tmp",(Split-Path -Parent $Zip))){[void][IO.Directory]::CreateDirectory($d)}
$env:TEMP=$env:TMP="$job\tmp"
$archive=[IO.Compression.ZipFile]::OpenRead($Package)
try{
 foreach($part in $archive.Entries){
   $relative=$part.FullName
   if($preview){
     if(!$relative.StartsWith('NightDesk-布局预览/NightDesk-0.5.3/')){continue}
     $relative=$relative.Substring('NightDesk-布局预览/'.Length)
   }
   if($relative -in @('NightDesk-0.5.3/启动夜读电台.exe','NightDesk-0.5.3/app/启动故事电台.cmd')){continue}
   $to=Join-Path $dir $relative
   [void][IO.Directory]::CreateDirectory((Split-Path -Parent $to))
   [IO.Compression.ZipFileExtensions]::ExtractToFile($part,$to,$false)
 }
}finally{$archive.Dispose()}
$updates=@(
 '先看这里.txt','NightDesk-0.5.3-本机验收.md','app/README.md','app/ARCHITECTURE.md',
 'AI交接索引.md','app/NightDesk.cs','app/server.mjs','app/bridge.mjs','app/tests/channel.mjs',
 'app/public/index.html','app/public/stage.css','app/public/frame-editor.css',
 'app/public/app.mjs','app/public/channels.mjs','app/public/live.mjs','app/public/stagefeed.mjs',
 'app/public/stills.mjs','app/public/shelf.mjs','app/public/framing.mjs','app/public/lights.mjs',
 'app/public/frame-pack.mjs','app/public/frame-editor.mjs'
)
foreach($name in $updates){
 Copy-Item -LiteralPath (Join-Path $repo $name) -Destination (Join-Path $homeDir $name) -Force
}
Copy-Item -LiteralPath "$repo\功能预览说明.md" -Destination "$dir\先看这里.md"
$exe="$dir\启动功能预览.exe"
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:winexe /optimize+ /codepage:65001 /define:TOPLEVEL,PREVIEW /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/out:$exe" "$homeDir\app\NightDesk.cs"
if($LASTEXITCODE){throw 'Cannot compile preview launcher.'}
[IO.Compression.ZipFile]::CreateFromDirectory($dir,$Zip,[IO.Compression.CompressionLevel]::Fastest,$true)
Write-Output $dir
Get-FileHash -LiteralPath $Zip | Select-Object -ExpandProperty Hash
