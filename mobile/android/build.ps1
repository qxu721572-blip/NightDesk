# PowerShell 7. All work files, including the user-specific signing credential, stay outside the checkout.
param(
 [Parameter(Mandatory=$true)][string]$Tools,
 [Parameter(Mandatory=$true)][string]$Output,
 [string]$Node='node'
)
$ErrorActionPreference='Stop'
$Tools=(Resolve-Path -LiteralPath $Tools).Path
$Output=[IO.Path]::GetFullPath($Output)
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..\..").Path
if($Tools.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or $Tools -eq $root){throw 'Place the build tools and local key outside the repository.'}
$job=Join-Path $Tools ('job-'+[Guid]::NewGuid().ToString('N').Substring(0,10))
$keystore=Join-Path $Tools 'install-signature'
$bin=Join-Path $Tools 'jdk\bin'
$lib=Join-Path $Tools 'android.jar'
$aapt=Join-Path $Tools 'aapt\aapt2.exe'
$sign="$Tools\apksig.jar"
function Invoke-NightCompiler {
 param([string]$Executable,[string[]]$Arguments)
 & $Executable @Arguments
 if($LASTEXITCODE){throw "Build failed at $Executable ($LASTEXITCODE)"}
}
foreach($directory in @($job,$keystore,$Output,"$job\drawable","$job\classes","$job\assets","$job\dex","$job\tools","$job\home","$job\tmp")){
 [void](New-Item -ItemType Directory -Path $directory -Force)
}
$env:ANDROID_USER_HOME="$job\home"
$env:TEMP=$env:TMP="$job\tmp"
$env:JDK_JAVA_OPTIONS='-XX:-UsePerfData "-Duser.home='+$env:ANDROID_USER_HOME+'" "-Djava.io.tmpdir='+$env:TMP+'"'
Invoke-NightCompiler $Node @("$PSScriptRoot\..\build.mjs",$Output)
Copy-Item -LiteralPath "$Output\NightDesk.html" -Destination "$job\assets\NightDesk.html"
Copy-Item -LiteralPath "$PSScriptRoot\..\icon-192.png" -Destination "$job\drawable\night.png"
# aapt2 on Windows cannot stat some absolute paths containing non-ASCII characters.
Copy-Item -LiteralPath "$PSScriptRoot\AndroidManifest.xml" -Destination "$job\AndroidManifest.xml"
Push-Location -LiteralPath $job
try{
 Invoke-NightCompiler $aapt @('compile','drawable\night.png','-o','.')
 Invoke-NightCompiler $aapt @('link','-o','unsigned.apk','-I','..\android.jar','--manifest','AndroidManifest.xml','-A','assets','drawable_night.png.flat')
}finally{Pop-Location}
$units=(Get-ChildItem -Path "$PSScriptRoot\src\io\nightdesk\mobile\*.java" -File).FullName
Invoke-NightCompiler "$bin\javac.exe" (@('-J-Duser.language=en','--release','11','-encoding','UTF-8','-classpath',$lib,'-d',"$job\classes")+$units)
Invoke-NightCompiler "$bin\jar.exe" @('cf',"$job\classes.jar",'-C',"$job\classes",'.')
Invoke-NightCompiler "$bin\java.exe" @('-cp',"$Tools\r8.jar",'com.android.tools.r8.D8','--release','--min-api','29','--lib',$lib,'--output',"$job\dex","$job\classes.jar")
$archive=[IO.Compression.ZipFile]::Open("$job\unsigned.apk",[IO.Compression.ZipArchiveMode]::Update)
try{[void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,"$job\dex\classes.dex",'classes.dex')}
finally{$archive.Dispose()}
Invoke-NightCompiler "$bin\javac.exe" @('-classpath',$sign,'-d',"$job\tools","$PSScriptRoot\tools\Sign.java")
$secret=Join-Path $keystore 'credential.dpapi'
$cert=Join-Path $keystore 'preview.p12'
try{
 if(!(Test-Path -LiteralPath $cert)){
   if(Test-Path -LiteralPath $secret){throw 'An incomplete key pair was found. Check the signing directory.'}
   $env:ND_SIGN_PASSWORD=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
   ConvertTo-SecureString -String $env:ND_SIGN_PASSWORD -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $secret -Encoding ascii
   Invoke-NightCompiler "$bin\keytool.exe" @('-genkeypair','-keyalg','RSA','-keysize','3072','-alias','preview','-dname','CN=NightDesk Local Preview','-storetype','PKCS12','-keystore',$cert,'-storepass:env','ND_SIGN_PASSWORD','-validity','7300','-noprompt')
 }else{
   $secure=Get-Content -LiteralPath $secret|ConvertTo-SecureString
   $env:ND_SIGN_PASSWORD=[System.Net.NetworkCredential]::new('',$secure).Password
 }
 Invoke-NightCompiler "$bin\java.exe" @('-cp',"$job\tools;$sign",'Sign',$cert,"$job\unsigned.apk","$job\NightDesk.apk")
}finally{Remove-Item Env:ND_SIGN_PASSWORD -ErrorAction SilentlyContinue}
Copy-Item -LiteralPath "$job\NightDesk.apk" -Destination "$Output\NightDesk.apk" -Force
Get-FileHash -LiteralPath "$Output\NightDesk.apk" | Select-Object Hash
