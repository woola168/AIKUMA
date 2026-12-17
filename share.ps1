# share.ps1 - AI 振源幫幫我 外部網路分享連線 (Cloudflare Tunnel)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Host.UI.RawUI.WindowTitle = "AI 振源幫幫我 - 外部網路分享"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  🐾 正在建立「AI 振源幫幫我」高速外部分享連線..." -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$cfExe = Join-Path $PSScriptRoot "cloudflared.exe"

# 1. 檢查本機是否已有 cloudflared
if (-not (Test-Path $cfExe)) {
    if (Get-Command cloudflared -ErrorAction SilentlyContinue) {
        $cfExe = "cloudflared"
    } else {
        Write-Host "📥 首次使用，正在下載 Cloudflare 官方穿透工具 (cloudflared)..." -ForegroundColor Cyan
        Write-Host "   （這是 Cloudflare 官方工具，免註冊、完全免費、速度最快且永不斷線）" -ForegroundColor Gray
        $downloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
        try {
            Invoke-WebRequest -Uri $downloadUrl -OutFile $cfExe -UseBasicParsing
            Write-Host "✔ 下載完成！" -ForegroundColor Green
        } catch {
            Write-Host "⚠️ 自動下載失敗，請嘗試手動執行：winget install --id Cloudflare.cloudflared" -ForegroundColor Red
            Read-Host "請按 Enter 鍵關閉視窗..."
            exit 1
        }
    }
}

Write-Host "🚀 正在啟動 Cloudflare 安全通道 (連線至本機 http://localhost:8000)..." -ForegroundColor Cyan
Write-Host "--------------------------------------------------------" -ForegroundColor Gray
Write-Host "💡 稍後下方日誌中會出現一組專屬網址，格式如下：" -ForegroundColor Yellow
Write-Host "   👉 https://xxxx-xxxx-xxxx.trycloudflare.com" -ForegroundColor Green
Write-Host "   複製這串 HTTPS 網址發給朋友或用手機瀏覽器打開即可！" -ForegroundColor White
Write-Host "   （提示：關閉此視窗即會停止對外分享）" -ForegroundColor Gray
Write-Host "--------------------------------------------------------" -ForegroundColor Gray
Write-Host ""

& $cfExe tunnel --url http://localhost:8000
