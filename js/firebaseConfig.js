// =========================================================================
// Firebase 雲端資料庫設定檔（全教務處共用）
// =========================================================================
// 請前往 Firebase Console (https://console.firebase.google.com/)
// 1. 建立專案並啟用 Authentication -> Google 登入
// 2. 啟用 Cloud Firestore 資料庫
// 3. 在「專案設定 -> 您的應用程式」新增 Web 應用程式，將取得的設定值貼於下方
// 4. 填入後，所有開啟此網頁的同仁都會自動連線至同一個 Firebase Firestore 資料庫！
//    （若留空，系統將自動以單機本機模式運作）
// =========================================================================

window.FIREBASE_APP_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};
