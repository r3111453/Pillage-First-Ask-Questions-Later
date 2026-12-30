# Pillage First 的 Android System WebView 版

這個小型 App 使用手機目前的系統 WebView，透過 HTTPS 開啟本專案的 GitHub Pages 遊戲世界清單。啟動時需要網路。網站更新後，重新開啟 App 就能載入新版。

## 手機需求

- Android 8.0（API 26）以上，WebView 使用 Chromium 111 以上。Android 8 請盡量更新至 138。
- 若手機選用 Chrome 提供 WebView，請更新 Chrome。若選用 Android System WebView，請更新該元件。
- 遊戲需要 JavaScript、DOM Storage、Web Locks、WebAssembly 和支援同步檔案控制代碼的 OPFS。建立世界前會實際測試寫入與讀回。

## 移動存檔

1. 回到原本的遊戲世界清單，關閉其他正在執行同一世界的分頁。
2. 點世界卡片的「⋮」，用「Export game world」匯出 .sqlite3 備份。
3. 在另一邊選「Import game world」，從系統檔案選擇器選取備份。確認進度後再繼續遊玩。

Chrome、這個 App 與其他 App 的資料分開存放。匯入會建立一份獨立的世界。移除 App、清除資料或換用其他簽章前請先完整匯出。

## 建置

使用 JDK 17 或 21、Android SDK Platform 35、Build Tools 35.0.0 和 zip。在專案根目錄依 Pages 流程安裝套件並執行 `npm run inject-graphics`，以便取得原本的圖示。設定 `ANDROID_HOME`、`WEBVIEW_KEYSTORE`（專用的單一金鑰 keystore 路徑）及 `WEBVIEW_STORE_PASS`，再執行 `bash android-webview/build.sh`。輸出為 `android-webview/out/PillageFirst-WebView.apk`。請在版本庫外保管自己的金鑰，日後更新 App 需沿用簽章並提高 versionCode。

App 僅宣告網路權限。匯出透過限定來源的 WebMessagePort 分段傳送，使用者每次都要選擇儲存位置。匯入使用系統文件選擇器。網頁相容程式位於 android-patch，隨 Pages 建置自動套用。

## 驗收

在直向和橫向建立世界、點擊邊緣的資源田、升級建築、回到世界清單並重新進入。確認建造佇列和資源量後匯出，再匯入同一檔案驗證新世界的內容。取消檔案選擇時應能重試。以一般 Chrome 重複測試，確認仍可用瀏覽器下載。
