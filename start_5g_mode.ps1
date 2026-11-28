$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONIOENCODING = "utf-8"
$env:Path = "C:\Program Files\nodejs;C:\Program Files (x86)\cloudflared;C:\Program Files\cloudflared;" + [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $rootDir "backend"
$mobileDir = Join-Path $rootDir "mobile"
$tunnelLog = Join-Path $backendDir "data\cloudflared.log"

New-Item -ItemType Directory -Force -Path (Join-Path $backendDir "data") | Out-Null
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "🚀 [1/3] 正在启动本地佳明 & Gemini AI 后端服务..." -ForegroundColor Green
Start-Process -FilePath (Join-Path $backendDir ".venv\Scripts\python.exe") -ArgumentList "-u", "server.py" -WorkingDirectory $backendDir -WindowStyle Minimized

Start-Sleep -Seconds 2

Write-Host "🌐 [2/3] 正在建立 Cloudflare 加密穿透隧道（支持手机纯 5G 流量连接）..." -ForegroundColor Green
$cfExe = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
if (-not (Test-Path $cfExe)) { $cfExe = "cloudflared.exe" }

Start-Process -FilePath $cfExe -ArgumentList "tunnel", "--url", "http://127.0.0.1:8000", "--no-autoupdate", "--logfile", $tunnelLog -WindowStyle Minimized

$tunnelUrl = ""
for ($i = 0; $i -lt 25; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $tunnelLog) {
        $content = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
        if ($content -match "(https://[a-zA-Z0-9\-]+\.trycloudflare\.com)") {
            $tunnelUrl = $Matches[1]
            break
        }
    }
}

if ($tunnelUrl) {
    Write-Host "✅ 后端 5G 穿透地址已自动就绪: $tunnelUrl" -ForegroundColor Yellow
    $env:EXPO_PUBLIC_API_URL = $tunnelUrl
} else {
    Write-Host "⚠️ 未能自动获取穿透地址，将回退局域网模式" -ForegroundColor Red
}

Write-Host "📱 [3/3] 正在启动 Expo 云端穿透服务（手机打开 Expo Go 点 MyDaily 即可，无需连同一 Wi-Fi）..." -ForegroundColor Green
Write-Host "========================================================" -ForegroundColor Cyan
Set-Location $mobileDir
& "C:\Program Files\nodejs\npx.cmd" expo start --tunnel --port 8081
