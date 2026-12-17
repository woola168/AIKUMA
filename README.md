# 🐾 AI 振源幫幫我 (AI Zhenyuan Help Me)

一個以 **Usamaru (兔丸)** 裡的可愛角色 **熊熊** 為視覺主題的專屬待辦事項 (Todo List) 系統。  
支援事件分類管理、待辦事項的新增／刪除／更名、狀態勾選切換、紙花慶祝特效與 SQLite 本地資料庫持久化儲存。

---

## 🌟 核心功能特色

- **🐻 Usamaru 熊熊 療癒視覺風格**：暖心奶茶色系手帳風格、可愛吉祥物、無事項時的放鬆熊熊（Empty State）。
- **📂 事件分類管理 (Events)**：
  - 支援新增自訂分類，提供可愛 Emoji 代表圖示選擇。
  - 支援事件**即時更名**與**刪除**（刪除時具備防呆確認視窗）。
  - 可切換至單一分類查看，或切換「全部事項」總覽。
- **📝 待辦事項管理 (Todos)**：
  - 支援快速新增事項至當前所選分類。
  - **更名功能**：點擊 ✏️ 按鈕或**直接雙擊文字**即可進行行內即時更名（支援 Enter 儲存、Esc 取消）。
  - **刪除功能**：點擊 🗑️ 按鈕並確認刪除。
  - **完成切換**：點擊可愛圓形打勾框，享受打勾劃線效果與繽紛紙花彩帶慶祝特效！
  - **狀態篩選**：可隨時切換查看「全部」、「進行中」或「已完成」事項。
- **💾 SQLite 持久化資料庫**：
  - 資料儲存於本地 `aikuma.db`，重啟伺服器資料不遺失，且具備外鍵級聯保護。

---

## 🚀 本地快速啟動方式

### 方法一：Windows 一鍵背景啟動（⭐ 最推薦，完全不佔任何視窗）
直接在專案資料夾中雙擊執行：
```text
start_background.bat
```
- **完全隱藏背景執行**：後端伺服器與 Cloudflare 高速外網通道會在背景默默運行，**工作列不會有任何黑色終端機視窗**！
- **自動複製網址**：啟動後會自動將專屬外網網址複製到剪貼簿，並保存一份在專案目錄下的 `外網網址.txt`。
- **如何關閉**：想停止服務時，隨時雙擊 **`stop.bat`** 即可一鍵安全結束所有背景行程。
- **查看狀態**：雙擊 **`status.bat`** 可隨時確認服務是否運行中與查看外網網址。

---

### 方法二：前台視窗啟動
若希望看到詳細即時日誌：
```text
start.bat
```
或按右鍵點選 `run.ps1` 選擇「用 PowerShell 執行」。

> [!TIP]
> **換電腦搬移專案時的注意事項**：
> 1. 新電腦需安裝 Python（下載時請務必勾選 `Add python.exe to PATH`）。
> 2. `start.bat` 與 `run.ps1` 具備**自動修復機制**：偵測到從其他電腦複製過來的舊 `.venv` 時，會自動重建物件，無須手動刪除！
> 3. 已全面修復 Windows 終端機編碼閃退問題，有任何錯誤都會保留視窗提示。

---

### 方法二：指令列啟動 (PowerShell / CMD)

1. **進入專案目錄**：
   ```powershell
   cd c:\Kevin\personal\AIKUMA
   ```

2. **啟用虛擬環境並安裝相依套件**（首次執行）：
   ```powershell
   python -m venv .venv
   .venv\Scripts\pip install -r requirements.txt
   ```

3. **啟動伺服器**：
   ```powershell
   $env:PYTHONIOENCODING="utf-8"
   .venv\Scripts\python main.py
   ```

