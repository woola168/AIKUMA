param(
    [string]$Jdk = $env:JAVA_HOME,
    [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }),
    [string]$AndroidJar,
    [string]$BuildTools
)

$ErrorActionPreference = 'Stop'
if (!$AndroidJar -and $Sdk) { $AndroidJar = Join-Path $Sdk 'platforms/android-35/android.jar' }
if (!$BuildTools -and $Sdk) { $BuildTools = Join-Path $Sdk 'build-tools/35.0.0' }
if (!$Jdk -or !$AndroidJar -or !$BuildTools) {
    throw 'Set JAVA_HOME and ANDROID_HOME, or pass -Jdk, -AndroidJar and -BuildTools.'
}

$Jdk = (Resolve-Path -LiteralPath $Jdk).Path
$AndroidJar = (Resolve-Path -LiteralPath $AndroidJar).Path
$BuildTools = (Resolve-Path -LiteralPath $BuildTools).Path

function Invoke-AndroidBuildTool {
    param([string]$Tool, [string[]]$ToolArguments)
    & $Tool @ToolArguments
    if ($LASTEXITCODE -ne 0) {
        throw "$(Split-Path -Leaf $Tool) failed with exit code $LASTEXITCODE."
    }
}

$build = Join-Path $PSScriptRoot 'build'
$work = Join-Path $build ('work-' + [guid]::NewGuid().ToString('N'))
$src = Join-Path $PSScriptRoot 'src/main'
$res = Join-Path $src 'res'
$manifest = Join-Path $src 'AndroidManifest.xml'
$classes = Join-Path $work 'classes'
$generated = Join-Path $work 'generated'
$dex = Join-Path $work 'dex'
$assets = Join-Path $work 'assets'
New-Item -ItemType Directory -Path $classes,$generated,$dex,$assets -Force | Out-Null
Copy-Item -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) 'frontend/assets/kuma-head.png') -Destination $assets

$compiled = Join-Path $work 'resources.zip'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
$classJar = Join-Path $work 'classes.jar'
$keystore = Join-Path $build 'aikuma-debug.jks'
$apk = Join-Path $build 'AIKUMA-Travel.apk'
$previousJavaHome = $env:JAVA_HOME
$env:JAVA_HOME = $Jdk
try {
    $aapt = Join-Path $BuildTools 'aapt2.exe'
    Invoke-AndroidBuildTool $aapt @('compile', '--dir', $res, '-o', $compiled)
    Invoke-AndroidBuildTool $aapt @('link', '-o', $unsigned, '-I', $AndroidJar, '--manifest',
        $manifest, '--java', $generated, '-A', $assets, $compiled)
    $sources = @(Get-ChildItem -LiteralPath (Join-Path $src 'java'),$generated -Recurse -Filter '*.java' -File |
        Select-Object -ExpandProperty FullName)
    Invoke-AndroidBuildTool (Join-Path $Jdk 'bin/javac.exe') (
        @('--release', '8', '-encoding', 'UTF-8', '-classpath', $AndroidJar, '-d', $classes) + $sources)
    $jar = Join-Path $Jdk 'bin/jar.exe'
    Invoke-AndroidBuildTool $jar @('--create', '--file', $classJar, '-C', $classes, '.')
    Invoke-AndroidBuildTool (Join-Path $BuildTools 'd8.bat') @('--lib', $AndroidJar,
        '--min-api', '26', '--output', $dex, $classJar)
    Invoke-AndroidBuildTool $jar @('--update', '--file', $unsigned, '-C', $dex, 'classes.dex')
    Invoke-AndroidBuildTool (Join-Path $BuildTools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)

    if (!(Test-Path -LiteralPath $keystore)) {
        Invoke-AndroidBuildTool (Join-Path $Jdk 'bin/keytool.exe') @('-genkeypair', '-keystore', $keystore,
            '-storetype', 'JKS', '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey',
            '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=AIKUMA Android Debug')
    }
    $signer = Join-Path $BuildTools 'apksigner.bat'
    Invoke-AndroidBuildTool $signer @('sign', '--ks', $keystore, '--ks-key-alias', 'androiddebugkey',
        '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', $apk, $aligned)
    Invoke-AndroidBuildTool $signer @('verify', '--verbose', $apk)
    Write-Output $apk
} finally {
    $env:JAVA_HOME = $previousJavaHome
}
