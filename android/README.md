# AIKUMA 旅行 Android App

唯讀查看旅程清單與每日行程。預設伺服器為 `https://todo.arashi.myds.me:8443`，可在 App 的「設定」更換。App 使用 `GET /api/trips` 和 `GET /api/trips/{id}/itinerary`。

點選行程可展開景點說明、交通和連結。說明與連結需要搭配新版行程 API。

## 建置 APK

使用 JDK 17、Android SDK Platform 35 和 Build Tools 35.0.0。在 PowerShell 設定 `JAVA_HOME`、`ANDROID_HOME` 後執行：

```powershell
.\android\build.ps1
```

若工具分開存放，可用 `-Jdk`、`-AndroidJar`、`-BuildTools` 指定路徑。產物為 `android/build/AIKUMA-Travel.apk`，使用本機 debug 金鑰簽章。保留 `android/build/aikuma-debug.jks` 可以讓後續本機建置的 APK 直接更新這版。

支援 Android 8.0（API 26）以上。一般伺服器使用 HTTPS。本機測試可以使用 `http://10.0.2.2:8000`（Android 模擬器）或 `http://127.0.0.1:8000`（`adb reverse`）。
