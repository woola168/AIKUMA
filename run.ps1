# run.ps1 - AI 振源幫幫我 啟動腳本
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Host.UI.RawUI.WindowTitle = "AI 振源幫幫我 - 伺服器"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  🐾 正在啟動「AI 振源幫幫我」待辦事項服務..." -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

# 1. 尋找系統中的 Python
$pythonCmd = $null
if (Get-Command python -ErrorAction SilentlyContinue) {
    $pythonCmd = "python"
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
    $pythonCmd = "py -3"
}

if (-not $pythonCmd) {
    Write-Host "========================================================" -ForegroundColor Red
    Write-Host "  ❌ [錯誤] 找不到 Python！" -ForegroundColor Red
    Write-Host "========================================================" -ForegroundColor Red
    Write-Host "  這台電腦尚未安裝 Python，或安裝時沒有勾選「Add python.exe to PATH」。" -ForegroundColor White
    Write-Host ""
    Write-Host "  解決方式：" -ForegroundColor Cyan
    Write-Host "  1. 前往官網下載安裝 Python:" -ForegroundColor White
    Write-Host "     👉 https://www.python.org/downloads/" -ForegroundColor Green
    Write-Host "  2. 安裝時務必勾選最下方的選項:" -ForegroundColor White
    Write-Host "     ☑️ [Add python.exe to PATH]" -ForegroundColor Yellow
    Write-Host ""
    Read-Host "請按 Enter 鍵關閉視窗..."
    exit 1
}

$pyVersion = & $pythonCmd.Split()[0] --version 2>&1
Write-Host "✔ 偵測到系統 Python: $pyVersion" -ForegroundColor Green

# 2. 檢查 .venv 是否可用（自動解決從其他電腦複製資料夾的相容問題）
$needRebuild = $false
if (Test-Path ".venv") {
    $testResult = & ".venv\Scripts\python.exe" -c "import sys; print('ok')" 2>&1
    if ($testResult -ne "ok") {
        Write-Host "⚠️ [提示] 偵測到舊的虛擬環境路徑不相容（通常是從其他電腦複製過來）。" -ForegroundColor Yellow
        Write-Host "   正在為這台電腦自動重新建立..." -ForegroundColor Yellow
        Remove-Item -Recurse -Force ".venv" -ErrorAction SilentlyContinue
        $needRebuild = $true
    }
} else {
    $needRebuild = $true
}

if ($needRebuild) {
    Write-Host "[1/3] 正在建立 Python 虛擬環境 (.venv)..." -ForegroundColor Cyan
    if ($pythonCmd -eq "py -3") {
        & py -3 -m venv .venv
    } else {
        & python -m venv .venv
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ [錯誤] 虛擬環境建立失敗！請確認 Python 是否完整安裝。" -ForegroundColor Red
        Read-Host "請按 Enter 鍵關閉視窗..."
        exit 1
    }
    Write-Host "✔ 虛擬環境建立完成！" -ForegroundColor Green
}

# 3. 檢查並安裝套件
Write-Host "[2/3] 檢查相依套件 (requirements.txt)..." -ForegroundColor Cyan
# 升級 pip 避免舊版本 pip 解析現代套件依賴時失敗
& ".venv\Scripts\python.exe" -m pip install --upgrade pip --quiet 2>$null

& ".venv\Scripts\pip.exe" install -r requirements.txt --quiet
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠️ 嘗試顯示詳細安裝訊息..." -ForegroundColor Yellow
    & ".venv\Scripts\pip.exe" install -r requirements.txt
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ [錯誤] 套件安裝失敗，請檢查網路連線或 Python 版本。" -ForegroundColor Red
        Read-Host "請按 Enter 鍵關閉視窗..."
        exit 1
    }
}
Write-Host "✔ 套件檢查完成！" -ForegroundColor Green

# 4. 啟動伺服器並自動開啟網頁
Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  🎉 伺服器啟動成功！" -ForegroundColor Green
Write-Host "  👉 本地網址: http://localhost:8000" -ForegroundColor Yellow
Write-Host "  👉 區網網址: http://0.0.0.0:8000" -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  （提示：按下鍵盤 Ctrl+C 可關閉伺服器）" -ForegroundColor Gray
Write-Host ""

# 自動在預設瀏覽器開啟網頁
Start-Process "http://localhost:8000"

$env:PYTHONIOENCODING = "utf-8"
& ".venv\Scripts\python.exe" main.py

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "❌ 伺服器異常停止。" -ForegroundColor Red
    Read-Host "請按 Enter 鍵關閉視窗..."
}
