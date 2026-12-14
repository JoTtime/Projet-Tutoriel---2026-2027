<#
.SYNOPSIS
  Builds the demo APK of the jury app, connected to the backend running on this PC.

.DESCRIPTION
  Two ways for the phone to reach the backend:
  - Tunnel (-ApiUrl https://....trycloudflare.com): the phone can be on any network (4G, any Wi-Fi).
    Start the tunnel first: cloudflared tunnel --url http://localhost:8080
  - Same Wi-Fi (no -ApiUrl): the address of this PC on the Wi-Fi is found automatically (or -ApiHost).
    Plain HTTP is then allowed in this debug APK only.

  Steps: writes src/environments/environment.demo.ts (not kept in git), builds the app (configuration "demo"),
  copies it into the Android project, builds a debug APK with Gradle and copies it to dist-apk\Delibero-demo.apk.
  Release builds are not affected: they keep HTTPS only.

.EXAMPLE
  .\scripts\build-demo-apk.ps1
  Same Wi-Fi: the current Wi-Fi address of the PC is read again at every build (like Expo), so rebuild after changing network.
.EXAMPLE
  .\scripts\build-demo-apk.ps1 -ApiHost 192.168.43.10
.EXAMPLE
  .\scripts\build-demo-apk.ps1 -ApiUrl https://words-words-words.trycloudflare.com
#>
param(
  [string]$ApiUrl,
  [string]$ApiHost,
  [int]$ApiPort = 8080
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Find-LanAddress {
  $nics = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
    Where-Object {
      $_.OperationalStatus -eq 'Up' -and
      $_.NetworkInterfaceType -ne 'Loopback' -and
      $_.Name -notmatch 'vEthernet|VirtualBox|VMware|WSL|Hyper-V|Bluetooth' -and
      $_.Description -notmatch 'Virtual|VMware|VirtualBox|Hyper-V|TAP|Bluetooth'
    } |
    Sort-Object { if ($_.NetworkInterfaceType -eq 'Wireless80211') { 0 } else { 1 } }
  foreach ($nic in $nics) {
    $ip = $nic.GetIPProperties().UnicastAddresses |
      Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and -not $_.Address.ToString().StartsWith('169.254.') } |
      Select-Object -First 1
    if ($ip) { return $ip.Address.ToString() }
  }
  return $null
}

if ($ApiUrl) {
  # Tunnel or any HTTPS address of the backend
  $base = $ApiUrl.Trim().TrimEnd('/')
  if ($base -notmatch '^https://') { throw "-ApiUrl must start with https:// (got $base)" }
  $api = if ($base -match '/api/v1$') { $base } else { "$base/api/v1" }
  $plainHttp = $false
} else {
  if (-not $ApiHost) {
    $ApiHost = Find-LanAddress
    if (-not $ApiHost) { throw 'No network address found: connect to the Wi-Fi, or pass -ApiHost <address of the PC> or -ApiUrl <tunnel>.' }
  }
  $api = "http://${ApiHost}:${ApiPort}/api/v1"
  $plainHttp = $true
}
Write-Host "Backend used by the APK: $api" -ForegroundColor Cyan

# The backend must answer at that address (401 without a token is the expected answer).
try {
  Invoke-WebRequest -Uri "$api/auth/session" -UseBasicParsing -TimeoutSec 5 | Out-Null
} catch {
  $code = $_.Exception.Response.StatusCode.value__
  if (-not $code) {
    Write-Warning "The backend does not answer at $api. Start it (port $ApiPort) before the demo."
  }
}
if ($plainHttp) {
  Write-Host "Phone and PC must be on the same Wi-Fi. If the app cannot reach the server, open port $ApiPort once" -ForegroundColor Yellow
  Write-Host "(PowerShell as administrator): New-NetFirewallRule -DisplayName 'Delibero backend $ApiPort' -Direction Inbound -Protocol TCP -LocalPort $ApiPort -Action Allow -Profile Private,Public" -ForegroundColor Yellow
}

# 1. Environment of the demo build (ignored by git)
@"
/** Written by scripts/build-demo-apk.ps1 (not kept in git): address of the backend for the demo APK. */
export const environment = {
  production: true,
  apiBaseUrl: '$api',
  useMockApi: true
};
"@ | Set-Content -Encoding utf8 'src/environments/environment.demo.ts'

# 2. Web build, then copy into the Android project (plain HTTP allowed only for the same-Wi-Fi mode)
npx ng build --configuration demo
if ($LASTEXITCODE -ne 0) { throw 'ng build failed' }
if ($plainHttp) { $env:DELIBERO_LAN = '1' }
try {
  npx cap sync android
  if ($LASTEXITCODE -ne 0) { throw 'cap sync failed' }
} finally {
  Remove-Item Env:DELIBERO_LAN -ErrorAction SilentlyContinue
}

# 3. Java 21 and the Android SDK installed by Android Studio. The Android build needs Java 21: the Java 25 of the
#    backend (often in JAVA_HOME) is refused by Gradle ("Unsupported class file major version 69").
# ProgramW6432 is the 64-bit Program Files even from a 32-bit PowerShell (where ProgramFiles is the x86 folder).
$studioJava = @(
  "$env:ProgramW6432\Android\Android Studio\jbr",
  "$env:ProgramFiles\Android\Android Studio\jbr",
  "$env:LOCALAPPDATA\Programs\Android Studio\jbr"
) | Where-Object { $_ -and (Test-Path "$_\bin\java.exe") } | Select-Object -First 1
if ($studioJava) {
  $env:JAVA_HOME = $studioJava
} elseif (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
  throw 'Java 21 not found: install Android Studio, or set JAVA_HOME to a Java 21.'
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
if (-not (Test-Path 'android/local.properties')) {
  "sdk.dir=$($env:ANDROID_HOME -replace '\\', '\\')" | Set-Content -Encoding ascii 'android/local.properties'
}

Push-Location android
try {
  .\gradlew.bat assembleDebug
  if ($LASTEXITCODE -ne 0) { throw 'Gradle build failed' }
} finally {
  Pop-Location
}

New-Item -ItemType Directory -Force 'dist-apk' | Out-Null
$apk = 'dist-apk\Delibero-demo.apk'
Copy-Item 'android/app/build/outputs/apk/debug/app-debug.apk' $apk -Force
Write-Host ''
Write-Host "APK ready: $(Resolve-Path $apk)" -ForegroundColor Green
Write-Host "It talks to $api : keep the backend (and the tunnel, if any) running during the demo."
