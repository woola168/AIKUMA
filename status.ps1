# status.ps1 - 檢查「AI 振源幫幫我」服務狀態
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Host.UI.RawUI.WindowTitle = "AI 振源幫幫我 - 服務狀態"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  🔍 正在檢查「AI 振源幫幫我」服務狀態..." -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$baseDir = $PSScriptRoot
$isPortRunning = $false
try {
    $conns = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
    if ($conns) { $isPortRunning = $true }
} catch {}

$cfRunning = (Get-Process cloudflared -ErrorAction SilentlyContinue) -ne $null

Write-Host "1. 本地伺服器 (Port 8000)：" -NoNewline
if ($isPortRunning) {
    Write-Host "【運行中 ✔】 (http://localhost:8000)" -ForegroundColor Green
} else {
    Write-Host "【未啟動 ❌】" -ForegroundColor Gray
}

Write-Host "2. Cloudflare 外網通道：" -NoNewline
if ($cfRunning) {
    Write-Host "【運行中 ✔】" -ForegroundColor Green
    $urlFile = Join-Path $baseDir "外網網址.txt"
    if (Test-Path $urlFile) {
        Write-Host ""
        Write-Host "   目前外網網址紀錄：" -ForegroundColor Yellow
        Get-Content $urlFile | ForEach-Object { Write-Host "   $_" -ForegroundColor Cyan }
    }
} else {
    Write-Host "【未啟動 ❌】" -ForegroundColor Gray
}

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Read-Host "請按 Enter 鍵關閉此視窗..."
