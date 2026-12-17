(function (global) {
  const { store, FormView, AdminView } = global.SupplyApp;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class App {
  constructor() {
    this.route = 'form'; // 'form' | 'admin'
    this.mainEl = document.getElementById('appMain');
    this.navFormBtn = document.getElementById('navFormBtn');
    this.navAdminBtn = document.getElementById('navAdminBtn');
    this.loginModal = document.getElementById('loginModal');
    this.loginModalBody = document.getElementById('loginModalBody');
    this.printSheet = document.getElementById('printSheet');
    this.toastContainer = document.getElementById('toastContainer');

    this.formView = new FormView({
      store,
      onToast: (msg, type) => this.showToast(msg, type),
      onPrintRequest: (req) => this.printRequest(req),
    });

    this.adminView = new AdminView({
      store,
      onToast: (msg, type) => this.showToast(msg, type),
      onPrintRequest: (req) => this.printRequest(req),
      onSignOut: async () => {
        await store.signOut();
        this.route = 'form';
        this.showToast('已登出管理介面', 'info');
        this.render();
      },
    });
  }

  async start() {
    this.bindGlobalEvents();
    store.subscribe(() => this.render());
    await store.init();
    this.render();
  }

  bindGlobalEvents() {
    this.navFormBtn?.addEventListener('click', () => {
      this.route = 'form';
      this.render();
    });

    this.navAdminBtn?.addEventListener('click', () => {
      const user = store.getState().currentUser;
      if (user) {
        this.route = 'admin';
        this.render();
      } else {
        this.openLoginModal();
      }
    });

    document.getElementById('closeLoginModalBtn')?.addEventListener('click', () => {
      this.closeLoginModal();
    });

    this.loginModal?.addEventListener('click', (e) => {
      if (e.target === this.loginModal) this.closeLoginModal();
    });
  }

  showToast(message, type = 'info') {
    const colors = {
      success: 'bg-emerald-700 text-white',
      error: 'bg-rose-600 text-white',
      info: 'bg-navy-900 text-white',
    };
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium transition-all ${colors[type] || colors.info}`;
    toast.textContent = message;
    this.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-1');
      setTimeout(() => toast.remove(), 250);
    }, 3000);
  }

  openLoginModal() {
    const state = store.getState();
    const isFirebase = store.mode === 'firebase';
    const currentDirector = state.settings.directorEmail;

    this.loginModalBody.innerHTML = isFirebase
      ? `
        <p class="text-sm text-slate-600 leading-relaxed">
          ${
            store.configBootstrapped
              ? '請使用綁定之教務主任 Google 信箱登入管理介面。'
              : '偵測到為<strong>首次啟用 Firebase 雲端資料庫</strong>：請使用教務主任的 Google 帳號登入，系統將自動綁定該信箱為教務主任並建立預設 70 項文具目錄。'
          }
        </p>
        ${
          store.configBootstrapped
            ? `<div class="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-600">
                目前授權之教務主任信箱：<br />
                <span class="font-mono font-bold text-navy-900 text-sm">${escapeHtml(currentDirector)}</span>
              </div>`
            : `<div class="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs text-emerald-800">
                ✨ 首次登入完成後，您隨時可在管理介面的「系統設定」更改教務主任信箱。
              </div>`
        }
        <div id="loginErrorMsg" class="hidden p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"></div>
        <button type="button" id="googleOAuthLoginBtn"
          class="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors">
          <svg class="w-5 h-5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
            <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"/>
            <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"/>
            <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
          </svg>
          使用 Google 帳號登入
        </button>
      `
      : `
        <div class="bg-sky-50 border border-sky-200 rounded-lg p-3 text-xs text-sky-900 leading-relaxed">
          <strong>本機單機展示模式：</strong>尚未設定 Firebase 雲端連線，請輸入綁定的教務主任 Google 信箱驗證進入（進入後可在「系統設定」自行修改教務主任信箱，或連結 Firebase 啟用真實 Google 彈窗登入）。
        </div>
        <div class="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div>
            <span class="text-slate-500">目前綁定教務主任信箱：</span>
            <div class="font-mono font-bold text-navy-900 text-sm mt-0.5">${escapeHtml(currentDirector)}</div>
          </div>
          <button type="button" id="fillDemoEmailBtn" class="px-2.5 py-1 rounded bg-navy-100 hover:bg-navy-200 text-navy-900 font-semibold shrink-0">
            一鍵填入
          </button>
        </div>
        <div id="loginErrorMsg" class="hidden p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"></div>
        <form id="localDemoLoginForm" class="space-y-3">
          <div>
            <label class="block text-sm font-semibold text-slate-800 mb-1">Google 信箱</label>
            <input type="email" id="loginEmailInput" required placeholder="請輸入教務主任 Google 信箱"
              class="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600" />
          </div>
          <button type="submit"
            class="w-full py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm transition-colors">
            驗證並進入管理介面
          </button>
        </form>
      `;

    this.loginModal.classList.remove('hidden');
    this.loginModal.classList.add('flex');

    const errBox = this.loginModalBody.querySelector('#loginErrorMsg');
    const showErr = (msg) => {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
    };

    this.loginModalBody.querySelector('#googleOAuthLoginBtn')?.addEventListener('click', async () => {
      try {
        await store.signInWithGoogleFirebase();
        this.closeLoginModal();
        this.route = 'admin';
        this.showToast('Google 帳號驗證成功，歡迎進入管理介面', 'success');
        this.render();
      } catch (err) {
        showErr(err.message || 'Google 登入失敗');
      }
    });

    this.loginModalBody.querySelector('#fillDemoEmailBtn')?.addEventListener('click', () => {
      const inp = this.loginModalBody.querySelector('#loginEmailInput');
      if (inp) {
        inp.value = currentDirector;
        inp.focus();
      }
    });

    this.loginModalBody.querySelector('#localDemoLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = this.loginModalBody.querySelector('#loginEmailInput')?.value || '';
      try {
        await store.signInLocalDemo(email);
        this.closeLoginModal();
        this.route = 'admin';
        this.showToast('教務主任信箱驗證成功！', 'success');
        this.render();
      } catch (err) {
        showErr(err.message);
      }
    });
  }

  closeLoginModal() {
    this.loginModal.classList.add('hidden');
    this.loginModal.classList.remove('flex');
  }

  printRequest(req) {
    const settings = store.getState().settings;
    const deptLabel =
      req.department === '幹事/其他' && req.departmentOther
        ? `幹事/其他：${req.departmentOther}`
        : req.department;

    const stdRows = (req.items || [])
      .map(
        (it, i) => `
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td><strong>${escapeHtml(it.name)}</strong> ${it.specHint ? `<span style="color:#475569;font-size:9.5pt;">${escapeHtml(it.specHint)}</span>` : ''}</td>
            <td style="text-align:center;">${escapeHtml(it.unit)}</td>
            <td style="text-align:center;">${escapeHtml(it.quantity)}</td>
            <td>${escapeHtml(it.note || '')}</td>
          </tr>
        `
      )
      .join('');

    const spRows = (req.specialItems || [])
      .map(
        (sp) => `
          <tr>
            <td>${escapeHtml(sp.name)}</td>
            <td>${escapeHtml(sp.brandModelSpec || '')}</td>
            <td style="text-align:center;">${escapeHtml(sp.quantityUnit || '')}</td>
            <td>${escapeHtml(sp.purpose || '')}</td>
          </tr>
        `
      )
      .join('');

    this.printSheet.innerHTML = `
      <div style="font-family:'Noto Sans TC','Microsoft JhengHei',sans-serif;">
        <h1 style="text-align:center;font-size:17pt;font-weight:700;margin-bottom:12px;">
          ${escapeHtml(settings.organizationTitle || '教務處行政人員文具、耗材暨設備採購需求登記表')}
        </h1>
        <table class="print-table" style="margin-bottom:14px;">
          <tr>
            <td style="width:58%;"><strong>申請組別：</strong>${escapeHtml(deptLabel)}</td>
            <td><strong>學年度／學期：</strong>${escapeHtml(req.academicYear)} 學年度 第 ${escapeHtml(req.semester)} 學期</td>
          </tr>
          <tr>
            <td><strong>申請人姓名：</strong>${escapeHtml(req.applicantName)}</td>
            <td><strong>申請單號：</strong>${escapeHtml(req.id)}　<strong>繳件期限：</strong>${escapeHtml(req.deadline || settings.deadline)}</td>
          </tr>
        </table>

        ${
          stdRows
            ? `
              <h2 style="font-size:12pt;font-weight:700;margin:10px 0 6px;">標準文具與耗材需求明細</h2>
              <table class="print-table" style="margin-bottom:14px;">
                <thead>
                  <tr>
                    <th style="width:42px;">項次</th>
                    <th>品項名稱與規格／用途參考</th>
                    <th style="width:54px;">單位</th>
                    <th style="width:74px;">需求數量</th>
                    <th style="width:28%;">規格備註（顏色／尺寸／型號等）</th>
                  </tr>
                </thead>
                <tbody>${stdRows}</tbody>
              </table>
            `
            : ''
        }

        ${
          spRows
            ? `
              <h2 style="font-size:12pt;font-weight:700;margin:10px 0 6px;">七、其他特殊採購需求（未列品項、特定零件或設備）</h2>
              <table class="print-table" style="margin-bottom:14px;">
                <thead>
                  <tr>
                    <th>品項名稱</th>
                    <th>廠牌／機器型號與規格</th>
                    <th style="width:90px;">數量／單位</th>
                    <th>用途說明</th>
                  </tr>
                </thead>
                <tbody>${spRows}</tbody>
              </table>
            `
            : ''
        }

        <table class="print-table" style="margin-top:20px;">
          <thead>
            <tr>
              <th style="width:33.3%;">申請人簽章</th>
              <th style="width:33.3%;">彙整承辦人</th>
              <th style="width:33.3%;">教務主任核章</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="print-sign-box">日期：　　　／　　　</td>
              <td class="print-sign-box">日期：　　　／　　　</td>
              <td class="print-sign-box">日期：　　　／　　　</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    window.print();
  }

  render() {
    const state = store.getState();

    // 若處於管理路由但未登入，自動導回前台
    if (this.route === 'admin' && !state.currentUser) {
      this.route = 'form';
    }

    // 更新導覽列高亮狀態
    const activeCls = 'bg-navy-900 text-white shadow-sm';
    const inactiveCls = 'bg-slate-100 text-slate-700 hover:bg-slate-200';

    this.navFormBtn.className = `px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
      this.route === 'form' ? activeCls : inactiveCls
    }`;
    this.navAdminBtn.className = `px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
      this.route === 'admin' ? activeCls : inactiveCls
    }`;
    this.navAdminBtn.textContent = state.currentUser ? '⚙️ 管理介面（已登入）' : '🔐 管理介面';

    if (this.route === 'admin') {
      this.adminView.render(this.mainEl);
    } else {
      this.formView.render(this.mainEl);
    }
  }
}

const app = new App();
document.addEventListener('DOMContentLoaded', () => app.start());
})(window);
