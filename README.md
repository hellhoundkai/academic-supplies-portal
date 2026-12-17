# 教務處行政人員文具、耗材暨設備採購需求登記系統（Firebase 版）

專為教務處設計的線上文具耗材需求登記與庫存管理網頁系統，完整收錄七大類（70 項標準文具／耗材／資訊周邊與第七類其他特殊採購需求），並整合 **Firebase Cloud Firestore 資料庫 + Google 帳號驗證**。

---

## 一、核心功能

1. **同仁需求登記表單（免登入即可填寫）**
   - 支援選擇申請組別（教學組、註冊組、設備組、資訊組、幹事/其他）、學年度／學期、申請人姓名與繳件期限顯示。
   - 內建一～六大類共 **70 項標準品項**，支援即時搜尋、分類快速跳轉與目前庫存參考。
   - 第七類「其他特殊採購需求」支援動態增減列。
   - 送出後可直接**列印紙本核章表**（含「申請人簽章／彙整承辦人／教務主任核章」三欄）。
2. **教務主任管理介面（綁定 Google 信箱登入）**
   - **可自行修改教務主任 Google 信箱**：進入管理介面 → **⚙️ 系統設定（教務主任信箱）**，隨時修改教務主任信箱（含雙次輸入確認防呆）及備用授權承辦人信箱，立即寫入 Firestore 並同步全系統權限。
   - **採購需求單管理**：逐筆或整單勾選「是否已購買」，支援「已購＋入庫」自動加庫存與匯出 Excel（CSV）。
   - **品項採購彙總**：自動跨表單彙總總需求量，對照庫存計算「建議補購量」。
   - **文具品項與庫存管理**：隨時新增、編輯、隱藏或刪除品項；即時增減目前庫存量並具低庫存警示。

---

## 二、啟用 Firebase 資料庫與 Google 登入（5 分鐘設定步驟）

### 步驟 1：建立 Firebase 專案
1. 前往 [Firebase Console](https://console.firebase.google.com/)，點選「**新增專案（Add project）**」（免費 Spark 方案即可）。
2. 在左側選單進入 **Build → Authentication（驗證）**：
   - 點擊「開始使用（Get started）」。
   - 在 **Sign-in method（登入方式）** 中啟用 **Google** 登入並儲存。
3. 在左側選單進入 **Build → Firestore Database**：
   - 點擊「建立資料庫（Create database）」，選擇鄰近區域（例如 `asia-east1` 台灣）。
   - 建立完成後，切換到 **Rules（規則）** 分頁，將本專案中的 `firestore.rules` 內容完整貼上並點擊 **Publish（發佈）**。

### 步驟 2：填入共用設定檔 `js/firebaseConfig.js`
1. 在 Firebase Console 左上角點擊齒輪圖示 → **專案設定（Project settings）** → 下方「您的應用程式」新增一個 **網頁（Web `</>`）應用程式**。
2. 複製畫面上顯示的 `firebaseConfig`（`apiKey`、`authDomain`、`projectId`、`appId`）。
3. 打開本專案的 `js/firebaseConfig.js`，將四個值貼進去並存檔。

### 步驟 3：部署上線（讓同仁透過網址填寫、啟用 Google 登入）
> 💡 Firebase 的 Google 彈窗登入需要透過 `https://` 或 `http://localhost` 開啟（瀏覽器安全限制不允許在 `file://` 直接使用 Google OAuth 彈窗）。

您可任選以下免費方式上線：
- **方式 A（最簡單，免裝任何工具）**：將整個專案資料夾拖曳到 [Netlify Drop](https://app.netlify.com/drop) 或上傳至 **GitHub Pages**；取得網址後，記得到 Firebase Console → **Authentication → Settings → Authorized domains（已授權的網域）** 將該網址網域加入白名單。
- **方式 B（Firebase Hosting，需安裝 Node.js）**：
  ```powershell
  npx -y firebase-tools@latest login
  npx -y firebase-tools@latest use --add
  npx -y firebase-tools@latest deploy
  ```
  （專案已內建 `firebase.json`、`firestore.rules` 與 `firestore.indexes.json`，執行 `deploy` 會一次部署網頁與安全規則！）

### 步驟 4：首次初始化教務主任信箱
1. 開啟部署後的網頁，點擊右上角 **🔐 管理介面**。
2. 使用**教務主任的 Google 帳號**登入。
3. 系統偵測為首次啟用資料庫時，會**自動將該 Google 信箱綁定為教務主任**，並自動寫入預設的 **70 項標準文具清單**至 Firestore！
4. 日後若教務主任交接或更換信箱，只要在管理介面 → **⚙️ 系統設定（教務主任信箱）** 修改並儲存即可。

---

## 三、Firestore 資料結構與安全性說明

本系統透過 `firestore.rules` 在資料庫層級嚴格控管權限：
- `system_config/main`：存放教務主任信箱、備用管理員信箱、學年度／學期、繳件期限。公開可讀單一文件，僅授權管理員可修改。
- `catalog_items/{itemId}`：存放文具品項與目前庫存量。公開可讀，僅授權管理員可新增、修改、刪除。
- `supply_requests/{requestId}`：存放同仁提交的採購需求單。公開可**建立（create）**，但**讀取、修改已購買狀態與刪除僅限授權的教務主任／管理員**，保護同仁資料安全。