4. **打開瀏覽器**：
   造訪 [http://localhost:8000](http://localhost:8000) 即可開始使用！

---

## 🌐 讓外部（手機／外網朋友）連上的 4 種方案

如果希望在手機上使用，或分享給外部網路的朋友使用，有以下幾種熱門且簡單的方案：

---

### 方案 1：雙擊 `share.bat`（⭐ 最推薦，Cloudflare 台灣高速節點、免費永久不斷線）

我們已經為您內建了 **`share.bat`** 一鍵外網分享工具：

1. 先執行 `start.bat` 啟動主服務。
2. 另外雙擊執行專案資料夾中的：
   ```text
   share.bat
   ```
   *(首次執行會自動自 Cloudflare 官方下載安全通道元件 `cloudflared.exe`，免註冊帳號、全自動完成)*
3. 視窗日誌中會出現一組專屬 HTTPS 網址（例如：`https://xxxx-xxxx.trycloudflare.com`）。
4. 複製該網址，即可在手機或外網朋友的瀏覽器直接秒開！
5. **優勢**：走 Cloudflare 台灣台北節點，延遲僅 5~15ms，無流量限制、無閒置斷線問題。

---

### 方案 2：Windows 內建 SSH 穿透（⭐ 100% 免下載任何軟體）

Windows 10/11 本身就內建 OpenSSH，如果您不想下載任何東西，只要開啟 PowerShell 輸入：
```powershell
ssh -p 443 -R0:localhost:8000 a.pinggy.io
```
或：
```powershell
ssh -R 80:localhost:8000 nokey@localhost.run
```
輸入後即會直接在終端機顯示一組外網專屬網址。

---

### ⚠️ 關於 Localtunnel (`npx localtunnel`) 容易卡頓斷線的原因

`npx localtunnel` 的免費伺服器位於歐美，且全球大量使用者共用，因此常會發生：
1. **國際線路延遲高**（常達 300~500ms），手機載入網頁極為緩慢。
2. **連線保持機制脆弱**：閒置幾分鐘後隧道容易自動中斷（出現 504 Gateway Timeout）。
3. **訪客驗證干擾**：手機開啟時常被要求輸入 IP 點擊確認才能進入。
**因此強烈建議改用上方方案 1（`share.bat`）或方案 2。**

---

### 方案 3：ngrok（主流熱門穿透工具）

1. 前往 [ngrok.com](https://ngrok.com/) 免費註冊帳號並下載 ngrok 客戶端。
2. 設定一次性 Token：
   ```powershell
   ngrok config add-authtoken <你的Token>
   ```
3. 啟動隧道穿透：
   ```powershell
   ngrok http 8000
   ```
4. 複製終端機給出的 Forwarding 網址（例如：`https://xxxx.ngrok-free.app`）即可外部訪問。

---

### 方案 4：同一 Wi-Fi 區域網路存取（手機免裝任何軟體直接連）

只要你的手機和電腦連在**同一個家用 Wi-Fi** 下：

1. 在電腦的 PowerShell 查詢電腦的區域網路 IP：
   ```powershell
   ipconfig
   ```
   找到「IPv4 位址」（通常是 `192.168.x.x` 或 `10.x.x.x`，例如 `192.168.1.105`）。
2. 用手機瀏覽器打開：
   ```text
   http://192.168.1.105:8000
   ```
   *(註：如果連不上，請至 Windows Defender 防火牆允許 Python 或 Port 8000 通行即可)*

---

## 🐳 NAS / Docker 輕量化部署方式 (Synology / QNAP / unRAID / TrueNAS)

專案已內建 `Dockerfile` 與 `docker-compose.yml`，非常適合 24 小時常駐架設在個人 NAS 上！

- **超低記憶體佔用**：整個容器運行僅佔用 **約 30MB ~ 45MB RAM**，即使是 512MB ~ 1GB 的入門款 NAS 也能輕鬆運行。
- **資料持久化**：資料庫會自動掛載於 NAS 本地的 `./data/aikuma.db`，重啟或升級容器資料永久保留。

### 部署步驟：
1. 將專案整個資料夾複製到 NAS 的共享資料夾中（例如：`/volume1/docker/aikuma`）。
2. 在該目錄下執行：
   ```bash
   docker compose up -d
   ```
   *(或使用 Synology DSM「Container Manager」->「專案」直接匯入 `docker-compose.yml` 點擊建置啟動)*
3. 啟動後即可在任何裝置打開 `http://<你的NAS_IP>:8000` 暢快使用！

---

## 📁 專案架構說明

```
c:/Kevin/personal/AIKUMA/
├── backend/
│   ├── app.py              # FastAPI 應用、REST API 路由與靜態檔案託管
│   ├── database.py         # SQLite 連線與資料庫初始化 (aikuma.db)
│   └── models.py           # Pydantic 資料驗證模型
├── frontend/
│   ├── index.html          # 前端主頁面（標題：AI 振源幫幫我）
│   ├── style.css           # Usamaru 熊熊 奶茶色主題樣式與微動畫
│   ├── app.js              # 前端邏輯（行內更名、刪除、分類切換、紙花）
│   └── assets/             # 熊熊 插畫圖檔 (吉祥物、放鬆睡覺、慶祝)
├── aikuma.db               # SQLite 本地持久化資料庫
├── main.py                 # 後端啟動入口檔案
├── Dockerfile              # NAS / Docker 輕量化映像檔建置檔 (佔用約 35MB RAM)
├── docker-compose.yml      # 一鍵 Docker Compose 部署配置檔
├── start_background.bat    # Windows 一鍵背景無聲啟動 (不佔工作列視窗)
├── stop.bat                # 一鍵安全停止所有背景服務
├── status.bat              # 查看當前服務運行狀態與外網網址
├── start.bat               # Windows 前台視窗啟動批次檔
├── share.bat               # 外部網路高速分享批次檔 (前台視窗模式)
├── requirements.txt        # Python 相依套件列表
└── README.md               # 專案詳細說明文件
```
