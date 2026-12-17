# stop.ps1 - AI 振源幫幫我 停止背景服務
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

param([switch]$Quiet)

$Host.UI.RawUI.WindowTitle = "AI 振源幫幫我 - 停止背景服務"

if (-not $Quiet) {
    Write-Host "========================================================" -ForegroundColor Cyan
    Write-Host "  🛑 正在停止「AI 振源幫幫我」背景服務..." -ForegroundColor Yellow
    Write-Host "========================================================" -ForegroundColor Cyan
}

$baseDir = $PSScriptRoot
$pidFile = Join-Path $baseDir ".server.pid"

# 1. 根據記錄的 PID 停止
if (Test-Path $pidFile) {
    $pids = (Get-Content $pidFile -ErrorAction SilentlyContinue) -split ','
    foreach ($p in $pids) {
        $pidNum = $p.Trim()
        if ($pidNum -match '^\d+$') {
            try {
                Stop-Process -Id ([int]$pidNum) -Force -ErrorAction SilentlyContinue
            } catch {}
        }
    }
    Remove-Item -Force $pidFile -ErrorAction SilentlyContinue
}

# 2. 確保占用 8000 port 的行程被釋放
try {
    $portOwners = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($ownerId in $portOwners) {
        if ($ownerId -gt 0) {
            Stop-Process -Id $ownerId -Force -ErrorAction SilentlyContinue
        }
    }
} catch {}

# 3. 確保 cloudflared 停止
Get-Process -Name cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

if (-not $Quiet) {
    Write-Host ""
    Write-Host "✔ 背景服務已全部安全停止！" -ForegroundColor Green
    Write-Host "========================================================" -ForegroundColor Cyan
    Write-Host ""
    Read-Host "請按 Enter 鍵關閉此視窗..."
}
