(function (global) {
  const App = (global.SupplyApp = global.SupplyApp || {});
  const { CATEGORIES, DEPARTMENTS, isValidEmail } = App;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function downloadCsv(filename, rows) {
  const csvContent =
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const text = String(cell ?? '').replace(/"/g, '""');
            return `"${text}"`;
          })
          .join(',')
      )
      .join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

class AdminView {
  constructor({ store, onToast, onPrintRequest, onSignOut }) {
    this.store = store;
    this.onToast = onToast;
    this.onPrintRequest = onPrintRequest;
    this.onSignOut = onSignOut;

    this.activeTab = 'requests'; // 'requests' | 'summary' | 'catalog' | 'settings'
    this.reqFilterDept = 'ALL';
    this.reqFilterStatus = 'ALL'; // 'ALL' | 'PENDING' | 'DONE'
    this.reqSearch = '';

    this.catalogCategory = 'ALL';
    this.catalogSearch = '';
    this.catalogOnlyLowStock = false;
    this.editingItemId = null;
    this.showAddForm = false;
  }

  getStats(state) {
    let totalLines = 0;
    let purchasedLines = 0;
    for (const req of state.requests) {
      for (const l of req.items || []) {
        totalLines++;
        if (l.purchased) purchasedLines++;
      }
      for (const s of req.specialItems || []) {
        totalLines++;
        if (s.purchased) purchasedLines++;
      }
    }
    const lowStockCount = state.items.filter(
      (i) => i.active !== false && Number(i.stock) <= Number(i.minStock || 0)
    ).length;

    return {
      totalRequests: state.requests.length,
      totalLines,
      purchasedLines,
      pendingLines: totalLines - purchasedLines,
      lowStockCount,
      totalItems: state.items.length,
    };
  }

  render(container) {
    const state = this.store.getState();
    const stats = this.getStats(state);
    const user = state.currentUser;

    container.innerHTML = `
      <div class="max-w-7xl mx-auto space-y-6 pb-16">
        <!-- 管理員標頭與狀態 -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h1 class="text-xl sm:text-2xl font-bold text-navy-900">教務主任耗材管理後台</h1>
              <span class="px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                this.store.mode === 'firebase'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-sky-100 text-sky-800'
              }">
                ${this.store.mode === 'firebase' ? '☁️ Firebase 雲端即時同步' : '💻 本機單機模式'}
              </span>
            </div>
            <p class="text-sm text-slate-600 mt-1">
              已登入管理帳號：<span class="font-mono font-semibold text-navy-800">${escapeHtml(user?.email || '')}</span>
              <span class="mx-2 text-slate-300">|</span>
              綁定教務主任信箱：<span class="font-mono text-slate-800">${escapeHtml(state.settings.directorEmail)}</span>
              <button type="button" data-jump-tab="settings" class="ml-2 text-xs text-blue-600 hover:underline font-medium">修改信箱</button>
            </p>
          </div>
          <div class="flex items-center gap-2.5">
            <button type="button" id="adminSignOutBtn"
              class="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors">
              登出管理介面
            </button>
          </div>
        </div>

        <!-- 關鍵指標卡片 -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button type="button" data-jump-tab="requests" class="text-left bg-white rounded-xl p-4 shadow-sm border border-slate-200 hover:border-navy-400 transition-colors">
            <div class="text-xs font-medium text-slate-500">待購買明細／總明細</div>
            <div class="mt-1.5 flex items-baseline gap-2">
              <span class="text-2xl font-bold ${stats.pendingLines > 0 ? 'text-rose-600' : 'text-emerald-600'}">${stats.pendingLines}</span>
              <span class="text-sm text-slate-400">/ ${stats.totalLines} 項</span>
            </div>
          </button>
          <button type="button" data-jump-tab="requests" class="text-left bg-white rounded-xl p-4 shadow-sm border border-slate-200 hover:border-navy-400 transition-colors">
            <div class="text-xs font-medium text-slate-500">同仁申請單總數</div>
            <div class="mt-1.5 flex items-baseline gap-2">
              <span class="text-2xl font-bold text-navy-900">${stats.totalRequests}</span>
              <span class="text-sm text-slate-400">份</span>
            </div>
          </button>
          <button type="button" id="jumpLowStockBtn" class="text-left bg-white rounded-xl p-4 shadow-sm border border-slate-200 hover:border-amber-400 transition-colors">
            <div class="text-xs font-medium text-slate-500">低庫存警示品項</div>
            <div class="mt-1.5 flex items-baseline gap-2">
              <span class="text-2xl font-bold ${stats.lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}">${stats.lowStockCount}</span>
              <span class="text-sm text-slate-400">項（點擊查看）</span>
            </div>
          </button>
          <button type="button" data-jump-tab="catalog" class="text-left bg-white rounded-xl p-4 shadow-sm border border-slate-200 hover:border-navy-400 transition-colors">
            <div class="text-xs font-medium text-slate-500">目錄文具品項數</div>
            <div class="mt-1.5 flex items-baseline gap-2">
              <span class="text-2xl font-bold text-navy-900">${stats.totalItems}</span>
              <span class="text-sm text-slate-400">項</span>
            </div>
          </button>
        </div>

        <!-- 分頁導覽 -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div class="border-b border-slate-200 px-3 pt-2 flex flex-wrap gap-1 bg-slate-50/70">
            ${this.renderTabButton('requests', `📋 採購需求單（${stats.totalRequests}）`)}
            ${this.renderTabButton('summary', '📊 品項採購彙總')}
            ${this.renderTabButton('catalog', `📦 文具品項與庫存（${stats.totalItems}）`)}
            ${this.renderTabButton('settings', '⚙️ 系統設定（教務主任信箱）')}
          </div>

          <div class="p-5 sm:p-6">
            ${this.activeTab === 'requests' ? this.renderRequestsTab(state) : ''}
            ${this.activeTab === 'summary' ? this.renderSummaryTab(state) : ''}
            ${this.activeTab === 'catalog' ? this.renderCatalogTab(state) : ''}
            ${this.activeTab === 'settings' ? this.renderSettingsTab(state) : ''}
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  renderTabButton(tabId, label) {
    const active = this.activeTab === tabId;
    return `
      <button type="button" data-tab="${tabId}"
        class="px-4 py-2.5 text-sm font-semibold rounded-t-lg border-b-2 transition-colors ${
          active
            ? 'border-navy-900 text-navy-900 bg-white'
            : 'border-transparent text-slate-600 hover:text-navy-900 hover:bg-slate-100/70'
        }">
        ${label}
      </button>
    `;
  }

  // ===== 分頁 1：採購需求單管理 =====
  renderRequestsTab(state) {
    const q = this.reqSearch.trim().toLowerCase();
    const filtered = state.requests.filter((req) => {
      if (this.reqFilterDept !== 'ALL' && req.department !== this.reqFilterDept) return false;
      const allLines = [...(req.items || []), ...(req.specialItems || [])];
      const allDone = allLines.length > 0 && allLines.every((l) => l.purchased);
      if (this.reqFilterStatus === 'PENDING' && allDone) return false;
      if (this.reqFilterStatus === 'DONE' && !allDone) return false;
      if (q) {
        const hay = [
          req.applicantName,
          req.department,
          req.departmentOther,
          ...(req.items || []).map((i) => `${i.name} ${i.note}`),
          ...(req.specialItems || []).map((s) => `${s.name} ${s.brandModelSpec} ${s.purpose}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const catalogMap = new Map(state.items.map((i) => [i.id, i]));

    return `
      <div class="space-y-5">
        <div class="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div class="flex flex-wrap gap-2 items-center">
            <input type="search" id="reqSearchInput" value="${escapeHtml(this.reqSearch)}"
              placeholder="搜尋申請人或品項..."
              class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600 w-52" />
            <select id="reqDeptFilter" class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="ALL" ${this.reqFilterDept === 'ALL' ? 'selected' : ''}>全部組別</option>
              ${DEPARTMENTS.map(
                (d) => `<option value="${escapeHtml(d)}" ${this.reqFilterDept === d ? 'selected' : ''}>${escapeHtml(d)}</option>`
              ).join('')}
            </select>
            <select id="reqStatusFilter" class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="ALL" ${this.reqFilterStatus === 'ALL' ? 'selected' : ''}>全部採購狀態</option>
              <option value="PENDING" ${this.reqFilterStatus === 'PENDING' ? 'selected' : ''}>尚有未購買</option>
              <option value="DONE" ${this.reqFilterStatus === 'DONE' ? 'selected' : ''}>已全數購買</option>
            </select>
          </div>
          <button type="button" id="exportRequestsCsvBtn"
            class="px-3.5 py-2 text-sm font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors">
            📥 匯出明細 Excel（CSV）
          </button>
        </div>

        ${
          filtered.length === 0
            ? `<div class="rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
                目前沒有符合條件的採購需求單。同仁在前台送出表單後會即時顯示於此。
              </div>`
            : `<div class="space-y-4">
                ${filtered
                  .map((req) => {
                    const stdLines = req.items || [];
                    const spLines = req.specialItems || [];
                    const total = stdLines.length + spLines.length;
                    const done =
                      stdLines.filter((l) => l.purchased).length +
                      spLines.filter((s) => s.purchased).length;
                    const allDone = total > 0 && done === total;
                    const deptLabel =
                      req.department === '幹事/其他' && req.departmentOther
                        ? `幹事/其他（${req.departmentOther}）`
                        : req.department;

                    return `
                      <div class="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                        <div class="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                          <div class="flex flex-wrap items-center gap-2.5">
                            <span class="px-2.5 py-0.5 text-xs font-bold rounded-md bg-navy-900 text-white">${escapeHtml(deptLabel)}</span>
                            <span class="font-bold text-slate-900">${escapeHtml(req.applicantName)}</span>
                            <span class="text-xs text-slate-500">${escapeHtml(req.academicYear)} 學年度第 ${escapeHtml(req.semester)} 學期</span>
                            <span class="text-xs text-slate-400">送出時間：${escapeHtml(formatDateTime(req.createdAt))}</span>
                          </div>
                          <div class="flex flex-wrap items-center gap-2">
                            <span class="px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                              allDone
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }">
                              已購買 ${done} / ${total}
                            </span>
                            <button type="button" data-action="mark-all-purchased" data-req-id="${escapeHtml(req.id)}" data-target="${allDone ? 'false' : 'true'}"
                              class="px-2.5 py-1 text-xs font-medium rounded-md border ${
                                allDone
                                  ? 'border-slate-300 text-slate-600 hover:bg-slate-100'
                                  : 'border-emerald-600 text-emerald-700 hover:bg-emerald-50'
                              }">
                              ${allDone ? '取消全數已購' : '✓ 整單標記已購買'}
                            </button>
                            <button type="button" data-action="print-req" data-req-id="${escapeHtml(req.id)}"
                              class="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100">
                              🖨️ 列印核章
                            </button>
                            <button type="button" data-action="delete-req" data-req-id="${escapeHtml(req.id)}"
                              class="px-2.5 py-1 text-xs font-medium rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50">
                              刪除
                            </button>
                          </div>
                        </div>

                        <div class="overflow-x-auto">
                          <table class="w-full text-sm">
                            <thead class="bg-white border-b border-slate-200 text-slate-500 text-xs">
                              <tr>
                                <th class="px-4 py-2 text-center w-24">已購買</th>
                                <th class="px-4 py-2 text-left">品項名稱</th>
                                <th class="px-4 py-2 text-center w-24">需求數量</th>
                                <th class="px-4 py-2 text-center w-24">目前庫存</th>
                                <th class="px-4 py-2 text-left">規格備註／用途</th>
                                <th class="px-4 py-2 text-center w-32">購買入庫</th>
                              </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100">
                              ${stdLines
                                .map((line, idx) => {
                                  const catItem = catalogMap.get(line.itemId);
                                  const curStock = catItem ? Number(catItem.stock) : '—';
                                  return `
                                    <tr class="${line.purchased ? 'bg-emerald-50/40' : ''}">
                                      <td class="px-4 py-2.5 text-center">
                                        <label class="inline-flex items-center gap-1.5 cursor-pointer">
                                          <input type="checkbox" ${line.purchased ? 'checked' : ''}
                                            data-action="toggle-line-purchased"
                                            data-req-id="${escapeHtml(req.id)}"
                                            data-line-type="standard"
                                            data-line-index="${idx}"
                                            class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500" />
                                          <span class="text-xs font-medium ${line.purchased ? 'text-emerald-700' : 'text-slate-500'}">
                                            ${line.purchased ? '已購' : '未購'}
                                          </span>
                                        </label>
                                      </td>
                                      <td class="px-4 py-2.5 font-medium ${line.purchased ? 'line-through text-slate-400' : 'text-slate-800'}">
                                        ${escapeHtml(line.name)}
                                      </td>
                                      <td class="px-4 py-2.5 text-center font-semibold text-navy-900">
                                        ${escapeHtml(line.quantity)} ${escapeHtml(line.unit)}
                                      </td>
                                      <td class="px-4 py-2.5 text-center text-slate-600">${curStock}</td>
                                      <td class="px-4 py-2.5 text-slate-600">${escapeHtml(line.note || '—')}</td>
                                      <td class="px-4 py-2.5 text-center">
                                        ${
                                          line.stockedIn
                                            ? `<span class="text-xs text-emerald-700 font-medium">✓ 已入庫</span>`
                                            : `<button type="button"
                                                data-action="purchase-and-stockin"
                                                data-req-id="${escapeHtml(req.id)}"
                                                data-line-index="${idx}"
                                                class="px-2 py-1 text-xs font-medium rounded bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors">
                                                已購＋入庫
                                              </button>`
                                        }
                                      </td>
                                    </tr>
                                  `;
                                })
                                .join('')}
                              ${spLines
                                .map(
                                  (sp, idx) => `
                                    <tr class="${sp.purchased ? 'bg-emerald-50/40' : 'bg-indigo-50/20'}">
                                      <td class="px-4 py-2.5 text-center">
                                        <label class="inline-flex items-center gap-1.5 cursor-pointer">
                                          <input type="checkbox" ${sp.purchased ? 'checked' : ''}
                                            data-action="toggle-line-purchased"
                                            data-req-id="${escapeHtml(req.id)}"
                                            data-line-type="special"
                                            data-line-index="${idx}"
                                            class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500" />
                                          <span class="text-xs font-medium ${sp.purchased ? 'text-emerald-700' : 'text-slate-500'}">
                                            ${sp.purchased ? '已購' : '未購'}
                                          </span>
                                        </label>
                                      </td>
                                      <td class="px-4 py-2.5 font-medium ${sp.purchased ? 'line-through text-slate-400' : 'text-indigo-900'}">
                                        <span class="inline-block px-1.5 py-0.5 text-[11px] rounded bg-indigo-100 text-indigo-800 mr-1">特殊</span>
                                        ${escapeHtml(sp.name)}
                                      </td>
                                      <td class="px-4 py-2.5 text-center font-semibold text-navy-900">${escapeHtml(sp.quantityUnit || '—')}</td>
                                      <td class="px-4 py-2.5 text-center text-slate-400">—</td>
                                      <td class="px-4 py-2.5 text-slate-600">${escapeHtml([sp.brandModelSpec, sp.purpose].filter(Boolean).join('｜') || '—')}</td>
                                      <td class="px-4 py-2.5 text-center text-xs text-slate-400">特殊品項</td>
                                    </tr>
                                  `
                                )
                                .join('')}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>
    `;
  }

  // ===== 分頁 2：品項採購彙總 =====
  renderSummaryTab(state) {
    const catalogMap = new Map(state.items.map((i) => [i.id, i]));
    const summaryMap = new Map();

    for (const req of state.requests) {
      for (const line of req.items || []) {
        const key = line.itemId || line.name;
        if (!summaryMap.has(key)) {
          const item = catalogMap.get(line.itemId);
          summaryMap.set(key, {
            itemId: line.itemId,
            name: item?.name || line.name,
            unit: item?.unit || line.unit,
            stock: item ? Number(item.stock) : 0,
            totalQty: 0,
            pendingQty: 0,
            purchasedQty: 0,
            requesters: [],
          });
        }
        const entry = summaryMap.get(key);
        const qty = Number(line.quantity) || 0;
        entry.totalQty += qty;
        if (line.purchased) entry.purchasedQty += qty;
        else entry.pendingQty += qty;
        entry.requesters.push(`${req.department}-${req.applicantName}(${qty}${line.note ? ':' + line.note : ''})`);
      }
    }

    const rows = Array.from(summaryMap.values()).sort((a, b) => b.pendingQty - a.pendingQty || b.totalQty - a.totalQty);

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-slate-600">
            自動彙總所有申請單的標準品項需求量，並對照目前庫存量試算建議補購數量。
          </p>
          <button type="button" id="exportSummaryCsvBtn"
            class="px-3.5 py-2 text-sm font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors">
            📥 匯出採購彙總表 Excel（CSV）
          </button>
        </div>

        ${
          rows.length === 0
            ? `<div class="rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500">尚無彙總需求資料。</div>`
            : `<div class="overflow-x-auto border border-slate-200 rounded-xl">
                <table class="w-full text-sm">
                  <thead class="bg-navy-900 text-white">
                    <tr>
                      <th class="px-4 py-2.5 text-left">品項名稱</th>
                      <th class="px-4 py-2.5 text-center">總需求量</th>
                      <th class="px-4 py-2.5 text-center">待購買量</th>
                      <th class="px-4 py-2.5 text-center">目前庫存</th>
                      <th class="px-4 py-2.5 text-center">建議補購量</th>
                      <th class="px-4 py-2.5 text-left">申請明細</th>
                      <th class="px-4 py-2.5 text-center w-36">快速操作</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200 bg-white">
                    ${rows
                      .map((r) => {
                        const suggested = Math.max(0, r.pendingQty - r.stock);
                        return `
                          <tr class="${r.pendingQty === 0 ? 'bg-emerald-50/40' : ''}">
                            <td class="px-4 py-2.5 font-semibold text-slate-800">${escapeHtml(r.name)}</td>
                            <td class="px-4 py-2.5 text-center">${r.totalQty} ${escapeHtml(r.unit)}</td>
                            <td class="px-4 py-2.5 text-center font-bold ${r.pendingQty > 0 ? 'text-rose-600' : 'text-emerald-700'}">
                              ${r.pendingQty} ${escapeHtml(r.unit)}
                            </td>
                            <td class="px-4 py-2.5 text-center">${r.stock} ${escapeHtml(r.unit)}</td>
                            <td class="px-4 py-2.5 text-center font-bold text-navy-900">${suggested} ${escapeHtml(r.unit)}</td>
                            <td class="px-4 py-2.5 text-xs text-slate-600 max-w-xs">${escapeHtml(r.requesters.join('、'))}</td>
                            <td class="px-4 py-2.5 text-center">
                              ${
                                r.pendingQty > 0
                                  ? `<button type="button" data-action="bulk-purchase-item" data-item-id="${escapeHtml(r.itemId)}" data-pending-qty="${r.pendingQty}"
                                      class="px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white">
                                      全部標記已購
                                    </button>`
                                  : `<span class="text-xs font-semibold text-emerald-700">✓ 已購齊</span>`
                              }
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;
  }

  // ===== 分頁 3：文具品項與庫存管理 =====
  renderCatalogTab(state) {
    const q = this.catalogSearch.trim().toLowerCase();
    const catMap = new Map(CATEGORIES.map((c) => [c.id, `${c.code}、${c.name}`]));

    const filtered = state.items.filter((item) => {
      if (this.catalogCategory !== 'ALL' && item.categoryId !== this.catalogCategory) return false;
      if (this.catalogOnlyLowStock && Number(item.stock) > Number(item.minStock || 0)) return false;
      if (q) {
        const hay = `${item.name} ${item.specHint || ''} ${item.unit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="space-y-5">
        <!-- 工具列 -->
        <div class="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div class="flex flex-wrap gap-2 items-center">
            <input type="search" id="catalogSearchInput" value="${escapeHtml(this.catalogSearch)}"
              placeholder="搜尋文具名稱或規格..."
              class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600 w-52" />
            <select id="catalogCategoryFilter" class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="ALL" ${this.catalogCategory === 'ALL' ? 'selected' : ''}>全部分類</option>
              ${CATEGORIES.map(
                (c) => `<option value="${c.id}" ${this.catalogCategory === c.id ? 'selected' : ''}>${c.code}、${c.name}</option>`
              ).join('')}
            </select>
            <label class="inline-flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer ml-1">
              <input type="checkbox" id="catalogLowStockToggle" ${this.catalogOnlyLowStock ? 'checked' : ''} class="rounded text-amber-600" />
              <span>僅顯示低庫存</span>
            </label>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="toggleAddItemFormBtn"
              class="px-4 py-2 text-sm font-semibold rounded-lg bg-navy-900 hover:bg-navy-800 text-white transition-colors">
              ${this.showAddForm ? '收合新增表單' : '＋ 新增文具項目'}
            </button>
            <button type="button" id="zeroAllStockBtn"
              class="px-3 py-2 text-xs font-semibold rounded-lg border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors">
              🧹 全部庫存歸 0
            </button>
            <button type="button" id="resetDefaultItemsBtn"
              class="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100">
              還原預設 70 項
            </button>
          </div>
        </div>

        <!-- 新增文具表單 -->
        ${
          this.showAddForm
            ? `
              <form id="addItemForm" class="bg-blue-50/60 border border-blue-200 rounded-xl p-4 space-y-3">
                <h3 class="text-sm font-bold text-navy-900">新增文具／耗材品項</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div class="lg:col-span-2">
                    <label class="block text-xs font-medium text-slate-700 mb-1">分類</label>
                    <select name="categoryId" class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white">
                      ${CATEGORIES.map((c) => `<option value="${c.id}">${c.code}、${c.name}</option>`).join('')}
                    </select>
                  </div>
                  <div class="lg:col-span-2">
                    <label class="block text-xs font-medium text-slate-700 mb-1">品項名稱 *</label>
                    <input type="text" name="name" required placeholder="例：雷射簡報筆"
                      class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-slate-700 mb-1">單位 *</label>
                    <input type="text" name="unit" required value="個" placeholder="支／盒／包／台"
                      class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-slate-700 mb-1">初始庫存量</label>
                    <input type="number" name="stock" min="0" value="0"
                      class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white" />
                  </div>
                  <div class="lg:col-span-4">
                    <label class="block text-xs font-medium text-slate-700 mb-1">規格／用途參考</label>
                    <input type="text" name="specHint" placeholder="例：紅光／綠光；充電式"
                      class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-slate-700 mb-1">低庫存警示值</label>
                    <input type="number" name="minStock" min="0" value="2"
                      class="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white" />
                  </div>
                  <div class="flex items-end">
                    <button type="submit" class="w-full px-4 py-1.5 text-sm font-semibold rounded-md bg-navy-900 hover:bg-navy-800 text-white">
                      確認新增
                    </button>
                  </div>
                </div>
              </form>
            `
            : ''
        }

        <!-- 品項與庫存表格 -->
        <div class="overflow-x-auto border border-slate-200 rounded-xl">
          <table class="w-full text-sm">
            <thead class="bg-navy-900 text-white">
              <tr>
                <th class="px-3 py-2.5 text-left">分類</th>
                <th class="px-3 py-2.5 text-left">品項名稱與規格參考</th>
                <th class="px-3 py-2.5 text-center w-16">單位</th>
                <th class="px-3 py-2.5 text-center w-56">目前庫存量</th>
                <th class="px-3 py-2.5 text-center w-24">警示值</th>
                <th class="px-3 py-2.5 text-center w-24">前台狀態</th>
                <th class="px-3 py-2.5 text-center w-32">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white">
              ${filtered
                .map((item) => {
                  const isEditing = this.editingItemId === item.id;
                  const isLow = Number(item.stock) <= Number(item.minStock || 0);

                  if (isEditing) {
                    return `
                      <tr class="bg-amber-50/50" data-edit-row="${escapeHtml(item.id)}">
                        <td class="px-3 py-2">
                          <select data-edit-field="categoryId" class="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white">
                            ${CATEGORIES.map(
                              (c) => `<option value="${c.id}" ${item.categoryId === c.id ? 'selected' : ''}>${c.code}、${c.name}</option>`
                            ).join('')}
                          </select>
                        </td>
                        <td class="px-3 py-2 space-y-1">
                          <input type="text" data-edit-field="name" value="${escapeHtml(item.name)}" class="w-full px-2 py-1 text-sm border border-slate-300 rounded bg-white font-medium" />
                          <input type="text" data-edit-field="specHint" value="${escapeHtml(item.specHint || '')}" placeholder="規格參考" class="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white" />
                        </td>
                        <td class="px-3 py-2">
                          <input type="text" data-edit-field="unit" value="${escapeHtml(item.unit)}" class="w-16 px-2 py-1 text-sm text-center border border-slate-300 rounded bg-white" />
                        </td>
                        <td class="px-3 py-2 text-center">
                          <input type="number" min="0" data-edit-field="stock" value="${Number(item.stock) || 0}" class="w-20 px-2 py-1 text-sm text-center border border-slate-300 rounded bg-white" />
                        </td>
                        <td class="px-3 py-2 text-center">
                          <input type="number" min="0" data-edit-field="minStock" value="${Number(item.minStock) || 0}" class="w-16 px-2 py-1 text-sm text-center border border-slate-300 rounded bg-white" />
                        </td>
                        <td class="px-3 py-2 text-center text-xs text-slate-500">編輯中</td>
                        <td class="px-3 py-2 text-center whitespace-nowrap space-x-1">
                          <button type="button" data-action="save-edit-item" data-item-id="${escapeHtml(item.id)}"
                            class="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-700">儲存</button>
                          <button type="button" data-action="cancel-edit-item"
                            class="px-2 py-1 text-xs rounded border border-slate-300 text-slate-600 hover:bg-slate-100">取消</button>
                        </td>
                      </tr>
                    `;
                  }

                  return `
                    <tr class="${item.active === false ? 'bg-slate-100/70 opacity-65' : 'hover:bg-slate-50'}">
                      <td class="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(catMap.get(item.categoryId) || '')}</td>
                      <td class="px-3 py-2.5">
                        <div class="font-semibold text-slate-800">${escapeHtml(item.name)}</div>
                        ${item.specHint ? `<div class="text-xs text-slate-500">${escapeHtml(item.specHint)}</div>` : ''}
                      </td>
                      <td class="px-3 py-2.5 text-center text-slate-600">${escapeHtml(item.unit)}</td>
                      <td class="px-3 py-2.5">
                        <div class="flex items-center justify-center gap-1">
                          <button type="button" data-action="stock-delta" data-item-id="${escapeHtml(item.id)}" data-delta="-1"
                            class="w-7 h-7 rounded border border-slate-300 hover:bg-slate-100 font-bold text-slate-700">−</button>
                          <input type="number" min="0" value="${Number(item.stock) || 0}"
                            data-action="stock-direct" data-item-id="${escapeHtml(item.id)}"
                            class="w-16 py-1 text-center text-sm font-bold rounded border ${
                              isLow ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-300 bg-white text-slate-800'
                            }" />
                          <button type="button" data-action="stock-delta" data-item-id="${escapeHtml(item.id)}" data-delta="1"
                            class="w-7 h-7 rounded border border-slate-300 hover:bg-slate-100 font-bold text-slate-700">＋</button>
                          <button type="button" data-action="stock-zero" data-item-id="${escapeHtml(item.id)}"
                            ${Number(item.stock) === 0 ? 'disabled' : ''}
                            title="將此品項庫存歸 0"
                            class="ml-1 px-2 h-7 rounded border text-xs font-medium transition-colors ${
                              Number(item.stock) === 0
                                ? 'border-slate-200 text-slate-300 cursor-not-allowed'
                                : 'border-rose-200 text-rose-600 hover:bg-rose-50'
                            }">歸0</button>
                        </div>
                        ${isLow ? `<div class="text-[11px] text-center text-amber-700 font-medium mt-0.5">⚠️ 低於警示庫存</div>` : ''}
                      </td>
                      <td class="px-3 py-2.5 text-center text-xs text-slate-500">${Number(item.minStock) || 0}</td>
                      <td class="px-3 py-2.5 text-center">
                        <button type="button" data-action="toggle-item-active" data-item-id="${escapeHtml(item.id)}"
                          class="px-2 py-0.5 text-xs font-medium rounded-full ${
                            item.active !== false
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                          }">
                          ${item.active !== false ? '顯示中' : '已隱藏'}
                        </button>
                      </td>
                      <td class="px-3 py-2.5 text-center whitespace-nowrap space-x-1">
                        <button type="button" data-action="start-edit-item" data-item-id="${escapeHtml(item.id)}"
                          class="px-2 py-1 text-xs font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-100">編輯</button>
                        <button type="button" data-action="delete-item" data-item-id="${escapeHtml(item.id)}"
                          class="px-2 py-1 text-xs font-medium rounded border border-rose-200 text-rose-600 hover:bg-rose-50">刪除</button>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ===== 分頁 4：系統設定（含修改教務主任 Google 信箱） =====
  renderSettingsTab(state) {
    const s = state.settings;
    const fb = s.firebaseConfig || {};

    return `
      <div class="max-w-3xl space-y-8">
        <!-- 1. 教務主任 Google 信箱管理 -->
        <section class="border border-blue-200 bg-blue-50/40 rounded-xl p-5 space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="text-base font-bold text-navy-900">🔐 教務主任 Google 信箱綁定設定</h3>
              <p class="text-xs sm:text-sm text-slate-600 mt-1">
                只有此處綁定的教務主任 Google 信箱（以及選填的備用授權信箱）可以進入管理介面。交接職務或更換信箱時，可在此直接修改。
              </p>
            </div>
          </div>

          <form id="directorEmailForm" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-semibold text-slate-800 mb-1">教務主任 Google 信箱 *</label>
                <input type="email" name="directorEmail" required value="${escapeHtml(s.directorEmail)}"
                  placeholder="example@gmail.com"
                  class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-navy-600 font-mono" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-800 mb-1">再次確認教務主任信箱 *</label>
                <input type="email" name="directorEmailConfirm" required value="${escapeHtml(s.directorEmail)}"
                  placeholder="請再次輸入以防打錯字"
                  class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-navy-600 font-mono" />
              </div>
            </div>

            <div>
              <label class="block text-sm font-semibold text-slate-800 mb-1">
                備用管理員／承辦人 Google 信箱（選填，以逗號或換行分隔）
              </label>
              <textarea name="backupAdminEmails" rows="2" placeholder="若需授權教務處承辦人或交接過渡期共同管理，可填寫於此"
                class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-navy-600 font-mono">${escapeHtml((s.backupAdminEmails || []).join(', '))}</textarea>
            </div>

            <div class="flex items-center justify-between gap-3 pt-1">
              <span class="text-xs text-slate-500">修改完成後立即生效，下次登入請使用新的 Google 信箱。</span>
              <button type="submit"
                class="px-4 py-2 text-sm font-semibold rounded-lg bg-navy-900 hover:bg-navy-800 text-white transition-colors">
                儲存教務主任信箱
              </button>
            </div>
          </form>
        </section>

        <!-- 2. 表單學期與繳件期限設定 -->
        <section class="border border-slate-200 rounded-xl p-5 space-y-4 bg-white">
          <h3 class="text-base font-bold text-navy-900">📅 表單當期資訊設定</h3>
          <form id="generalSettingsForm" class="space-y-4">
            <div>
              <label class="block text-sm font-semibold text-slate-800 mb-1">表單標題</label>
              <input type="text" name="organizationTitle" value="${escapeHtml(s.organizationTitle)}"
                class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label class="block text-sm font-semibold text-slate-800 mb-1">預設學年度</label>
                <input type="text" name="academicYear" value="${escapeHtml(s.academicYear)}"
                  class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-800 mb-1">預設學期</label>
                <input type="text" name="semester" value="${escapeHtml(s.semester)}"
                  class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-800 mb-1">繳件期限</label>
                <input type="text" name="deadline" value="${escapeHtml(s.deadline)}"
                  class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
            </div>
            <div class="flex justify-end">
              <button type="submit"
                class="px-4 py-2 text-sm font-semibold rounded-lg bg-navy-800 hover:bg-navy-900 text-white transition-colors">
                儲存表單設定
              </button>
            </div>
          </form>
        </section>

        <!-- 3. Firebase 雲端連線設定（啟用真實 Google OAuth 登入與多人即時同步） -->
        <section class="border border-slate-200 rounded-xl p-5 space-y-4 bg-white">
          <div>
            <h3 class="text-base font-bold text-navy-900">☁️ Firebase 雲端資料庫與 Google 登入設定（選填）</h3>
            <p class="text-xs sm:text-sm text-slate-600 mt-1">
              留空時系統會以「本機單機模式」運作；若要讓全體教務處同仁跨電腦填寫、並啟用真實 Google 帳號彈窗登入，請填入您的 Firebase Web 應用程式設定值。
            </p>
            ${
              this.store.firebaseError
                ? `<div class="mt-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">Firebase 連線錯誤：${escapeHtml(this.store.firebaseError)}</div>`
                : ''
            }
          </div>
          <form id="firebaseConfigForm" class="space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-slate-700 mb-1">apiKey</label>
                <input type="text" name="apiKey" value="${escapeHtml(fb.apiKey || '')}" placeholder="AIzaSy..."
                  class="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md" />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-700 mb-1">authDomain</label>
                <input type="text" name="authDomain" value="${escapeHtml(fb.authDomain || '')}" placeholder="your-project.firebaseapp.com"
                  class="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md" />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-700 mb-1">projectId</label>
                <input type="text" name="projectId" value="${escapeHtml(fb.projectId || '')}" placeholder="your-project-id"
                  class="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md" />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-700 mb-1">appId</label>
                <input type="text" name="appId" value="${escapeHtml(fb.appId || '')}" placeholder="1:123456:web:abcdef"
                  class="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md" />
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div class="flex flex-wrap gap-2">
                <button type="button" id="clearFirebaseConfigBtn"
                  class="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100">
                  清除並切回本機模式
                </button>
                <button type="button" id="downloadFirebaseConfigBtn"
                  class="px-3 py-1.5 text-xs font-medium rounded-md border border-blue-300 text-blue-700 hover:bg-blue-50">
                  下載 firebaseConfig.js（全處室共用）
                </button>
              </div>
              <button type="submit"
                class="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white">
                套用 Firebase 雲端設定
              </button>
            </div>
          </form>
        </section>

        <!-- 4. 資料備份與還原 -->
        <section class="border border-slate-200 rounded-xl p-5 space-y-3 bg-white">
          <h3 class="text-base font-bold text-navy-900">💾 資料備份與還原（JSON）</h3>
          <p class="text-xs sm:text-sm text-slate-600">可將目前所有文具目錄、庫存、採購申請單與系統設定匯出成備份檔，或於更換電腦時匯入還原。</p>
          <div class="flex flex-wrap gap-3">
            <button type="button" id="exportJsonBackupBtn"
              class="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100">
              匯出完整備份檔 (.json)
            </button>
            <label class="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer">
              匯入備份檔還原
              <input type="file" id="importJsonBackupInput" accept="application/json" class="hidden" />
            </label>
          </div>
        </section>
      </div>
    `;
  }

  bindEvents(container) {
    // 登出
    container.querySelector('#adminSignOutBtn')?.addEventListener('click', () => {
      this.onSignOut?.();
    });

    // 分頁切換
    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this.render(container);
      });
    });

    container.querySelectorAll('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.jumpTab;
        this.render(container);
      });
    });

    container.querySelector('#jumpLowStockBtn')?.addEventListener('click', () => {
      this.activeTab = 'catalog';
      this.catalogOnlyLowStock = true;
      this.catalogCategory = 'ALL';
      this.render(container);
    });

    // ===== 分頁 1 事件 =====
    container.querySelector('#reqSearchInput')?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      this.reqSearch = e.target.value;
      this.render(container);
      const next = container.querySelector('#reqSearchInput');
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    });
    container.querySelector('#reqDeptFilter')?.addEventListener('change', (e) => {
      this.reqFilterDept = e.target.value;
      this.render(container);
    });
    container.querySelector('#reqStatusFilter')?.addEventListener('change', (e) => {
      this.reqFilterStatus = e.target.value;
      this.render(container);
    });

    container.querySelectorAll('[data-action="toggle-line-purchased"]').forEach((cb) => {
      cb.addEventListener('change', async (e) => {
        const { reqId, lineType, lineIndex } = e.target.dataset;
        await this.store.toggleRequestLinePurchased(reqId, lineType, Number(lineIndex), e.target.checked, false);
        this.onToast?.(e.target.checked ? '已標記為已購買' : '已取消已購買標記', 'success');
      });
    });

    container.querySelectorAll('[data-action="purchase-and-stockin"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const { reqId, lineIndex } = btn.dataset;
        await this.store.toggleRequestLinePurchased(reqId, 'standard', Number(lineIndex), true, true);
        this.onToast?.('已標記為已購買，並將數量加入目前庫存！', 'success');
      });
    });

    container.querySelectorAll('[data-action="mark-all-purchased"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const { reqId, target } = btn.dataset;
        const purchased = target === 'true';
        await this.store.markRequestAllPurchased(reqId, purchased);
        this.onToast?.(purchased ? '整張申請單已標記為已購買' : '已取消整單已購買標記', 'success');
      });
    });

    container.querySelectorAll('[data-action="print-req"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const req = this.store.getState().requests.find((r) => r.id === btn.dataset.reqId);
        if (req) this.onPrintRequest?.(req);
      });
    });

    container.querySelectorAll('[data-action="delete-req"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (confirm('確定要刪除此筆採購需求申請單嗎？此動作無法復原。')) {
          await this.store.deleteRequest(btn.dataset.reqId);
          this.onToast?.('已刪除申請單', 'info');
        }
      });
    });

    container.querySelector('#exportRequestsCsvBtn')?.addEventListener('click', () => {
      const state = this.store.getState();
      const rows = [['申請單號', '提交時間', '學年度/學期', '申請組別', '申請人', '類別', '品項名稱', '需求數量', '單位', '規格備註/用途', '是否已購買']];
      for (const req of state.requests) {
        const dept = req.department === '幹事/其他' && req.departmentOther ? `幹事/其他(${req.departmentOther})` : req.department;
        const term = `${req.academicYear}學年度第${req.semester}學期`;
        for (const l of req.items || []) {
          rows.push([req.id, formatDateTime(req.createdAt), term, dept, req.applicantName, '標準品項', l.name, l.quantity, l.unit, l.note || '', l.purchased ? '已購買' : '未購買']);
        }
        for (const s of req.specialItems || []) {
          rows.push([req.id, formatDateTime(req.createdAt), term, dept, req.applicantName, '第七類特殊需求', s.name, s.quantityUnit || '', '', [s.brandModelSpec, s.purpose].filter(Boolean).join(' / '), s.purchased ? '已購買' : '未購買']);
        }
      }
      downloadCsv(`教務處採購需求明細_${new Date().toISOString().slice(0, 10)}.csv`, rows);
      this.onToast?.('已匯出採購明細 CSV', 'success');
    });

    // ===== 分頁 2 事件 =====
    container.querySelectorAll('[data-action="bulk-purchase-item"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const itemId = btn.dataset.itemId;
        const pendingQty = Number(btn.dataset.pendingQty) || 0;
        const addStock = confirm(`確定要將此品項全部待購需求標記為「已購買」嗎？\n\n按「確定」同時將 ${pendingQty} 加入庫存量；若不增加庫存請按「取消」後於個別申請單勾選。`);
        if (addStock) {
          await this.store.markItemPurchasedAcrossRequests(itemId, true, pendingQty);
          this.onToast?.('已全部標記已購買並同步加入庫存', 'success');
        }
      });
    });

    container.querySelector('#exportSummaryCsvBtn')?.addEventListener('click', () => {
      const state = this.store.getState();
      const catalogMap = new Map(state.items.map((i) => [i.id, i]));
      const map = new Map();
      for (const req of state.requests) {
        for (const l of req.items || []) {
          const key = l.itemId || l.name;
          if (!map.has(key)) {
            const it = catalogMap.get(l.itemId);
            map.set(key, { name: it?.name || l.name, unit: it?.unit || l.unit, stock: it ? Number(it.stock) : 0, total: 0, pending: 0 });
          }
          const e = map.get(key);
          e.total += Number(l.quantity) || 0;
          if (!l.purchased) e.pending += Number(l.quantity) || 0;
        }
      }
      const rows = [['品項名稱', '單位', '總需求量', '待購買量', '目前庫存量', '建議補購量']];
      for (const v of map.values()) {
        rows.push([v.name, v.unit, v.total, v.pending, v.stock, Math.max(0, v.pending - v.stock)]);
      }
      downloadCsv(`教務處採購彙總表_${new Date().toISOString().slice(0, 10)}.csv`, rows);
      this.onToast?.('已匯出採購彙總 CSV', 'success');
    });

    // ===== 分頁 3 事件 =====
    container.querySelector('#catalogSearchInput')?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      this.catalogSearch = e.target.value;
      this.render(container);
      const next = container.querySelector('#catalogSearchInput');
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    });
    container.querySelector('#catalogCategoryFilter')?.addEventListener('change', (e) => {
      this.catalogCategory = e.target.value;
      this.render(container);
    });
    container.querySelector('#catalogLowStockToggle')?.addEventListener('change', (e) => {
      this.catalogOnlyLowStock = e.target.checked;
      this.render(container);
    });
    container.querySelector('#toggleAddItemFormBtn')?.addEventListener('click', () => {
      this.showAddForm = !this.showAddForm;
      this.render(container);
    });

    container.querySelector('#addItemForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      await this.store.addItem({
        categoryId: fd.get('categoryId'),
        name,
        specHint: fd.get('specHint'),
        unit: fd.get('unit') || '個',
        stock: Number(fd.get('stock')) || 0,
        minStock: Number(fd.get('minStock')) || 0,
        active: true,
      });
      this.showAddForm = false;
      this.onToast?.(`已新增文具項目「${name}」`, 'success');
    });

    container.querySelector('#zeroAllStockBtn')?.addEventListener('click', async () => {
      if (confirm('確定要將「全部文具品項」的目前庫存量都歸 0 嗎？\n（此動作會立即更新所有品項庫存為 0）')) {
        try {
          await this.store.resetAllStockToZero();
          this.onToast?.('已將全部文具庫存量歸 0', 'success');
        } catch (err) {
          this.onToast?.(`全部歸 0 失敗：${err.message}`, 'error');
        }
      }
    });

    container.querySelector('#resetDefaultItemsBtn')?.addEventListener('click', async () => {
      if (confirm('確定要還原為預設的 70 項標準文具清單嗎？您自行新增的品項與庫存數將被覆蓋。')) {
        await this.store.resetDefaultItems();
        this.onToast?.('已還原預設 70 項標準文具清單', 'info');
      }
    });

    container.querySelectorAll('[data-action="stock-delta"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await this.store.adjustStock(btn.dataset.itemId, Number(btn.dataset.delta));
      });
    });

    container.querySelectorAll('[data-action="stock-direct"]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        await this.store.setStock(e.target.dataset.itemId, Number(e.target.value));
        this.onToast?.('已更新庫存量', 'success');
      });
    });

    container.querySelectorAll('[data-action="stock-zero"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = this.store.getState().items.find((i) => i.id === btn.dataset.itemId);
        await this.store.setStock(btn.dataset.itemId, 0);
        this.onToast?.(`已將「${item?.name || '該品項'}」庫存歸 0`, 'info');
      });
    });

    container.querySelectorAll('[data-action="toggle-item-active"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = this.store.getState().items.find((i) => i.id === btn.dataset.itemId);
        if (!item) return;
        await this.store.updateItem(item.id, { active: item.active === false });
        this.onToast?.(item.active === false ? '已重新顯示於前台表單' : '已於前台表單隱藏此品項', 'info');
      });
    });

    container.querySelectorAll('[data-action="start-edit-item"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.editingItemId = btn.dataset.itemId;
        this.render(container);
      });
    });

    container.querySelector('[data-action="cancel-edit-item"]')?.addEventListener('click', () => {
      this.editingItemId = null;
      this.render(container);
    });

    container.querySelector('[data-action="save-edit-item"]')?.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.itemId;
      const row = container.querySelector(`[data-edit-row="${id}"]`);
      if (!row) return;
      const patch = {
        categoryId: row.querySelector('[data-edit-field="categoryId"]').value,
        name: row.querySelector('[data-edit-field="name"]').value.trim(),
        specHint: row.querySelector('[data-edit-field="specHint"]').value.trim(),
        unit: row.querySelector('[data-edit-field="unit"]').value.trim() || '個',
        stock: Math.max(0, Number(row.querySelector('[data-edit-field="stock"]').value) || 0),
        minStock: Math.max(0, Number(row.querySelector('[data-edit-field="minStock"]').value) || 0),
      };
      if (!patch.name) {
        this.onToast?.('品項名稱不可為空', 'error');
        return;
      }
      this.editingItemId = null;
      await this.store.updateItem(id, patch);
      this.onToast?.(`已更新「${patch.name}」`, 'success');
    });

    container.querySelectorAll('[data-action="delete-item"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = this.store.getState().items.find((i) => i.id === btn.dataset.itemId);
        if (item && confirm(`確定要刪除文具項目「${item.name}」嗎？`)) {
          await this.store.deleteItem(item.id);
          this.onToast?.(`已刪除「${item.name}」`, 'info');
        }
      });
    });

    // ===== 分頁 4 事件（教務主任信箱與系統設定） =====
    container.querySelector('#directorEmailForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const email1 = String(fd.get('directorEmail') || '').trim().toLowerCase();
      const email2 = String(fd.get('directorEmailConfirm') || '').trim().toLowerCase();
      const backupRaw = String(fd.get('backupAdminEmails') || '');

      if (!isValidEmail(email1)) {
        this.onToast?.('請輸入正確的教務主任 Google 信箱格式', 'error');
        return;
      }
      if (email1 !== email2) {
        this.onToast?.('兩次輸入的教務主任信箱不一致，請重新確認', 'error');
        return;
      }

      const backupEmails = backupRaw
        .split(/[\n,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      for (const be of backupEmails) {
        if (!isValidEmail(be)) {
          this.onToast?.(`備用信箱格式錯誤：${be}`, 'error');
          return;
        }
      }

      const prevEmail = this.store.getState().settings.directorEmail;
      if (prevEmail !== email1) {
        const ok = confirm(
          `確定要將教務主任 Google 信箱由：\n${prevEmail}\n變更為：\n${email1}\n\n變更後請使用新信箱登入管理介面。`
        );
        if (!ok) return;
      }

      await this.store.updateSettings({
        directorEmail: email1,
        backupAdminEmails: backupEmails,
      });
      this.onToast?.(`教務主任信箱已更新為 ${email1}`, 'success');
    });

    container.querySelector('#generalSettingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await this.store.updateSettings({
        organizationTitle: String(fd.get('organizationTitle') || '').trim(),
        academicYear: String(fd.get('academicYear') || '').trim(),
        semester: String(fd.get('semester') || '').trim(),
        deadline: String(fd.get('deadline') || '').trim(),
      });
      this.onToast?.('已儲存表單當期設定', 'success');
    });

    container.querySelector('#firebaseConfigForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const firebaseConfig = {
        apiKey: String(fd.get('apiKey') || '').trim(),
        authDomain: String(fd.get('authDomain') || '').trim(),
        projectId: String(fd.get('projectId') || '').trim(),
        appId: String(fd.get('appId') || '').trim(),
      };
      await this.store.applyFirebaseConfig(firebaseConfig);
      if (this.store.mode === 'firebase') {
        this.onToast?.('已連線至 Firebase 雲端資料庫！', 'success');
      } else {
        this.onToast?.('已更新設定（目前仍為本機模式，請檢查 Firebase 設定值）', 'info');
      }
    });

    container.querySelector('#clearFirebaseConfigBtn')?.addEventListener('click', async () => {
      await this.store.applyFirebaseConfig({
        apiKey: '',
        authDomain: '',
        projectId: '',
        storageBucket: '',
        messagingSenderId: '',
        appId: '',
      });
      this.onToast?.('已清除 Firebase 設定，切換回本機單機模式', 'info');
    });

    container.querySelector('#downloadFirebaseConfigBtn')?.addEventListener('click', () => {
      const form = container.querySelector('#firebaseConfigForm');
      const fd = new FormData(form);
      const cfg = {
        apiKey: String(fd.get('apiKey') || '').trim(),
        authDomain: String(fd.get('authDomain') || '').trim(),
        projectId: String(fd.get('projectId') || '').trim(),
        storageBucket: '',
        messagingSenderId: '',
        appId: String(fd.get('appId') || '').trim(),
      };
      const fileText = `// Firebase 雲端資料庫設定檔（請放置於 js/firebaseConfig.js）\nwindow.FIREBASE_APP_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`;
      const blob = new Blob([fileText], { type: 'application/javascript;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'firebaseConfig.js';
      a.click();
      URL.revokeObjectURL(url);
      this.onToast?.('已下載 firebaseConfig.js，覆蓋專案內 js/firebaseConfig.js 後即可讓全處室自動連線！', 'success');
    });

    container.querySelector('#exportJsonBackupBtn')?.addEventListener('click', () => {
      const json = this.store.exportBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `教務處耗材系統備份_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.onToast?.('已下載完整 JSON 備份檔', 'success');
    });

    container.querySelector('#importJsonBackupInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        await this.store.importBackupJson(text);
        this.onToast?.('已成功還原備份資料！', 'success');
      } catch (err) {
        this.onToast?.(`還原失敗：${err.message}`, 'error');
      } finally {
        e.target.value = '';
      }
    });
  }
}

  App.AdminView = AdminView;
})(window);
