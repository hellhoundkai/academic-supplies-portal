(function (global) {
  const App = (global.SupplyApp = global.SupplyApp || {});
  const { DEFAULT_ITEMS, DEFAULT_SETTINGS, DEFAULT_STAFF } = App;

  const STORAGE_KEYS = {
    ITEMS: 'academic_supplies_items_v1',
    REQUESTS: 'academic_supplies_requests_v1',
    LOGS: 'academic_supplies_logs_v1',
    SETTINGS: 'academic_supplies_settings_v1',
    SESSION: 'academic_supplies_admin_session_v1',
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function generateId(prefix = 'id') {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function isValidFirebaseConfig(cfg) {
    return Boolean(cfg && cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
  }

  function ensureAddedDefaultTitles(list) {
    if (!Array.isArray(list) || list.length === 0) return deepClone(DEFAULT_STAFF);
    // 若仍為舊版預設 12 筆（staff-01..staff-12），自動補上新增的教學幹事與註冊幹事
    const isLegacy12 =
      list.length === 12 &&
      list.every((s, idx) => s && s.id === `staff-${String(idx + 1).padStart(2, '0')}`);
    if (!isLegacy12) return list;
    const next = list.slice();
    for (const extra of DEFAULT_STAFF.slice(12)) {
      if (!next.some((s) => s.title === extra.title)) {
        next.push({ ...extra });
      }
    }
    return next;
  }

  class SupplyStore {
    constructor() {
      this.listeners = new Set();
      this.mode = 'local'; // 'local' | 'firebase'
      this.firebaseReady = false;
      this.firebaseError = null;
      this.configBootstrapped = false; // Firestore system_config/main 是否已建立
      this.fb = null; // { app, auth, db, appMod, authMod, fsMod }
      this.unsubscribers = [];
      this.unsubRequests = null;
      this.unsubLogs = null;
      this.logsCloudRestricted = false;
      this.staffCloudRestricted = false;

      this.state = {
        items: [],
        requests: [],
        inventoryLogs: [],
        settings: deepClone(DEFAULT_SETTINGS),
        currentUser: null,
        loading: true,
      };
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    notify() {
      for (const fn of this.listeners) {
        try {
          fn(this.state);
        } catch (err) {
          console.error('Store listener error:', err);
        }
      }
    }

    getState() {
      return this.state;
    }

    getAuthorizedEmails(settings = this.state.settings) {
      const list = [normalizeEmail(settings.directorEmail)];
      if (Array.isArray(settings.backupAdminEmails)) {
        for (const e of settings.backupAdminEmails) {
          const norm = normalizeEmail(e);
          if (norm && !list.includes(norm)) list.push(norm);
        }
      }
      return list.filter(Boolean);
    }

    isEmailAuthorized(email, settings = this.state.settings) {
      const norm = normalizeEmail(email);
      if (!norm) return false;
      return this.getAuthorizedEmails(settings).includes(norm);
    }

    hasFirebaseConfig(settings = this.state.settings) {
      return isValidFirebaseConfig(settings?.firebaseConfig);
    }

    async init() {
      this.loadLocalData();

      // 優先讀取全處室共用的 js/firebaseConfig.js 設定
      const sharedCfg = global.FIREBASE_APP_CONFIG;
      if (isValidFirebaseConfig(sharedCfg)) {
        this.state.settings.firebaseConfig = {
          ...deepClone(DEFAULT_SETTINGS.firebaseConfig),
          ...sharedCfg,
        };
      }

      if (this.hasFirebaseConfig(this.state.settings)) {
        await this.initFirebase(this.state.settings.firebaseConfig);
      } else {
        this.mode = 'local';
        this.state.loading = false;
        this.notify();
      }
    }

    loadLocalData() {
      try {
        const savedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings);
          this.state.settings = {
            ...deepClone(DEFAULT_SETTINGS),
            ...parsed,
            staffList:
              Array.isArray(parsed.staffList) && parsed.staffList.length > 0
                ? ensureAddedDefaultTitles(parsed.staffList)
                : deepClone(DEFAULT_STAFF),
            firebaseConfig: {
              ...deepClone(DEFAULT_SETTINGS.firebaseConfig),
              ...(parsed.firebaseConfig || {}),
            },
          };
        } else {
          this.state.settings = deepClone(DEFAULT_SETTINGS);
          localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.state.settings));
        }

        const savedItems = localStorage.getItem(STORAGE_KEYS.ITEMS);
        if (savedItems) {
          this.state.items = JSON.parse(savedItems);
        } else {
          this.state.items = deepClone(DEFAULT_ITEMS);
          localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(this.state.items));
        }

        const savedRequests = localStorage.getItem(STORAGE_KEYS.REQUESTS);
        this.state.requests = savedRequests ? JSON.parse(savedRequests) : [];

        const savedLogs = localStorage.getItem(STORAGE_KEYS.LOGS);
        this.state.inventoryLogs = savedLogs ? JSON.parse(savedLogs) : [];

        const savedSession = sessionStorage.getItem(STORAGE_KEYS.SESSION);
        if (savedSession) {
          const user = JSON.parse(savedSession);
          if (this.isEmailAuthorized(user.email)) {
            this.state.currentUser = user;
          } else {
            sessionStorage.removeItem(STORAGE_KEYS.SESSION);
          }
        }
      } catch (err) {
        console.error('載入本機資料失敗，將使用預設資料:', err);
        this.state.items = deepClone(DEFAULT_ITEMS);
        this.state.requests = [];
        this.state.settings = deepClone(DEFAULT_SETTINGS);
      }
    }

    saveLocalItems() {
      localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(this.state.items));
    }

    saveLocalRequests() {
      localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(this.state.requests));
    }

    saveLocalLogs() {
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(this.state.inventoryLogs));
    }

    saveLocalSettings() {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.state.settings));
    }

    async initFirebase(firebaseConfig) {
      this.cleanupFirebaseListeners();
      try {
        const [appMod, authMod, fsMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js'),
          import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js'),
        ]);

        const existingApps = appMod.getApps();
        const app = existingApps.length > 0
          ? existingApps[0]
          : appMod.initializeApp(firebaseConfig);

        const auth = authMod.getAuth(app);
        const db = fsMod.getFirestore(app);

        this.fb = { app, auth, db, appMod, authMod, fsMod };
        this.mode = 'firebase';
        this.firebaseReady = true;
        this.firebaseError = null;
        this.state.requests = [];

        // 1. 監聽公開的系統設定 system_config/main（唯讀；首次建立改於主任首次登入時執行）
        const settingsRef = fsMod.doc(db, 'system_config', 'main');
        const unsubSettings = fsMod.onSnapshot(
          settingsRef,
          (snap) => {
            if (snap.exists()) {
              this.configBootstrapped = true;
              const remote = snap.data();
              this.state.settings = {
                ...this.state.settings,
                ...remote,
                staffList:
                  Array.isArray(remote.staffList) && remote.staffList.length > 0
                    ? ensureAddedDefaultTitles(remote.staffList)
                    : this.getStaffList(),
                firebaseConfig: this.state.settings.firebaseConfig,
              };
              this.saveLocalSettings();
            } else {
              this.configBootstrapped = false;
            }
            this.notify();
          },
          (err) => {
            console.warn('讀取 system_config/main 失敗:', err);
          }
        );

        // 2. 監聽公開的文具目錄 catalog_items（若尚未初始化則暫時顯示預設 70 項）
        const itemsCol = fsMod.collection(db, 'catalog_items');
        const unsubItems = fsMod.onSnapshot(
          itemsCol,
          (snap) => {
            if (snap.empty) {
              this.state.items = deepClone(DEFAULT_ITEMS);
            } else {
              const list = [];
              snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
              list.sort(
                (a, b) =>
                  (a.categoryId || '').localeCompare(b.categoryId || '') ||
                  (a.id || '').localeCompare(b.id || '')
              );
              this.state.items = list;
            }
            this.notify();
          },
          (err) => {
            console.warn('讀取 catalog_items 失敗:', err);
          }
        );

        // 3. 監聽 Google 登入狀態（僅在授權教務主任登入後才監聽 supply_requests）
        const unsubAuth = authMod.onAuthStateChanged(auth, async (user) => {
          if (user && user.email) {
            try {
              const latestSnap = await fsMod.getDoc(settingsRef);
              if (latestSnap.exists()) {
                this.configBootstrapped = true;
                this.state.settings = {
                  ...this.state.settings,
                  ...latestSnap.data(),
                  firebaseConfig: this.state.settings.firebaseConfig,
                };
              } else {
                this.configBootstrapped = false;
              }
            } catch (_) {}

            if (this.configBootstrapped && this.isEmailAuthorized(user.email)) {
              this.state.currentUser = {
                email: user.email,
                displayName: user.displayName || '教務主任',
                photoURL: user.photoURL || '',
                isDirector: normalizeEmail(user.email) === normalizeEmail(this.state.settings.directorEmail),
                authProvider: 'google',
              };
              this.startRequestsListener();
              this.startLogsListener();
            } else {
              this.stopRequestsListener();
              this.stopLogsListener();
              this.state.currentUser = null;
            }
          } else {
            this.stopRequestsListener();
            this.stopLogsListener();
            this.state.currentUser = null;
          }
          this.state.loading = false;
          this.notify();
        });

        this.unsubscribers.push(unsubSettings, unsubItems, unsubAuth);
      } catch (err) {
        console.error('Firebase 初始化失敗，已退回本機模式:', err);
        this.mode = 'local';
        this.firebaseReady = false;
        this.firebaseError = err?.message || String(err);
        this.state.loading = false;
        this.notify();
      }
    }

    startRequestsListener() {
      if (!this.fb || this.unsubRequests) return;
      const { db, fsMod } = this.fb;
      const reqCol = fsMod.collection(db, 'supply_requests');
      this.unsubRequests = fsMod.onSnapshot(
        reqCol,
        (snap) => {
          const list = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          this.state.requests = list;
          this.notify();
        },
        (err) => {
          console.error('監聽 supply_requests 權限或連線錯誤:', err);
        }
      );
    }

    stopRequestsListener() {
      if (this.unsubRequests) {
        try {
          this.unsubRequests();
        } catch (_) {}
        this.unsubRequests = null;
      }
      if (this.mode === 'firebase') {
        this.state.requests = [];
      }
    }

    startLogsListener() {
      if (!this.fb || this.unsubLogs) return;
      const { db, fsMod } = this.fb;
      const logsCol = fsMod.collection(db, 'inventory_logs');
      this.unsubLogs = fsMod.onSnapshot(
        logsCol,
        (snap) => {
          this.logsCloudRestricted = false;
          const list = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          this.state.inventoryLogs = list;
          this.saveLocalLogs();
          this.notify();
        },
        (err) => {
          console.warn('監聽 inventory_logs 權限或連線錯誤（暫用本機紀錄）:', err);
          if (err?.code === 'permission-denied') {
            this.logsCloudRestricted = true;
            this.notify();
          }
        }
      );
    }

    stopLogsListener() {
      if (this.unsubLogs) {
        try {
          this.unsubLogs();
        } catch (_) {}
        this.unsubLogs = null;
      }
    }

    cleanupFirebaseListeners() {
      this.stopRequestsListener();
      this.stopLogsListener();
      for (const unsub of this.unsubscribers) {
        try {
          unsub();
        } catch (_) {}
      }
      this.unsubscribers = [];
    }

    // 教務主任首次啟用 Firebase 時，自動寫入 system_config/main 與預設 70 項文具
    async bootstrapFirebaseAsFirstDirector(email) {
      const { db, fsMod } = this.fb;
      const normEmail = normalizeEmail(email);
      const settingsRef = fsMod.doc(db, 'system_config', 'main');

      await fsMod.setDoc(settingsRef, {
        directorEmail: normEmail,
        backupAdminEmails: [],
        academicYear: this.state.settings.academicYear || DEFAULT_SETTINGS.academicYear,
        semester: this.state.settings.semester || DEFAULT_SETTINGS.semester,
        deadline: this.state.settings.deadline || DEFAULT_SETTINGS.deadline,
        organizationTitle: this.state.settings.organizationTitle || DEFAULT_SETTINGS.organizationTitle,
      });

      this.configBootstrapped = true;
      this.state.settings.directorEmail = normEmail;

      const itemsSnap = await fsMod.getDocs(fsMod.collection(db, 'catalog_items'));
      if (itemsSnap.empty) {
        const batch = fsMod.writeBatch(db);
        for (const item of DEFAULT_ITEMS) {
          batch.set(fsMod.doc(db, 'catalog_items', item.id), item);
        }
        await batch.commit();
      }
    }

    // ===== 登入與登出 =====
    async signInWithGoogleFirebase() {
      if (this.mode !== 'firebase' || !this.fb) {
        throw new Error('尚未啟用 Firebase 雲端連線，請先設定 Firebase 專案。');
      }
      if (window.location.protocol === 'file:') {
        throw new Error('Google 帳號登入必須在 https:// 或 http://localhost 網址下運作（無法於 file:// 本機檔案直接彈窗）。請部署至 Firebase Hosting 或使用本機伺服器開啟。');
      }

      const { auth, db, authMod, fsMod } = this.fb;
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await authMod.signInWithPopup(auth, provider);
      const email = normalizeEmail(result.user?.email || '');

      const settingsRef = fsMod.doc(db, 'system_config', 'main');
      const settingsSnap = await fsMod.getDoc(settingsRef);

      if (!settingsSnap.exists()) {
        // 首次啟用資料庫：自動將首位登入者綁定為教務主任並初始化 70 項文具
        await this.bootstrapFirebaseAsFirstDirector(email);
      } else {
        const remote = settingsSnap.data();
        this.configBootstrapped = true;
        this.state.settings = {
          ...this.state.settings,
          ...remote,
          firebaseConfig: this.state.settings.firebaseConfig,
        };
        if (!this.isEmailAuthorized(email, this.state.settings)) {
          await authMod.signOut(auth);
          throw new Error(`帳號「${email}」不在授權名單內，請使用教務主任綁定的 Google 信箱登入。`);
        }
      }

      this.state.currentUser = {
        email,
        displayName: result.user.displayName || '教務主任',
        photoURL: result.user.photoURL || '',
        isDirector: email === normalizeEmail(this.state.settings.directorEmail),
        authProvider: 'google',
      };
      this.startRequestsListener();
      this.startLogsListener();
      this.notify();
      return this.state.currentUser;
    }

    async signInLocalDemo(emailInput) {
      const email = normalizeEmail(emailInput);
      if (!isValidEmail(email)) {
        throw new Error('請輸入有效的 Google 信箱格式。');
      }
      if (!this.isEmailAuthorized(email)) {
        throw new Error(`信箱「${email}」未獲管理權限！僅限綁定的教務主任 Google 信箱進入。`);
      }
      const user = {
        email,
        displayName: normalizeEmail(email) === normalizeEmail(this.state.settings.directorEmail) ? '教務主任' : '授權管理員',
        photoURL: '',
        isDirector: normalizeEmail(email) === normalizeEmail(this.state.settings.directorEmail),
        authProvider: 'local-demo',
      };
      this.state.currentUser = user;
      sessionStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
      this.notify();
      return user;
    }

    async signOut() {
      this.stopRequestsListener();
      this.stopLogsListener();
      if (this.mode === 'firebase' && this.fb) {
        await this.fb.authMod.signOut(this.fb.auth);
      }
      sessionStorage.removeItem(STORAGE_KEYS.SESSION);
      this.state.currentUser = null;
      this.notify();
    }

    // ===== 品項與庫存管理 =====
    async addItem(itemData) {
      const newItem = {
        id: generateId('item'),
        categoryId: itemData.categoryId || 'cat-1',
        name: String(itemData.name || '').trim(),
        specHint: String(itemData.specHint || '').trim(),
        unit: String(itemData.unit || '個').trim(),
        stock: Math.max(0, Number(itemData.stock) || 0),
        minStock: Math.max(0, Number(itemData.minStock) || 0),
        active: itemData.active !== false,
      };

      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        await fsMod.setDoc(fsMod.doc(db, 'catalog_items', newItem.id), newItem);
      } else {
        this.state.items = [...this.state.items, newItem];
        this.saveLocalItems();
        this.notify();
      }
      return newItem;
    }

    async updateItem(id, patch) {
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        await fsMod.updateDoc(fsMod.doc(db, 'catalog_items', id), patch);
      } else {
        this.state.items = this.state.items.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        );
        this.saveLocalItems();
        this.notify();
      }
    }

    async deleteItem(id) {
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        await fsMod.deleteDoc(fsMod.doc(db, 'catalog_items', id));
      } else {
        this.state.items = this.state.items.filter((item) => item.id !== id);
        this.saveLocalItems();
        this.notify();
      }
    }

    async adjustStock(id, delta) {
      const target = this.state.items.find((i) => i.id === id);
      if (!target) return;
      const nextStock = Math.max(0, (Number(target.stock) || 0) + Number(delta));
      await this.updateItem(id, { stock: nextStock });
    }

    async setStock(id, value) {
      const nextStock = Math.max(0, Number(value) || 0);
      await this.updateItem(id, { stock: nextStock });
    }

    async resetAllStockToZero() {
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        const items = this.state.items || [];
        // Firestore writeBatch 上限為 500 筆，分批處理以策安全
        for (let i = 0; i < items.length; i += 400) {
          const batch = fsMod.writeBatch(db);
          const chunk = items.slice(i, i + 400);
          for (const item of chunk) {
            batch.update(fsMod.doc(db, 'catalog_items', item.id), { stock: 0 });
          }
          await batch.commit();
        }
      } else {
        this.state.items = this.state.items.map((item) => ({ ...item, stock: 0 }));
        this.saveLocalItems();
        this.notify();
      }
    }

    async resetDefaultItems() {
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        const snap = await fsMod.getDocs(fsMod.collection(db, 'catalog_items'));
        const batch = fsMod.writeBatch(db);
        snap.forEach((d) => batch.delete(d.ref));
        for (const item of DEFAULT_ITEMS) {
          batch.set(fsMod.doc(db, 'catalog_items', item.id), item);
        }
        await batch.commit();
      } else {
        this.state.items = deepClone(DEFAULT_ITEMS);
        this.saveLocalItems();
        this.notify();
      }
    }

    // ===== 採購需求申請單 =====
    async submitRequest(payload) {
      const reqDoc = {
        id: generateId('req'),
        department: payload.department,
        departmentOther: payload.departmentOther || '',
        applicantName: String(payload.applicantName || '').trim(),
        academicYear: payload.academicYear || this.state.settings.academicYear,
        semester: payload.semester || this.state.settings.semester,
        deadline: payload.deadline || this.state.settings.deadline,
        createdAt: new Date().toISOString(),
        items: (payload.items || []).map((line) => ({
          itemId: line.itemId,
          categoryId: line.categoryId,
          name: line.name,
          specHint: line.specHint || '',
          unit: line.unit,
          quantity: Number(line.quantity) || 1,
          note: String(line.note || '').trim(),
          purchased: false,
          purchasedAt: null,
          stockedIn: false,
        })),
        specialItems: (payload.specialItems || []).map((sp) => ({
          name: String(sp.name || '').trim(),
          brandModelSpec: String(sp.brandModelSpec || '').trim(),
          quantityUnit: String(sp.quantityUnit || '').trim(),
          purpose: String(sp.purpose || '').trim(),
          purchased: false,
          purchasedAt: null,
        })),
      };

      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        await fsMod.setDoc(fsMod.doc(db, 'supply_requests', reqDoc.id), reqDoc);
      } else {
        this.state.requests = [reqDoc, ...this.state.requests];
        this.saveLocalRequests();
        this.notify();
      }
      return reqDoc;
    }

    async toggleRequestLinePurchased(requestId, lineType, lineIndex, purchased, stockInOnPurchase = false) {
      const req = this.state.requests.find((r) => r.id === requestId);
      if (!req) return;

      const updated = deepClone(req);
      const listKey = lineType === 'special' ? 'specialItems' : 'items';
      const line = updated[listKey]?.[lineIndex];
      if (!line) return;

      line.purchased = Boolean(purchased);
      line.purchasedAt = purchased ? new Date().toISOString() : null;

      if (lineType === 'standard' && purchased && stockInOnPurchase && !line.stockedIn && line.itemId) {
        line.stockedIn = true;
        await this.adjustStock(line.itemId, Number(line.quantity) || 0);
      }

      await this.saveRequestUpdate(updated);
    }

    async markItemPurchasedAcrossRequests(itemId, purchased, addQtyToStock = 0) {
      const affected = this.state.requests.filter((r) =>
        (r.items || []).some((l) => l.itemId === itemId)
      );
      for (const req of affected) {
        const updated = deepClone(req);
        let changed = false;
        for (const line of updated.items || []) {
          if (line.itemId === itemId && line.purchased !== purchased) {
            line.purchased = purchased;
            line.purchasedAt = purchased ? new Date().toISOString() : null;
            if (purchased && addQtyToStock > 0) {
              line.stockedIn = true;
            }
            changed = true;
          }
        }
        if (changed) {
          await this.saveRequestUpdate(updated);
        }
      }
      if (purchased && addQtyToStock > 0) {
        await this.adjustStock(itemId, addQtyToStock);
      }
    }

    async markRequestAllPurchased(requestId, purchased) {
      const req = this.state.requests.find((r) => r.id === requestId);
      if (!req) return;
      const updated = deepClone(req);
      const now = purchased ? new Date().toISOString() : null;
      for (const line of updated.items || []) {
        line.purchased = purchased;
        line.purchasedAt = now;
      }
      for (const sp of updated.specialItems || []) {
        sp.purchased = purchased;
        sp.purchasedAt = now;
      }
      await this.saveRequestUpdate(updated);
    }

    async saveRequestUpdate(updatedReq) {
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        await fsMod.setDoc(fsMod.doc(db, 'supply_requests', updatedReq.id), updatedReq);
      } else {
        this.state.requests = this.state.requests.map((r) =>
          r.id === updatedReq.id ? updatedReq : r
        );
        this.saveLocalRequests();
        this.notify();
      }
    }

    async deleteRequest(requestId) {
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        await fsMod.deleteDoc(fsMod.doc(db, 'supply_requests', requestId));
      } else {
        this.state.requests = this.state.requests.filter((r) => r.id !== requestId);
        this.saveLocalRequests();
        this.notify();
      }
    }

    // ===== 教務處職位與人員名單管理 =====
    getStaffList() {
      const list = this.state.settings?.staffList;
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
      return deepClone(DEFAULT_STAFF);
    }

    async updateStaffList(nextList) {
      const cleaned = (nextList || [])
        .map((s, idx) => ({
          id: String(s.id || generateId(`staff-${idx + 1}`)).trim(),
          department: String(s.department || '教務處').trim() || '教務處',
          title: String(s.title || '').trim(),
          name: String(s.name || '').trim(),
        }))
        .filter((s) => s.title || s.name);

      await this.updateSettings({ staffList: cleaned });
      return cleaned;
    }

    async resetDefaultStaff() {
      const defaults = deepClone(DEFAULT_STAFF);
      await this.updateSettings({ staffList: defaults });
      return defaults;
    }

    // ===== 快速登記買入（入庫）與同仁領取（出庫） =====
    async recordInventoryTransaction({ type, itemId, quantity, staffId = '', staffTitle = '', staffName = '', note = '' }) {
      const qty = Math.max(1, Math.floor(Number(quantity) || 0));
      if (!qty) throw new Error('請輸入大於 0 的數量');

      const item = this.state.items.find((i) => i.id === itemId);
      if (!item) throw new Error('找不到指定的文具品項');

      const txType = type === 'out' ? 'out' : 'in';
      const stockBefore = Math.max(0, Number(item.stock) || 0);
      const stockAfter = txType === 'in' ? stockBefore + qty : Math.max(0, stockBefore - qty);

      const logDoc = {
        id: generateId('log'),
        type: txType,
        itemId: item.id,
        itemName: item.name,
        unit: item.unit || '個',
        quantity: qty,
        stockBefore,
        stockAfter,
        staffId: txType === 'out' ? String(staffId || '').trim() : '',
        staffTitle: txType === 'out' ? String(staffTitle || '').trim() : '',
        staffName: txType === 'out' ? String(staffName || '').trim() : '',
        note: String(note || '').trim(),
        createdAt: new Date().toISOString(),
        operatorEmail: this.state.currentUser?.email || '',
      };

      // 1. 先更新庫存
      await this.updateItem(item.id, { stock: stockAfter });

      // 2. 寫入進出紀錄
      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        try {
          await fsMod.setDoc(fsMod.doc(db, 'inventory_logs', logDoc.id), logDoc);
          this.logsCloudRestricted = false;
        } catch (err) {
          console.warn('寫入 Firestore inventory_logs 失敗，改存本機快取:', err);
          if (err?.code === 'permission-denied') {
            this.logsCloudRestricted = true;
          }
          this.state.inventoryLogs = [logDoc, ...this.state.inventoryLogs];
          this.saveLocalLogs();
          this.notify();
        }
      } else {
        this.state.inventoryLogs = [logDoc, ...this.state.inventoryLogs];
        this.saveLocalLogs();
        this.notify();
      }

      return logDoc;
    }

    async deleteInventoryLog(logId, revertStock = true) {
      const target = this.state.inventoryLogs.find((l) => l.id === logId);
      if (!target) return;

      if (revertStock && target.itemId) {
        const delta = target.type === 'in' ? -Number(target.quantity || 0) : Number(target.quantity || 0);
        await this.adjustStock(target.itemId, delta);
      }

      if (this.mode === 'firebase' && this.fb && !this.logsCloudRestricted) {
        const { db, fsMod } = this.fb;
        try {
          await fsMod.deleteDoc(fsMod.doc(db, 'inventory_logs', logId));
          return;
        } catch (err) {
          console.warn('刪除 Firestore inventory_logs 失敗:', err);
        }
      }

      this.state.inventoryLogs = this.state.inventoryLogs.filter((l) => l.id !== logId);
      this.saveLocalLogs();
      this.notify();
    }

    // ===== 系統設定（含修改教務主任 Google 信箱） =====
    async updateSettings(patch) {
      const nextSettings = {
        ...this.state.settings,
        ...patch,
        firebaseConfig: {
          ...this.state.settings.firebaseConfig,
          ...(patch.firebaseConfig || {}),
        },
      };

      if (nextSettings.directorEmail) {
        nextSettings.directorEmail = normalizeEmail(nextSettings.directorEmail);
      }
      if (Array.isArray(nextSettings.backupAdminEmails)) {
        nextSettings.backupAdminEmails = nextSettings.backupAdminEmails
          .map(normalizeEmail)
          .filter((e) => e && isValidEmail(e));
      }

      const oldDirector = normalizeEmail(this.state.settings.directorEmail);
      const newDirector = normalizeEmail(nextSettings.directorEmail);

      this.state.settings = nextSettings;
      this.saveLocalSettings();

      if (this.mode === 'firebase' && this.fb) {
        const { db, fsMod } = this.fb;
        const basePayload = {
          directorEmail: nextSettings.directorEmail,
          backupAdminEmails: nextSettings.backupAdminEmails || [],
          academicYear: nextSettings.academicYear,
          semester: nextSettings.semester,
          deadline: nextSettings.deadline,
          organizationTitle: nextSettings.organizationTitle,
        };
        const fullPayload = {
          ...basePayload,
          staffList: this.getStaffList(),
        };
        try {
          await fsMod.setDoc(fsMod.doc(db, 'system_config', 'main'), fullPayload, { merge: true });
          this.staffCloudRestricted = false;
        } catch (err) {
          if (err?.code === 'permission-denied') {
            this.staffCloudRestricted = true;
            // 若 Firestore 規則尚未更新以允許 staffList，先寫回原有 6 欄位以免影響其他設定
            await fsMod.setDoc(fsMod.doc(db, 'system_config', 'main'), basePayload, { merge: true });
          } else {
            throw err;
          }
        }
      } else if (
        this.state.currentUser &&
        this.state.currentUser.authProvider === 'local-demo' &&
        oldDirector !== newDirector &&
        normalizeEmail(this.state.currentUser.email) === oldDirector
      ) {
        this.state.currentUser = {
          ...this.state.currentUser,
          email: newDirector,
          isDirector: true,
        };
        sessionStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(this.state.currentUser));
      }

      this.notify();
      return nextSettings;
    }

    async applyFirebaseConfig(firebaseConfig) {
      const nextSettings = await this.updateSettings({ firebaseConfig });
      if (this.hasFirebaseConfig(nextSettings)) {
        await this.initFirebase(nextSettings.firebaseConfig);
      } else {
        this.cleanupFirebaseListeners();
        this.mode = 'local';
        this.firebaseReady = false;
        this.firebaseError = null;
        this.loadLocalData();
        this.notify();
      }
    }

    // ===== JSON 備份與還原 =====
    exportBackupJson() {
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          version: 2,
          settings: this.state.settings,
          items: this.state.items,
          requests: this.state.requests,
          inventoryLogs: this.state.inventoryLogs,
        },
        null,
        2
      );
    }

    async importBackupJson(jsonText) {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed.items) || !Array.isArray(parsed.requests)) {
        throw new Error('備份檔格式不正確，缺少品項或申請單資料。');
      }
      this.state.items = parsed.items;
      this.state.requests = parsed.requests;
      if (Array.isArray(parsed.inventoryLogs)) {
        this.state.inventoryLogs = parsed.inventoryLogs;
      }
      if (parsed.settings) {
        this.state.settings = {
          ...deepClone(DEFAULT_SETTINGS),
          ...parsed.settings,
          staffList:
            Array.isArray(parsed.settings.staffList) && parsed.settings.staffList.length > 0
              ? parsed.settings.staffList
              : deepClone(DEFAULT_STAFF),
        };
      }
      if (this.mode === 'local') {
        this.saveLocalItems();
        this.saveLocalRequests();
        this.saveLocalLogs();
        this.saveLocalSettings();
        this.notify();
      } else if (this.fb) {
        const { db, fsMod } = this.fb;
        const batch = fsMod.writeBatch(db);
        for (const item of parsed.items) {
          batch.set(fsMod.doc(db, 'catalog_items', item.id), item);
        }
        for (const req of parsed.requests) {
          batch.set(fsMod.doc(db, 'supply_requests', req.id), req);
        }
        await batch.commit();
        if (Array.isArray(parsed.inventoryLogs) && parsed.inventoryLogs.length > 0) {
          try {
            const logBatch = fsMod.writeBatch(db);
            for (const log of parsed.inventoryLogs) {
              logBatch.set(fsMod.doc(db, 'inventory_logs', log.id), log);
            }
            await logBatch.commit();
          } catch (err) {
            console.warn('還原 inventory_logs 至雲端失敗，改存本機:', err);
            this.saveLocalLogs();
          }
        }
        if (parsed.settings) {
          await this.updateSettings(parsed.settings);
        }
      }
    }
  }

  App.isValidEmail = isValidEmail;
  App.store = new SupplyStore();
})(window);
