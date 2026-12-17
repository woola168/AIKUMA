# start_background.ps1 - AI 振源幫幫我 背景啟動腳本
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Host.UI.RawUI.WindowTitle = "AI 振源幫幫我 - 背景啟動"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  🐾 正在以背景模式啟動「AI 振源幫幫我」..." -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$baseDir = $PSScriptRoot

# 1. 確保舊的背景服務先停止，避免 Port 8000 衝突
$pidFile = Join-Path $baseDir ".server.pid"
if (Test-Path $pidFile) {
    Write-Host "🔄 偵測到先前可能有背景服務執行，正在整理釋放..." -ForegroundColor Gray
    & (Join-Path $baseDir "stop.ps1") -Quiet
}

# 2. 檢查 Python 與虛擬環境
$pythonExe = Join-Path $baseDir ".venv\Scripts\python.exe"
if (-not (Test-Path $pythonExe)) {
    Write-Host "❌ [錯誤] 找不到 .venv 虛擬環境，請先執行一次 start.bat 進行初始化！" -ForegroundColor Red
    Read-Host "請按 Enter 鍵關閉視窗..."
    exit 1
}

# 3. 檢查 cloudflared.exe
$cfExe = Join-Path $baseDir "cloudflared.exe"
if (-not (Test-Path $cfExe)) {
    if (Get-Command cloudflared -ErrorAction SilentlyContinue) {
        $cfExe = "cloudflared"
    } else {
        Write-Host "📥 正在下載 Cloudflare 穿透工具..." -ForegroundColor Cyan
        $downloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
        try {
            Invoke-WebRequest -Uri $downloadUrl -OutFile $cfExe -UseBasicParsing
        } catch {
            Write-Host "⚠️ 下載失敗，請檢查網路連線。" -ForegroundColor Red
            Read-Host "請按 Enter 鍵關閉視窗..."
            exit 1
        }
    }
}

# 4. 清理舊日誌
$tunnelLog = Join-Path $baseDir "tunnel.log"
if (Test-Path $tunnelLog) {
    Remove-Item -Force $tunnelLog -ErrorAction SilentlyContinue
}

# 5. 啟動 Python 後端 (背景隱藏視窗)
Write-Host "[1/3] 正在背景啟動後端伺服器 (Port 8000)..." -ForegroundColor Cyan
$env:PYTHONIOENCODING = "utf-8"
$pyProc = Start-Process -FilePath $pythonExe -ArgumentList "main.py" -WorkingDirectory $baseDir -WindowStyle Hidden -PassThru

# 6. 啟動 Cloudflare Tunnel (背景隱藏視窗)
Write-Host "[2/3] 正在背景啟動 Cloudflare 高速外網通道..." -ForegroundColor Cyan
$cfProc = Start-Process -FilePath $cfExe -ArgumentList "tunnel --url http://localhost:8000 --logfile `"$tunnelLog`"" -WorkingDirectory $baseDir -WindowStyle Hidden -PassThru

# 記錄 PID 以便 stop.bat 準確關閉
Set-Content -Path $pidFile -Value "$($pyProc.Id),$($cfProc.Id)" -Encoding UTF8

# 7. 輪詢取得外網網址
Write-Host "[3/3] 正在連接 Cloudflare 台北節點取得專屬網址..." -ForegroundColor Cyan
$publicUrl = $null
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $tunnelLog) {
        $lines = Get-Content $tunnelLog -ErrorAction SilentlyContinue
        $matched = $lines | Select-String 'https://[a-zA-Z0-9-]+\.trycloudflare\.com'
        if ($matched) {
            $publicUrl = $matched.Matches[0].Value
            break
        }
    }
}

Write-Host ""
Write-Host "========================================================" -ForegroundColor Green
Write-Host "  🎉 背景啟動成功！" -ForegroundColor Green
Write-Host "  👉 本機網址: http://localhost:8000" -ForegroundColor Yellow
if ($publicUrl) {
    Write-Host "  👉 外網網址: $publicUrl" -ForegroundColor Yellow
    Set-Clipboard -Value $publicUrl -ErrorAction SilentlyContinue
    $urlContent = "AI 振源幫幫我 - 外部網路專屬網址`r`n$publicUrl`r`n(產生時間: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))"
    Set-Content -Path (Join-Path $baseDir "外網網址.txt") -Value $urlContent -Encoding UTF8
    Write-Host "  （已自動為您複製外網網址至剪貼簿，並保存至 外網網址.txt）" -ForegroundColor Cyan
} else {
    Write-Host "  ⚠️ 尚未取得外網網址，請稍後查看 tunnel.log" -ForegroundColor Yellow
}
Write-Host "========================================================" -ForegroundColor Green
Write-Host "  提示：若要停止背景服務，隨時雙擊 stop.bat 即可！" -ForegroundColor Gray
Write-Host ""

# 自動開啟本機網頁
Start-Process "http://localhost:8000"

# 彈出 Windows 原生確認對話框，點擊「確定」後自動關閉黑色視窗
try {
    Add-Type -AssemblyName System.Windows.Forms
    $dialogMsg = "🐾「AI 振源幫幫我」已在背景成功啟動！`r`n`r`n" +
                 "👉 本機網址：http://localhost:8000`r`n"
    if ($publicUrl) {
        $dialogMsg += "👉 外網網址：$publicUrl`r`n`r`n" +
                      "（外網網址已自動複製到剪貼簿，並儲存在 外網網址.txt）`r`n`r`n"
    }
    $dialogMsg += "想停止服務時，隨時雙擊專案資料夾裡的「stop.bat」即可。"
    
    [System.Windows.Forms.MessageBox]::Show($dialogMsg, "AI 振源幫幫我 - 背景啟動完成", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null
} catch {
    Start-Sleep -Seconds 3
}
