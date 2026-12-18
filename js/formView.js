(function (global) {
  const App = (global.SupplyApp = global.SupplyApp || {});
  const { CATEGORIES, DEPARTMENTS } = App;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class FormView {
  constructor({ store, onToast, onPrintRequest }) {
    this.store = store;
    this.onToast = onToast;
    this.onPrintRequest = onPrintRequest;

    this.resetDraft();
    this.searchQuery = '';
    this.onlyChecked = false;
    this.lastSubmitted = null;
  }

  getStaffTitleOptions() {
    const staffList = this.store.getStaffList ? this.store.getStaffList() : [];
    const titles = [];
    for (const st of staffList) {
      const t = String(st.title || '').trim();
      if (t && !titles.includes(t)) titles.push(t);
    }
    return titles;
  }

  inferDepartmentFromTitle(title) {
    const t = String(title || '').trim();
    if (t.includes('教學')) return '教學組';
    if (t.includes('註冊')) return '註冊組';
    if (t.includes('設備')) return '設備組';
    if (t.includes('資訊') || t.includes('系統師')) return '資訊組';
    return '幹事/其他';
  }

  resetDraft() {
    const settings = this.store.getState().settings;
    const titles = this.getStaffTitleOptions();
    this.draft = {
      applicantTitle: titles[0] || '',
      academicYear: settings.academicYear || '115',
      semester: settings.semester || '1',
      selectedItems: {}, // { [itemId]: { checked: true, quantity: 1, note: '' } }
      specialItems: [
        { name: '', brandModelSpec: '', quantityUnit: '', purpose: '' },
        { name: '', brandModelSpec: '', quantityUnit: '', purpose: '' },
      ],
    };
  }

  getSelectedCount() {
    const stdCount = Object.values(this.draft.selectedItems).filter((v) => v.checked).length;
    const spCount = this.draft.specialItems.filter((s) => s.name.trim() !== '').length;
    return { stdCount, spCount, total: stdCount + spCount };
  }

  render(container) {
    const state = this.store.getState();
    const { settings, items } = state;
    const activeItems = items.filter((i) => i.active !== false);

    if (this.lastSubmitted) {
      container.innerHTML = this.renderSuccessView(this.lastSubmitted);
      this.bindSuccessEvents(container);
      return;
    }

    const counts = this.getSelectedCount();
    const query = this.searchQuery.trim().toLowerCase();
    const staffTitles = this.getStaffTitleOptions();
    if (!this.draft.applicantTitle || (staffTitles.length > 0 && !staffTitles.includes(this.draft.applicantTitle))) {
      this.draft.applicantTitle = staffTitles[0] || '';
    }

    const categorySectionsHtml = CATEGORIES.map((cat) => {
      let catItems = activeItems.filter((i) => i.categoryId === cat.id);
      if (query) {
        catItems = catItems.filter(
          (i) =>
            i.name.toLowerCase().includes(query) ||
            (i.specHint || '').toLowerCase().includes(query) ||
            cat.name.toLowerCase().includes(query)
        );
      }
      if (this.onlyChecked) {
        catItems = catItems.filter((i) => this.draft.selectedItems[i.id]?.checked);
      }
      if (catItems.length === 0) return '';

      const rowsHtml = catItems
        .map((item) => {
          const sel = this.draft.selectedItems[item.id] || { checked: false, quantity: 1, note: '' };
          const isLowStock = Number(item.stock) <= Number(item.minStock || 0);
          return `
            <tr class="border-b border-slate-200 transition-colors ${sel.checked ? 'bg-blue-50/70' : 'hover:bg-slate-50'}" data-item-row="${escapeHtml(item.id)}">
              <td class="px-3 py-2.5 text-center w-14">
                <input
                  type="checkbox"
                  class="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600 cursor-pointer"
                  data-action="toggle-item"
                  data-item-id="${escapeHtml(item.id)}"
                  ${sel.checked ? 'checked' : ''}
                />
              </td>
              <td class="px-3 py-2.5">
                <label class="cursor-pointer block" data-label-for="${escapeHtml(item.id)}">
                  <span class="font-semibold text-slate-800">${escapeHtml(item.name)}</span>
                  ${item.specHint ? `<span class="text-slate-500 text-xs sm:text-sm ml-1.5">${escapeHtml(item.specHint)}</span>` : ''}
                </label>
              </td>
              <td class="px-3 py-2.5 text-center text-slate-600 w-16 whitespace-nowrap">${escapeHtml(item.unit)}</td>
              <td class="px-3 py-2.5 text-center w-24 whitespace-nowrap hidden md:table-cell">
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                  isLowStock
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-50 text-emerald-700'
                }">
                  庫存 ${Number(item.stock) || 0}
                </span>
              </td>
              <td class="px-3 py-2.5 w-28">
                <input
                  type="number"
                  min="1"
                  max="9999"
                  placeholder="數量"
                  value="${sel.checked ? escapeHtml(sel.quantity) : ''}"
                  data-action="item-qty"
                  data-item-id="${escapeHtml(item.id)}"
                  class="w-full px-2.5 py-1.5 text-sm text-center border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600 focus:border-navy-600 bg-white"
                />
              </td>
              <td class="px-3 py-2.5 min-w-[180px]">
                <input
                  type="text"
                  placeholder="顏色／尺寸／型號等"
                  value="${escapeHtml(sel.note || '')}"
                  data-action="item-note"
                  data-item-id="${escapeHtml(item.id)}"
                  class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600 focus:border-navy-600 bg-white"
                />
              </td>
            </tr>
          `;
        })
        .join('');

      return `
        <section id="${escapeHtml(cat.id)}" class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden scroll-mt-24">
          <div class="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 class="text-base sm:text-lg font-bold text-navy-900">
              ${escapeHtml(cat.code)}、${escapeHtml(cat.name)}
            </h2>
            <span class="text-xs text-slate-500">共 ${catItems.length} 項</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm border-collapse">
              <thead>
                <tr class="bg-navy-900 text-white text-left">
                  <th class="px-3 py-2.5 text-center font-medium w-14">勾選</th>
                  <th class="px-3 py-2.5 font-medium">品項名稱與規格／用途參考</th>
                  <th class="px-3 py-2.5 text-center font-medium w-16">單位</th>
                  <th class="px-3 py-2.5 text-center font-medium w-24 hidden md:table-cell">目前庫存</th>
                  <th class="px-3 py-2.5 text-center font-medium w-28">需求數量</th>
                  <th class="px-3 py-2.5 font-medium">規格備註（顏色／尺寸／型號等）</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }).join('');

    const specialRowsHtml = this.draft.specialItems
      .map(
        (sp, idx) => `
          <tr class="border-b border-slate-200">
            <td class="px-3 py-2">
              <input type="text" placeholder="請填寫品項名稱" value="${escapeHtml(sp.name)}" data-action="special-field" data-index="${idx}" data-field="name"
                class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600" />
            </td>
            <td class="px-3 py-2">
              <input type="text" placeholder="廠牌、型號、規格料號" value="${escapeHtml(sp.brandModelSpec)}" data-action="special-field" data-index="${idx}" data-field="brandModelSpec"
                class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600" />
            </td>
            <td class="px-3 py-2 w-36">
              <input type="text" placeholder="例：2 組" value="${escapeHtml(sp.quantityUnit)}" data-action="special-field" data-index="${idx}" data-field="quantityUnit"
                class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600" />
            </td>
            <td class="px-3 py-2">
              <div class="flex items-center gap-2">
                <input type="text" placeholder="用途說明" value="${escapeHtml(sp.purpose)}" data-action="special-field" data-index="${idx}" data-field="purpose"
                  class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600" />
                ${
                  this.draft.specialItems.length > 1
                    ? `<button type="button" data-action="remove-special" data-index="${idx}" title="刪除此列" class="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition-colors">✕</button>`
                    : ''
                }
              </div>
            </td>
          </tr>
        `
      )
      .join('');

    container.innerHTML = `
      <div class="max-w-6xl mx-auto space-y-6 pb-28">
        <!-- 表單抬頭與基本資料 -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div class="bg-gradient-to-r from-navy-900 to-navy-800 px-6 py-5 text-white">
            <h1 class="text-xl sm:text-2xl font-bold tracking-wide text-center">
              ${escapeHtml(settings.organizationTitle || '教務處行政人員文具、耗材暨設備採購需求登記表')}
            </h1>
            <p class="text-navy-100 text-xs sm:text-sm text-center mt-1.5">
              線上登記即時彙整至教務處管理系統，送出後可列印紙本核章留存
            </p>
          </div>

          <div class="p-5 sm:p-6 space-y-4">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50/70">
              <!-- 申請人員（職稱下拉式選單） -->
              <div class="lg:col-span-5 space-y-1.5">
                <label for="applicantTitleSelect" class="block text-sm font-semibold text-navy-900">申請人員（職稱） <span class="text-rose-500">*</span></label>
                <select
                  id="applicantTitleSelect"
                  class="w-full px-3 py-2 text-sm font-medium border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-navy-600"
                >
                  ${staffTitles
                    .map(
                      (title) => `<option value="${escapeHtml(title)}" ${this.draft.applicantTitle === title ? 'selected' : ''}>${escapeHtml(title)}</option>`
                    )
                    .join('')}
                </select>
              </div>

              <!-- 學年度／學期 -->
              <div class="lg:col-span-4 space-y-1.5">
                <label class="block text-sm font-semibold text-navy-900">學年度／學期</label>
                <div class="flex items-center gap-2 text-sm">
                  <input type="text" id="academicYearInput" value="${escapeHtml(this.draft.academicYear)}"
                    class="w-20 px-2.5 py-1.5 text-center border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-navy-600" />
                  <span>學年度 第</span>
                  <input type="text" id="semesterInput" value="${escapeHtml(this.draft.semester)}"
                    class="w-14 px-2.5 py-1.5 text-center border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-navy-600" />
                  <span>學期</span>
                </div>
              </div>

              <!-- 繳件期限 -->
              <div class="lg:col-span-3 flex items-end">
                <div class="w-full rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2 flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-amber-900 whitespace-nowrap">繳件期限</span>
                  <span class="text-sm font-bold text-amber-800 whitespace-nowrap">${escapeHtml(settings.deadline || '12 月 21 日(一)')}</span>
                </div>
              </div>
            </div>

            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed bg-blue-50/60 border border-blue-100 rounded-lg px-4 py-2.5">
              <strong class="text-navy-900">填寫說明：</strong>
              勾選所需品項，填寫需求數量及規格；單位可依實際採購方式調整。相容耗材、零件請註明廠牌、機型及料號；未列品項請填於第七類。設備採購依校內經費及財產管理程序辦理。
            </p>
          </div>
        </div>

        <!-- 搜尋與快速分類跳轉列 -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-3 sticky top-16 z-20">
          <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div class="relative flex-1 max-w-md">
              <input
                type="search"
                id="formSearchInput"
                value="${escapeHtml(this.searchQuery)}"
                placeholder="搜尋文具品項或規格（如：影印紙、原子筆、USB...）"
                class="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
              <span class="absolute left-3 top-2.5 text-slate-400 text-sm">🔍</span>
            </div>
            <label class="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input type="checkbox" id="onlyCheckedToggle" ${this.onlyChecked ? 'checked' : ''}
                class="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600" />
              <span>僅顯示已勾選品項（${counts.stdCount}）</span>
            </label>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${CATEGORIES.map(
              (c) => `<a href="#${escapeHtml(c.id)}" class="px-2.5 py-1 text-xs font-medium rounded-full bg-slate-100 hover:bg-navy-100 text-slate-700 hover:text-navy-900 transition-colors">${escapeHtml(c.code)}、${escapeHtml(c.name)}</a>`
            ).join('')}
            <a href="#cat-7" class="px-2.5 py-1 text-xs font-medium rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors">七、其他特殊採購需求</a>
          </div>
        </div>

        <!-- 一至六大類品項表 -->
        ${
          categorySectionsHtml ||
          `<div class="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
            找不到符合「${escapeHtml(this.searchQuery)}」的品項，請嘗試其他關鍵字或填寫於下方「第七類、其他特殊採購需求」。
          </div>`
        }

        <!-- 七、其他特殊採購需求 -->
        <section id="cat-7" class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden scroll-mt-24">
          <div class="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 class="text-base sm:text-lg font-bold text-navy-900">
              七、其他特殊採購需求（未列品項、特定零件或設備）
            </h2>
            <button type="button" id="addSpecialRowBtn"
              class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-navy-800 hover:bg-navy-900 text-white transition-colors">
              ＋ 新增一列
            </button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm border-collapse">
              <thead>
                <tr class="bg-navy-900 text-white text-left">
                  <th class="px-3 py-2.5 font-medium">品項名稱</th>
                  <th class="px-3 py-2.5 font-medium">廠牌／機器型號與規格</th>
                  <th class="px-3 py-2.5 font-medium w-36">數量／單位</th>
                  <th class="px-3 py-2.5 font-medium">用途說明</th>
                </tr>
              </thead>
              <tbody>
                ${specialRowsHtml}
              </tbody>
            </table>
          </div>
        </section>

        <!-- 底部固定送出列 -->
        <div class="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200 shadow-lg z-30 no-print">
          <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div class="text-sm text-slate-700">
              已選取 <strong class="text-navy-900 text-base" id="footerStdCount">${counts.stdCount}</strong> 項標準品項，
              <strong class="text-indigo-700 text-base" id="footerSpCount">${counts.spCount}</strong> 項特殊需求
            </div>
            <div class="flex items-center gap-2.5">
              <button type="button" id="resetDraftBtn"
                class="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors">
                清空重填
              </button>
              <button type="button" id="submitFormBtn"
                class="px-5 py-2 text-sm font-semibold rounded-lg bg-navy-900 hover:bg-navy-800 text-white shadow-sm transition-colors">
                送出採購需求登記
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  renderSuccessView(req) {
    return `
      <div class="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6">
        <div class="text-center space-y-2">
          <div class="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-2xl">✓</div>
          <h2 class="text-2xl font-bold text-navy-900">採購需求已成功送出！</h2>
          <p class="text-sm text-slate-600">
            申請單號：<span class="font-mono font-semibold text-slate-800">${escapeHtml(req.id)}</span>
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl p-4 text-sm border border-slate-200">
          <div>
            <div class="text-xs text-slate-500">申請人員（職稱）</div>
            <div class="font-semibold text-slate-800 mt-0.5">${escapeHtml(req.applicantName)}</div>
          </div>
          <div>
            <div class="text-xs text-slate-500">學年度／學期</div>
            <div class="font-semibold text-slate-800 mt-0.5">${escapeHtml(req.academicYear)} 學年度第 ${escapeHtml(req.semester)} 學期</div>
          </div>
          <div>
            <div class="text-xs text-slate-500">登記品項數</div>
            <div class="font-semibold text-navy-900 mt-0.5">${(req.items?.length || 0) + (req.specialItems?.length || 0)} 項</div>
          </div>
        </div>

        <div class="space-y-2">
          <h3 class="text-sm font-bold text-navy-900">本次登記明細</h3>
          <div class="border border-slate-200 rounded-lg overflow-hidden">
            <table class="w-full text-sm">
              <thead class="bg-slate-100 text-slate-700">
                <tr>
                  <th class="px-3 py-2 text-left">品項名稱</th>
                  <th class="px-3 py-2 text-center w-24">數量／單位</th>
                  <th class="px-3 py-2 text-left">規格備註／用途</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200">
                ${(req.items || [])
                  .map(
                    (it) => `
                      <tr>
                        <td class="px-3 py-2 font-medium text-slate-800">${escapeHtml(it.name)}</td>
                        <td class="px-3 py-2 text-center">${escapeHtml(it.quantity)} ${escapeHtml(it.unit)}</td>
                        <td class="px-3 py-2 text-slate-600">${escapeHtml(it.note || '—')}</td>
                      </tr>
                    `
                  )
                  .join('')}
                ${(req.specialItems || [])
                  .map(
                    (sp) => `
                      <tr class="bg-indigo-50/40">
                        <td class="px-3 py-2 font-medium text-indigo-900">【特殊】${escapeHtml(sp.name)}</td>
                        <td class="px-3 py-2 text-center">${escapeHtml(sp.quantityUnit || '—')}</td>
                        <td class="px-3 py-2 text-slate-600">${escapeHtml([sp.brandModelSpec, sp.purpose].filter(Boolean).join(' / ') || '—')}</td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="flex flex-wrap justify-center gap-3 pt-2">
          <button type="button" id="printSubmittedBtn"
            class="px-5 py-2.5 text-sm font-semibold rounded-lg bg-navy-900 hover:bg-navy-800 text-white transition-colors">
            🖨️ 列印紙本申請單（含核章欄）
          </button>
          <button type="button" id="newFormBtn"
            class="px-5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors">
            填寫下一份需求表
          </button>
        </div>
      </div>
    `;
  }

  bindSuccessEvents(container) {
    container.querySelector('#printSubmittedBtn')?.addEventListener('click', () => {
      if (this.onPrintRequest && this.lastSubmitted) {
        this.onPrintRequest(this.lastSubmitted);
      }
    });
    container.querySelector('#newFormBtn')?.addEventListener('click', () => {
      this.lastSubmitted = null;
      this.resetDraft();
      this.render(container);
    });
  }

  updateFooterCounts(container) {
    const counts = this.getSelectedCount();
    const stdEl = container.querySelector('#footerStdCount');
    const spEl = container.querySelector('#footerSpCount');
    if (stdEl) stdEl.textContent = String(counts.stdCount);
    if (spEl) spEl.textContent = String(counts.spCount);
  }

  bindEvents(container) {
    // 申請人員（職稱下拉式選單）
    container.querySelector('#applicantTitleSelect')?.addEventListener('change', (e) => {
      this.draft.applicantTitle = e.target.value;
    });
    container.querySelector('#academicYearInput')?.addEventListener('input', (e) => {
      this.draft.academicYear = e.target.value;
    });
    container.querySelector('#semesterInput')?.addEventListener('input', (e) => {
      this.draft.semester = e.target.value;
    });

    // 搜尋與篩選
    container.querySelector('#formSearchInput')?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      this.searchQuery = e.target.value;
      this.render(container);
      const nextInput = container.querySelector('#formSearchInput');
      if (nextInput) {
        nextInput.focus();
        if (pos !== null) nextInput.setSelectionRange(pos, pos);
      }
    });

    container.querySelector('#onlyCheckedToggle')?.addEventListener('change', (e) => {
      this.onlyChecked = e.target.checked;
      this.render(container);
    });

    // 品項勾選／數量／備註
    container.querySelectorAll('[data-action="toggle-item"]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const id = e.target.dataset.itemId;
        const checked = e.target.checked;
        if (checked) {
          const prev = this.draft.selectedItems[id] || { quantity: 1, note: '' };
          this.draft.selectedItems[id] = { checked: true, quantity: prev.quantity || 1, note: prev.note || '' };
        } else {
          delete this.draft.selectedItems[id];
        }
        const row = container.querySelector(`[data-item-row="${id}"]`);
        if (row) {
          row.classList.toggle('bg-blue-50/70', checked);
          const qtyInput = row.querySelector('[data-action="item-qty"]');
          if (qtyInput) qtyInput.value = checked ? String(this.draft.selectedItems[id].quantity) : '';
        }
        this.updateFooterCounts(container);
      });
    });

    // 點擊品項名稱也能勾選
    container.querySelectorAll('[data-label-for]').forEach((lbl) => {
      lbl.addEventListener('click', () => {
        const id = lbl.dataset.labelFor;
        const cb = container.querySelector(`[data-action="toggle-item"][data-item-id="${id}"]`);
        if (cb) {
          cb.checked = !cb.checked;
          cb.dispatchEvent(new Event('change'));
        }
      });
    });

    container.querySelectorAll('[data-action="item-qty"]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const id = e.target.dataset.itemId;
        const val = parseInt(e.target.value, 10);
        const cb = container.querySelector(`[data-action="toggle-item"][data-item-id="${id}"]`);
        const row = container.querySelector(`[data-item-row="${id}"]`);
        if (val > 0) {
          const prev = this.draft.selectedItems[id] || { note: '' };
          this.draft.selectedItems[id] = { checked: true, quantity: val, note: prev.note || '' };
          if (cb) cb.checked = true;
          if (row) row.classList.add('bg-blue-50/70');
        } else if (e.target.value === '') {
          delete this.draft.selectedItems[id];
          if (cb) cb.checked = false;
          if (row) row.classList.remove('bg-blue-50/70');
        }
        this.updateFooterCounts(container);
      });
    });

    container.querySelectorAll('[data-action="item-note"]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const id = e.target.dataset.itemId;
        const note = e.target.value;
        const prev = this.draft.selectedItems[id];
        if (note.trim() && !prev) {
          this.draft.selectedItems[id] = { checked: true, quantity: 1, note };
          const cb = container.querySelector(`[data-action="toggle-item"][data-item-id="${id}"]`);
          const row = container.querySelector(`[data-item-row="${id}"]`);
          const qtyInput = row?.querySelector('[data-action="item-qty"]');
          if (cb) cb.checked = true;
          if (row) row.classList.add('bg-blue-50/70');
          if (qtyInput && !qtyInput.value) qtyInput.value = '1';
          this.updateFooterCounts(container);
        } else if (prev) {
          prev.note = note;
        }
      });
    });

    // 第七類特殊需求
    container.querySelectorAll('[data-action="special-field"]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.dataset.index);
        const field = e.target.dataset.field;
        if (this.draft.specialItems[idx]) {
          this.draft.specialItems[idx][field] = e.target.value;
          this.updateFooterCounts(container);
        }
      });
    });

    container.querySelector('#addSpecialRowBtn')?.addEventListener('click', () => {
      this.draft.specialItems.push({ name: '', brandModelSpec: '', quantityUnit: '', purpose: '' });
      this.render(container);
    });

    container.querySelectorAll('[data-action="remove-special"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = Number(e.currentTarget.dataset.index);
        this.draft.specialItems.splice(idx, 1);
        this.render(container);
      });
    });

    // 清空重填
    container.querySelector('#resetDraftBtn')?.addEventListener('click', () => {
      if (confirm('確定要清空目前填寫的所有項目嗎？')) {
        this.resetDraft();
        this.render(container);
        this.onToast?.('已清空表單內容', 'info');
      }
    });

    // 送出表單
    container.querySelector('#submitFormBtn')?.addEventListener('click', async () => {
      const title = String(this.draft.applicantTitle || '').trim();
      if (!title) {
        this.onToast?.('請選擇「申請人員（職稱）」', 'error');
        container.querySelector('#applicantTitleSelect')?.focus();
        return;
      }

      const catalogMap = new Map(this.store.getState().items.map((i) => [i.id, i]));
      const chosenItems = Object.entries(this.draft.selectedItems)
        .filter(([, v]) => v.checked && Number(v.quantity) > 0)
        .map(([itemId, v]) => {
          const item = catalogMap.get(itemId);
          return {
            itemId,
            categoryId: item?.categoryId || 'cat-1',
            name: item?.name || '未知品項',
            specHint: item?.specHint || '',
            unit: item?.unit || '個',
            quantity: Number(v.quantity) || 1,
            note: v.note || '',
          };
        });

      const chosenSpecial = this.draft.specialItems.filter((s) => s.name.trim() !== '');

      if (chosenItems.length === 0 && chosenSpecial.length === 0) {
        this.onToast?.('請至少勾選一項標準品項，或填寫一項特殊採購需求', 'error');
        return;
      }

      const inferredDept = this.inferDepartmentFromTitle(title);
      try {
        const created = await this.store.submitRequest({
          department: inferredDept,
          departmentOther: inferredDept === '幹事/其他' ? title : '',
          applicantName: title,
          academicYear: this.draft.academicYear.trim(),
          semester: this.draft.semester.trim(),
          items: chosenItems,
          specialItems: chosenSpecial,
        });
        this.lastSubmitted = created;
        this.onToast?.('採購需求已送出！', 'success');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        this.render(container);
      } catch (err) {
        this.onToast?.(`送出失敗：${err.message}`, 'error');
      }
    });
  }
}

  App.FormView = FormView;
})(window);
