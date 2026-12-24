// ============================================================================
// MAIN FRONTEND CONTROLLER v4.0 — TRANG TRẠI T&P (Mùa vụ 2027)
// - Khởi đầu sạch (0₫ Doanh thu & 0₫ Chi phí) để người dùng tự nhập từ đầu
// - Quản lý Danh mục động (Chi phí & Doanh thu) đồng bộ toàn hệ thống
// - Bỏ chữ "Riêng cho", chỉ để gọn tên cây (Cà phê, Hồ tiêu, Sầu riêng...)
// - Hỗ trợ chọn lịch Ngày/Tháng/Năm trực quan (color-scheme: dark + showPicker)
// - Hỗ trợ chọn đơn vị tính kg / yến / tạ / tấn & tách riêng ô Tươi / Nhân / Khô
// ============================================================================

import { Farm3DEngine } from '/static/js/farm3d.js?v=6.5';

function parseMoney(val) {
  const digits = String(val ?? '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

function formatMoneyDots(val) {
  const n = Math.round(parseMoney(val));
  return n === 0 && String(val ?? '').trim() === '' ? '' : new Intl.NumberFormat('vi-VN').format(n);
}

function setMoneyValue(el, num) {
  if (!el) return;
  el.value = new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(Number(num || 0))));
}

function bindMoneyInputs() {
  document.querySelectorAll('[data-money-input]').forEach(inp => {
    if (inp.dataset.moneyBound) return;
    inp.dataset.moneyBound = '1';
    if (inp.value && inp.value.trim() !== '') {
      inp.value = formatMoneyDots(inp.value);
    }
    inp.addEventListener('input', () => {
      const raw = inp.value;
      const selEnd = inp.selectionStart ?? raw.length;
      const digitsBefore = raw.slice(0, selEnd).replace(/[^\d]/g, '').length;
      const digits = raw.replace(/[^\d]/g, '');
      const formatted = digits ? new Intl.NumberFormat('vi-VN').format(Number(digits)) : '';
      inp.value = formatted;
      // Giữ đúng vị trí con trỏ ngay sau chữ số người dùng vừa gõ
      let pos = 0;
      let count = 0;
      while (pos < formatted.length && count < digitsBefore) {
        if (/\d/.test(formatted[pos])) count++;
        pos++;
      }
      try { inp.setSelectionRange(pos, pos); } catch (_) {}
    });
  });
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PIN_TREE_ICONS = {
  ORANGE: '🍊', MANGO: '🥭', AVOCADO: '🥑', JACKFRUIT: '🌿', DURIAN: '🌳',
  GUAVA: '🍈', COFFEE: '☕', PEPPER: '🌶️', ARECA: '🌴', OTHER: '🌱',
};

const CURATED_ICONS = [
  '💧', '⚡', '🧪', '🌱', '🌿', '🍃', '🌾', '🚜',
  '👷', '🔧', '🚰', '⛽', '🛢️', '💳', '🧾', '💰',
  '☕', '🌶️', '🌳', '🌴', '🥑', '🍊', '🍋', '🥭',
  '🍌', '🍍', '🍈', '🍇', '🥥', '🌽', '🥕', '🍅',
  '⚖️', '📦', '🛍️', '🧰', '📏', '🧺', '🪣', '🚚',
  '⏱️', '🔁', '🔢', '🏠', '🛠️', '☀️', '🌧️', '🎯',
];

let pendingIconCallback = null;

function getAutoThemeMode() {
  const hour = new Date().getHours();
  return (hour >= 6 && hour < 18) ? 'light' : 'dark';
}

function applyTheme(preference = null) {
  const pref = preference || localStorage.getItem('tp_theme_pref') || 'auto';
  const effective = pref === 'auto' ? getAutoThemeMode() : pref;
  document.documentElement.setAttribute('data-theme', effective);
  if (state.farm3d?.setTheme) state.farm3d.setTheme(effective);

  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    if (pref === 'auto') {
      btn.textContent = effective === 'light' ? '☀️ Sáng (Tự động)' : '🌙 Tối (Tự động)';
    } else {
      btn.textContent = effective === 'light' ? '☀️ Sáng' : '🌙 Tối';
    }
  }
  if (state.activeTab === 'tab-harvest' && state.data) renderCharts();
}

function cycleThemePreference() {
  const cur = localStorage.getItem('tp_theme_pref') || 'auto';
  const next = cur === 'auto' ? (getAutoThemeMode() === 'light' ? 'dark' : 'light') : (cur === 'dark' ? 'light' : 'auto');
  localStorage.setItem('tp_theme_pref', next);
  applyTheme(next);
}

function openIconPicker(onSelect) {
  pendingIconCallback = onSelect;
  const grid = document.getElementById('icon-picker-grid');
  if (grid && !grid.dataset.built) {
    grid.innerHTML = CURATED_ICONS.map(ic => `<button type="button" class="icon-grid-choice" data-icon-val="${ic}">${ic}</button>`).join('');
    grid.querySelectorAll('[data-icon-val]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosen = btn.dataset.iconVal;
        closeModal('modal-icon-picker');
        if (pendingIconCallback) pendingIconCallback(chosen);
      });
    });
    grid.dataset.built = '1';
  }
  openModal('modal-icon-picker');
}

const UNIT_TO_KG = { kg: 1, 'yến': 10, 'tạ': 100, 'tấn': 1000 };

const STATUS_LABELS = {
  HEALTHY: 'Đang phát triển tốt',
  NEEDS_CARE: 'Cần tưới / Bón phân',
  HARVESTING: 'Đang thu hoạch',
  PEST_ALERT: 'Cảnh báo sâu bệnh',
};

const ACTIVITY_LABELS = {
  IRRIGATION: '💧 Tưới nước',
  FERTILIZING: '🌱 Bón phân',
  PEST_CONTROL: '🛡️ Phun BVTV',
  PRUNING: '✂️ Cắt tỉa cành',
  WEEDING: '🌿 Làm cỏ',
};

const CROP_TYPE_LABELS = {
  COFFEE_OLD: '☕ Khu cà già (31 hàng ngang)',
  COFFEE_MID: '☕ Khu cà trung (dưới 10 năm)',
  COFFEE_YOUNG: '🌱 Khu cà nhỏ (19 hàng dọc)',
};

const TAB_TITLES = {
  'tab-overview': 'Trang trại T&P',
  'tab-plots': 'Trang trại T&P — Khu Cà Phê & Hàng Cây',
  'tab-care': 'Trang trại T&P — Chi Phí Mua Vào, Nhật Ký & Kho',
  'tab-harvest': 'Trang trại T&P — Thu Hoạch & Bảng Lãi / Lỗ',
  'tab-pests': 'Trang trại T&P — Cảnh Báo Sâu Bệnh',
  'tab-categories': 'Trang trại T&P — Danh Mục Chi Phí, Doanh Thu & Đơn Vị',
  'tab-guide': 'Trang trại T&P — Hướng Dẫn Sử Dụng',
  'tab-snapshots': 'Trang trại T&P — Lịch Sử Phiên Bản & Sao Lưu',
};

const DEFAULT_EST_NORMS = {
  pipe_slack_pct: 10,
  main_feed_per_plot_m: 35,
  coil_length_m: 200,
  emitters_per_tree: 1,
  lateral_pipe_price_vnd: 3500,
  main_pipe_price_vnd: 18000,
  emitter_price_vnd: 8500,
  npk_kg_per_coffee: 1.2,
  npk_price_vnd: 16500,
  organic_kg_per_coffee: 3.0,
  organic_price_vnd: 5200,
  kali_kg_per_coffee: 0.4,
  kali_price_vnd: 19500,
  lime_kg_per_coffee: 0.5,
  lime_price_vnd: 2500,
  intercrop_fert_kg_per_tree: 2.5,
  intercrop_fert_price_vnd: 16500,
  pesticide_liter_per_ha_round: 4.0,
  pesticide_rounds_per_year: 3,
  pesticide_price_vnd: 220000,
  labor_days_per_ha: 35,
  labor_price_vnd: 280000,
};

const state = {
  season: '2027',
  month: 'ALL',
  activeTab: 'tab-overview',
  costSubTab: 'sub-expenses',
  expenseScopeFilter: 'ALL',
  carePlotFilter: 'ALL',
  estPlotFilter: 'ALL',
  estNorms: { ...DEFAULT_EST_NORMS },
  estNormsLoaded: false,
  selectedPlotId: null,
  activeRowsPlotId: null,
  data: null,
  farm3d: null,
  profitChart: null,
  yieldChart: null,
};

function fmtVnd(val) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(val || 0))) + ' ₫';
}

function fmtNum(val) {
  return new Intl.NumberFormat('vi-VN').format(Number(val || 0));
}

function fmtTons(tons) {
  return Number(tons || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tấn';
}

function getCatLabel(code, type = null) {
  if (code === 'WHOLE_FARM') return '🌐 Dùng chung toàn trang trại';
  const list = type === 'EXPENSE'
    ? (state.data?.expense_categories || [])
    : type === 'REVENUE'
      ? (state.data?.revenue_categories || [])
      : (state.data?.categories || []);
  const found = list.find(c => c.code === code);
  return found ? `${found.icon || '📌'} ${found.name}` : code;
}

function showToast(msg, isError = false) {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

async function apiCall(path, method = 'GET', body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json', 'X-TP-Fresh': '6.5' } };
  if (body !== null) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.detail || json.message || `Lỗi HTTP ${res.status}`);
  return json;
}

function openModal(id) { document.getElementById(id)?.classList.add('open'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

function openDatePicker(inputId) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.focus();
  if (typeof el.showPicker === 'function') {
    try { el.showPicker(); } catch (_) {}
  }
}

function closeMobileSidebar() {
  document.getElementById('app-sidebar')?.classList.remove('mobile-open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
}

function openMobileSidebar() {
  document.getElementById('app-sidebar')?.classList.add('mobile-open');
  document.getElementById('sidebar-backdrop')?.classList.add('open');
}

function showPinOverlay(errorMsg = '') {
  const ov = document.getElementById('pin-overlay');
  if (!ov) return;
  ov.classList.add('open');
  ov.setAttribute('aria-hidden', 'false');
  const errEl = document.getElementById('pin-error-msg');
  if (errEl) {
    errEl.textContent = errorMsg;
    errEl.style.display = errorMsg ? 'block' : 'none';
  }
  setTimeout(() => document.getElementById('pin-input')?.focus(), 60);
}

function hidePinOverlay() {
  const ov = document.getElementById('pin-overlay');
  if (!ov) return;
  ov.classList.remove('open');
  ov.setAttribute('aria-hidden', 'true');
  const errEl = document.getElementById('pin-error-msg');
  if (errEl) errEl.style.display = 'none';
}

function switchTab(tabId) {
  state.activeTab = tabId;
  closeMobileSidebar();
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === tabId));
  const h = document.getElementById('page-heading');
  if (h && TAB_TITLES[tabId]) h.textContent = TAB_TITLES[tabId];
  if (tabId === 'tab-overview' && state.farm3d) setTimeout(() => state.farm3d.handleResize(), 40);
  if (tabId === 'tab-harvest') setTimeout(() => renderCharts(), 50);
}

function switchCostSubTab(subId) {
  state.costSubTab = subId;
  ['sub-expenses', 'sub-carelogs', 'sub-supplies', 'sub-estimate'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = id === subId ? '' : 'none';
  });
  document.querySelectorAll('[data-cost-subtab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.costSubtab === subId);
  });
  if (subId === 'sub-estimate' && state.data) renderMaterialEstimateTab();
}

async function loadBootstrapData(preserveSelection = true) {
  try {
    const url = `/api/bootstrap?season=${encodeURIComponent(state.season)}&month=${encodeURIComponent(state.month)}`;
    const data = await apiCall(url);
    state.data = data;
    if (data.estimation_norms && !state.estNormsLoaded) {
      state.estNorms = { ...DEFAULT_EST_NORMS, ...data.estimation_norms };
      state.estNormsLoaded = true;
      syncEstNormInputs();
    }

    renderKpisAndBadges();
    populateFormSelects();
    renderHudPlotPills();
    renderPlotsTab();
    renderCostTab();
    renderMaterialEstimateTab();
    renderHarvestAndPnlTab();
    renderPestsTab();
    renderCategoriesTab();
    renderSnapshotsTab();

    if (state.farm3d) {
      state.farm3d.buildFarmScene(data);
      if (preserveSelection && state.selectedPlotId) {
        const exists = data.plots.find(p => p.id === state.selectedPlotId);
        if (exists) state.farm3d.selectPlot(state.selectedPlotId, false);
      }
    }

    if (state.activeRowsPlotId) renderRowsEditorModalContent(state.activeRowsPlotId);
    if (document.getElementById('modal-pin-tree')?.classList.contains('open')) renderPinnedTreesList();
    if (state.activeTab === 'tab-harvest') renderCharts();
    window.__APP_READY__ = true;
  } catch (err) {
    if (String(err.message || '').includes('PIN') || String(err.message || '').includes('401')) {
      showPinOverlay('Vui lòng nhập mã PIN để tiếp tục.');
      return;
    }
    console.error('Lỗi tải dữ liệu:', err);
    showToast(`Không thể tải dữ liệu: ${err.message}`, true);
  }
}

function renderKpisAndBadges() {
  const { kpis, pnl_summary, snapshots, categories } = state.data;
  document.getElementById('sidebar-total-area').textContent = `${kpis.farm_total_area_ha} ha`;
  document.getElementById('badge-plots-count').textContent = `${kpis.total_rows} hàng`;
  const snapBadge = document.getElementById('badge-snapshots-count');
  if (snapBadge) snapBadge.textContent = String(snapshots.length);
  const verLabel = document.getElementById('sidebar-version-label');
  const verSub = document.getElementById('sidebar-version-sub');
  if (verLabel) verLabel.textContent = 'v6.5 (5D)';
  if (verSub) verSub.textContent = `${snapshots.length} bản lưu`;
  const catBadge = document.getElementById('badge-categories-count');
  if (catBadge) catBadge.textContent = String((categories || []).length);

  const pestBadge = document.getElementById('badge-pests-count');
  pestBadge.textContent = String(kpis.open_pest_alerts);
  pestBadge.style.display = kpis.open_pest_alerts > 0 ? '' : 'none';

  const stockBadge = document.getElementById('badge-low-stock');
  const subtabStockBadge = document.getElementById('badge-subtab-low-stock');
  if (kpis.low_stock_supplies > 0) {
    stockBadge.style.display = '';
    stockBadge.className = 'nav-badge danger';
    stockBadge.textContent = `${kpis.low_stock_supplies} sắp hết`;
    stockBadge.title = 'Bấm để mở ngay Kho vật tư sắp hết';
    if (subtabStockBadge) {
      subtabStockBadge.style.display = '';
      subtabStockBadge.textContent = `${kpis.low_stock_supplies} sắp hết`;
    }
  } else {
    stockBadge.style.display = 'none';
    if (subtabStockBadge) subtabStockBadge.style.display = 'none';
  }

  document.getElementById('kpi-area-trees').textContent = `${kpis.farm_total_area_ha} ha (${fmtNum(kpis.total_trees)} cây)`;
  document.getElementById('kpi-trees-sub').textContent =
    `${fmtNum(kpis.main_trees)} cà phê • ${kpis.total_pepper} tiêu • ${kpis.total_durian} sầu riêng • ${kpis.total_areca} cau`;

  document.getElementById('kpi-revenue').textContent = fmtVnd(kpis.season_revenue_vnd);
  document.getElementById('kpi-yield-sub').textContent =
    `CF ${kpis.coffee_dry_tons}t • Tiêu ${kpis.pepper_dry_tons}t • SR ${kpis.durian_tons}t`;

  document.getElementById('kpi-cost').textContent = fmtVnd(kpis.season_cost_vnd);
  document.getElementById('kpi-cost-sub').textContent =
    (pnl_summary.depreciation_cost_vnd || 0) > 0
      ? `TX: ${fmtVnd(pnl_summary.operating_expenses_vnd || 0)} • KH: ${fmtVnd(pnl_summary.depreciation_cost_vnd)} • NK: ${fmtVnd(pnl_summary.total_care_logs_cost_vnd)}`
      : `Mua vào: ${fmtVnd(pnl_summary.total_expenses_vnd)} • Nhật ký: ${fmtVnd(pnl_summary.total_care_logs_cost_vnd)}`;

  const profitEl = document.getElementById('kpi-profit');
  const isProfit = pnl_summary.is_profit;
  profitEl.textContent = (pnl_summary.net_profit_vnd > 0 ? '+' : '') + fmtVnd(pnl_summary.net_profit_vnd);
  profitEl.className = `kpi-value ${isProfit ? 'emerald' : 'danger'}`;
  document.getElementById('kpi-margin-sub').textContent =
    `${isProfit ? 'LÃI RÒNG' : 'LỖ RÒNG'} ${pnl_summary.margin_percent}% (Vụ ${state.season === 'ALL' ? 'từ 2027' : state.season})`;

  const totalAlerts = kpis.open_pest_alerts + kpis.low_stock_supplies;
  const alertEl = document.getElementById('kpi-alerts');
  const alertCard = document.getElementById('kpi-card-alerts');
  alertEl.textContent = totalAlerts > 0 ? `${totalAlerts} cần chú ý` : 'An toàn 100%';
  alertEl.className = `kpi-value ${kpis.open_pest_alerts > 0 ? 'danger' : (totalAlerts > 0 ? 'amber' : 'emerald')}`;
  if (alertCard) {
    alertCard.classList.toggle('has-danger', kpis.open_pest_alerts > 0);
    alertCard.classList.toggle('has-warning', kpis.open_pest_alerts === 0 && kpis.low_stock_supplies > 0);
  }
  const clickHint = totalAlerts > 0 ? ' • Bấm để xem →' : '';
  document.getElementById('kpi-alerts-sub').textContent =
    `${kpis.open_pest_alerts} sâu bệnh mở • ${kpis.low_stock_supplies} vật tư sắp hết${clickHint}`;

  const sl = document.getElementById('cost-season-label');
  if (sl) sl.textContent = state.season === 'ALL' ? 'Tất cả từ 2027' : state.season;
}

function populateFormSelects() {
  const plots = state.data.plots || [];
  const supplies = state.data.supplies || [];
  const revCats = state.data.revenue_categories || [];
  const expCats = state.data.expense_categories || [];

  const plotOpts = plots.map(p => `<option value="${p.id}">${p.code} — ${p.name}</option>`).join('');
  ['care-plot-select', 'harvest-plot-select', 'pest-plot-select'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.innerHTML = plotOpts; if (state.selectedPlotId) el.value = state.selectedPlotId; }
  });

  const expPlotEl = document.getElementById('expense-plot-select');
  if (expPlotEl) expPlotEl.innerHTML = `<option value="">-- Không chỉ định khu cụ thể --</option>` + plotOpts;

  const filterPlotEl = document.getElementById('care-filter-plot');
  if (filterPlotEl) {
    filterPlotEl.innerHTML = `<option value="ALL">Tất cả khu cà</option>` + plotOpts;
    filterPlotEl.value = state.carePlotFilter;
  }

  const estPlotEl = document.getElementById('est-filter-plot');
  if (estPlotEl) {
    const totalHa = state.data.kpis?.farm_total_area_ha || 2.87;
    estPlotEl.innerHTML = `<option value="ALL">Tất cả khu cà (${totalHa} ha)</option>` + plotOpts;
    estPlotEl.value = state.estPlotFilter;
  }

  // Phạm vi chi phí: BỎ chữ "Riêng cho", chỉ để gọn tên loại cây + Dùng chung toàn trang trại!
  const scopeOptsHtml = revCats.map(c => `<option value="${c.code}">${c.icon || '🌱'} ${c.name}</option>`).join('') +
    `<option value="WHOLE_FARM">🌐 Dùng chung toàn trang trại</option>`;
  const expScopeSel = document.getElementById('expense-scope-select');
  if (expScopeSel) expScopeSel.innerHTML = scopeOptsHtml;

  const expFilterSel = document.getElementById('expense-filter-scope');
  if (expFilterSel) {
    const prev = state.expenseScopeFilter;
    expFilterSel.innerHTML = `<option value="ALL">Tất cả đối tượng chi</option>` + scopeOptsHtml;
    expFilterSel.value = prev;
  }

  // Loại chi phí động từ Danh mục Chi phí
  const expCatSel = document.getElementById('expense-category-select');
  if (expCatSel) {
    expCatSel.innerHTML = expCats.map(c => `<option value="${c.code}">${c.icon || '🧾'} ${c.name}</option>`).join('');
  }

  // Loại cây thu hoạch động từ Danh mục Doanh thu (không kèm chữ Tươi/Nhân!)
  const harvCatSel = document.getElementById('harv-crop-category');
  if (harvCatSel) {
    harvCatSel.innerHTML = revCats.map(c => `<option value="${c.code}">${c.icon || '🌱'} ${c.name}</option>`).join('');
  }

  // Đơn vị tính động từ Danh mục Đơn vị tính (UNIT)
  const unitCats = state.data.unit_categories || [];
  const expUnitSel = document.getElementById('exp-unit-select');
  if (expUnitSel && unitCats.length) {
    const prevU = expUnitSel.value || 'kg';
    expUnitSel.innerHTML = unitCats.map(u => `<option value="${u.name}">${u.name}</option>`).join('');
    if ([...expUnitSel.options].some(o => o.value === prevU)) expUnitSel.value = prevU;
  }

  const supEl = document.getElementById('care-supply-select');
  if (supEl) {
    supEl.innerHTML = `<option value="">-- Không dùng vật tư kho --</option>` +
      supplies.map(s => `<option value="${s.id}">${s.name} (Tồn: ${fmtNum(s.stock_quantity)} ${s.unit})</option>`).join('');
  }

  // Bộ chọn Khu & Hàng cây cho bản đồ 5D Street View
  const navPlotEl = document.getElementById('nav5d-plot');
  if (navPlotEl && plots.length) {
    const prevPlot = navPlotEl.value || plots[0].id;
    navPlotEl.innerHTML = plots.map(p => `<option value="${p.id}">${p.code} (${p.row_count || (p.plot_rows || []).length} hàng)</option>`).join('');
    if ([...navPlotEl.options].some(o => o.value === prevPlot)) navPlotEl.value = prevPlot;
    syncNav5dRowOptions(navPlotEl.value);
  }
}

function syncNav5dRowOptions(plotId, keepRow = null) {
  const rowEl = document.getElementById('nav5d-row');
  if (!rowEl) return;
  const plot = (state.data?.plots || []).find(p => p.id === plotId);
  const total = Math.max(1, Number(plot?.row_count || (plot?.plot_rows || []).length || 1));
  const cur = keepRow !== null ? Number(keepRow) : (Number(rowEl.value) || 1);
  const rows = [];
  for (let r = 1; r <= total; r++) {
    rows.push(`<option value="${r}">Hàng ${r}/${total}</option>`);
  }
  rowEl.innerHTML = rows.join('');
  rowEl.value = String(Math.max(1, Math.min(total, cur)));
}

function renderHudPlotPills() {
  const box = document.getElementById('hud-plot-pills');
  if (!box) return;
  box.innerHTML = (state.data.plots || []).map(p => `
    <button class="plot-pill-btn ${state.selectedPlotId === p.id ? 'active' : ''}" data-pill-plot="${p.id}">
      <span class="status-dot ${p.status}"></span>
      <span>${p.name} (${p.row_totals?.rows || p.row_count} hàng)</span>
    </button>
  `).join('');
  box.querySelectorAll('[data-pill-plot]').forEach(btn => {
    btn.addEventListener('click', () => state.farm3d?.selectPlot(btn.dataset.pillPlot, true));
  });
}

function renderPlotInspectorDrawer(plot) {
  const drawer = document.getElementById('plot-inspector-drawer');
  if (!drawer) return;
  if (!plot) {
    state.selectedPlotId = null;
    drawer.classList.remove('open');
    renderHudPlotPills();
    return;
  }
  state.selectedPlotId = plot.id;
  renderHudPlotPills();
  const rt = plot.row_totals || {};
  const rs = Number(plot.row_spacing_m || 3.0);
  const ts = Number(plot.tree_spacing_m || 3.0);
  const orientLbl = (plot.row_orientation || 'HORIZONTAL') === 'HORIZONTAL' ? 'Hàng ngang' : 'Hàng dọc';
  const theoDensity = (rs > 0 && ts > 0) ? Math.round(10000 / (rs * ts)) : 0;

  document.getElementById('drawer-plot-badge').innerHTML =
    `<span class="badge ${plot.status}"><span class="status-dot ${plot.status}"></span>${STATUS_LABELS[plot.status] || plot.status}</span>`;
  document.getElementById('drawer-plot-name').textContent = `${plot.name}`;
  document.getElementById('drawer-plot-variety').textContent = plot.variety;

  document.getElementById('drawer-body-content').innerHTML = `
    <div class="drawer-metrics-grid">
      <div class="metric-mini"><span>Số hàng / Diện tích</span><strong>${rt.rows || plot.row_count} hàng • ${plot.area_ha} ha</strong></div>
      <div class="metric-mini"><span>Cao độ / Độ dốc</span><strong>${Math.round(plot.elevation_m || 695)} m • Dốc ${plot.slope_percent || 11.5}%</strong></div>
      <div class="metric-mini"><span>📏 Khoảng cách (${orientLbl})</span><strong>${rs.toFixed(1)}m hàng × ${ts.toFixed(1)}m cây</strong></div>
      <div class="metric-mini"><span>Mật độ lý thuyết</span><strong>~${fmtNum(theoDensity)} cây/ha</strong></div>
      <div class="metric-mini"><span>☕ Cây cà phê</span><strong>${fmtNum(rt.coffee ?? plot.tree_count)} cây</strong></div>
      <div class="metric-mini"><span>Cây xen (Tiêu/SR/Cau)</span><strong>${rt.pepper || 0} tiêu • ${rt.durian || 0} SR • ${rt.areca || 0} cau</strong></div>
      <div class="metric-mini"><span>Độ ẩm / pH đất</span><strong>${plot.moisture_percent}% • pH ${plot.soil_ph}</strong></div>
      <div class="metric-mini"><span>Doanh thu vụ</span><strong style="color:var(--emerald-400);">${fmtVnd(plot.season_revenue_vnd)}</strong></div>
    </div>
    <div style="font-size:12px;color:var(--text-dim);background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;">
      <strong>Ghi chú sơ đồ:</strong> ${escapeHtml(plot.notes || '')}
    </div>
  `;
  drawer.classList.add('open');
}

function renderPlotsTab() {
  const box = document.getElementById('plots-cards-container');
  if (!box) return;
  box.innerHTML = (state.data.plots || []).map(p => {
    const rt = p.row_totals || {};
    return `
      <div class="plot-manage-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div style="font-size:11.5px;color:var(--emerald-400);font-weight:700;">${CROP_TYPE_LABELS[p.crop_type] || p.crop_type}</div>
            <h3 style="font-size:16px;margin-top:2px;">${p.name}</h3>
            <div style="font-size:12px;color:var(--text-dim);">${p.variety}</div>
          </div>
          <span class="badge ${p.status}">${STATUS_LABELS[p.status] || p.status}</span>
        </div>
        <div class="drawer-metrics-grid" style="grid-template-columns: repeat(4, 1fr);">
          <div class="metric-mini"><span>Tổng số hàng</span><strong>${rt.rows || p.row_count} hàng</strong></div>
          <div class="metric-mini"><span>☕ Cà phê</span><strong>${fmtNum(rt.coffee ?? p.tree_count)} cây</strong></div>
          <div class="metric-mini"><span>🌶️ Tiêu / 🌳 SR</span><strong>${rt.pepper || 0} / ${rt.durian || 0}</strong></div>
          <div class="metric-mini"><span>🌴 Cau / 🍊 Khác</span><strong>${rt.areca || 0} / ${rt.other_fruit || 0}</strong></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid rgba(16,185,129,0.12);flex-wrap:wrap;gap:6px;">
          <span style="font-size:12px;color:var(--text-dim);">Diện tích ${p.area_ha} ha • 📏 <strong>${Number(p.row_spacing_m || 3).toFixed(1)}m × ${Number(p.tree_spacing_m || 3).toFixed(1)}m</strong> (${(p.row_orientation || 'HORIZONTAL') === 'HORIZONTAL' ? 'ngang' : 'dọc'}) • ${Math.round(p.elevation_m || 695)}m (dốc ${p.slope_percent || 11}%)</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-primary btn-sm" data-open-rows="${p.id}">🌿 Thêm / Bớt cây từng hàng</button>
            <button class="btn btn-secondary btn-sm" data-focus-3d="${p.id}">🗺️ Xem 3D</button>
            <button class="btn btn-amber btn-sm" data-edit-plot="${p.id}">✏️</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
  box.querySelectorAll('[data-open-rows]').forEach(btn => btn.addEventListener('click', () => openRowsEditorModal(btn.dataset.openRows)));
  box.querySelectorAll('[data-focus-3d]').forEach(btn => btn.addEventListener('click', () => {
    switchTab('tab-overview');
    setTimeout(() => state.farm3d?.selectPlot(btn.dataset.focus3d, true), 80);
  }));
  box.querySelectorAll('[data-edit-plot]').forEach(btn => btn.addEventListener('click', () => openEditPlotModal(btn.dataset.editPlot)));
}

// ==================== ROW EDITOR ====================

function openRowsEditorModal(plotId) {
  state.activeRowsPlotId = plotId;
  renderRowsEditorModalContent(plotId);
  openModal('modal-rows');
}

function renderRowsEditorModalContent(plotId) {
  const plot = (state.data?.plots || []).find(p => p.id === plotId);
  if (!plot) return;
  const rt = plot.row_totals || {};
  document.getElementById('rows-modal-title').textContent = `🌿 Quản Lý Hàng Cây — ${plot.name}`;
  document.getElementById('rows-modal-totals').textContent =
    `Tổng: ${rt.rows || 0} hàng • ☕ ${fmtNum(rt.coffee)} cà phê • 🌶️ ${fmtNum(rt.pepper)} tiêu • 🌳 ${fmtNum(rt.durian)} sầu riêng • 🌴 ${fmtNum(rt.areca)} cau • 🍊 ${fmtNum(rt.other_fruit)} cam/ổi`;

  const tbody = document.getElementById('rows-editor-tbody');
  tbody.innerHTML = (plot.plot_rows || []).map(rw => `
    <tr data-row-id="${rw.id}">
      <td style="white-space:nowrap;"><strong>${rw.row_label}</strong></td>
      <td>${makeQtyControl('coffee_count', rw.coffee_count, rw.id)}</td>
      <td>${makeQtyControl('pepper_count', rw.pepper_count, rw.id)}</td>
      <td>${makeQtyControl('durian_count', rw.durian_count, rw.id)}</td>
      <td>${makeQtyControl('areca_count', rw.areca_count, rw.id)}</td>
      <td>${makeQtyControl('other_fruit_count', rw.other_fruit_count, rw.id)}</td>
      <td><input type="text" class="form-control" data-row-note="${rw.id}" value="${(rw.note || '').replace(/"/g, '&quot;')}" style="padding:3px 6px;font-size:12px;min-width:120px;" /></td>
      <td style="white-space:nowrap;">
        <button class="btn btn-secondary btn-sm" data-walk-row="${rw.row_number}" title="Đi tới hàng này trên bản đồ 5D">🚶</button>
        <button class="btn btn-primary btn-sm" data-save-row="${rw.id}">💾</button>
        <button class="btn btn-danger btn-sm" data-del-row="${rw.id}">✕</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-step-btn]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const rowId = Number(btn.dataset.rowId);
      const input = tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${btn.dataset.field}"]`);
      if (input) {
        input.value = String(Math.max(0, Number(input.value || 0) + Number(btn.dataset.delta)));
        await saveRowChanges(rowId, tbody);
      }
    });
  });
  tbody.querySelectorAll('[data-walk-row]').forEach(btn => btn.addEventListener('click', () => {
    const rowNo = Number(btn.dataset.walkRow || 1);
    closeModal('modal-rows');
    state.activeRowsPlotId = null;
    switchTab('tab-overview');
    const navPlot = document.getElementById('nav5d-plot');
    if (navPlot) navPlot.value = plotId;
    syncNav5dRowOptions(plotId, rowNo);
    setTimeout(() => state.farm3d?.goToTreeRow(plotId, rowNo), 80);
  }));
  tbody.querySelectorAll('[data-save-row]').forEach(btn => btn.addEventListener('click', () => saveRowChanges(Number(btn.dataset.saveRow), tbody)));
  tbody.querySelectorAll('[data-del-row]').forEach(btn => btn.addEventListener('click', async () => {
    const res = await apiCall(`/api/rows/${btn.dataset.delRow}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function makeQtyControl(field, val, rowId) {
  return `<div class="row-qty-box">
    <button type="button" class="row-qty-btn" data-step-btn="1" data-row-id="${rowId}" data-field="${field}" data-delta="-1">−</button>
    <input type="number" min="0" class="row-qty-input" data-row-id="${rowId}" data-field="${field}" value="${val || 0}" />
    <button type="button" class="row-qty-btn" data-step-btn="1" data-row-id="${rowId}" data-field="${field}" data-delta="1">+</button>
  </div>`;
}

async function saveRowChanges(rowId, tbody) {
  const g = (f) => Number(tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${f}"]`)?.value || 0);
  await apiCall(`/api/rows/${rowId}`, 'PUT', {
    coffee_count: g('coffee_count'), pepper_count: g('pepper_count'), durian_count: g('durian_count'),
    areca_count: g('areca_count'), other_fruit_count: g('other_fruit_count'),
    note: tbody.querySelector(`input[data-row-note="${rowId}"]`)?.value || '',
  });
  showToast('Đã cập nhật số lượng cây trên hàng!');
  await loadBootstrapData();
}

// ==================== TAB CHI PHÍ ====================

function renderCostTab() {
  const es = state.data.expense_summary || {};
  const pnl = state.data.pnl_summary || {};
  const dep = state.data.depreciation_summary || { items: [], total_allocated_season_vnd: 0, total_original_cost_vnd: 0, total_remaining_value_vnd: 0 };
  const revCats = state.data.revenue_categories || [];
  const cardsBox = document.getElementById('expense-summary-cards');
  if (cardsBox) {
    const cropCards = revCats.slice(0, 3).map(c => {
      const extra = c.code === 'COFFEE' ? (pnl.total_care_logs_cost_vnd || 0) : 0;
      return `<div class="kpi-card"><div class="kpi-header"><span>${c.name}</span><span>${c.icon || '🌱'}</span></div><div class="kpi-value" style="font-size:16.5px;">${fmtVnd((es[c.code] || 0) + extra)}</div><div class="kpi-sub">Tính Lãi/Lỗ vụ (đã gồm khấu hao)</div></div>`;
    }).join('');
    cardsBox.innerHTML = cropCards + `
      <div class="kpi-card"><div class="kpi-header"><span>Khấu hao TSCĐ vụ</span><span>🔄</span></div><div class="kpi-value" style="font-size:16.5px;color:#38bdf8;">${fmtVnd(dep.total_allocated_season_vnd || 0)}</div><div class="kpi-sub">${dep.count || 0} tài sản • Còn lại ${fmtVnd(dep.total_remaining_value_vnd || 0)}</div></div>
      <div class="kpi-card" style="border-color:var(--amber-500);"><div class="kpi-header"><span>TỔNG CP TÍNH LÃI/LỖ</span><span>💸</span></div><div class="kpi-value amber" style="font-size:16.5px;">${fmtVnd(pnl.total_all_cost_vnd || 0)}</div><div class="kpi-sub">Thực chi tiền mặt: ${fmtVnd(pnl.total_cash_outflow_vnd ?? pnl.total_all_cost_vnd ?? 0)}</div></div>
    `;
  }

  const expTbody = document.getElementById('expenses-tbody');
  const expList = (state.data.expenses || []).filter(e => state.expenseScopeFilter === 'ALL' || e.target_scope === state.expenseScopeFilter);
  if (expTbody) {
    expTbody.innerHTML = expList.map(e => {
      const isFixed = Number(e.is_fixed_asset || 0) === 1 && Number(e.useful_life_years || 1) >= 2;
      const badgeHtml = isFixed
        ? `<div><span class="dep-pill">🔄 Khấu hao ${e.useful_life_years} năm • ${fmtVnd(e.annual_depreciation_vnd)}/năm</span></div>`
        : '';
      const seasonCharge = isFixed
        ? `<strong style="color:#38bdf8;">${fmtVnd(e.annual_depreciation_vnd)}</strong><div style="font-size:10.5px;color:var(--text-dim);">phân bổ/năm</div>`
        : `<strong style="color:#fbbf24;">${fmtVnd(e.total_amount_vnd)}</strong>`;
      return `
      <tr>
        <td style="white-space:nowrap;">${e.expense_date}</td>
        <td><span class="badge ${e.target_scope === 'WHOLE_FARM' ? 'NEEDS_CARE' : 'HEALTHY'}">${getCatLabel(e.target_scope, 'REVENUE')}</span></td>
        <td style="white-space:nowrap;">${getCatLabel(e.category, 'EXPENSE')}</td>
        <td><strong>${escapeHtml(e.item_name)}</strong>${badgeHtml}<div style="font-size:11.5px;color:var(--text-dim);">${escapeHtml(e.note || '')}</div></td>
        <td style="white-space:nowrap;">${fmtNum(e.quantity)} ${escapeHtml(e.unit)} × ${fmtVnd(e.unit_price_vnd)}/${escapeHtml(e.price_unit || e.unit)}</td>
        <td style="white-space:nowrap;"><strong>${fmtVnd(e.total_amount_vnd)}</strong></td>
        <td style="white-space:nowrap;">${seasonCharge}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-amber btn-sm" data-edit-exp="${e.id}" title="Sửa khoản chi phí này">✏️</button>
          <button class="btn btn-danger btn-sm" data-del-exp="${e.id}" title="Xóa khoản chi phí này">✕</button>
        </td>
      </tr>
    `;
    }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:24px;">Chưa có chi phí nào. Bấm <strong>"➕ Nhập chi phí mua vào"</strong> để bắt đầu ghi chép!</td></tr>`;

    expTbody.querySelectorAll('[data-edit-exp]').forEach(btn => btn.addEventListener('click', () => openEditExpenseModal(btn.dataset.editExp)));
    expTbody.querySelectorAll('[data-del-exp]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/expenses/${btn.dataset.delExp}`, 'DELETE');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }

  // Render bảng Khấu Hao Vật Tư & Tài Sản Cố Định
  const depPill = document.getElementById('depreciation-total-pill');
  if (depPill) {
    depPill.textContent = `Khấu hao vụ này: ${fmtVnd(dep.total_allocated_season_vnd || 0)} • Nguyên giá: ${fmtVnd(dep.total_original_cost_vnd || 0)}`;
  }
  const depTbody = document.getElementById('depreciation-tbody');
  if (depTbody) {
    const depItems = (dep.items || []).filter(fa => state.expenseScopeFilter === 'ALL' || fa.target_scope === state.expenseScopeFilter);
    depTbody.innerHTML = depItems.map(fa => `
      <tr>
        <td><strong>${escapeHtml(fa.item_name)}</strong><div style="font-size:11px;color:var(--text-dim);">Mua ngày ${escapeHtml(fa.expense_date)} ${fa.is_fully_depreciated ? '• ✅ Đã hết KH' : (fa.is_active_this_season ? '• 🔄 Đang phân bổ' : '• ⏳ Chưa đến kỳ')}</div></td>
        <td><span class="badge ${fa.target_scope === 'WHOLE_FARM' ? 'NEEDS_CARE' : 'HEALTHY'}">${getCatLabel(fa.target_scope, 'REVENUE')}</span></td>
        <td style="white-space:nowrap;">${fa.useful_life_years} năm<div style="font-size:11px;color:var(--text-dim);">${fa.depreciation_start_year}–${fa.depreciation_end_year}</div></td>
        <td style="white-space:nowrap;">${fmtVnd(fa.total_amount_vnd)}</td>
        <td style="white-space:nowrap;">${fmtVnd(fa.annual_depreciation_vnd)}/năm</td>
        <td style="white-space:nowrap;color:#38bdf8;font-weight:700;">${fmtVnd(fa.allocated_season_vnd)}</td>
        <td style="white-space:nowrap;color:var(--text-dim);">${fmtVnd(fa.accumulated_depreciation_vnd)}</td>
        <td style="white-space:nowrap;color:var(--emerald-400);font-weight:700;">${fmtVnd(fa.remaining_value_vnd)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-amber btn-sm" data-edit-dep="${fa.id}" title="Sửa tài sản cố định này">✏️</button>
          <button class="btn btn-danger btn-sm" data-del-dep="${fa.id}" title="Xóa tài sản cố định này">✕</button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="9" style="text-align:center;color:var(--text-dim);padding:18px;">Chưa có vật tư cố định nào được đánh dấu khấu hao. Khi nhập mua <strong>ống nước, béc phun, máy bơm...</strong> hãy tick chọn <strong>"Vật tư cố định dùng nhiều năm (tính khấu hao)"</strong>.</td></tr>`;
    depTbody.querySelectorAll('[data-edit-dep]').forEach(btn => btn.addEventListener('click', () => openEditExpenseModal(btn.dataset.editDep)));
    depTbody.querySelectorAll('[data-del-dep]').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('Xóa tài sản cố định này và lịch khấu hao đi kèm?')) return;
      const res = await apiCall(`/api/expenses/${btn.dataset.delDep}`, 'DELETE');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }

  const logsTbody = document.getElementById('care-logs-tbody');
  const logs = (state.data.care_logs || []).filter(l => state.carePlotFilter === 'ALL' || l.plot_id === state.carePlotFilter);
  if (logsTbody) {
    logsTbody.innerHTML = logs.map(l => `
      <tr>
        <td>${l.log_date}</td><td><strong>${l.plot_code}</strong></td>
        <td><strong>${ACTIVITY_LABELS[l.activity_type] || escapeHtml(l.activity_type)}</strong> — ${escapeHtml(l.title)}</td>
        <td>${l.supply_name ? `${escapeHtml(l.supply_name)} (${l.supply_qty} ${escapeHtml(l.supply_unit)})` : 'Nhân công'}</td>
        <td><strong style="color:#fbbf24;">${fmtVnd(l.total_cost_vnd)}</strong></td>
        <td><button class="btn btn-danger btn-sm" data-del-care="${l.id}">✕</button></td>
      </tr>
    `).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:22px;">Chưa có nhật ký canh tác nào.</td></tr>`;
    logsTbody.querySelectorAll('[data-del-care]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/care-logs/${btn.dataset.delCare}`, 'DELETE');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }

  const supBanner = document.getElementById('supplies-alert-banner');
  const supBox = document.getElementById('supplies-list-container');
  const suppliesList = state.data.supplies || [];
  const lowSupplies = suppliesList.filter(s => s.is_low_stock);
  if (supBanner) {
    if (lowSupplies.length > 0) {
      supBanner.style.display = '';
      supBanner.className = 'supply-alert-banner';
      supBanner.innerHTML = `
        <div><strong>⚠️ Có ${lowSupplies.length} vật tư sắp hết (dưới ngưỡng cảnh báo):</strong>
          ${lowSupplies.map(s => `<span style="font-weight:700;">${s.name}</span> (${fmtNum(s.stock_quantity)} / ${fmtNum(s.min_threshold)} ${s.unit})`).join(', ')}
        </div>
        <span style="font-size:12px;opacity:0.9;">Bấm <strong>+ Nhập</strong> để bổ sung kho hoặc <strong>Xóa</strong> nếu không dùng.</span>
      `;
    } else {
      supBanner.style.display = 'none';
      supBanner.innerHTML = '';
    }
  }
  if (supBox) {
    // Ưu tiên đưa vật tư sắp hết lên đầu danh sách để dễ thấy ngay!
    const sortedSupplies = [...suppliesList].sort((a, b) => Number(b.is_low_stock) - Number(a.is_low_stock));
    supBox.innerHTML = sortedSupplies.map(s => {
      const ratio = Math.min(100, Math.round((s.stock_quantity / Math.max(s.min_threshold * 3, 1)) * 100));
      return `<div class="supply-card-item ${s.is_low_stock ? 'low-stock' : ''}" data-supply-card="${s.id}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div style="min-width:0;flex:1 1 auto;">
            <strong>${escapeHtml(s.name)}</strong>${s.is_low_stock ? '<span class="supply-low-pill">⚠️ SẮP HẾT</span>' : ''}
            <div style="font-size:11.5px;color:var(--text-dim);margin-top:2px;">${fmtVnd(s.unit_price_vnd)}/${escapeHtml(s.unit)} • Ngưỡng cảnh báo: ${fmtNum(s.min_threshold)} ${escapeHtml(s.unit)}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button class="btn btn-secondary btn-sm" data-restock-id="${s.id}" data-restock-step="${s.unit === 'kg' ? 200 : 20}">+ Nhập</button>
            <button class="btn btn-danger btn-sm" data-del-supply="${s.id}" data-del-name="${s.name.replace(/"/g, '&quot;')}" title="Xóa vật tư này khỏi kho">✕</button>
          </div>
        </div>
        <div style="font-size:12.5px;margin-top:6px;">Tồn kho hiện tại: <strong style="color:${s.is_low_stock ? '#ef4444' : 'var(--emerald-400)'};">${fmtNum(s.stock_quantity)} ${s.unit}</strong></div>
        <div class="stock-bar-bg"><div class="stock-bar-fill ${s.is_low_stock ? 'low' : ''}" style="width:${Math.max(6, ratio)}%;"></div></div>
      </div>`;
    }).join('') || `<div style="color:var(--text-dim);font-size:13px;">Chưa có vật tư nào trong kho.</div>`;
    supBox.querySelectorAll('[data-restock-id]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/supplies/${btn.dataset.restockId}/restock`, 'POST', { added_quantity: Number(btn.dataset.restockStep || 100) });
      showToast(res.message);
      await loadBootstrapData();
    }));
    supBox.querySelectorAll('[data-del-supply]').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm(`Xóa vật tư "${btn.dataset.delName}" khỏi kho?`)) return;
      const res = await apiCall(`/api/supplies/${btn.dataset.delSupply}`, 'DELETE');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }
}

// ==================== TAB THU HOẠCH & LÃI / LỖ ====================

function renderHarvestAndPnlTab() {
  const hbc = state.data.harvest_by_crop || {};
  const revCats = state.data.revenue_categories || [];
  const pnl = state.data.pnl_summary || { rows: [] };

  const cardsBox = document.getElementById('harvest-crop-cards');
  if (cardsBox) {
    cardsBox.innerHTML = revCats.map(cat => {
      const c = hbc[cat.code] || { fresh_tons: 0, dry_tons: 0, avg_price_per_kg: 0, revenue_vnd: 0 };
      const saleTons = c.dry_tons > 0 ? c.dry_tons : c.fresh_tons;
      return `<div class="kpi-card">
        <div class="kpi-header"><span>${cat.icon || '🌱'} ${cat.name}</span><span>⚖️</span></div>
        <div class="kpi-value emerald" style="font-size:18px;">${fmtTons(saleTons)}</div>
        <div class="kpi-sub">Tươi: ${fmtTons(c.fresh_tons)} • TB: <strong>${fmtVnd(c.avg_price_per_kg)}/kg</strong></div>
        <div style="font-size:12.5px;font-weight:700;color:#a7f3d0;margin-top:2px;">DT: ${fmtVnd(c.revenue_vnd)}</div>
      </div>`;
    }).join('');
  }

  const pnlPill = document.getElementById('pnl-status-pill');
  if (pnlPill) {
    pnlPill.className = `badge ${pnl.is_profit ? 'HEALTHY' : 'PEST_ALERT'}`;
    pnlPill.textContent = `${pnl.is_profit ? '📈 ĐANG LÃI' : '📉 ĐANG LỖ'}: ${pnl.net_profit_vnd > 0 ? '+' : ''}${fmtVnd(pnl.net_profit_vnd)} (${pnl.margin_percent}%)`;
  }

  const pnlTbody = document.getElementById('pnl-tbody');
  if (pnlTbody) {
    const rowsHtml = (pnl.rows || []).map(r => `
      <tr>
        <td><strong>${r.key === 'WHOLE_FARM' ? '🌐 Chi phí dùng chung toàn trang trại' : `${r.icon || '🌱'} ${r.label}`}</strong></td>
        <td>${r.tons_saleable > 0 ? fmtTons(r.tons_saleable) : '—'}</td>
        <td>${r.avg_price_per_kg > 0 ? `${fmtVnd(r.avg_price_per_kg)}/kg` : '—'}</td>
        <td style="color:var(--emerald-400);font-weight:600;">${fmtVnd(r.revenue_vnd)}</td>
        <td style="color:#fbbf24;font-weight:600;">${fmtVnd(r.cost_vnd)}</td>
        <td style="color:${r.profit_vnd >= 0 ? 'var(--emerald-400)' : '#f87171'};font-weight:700;">${r.profit_vnd > 0 ? '+' : ''}${fmtVnd(r.profit_vnd)}</td>
      </tr>
    `).join('');
    pnlTbody.innerHTML = rowsHtml + `
      <tr class="pnl-total-row ${pnl.is_profit ? '' : 'loss'}">
        <td colspan="3">${pnl.is_profit ? '🎉 TỔNG KẾT TRANG TRẠI T&P (LÃI RÒNG)' : '⚠️ TỔNG KẾT TRANG TRẠI T&P (LỖ RÒNG)'}<div style="font-size:11px;font-weight:500;color:var(--text-dim);">CP thường xuyên: ${fmtVnd(pnl.operating_expenses_vnd || 0)} • Khấu hao TSCĐ vụ này: ${fmtVnd(pnl.depreciation_cost_vnd || 0)} • Nhật ký: ${fmtVnd(pnl.total_care_logs_cost_vnd || 0)}</div></td>
        <td style="color:var(--emerald-400);">${fmtVnd(pnl.total_revenue_vnd)}</td>
        <td style="color:#fbbf24;">${fmtVnd(pnl.total_all_cost_vnd)}</td>
        <td style="color:${pnl.is_profit ? '#34d399' : '#f87171'};">${pnl.net_profit_vnd > 0 ? '+' : ''}${fmtVnd(pnl.net_profit_vnd)}</td>
      </tr>
    `;
  }

  const tbody = document.getElementById('harvest-tbody');
  if (tbody) {
    tbody.innerHTML = (state.data.harvests || []).map(h => `
      <tr>
        <td>${h.harvest_date}</td>
        <td><span class="badge HEALTHY">${getCatLabel(h.crop_category, 'REVENUE')}</span></td>
        <td><strong>${h.plot_code}</strong></td>
        <td><span class="badge HARVESTING">${h.product_state || 'Nhân'}</span> ${h.product_form || ''}</td>
        <td>${fmtTons((h.fresh_weight_kg || 0) / 1000)}</td>
        <td><strong>${h.quantity > 0 ? `${fmtNum(h.quantity)} ${h.unit}` : fmtTons((h.dry_weight_kg || 0) / 1000)}</strong></td>
        <td>${fmtVnd(h.unit_price_vnd)}/kg</td>
        <td><strong style="color:var(--emerald-400);">${fmtVnd(h.revenue_vnd)}</strong></td>
        <td style="white-space:nowrap;">
          <button class="btn btn-amber btn-sm" data-edit-harv="${h.id}" title="Sửa bản ghi thu hoạch / doanh thu này">✏️</button>
          <button class="btn btn-danger btn-sm" data-del-harv="${h.id}" title="Xóa bản ghi thu hoạch này">✕</button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="9" style="text-align:center;color:var(--text-dim);padding:24px;">Chưa có dữ liệu thu hoạch nào. Bấm <strong>"+ Ghi nhận thu hoạch"</strong> để nhập!</td></tr>`;

    tbody.querySelectorAll('[data-edit-harv]').forEach(btn => btn.addEventListener('click', () => openEditHarvestModal(btn.dataset.editHarv)));
    tbody.querySelectorAll('[data-del-harv]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/harvests/${btn.dataset.delHarv}`, 'DELETE');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }
}

function renderCharts() {
  if (!window.Chart || !state.data) return;
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const tickColor = isLight ? '#19382b' : '#a7f3d0';
  const legendColor = isLight ? '#0f2e22' : '#d1fae5';
  const gridColor = isLight ? 'rgba(15,46,34,0.08)' : 'rgba(255,255,255,0.06)';

  const pnlRows = state.data.pnl_summary?.rows || [];
  const labels = pnlRows.map(r => r.key === 'WHOLE_FARM' ? 'Dùng chung' : r.label);

  const ctxProfit = document.getElementById('chart-profit-by-plot');
  if (ctxProfit) {
    if (state.profitChart) state.profitChart.destroy();
    state.profitChart = new window.Chart(ctxProfit, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Doanh thu (Triệu ₫)', data: pnlRows.map(r => +(r.revenue_vnd / 1e6).toFixed(2)), backgroundColor: 'rgba(16,185,129,0.8)', borderRadius: 6 },
          { label: 'Chi phí (Triệu ₫)', data: pnlRows.map(r => +(r.cost_vnd / 1e6).toFixed(2)), backgroundColor: 'rgba(245,158,11,0.82)', borderRadius: 6 },
          { label: 'Lãi / Lỗ (Triệu ₫)', data: pnlRows.map(r => +(r.profit_vnd / 1e6).toFixed(2)), backgroundColor: 'rgba(59,130,246,0.82)', borderRadius: 6 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: legendColor } } }, scales: { x: { ticks: { color: tickColor }, grid: { color: gridColor } }, y: { ticks: { color: tickColor }, grid: { color: gridColor } } } },
    });
  }

  const revCats = state.data.revenue_categories || [];
  const hbc = state.data.harvest_by_crop || {};
  const ctxYield = document.getElementById('chart-yield-by-plot');
  if (ctxYield) {
    if (state.yieldChart) state.yieldChart.destroy();
    state.yieldChart = new window.Chart(ctxYield, {
      type: 'bar',
      data: {
        labels: revCats.map(c => c.name),
        datasets: [
          { label: 'Tấn tươi', data: revCats.map(c => hbc[c.code]?.fresh_tons || 0), backgroundColor: 'rgba(52,211,153,0.45)', borderColor: '#10b981', borderWidth: 1, borderRadius: 6 },
          { label: 'Tấn nhân / khô / bán', data: revCats.map(c => hbc[c.code]?.dry_tons || 0), backgroundColor: 'rgba(139,92,246,0.85)', borderRadius: 6 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: legendColor } } }, scales: { x: { ticks: { color: tickColor }, grid: { color: gridColor } }, y: { ticks: { color: tickColor }, grid: { color: gridColor } } } },
    });
  }
}

// ==================== TAB DANH MỤC (CHI PHÍ, DOANH THU, ĐƠN VỊ TÍNH + ĐỔI ICON ĐẸP) ====================

function renderCategoryTable(tbodyId, items, btnWidth = 96) {
  const body = document.getElementById(tbodyId);
  if (!body) return;
  body.innerHTML = (items || []).map(c => `
    <tr>
      <td style="text-align:center;width:60px;">
        <button type="button" class="icon-cell-btn" data-change-icon-code="${c.code}" data-change-icon-name="${(c.name || '').replace(/"/g, '&quot;')}" title="Bấm để đổi icon">${c.icon || '📌'}</button>
      </td>
      <td><strong>${c.name}</strong></td>
      <td style="width:${btnWidth}px;white-space:nowrap;"><button class="btn btn-danger btn-sm" style="white-space:nowrap;" data-del-cat="${c.code}">✕ Xóa</button></td>
    </tr>
  `).join('');

  body.querySelectorAll('[data-change-icon-code]').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.changeIconCode;
      const name = btn.dataset.changeIconName;
      openIconPicker(async (newIcon) => {
        const res = await apiCall(`/api/categories/${encodeURIComponent(code)}`, 'PUT', { name, icon: newIcon });
        showToast(res.message);
        await loadBootstrapData();
      });
    });
  });

  body.querySelectorAll('[data-del-cat]').forEach(btn => btn.addEventListener('click', async () => {
    const res = await apiCall(`/api/categories/${encodeURIComponent(btn.dataset.delCat)}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function renderCategoriesTab() {
  renderCategoryTable('cat-expense-tbody', state.data.expense_categories, 96);
  renderCategoryTable('cat-revenue-tbody', state.data.revenue_categories, 96);
  renderCategoryTable('cat-unit-tbody', state.data.unit_categories, 88);
}

function renderPestsTab() {
  const tbody = document.getElementById('pests-tbody');
  if (!tbody) return;
  tbody.innerHTML = (state.data.pest_reports || []).map(pr => `
    <tr>
      <td>${escapeHtml(pr.report_date)}</td><td><strong>${escapeHtml(pr.plot_code)}</strong></td><td><strong>${escapeHtml(pr.pest_name)}</strong></td>
      <td><span class="badge ${pr.severity === 'HIGH' ? 'PEST_ALERT' : 'NEEDS_CARE'}">${escapeHtml(pr.severity)}</span></td>
      <td>${pr.affected_trees} cây</td><td>${escapeHtml(pr.treatment_plan)}</td>
      <td>${pr.status === 'OPEN' ? '<span class="badge PEST_ALERT">Đang mở</span>' : '<span class="badge HEALTHY">Đã xử lý</span>'}</td>
      <td>${pr.status === 'OPEN' ? `<button class="btn btn-primary btn-sm" data-resolve-pest="${pr.id}">✔ Xử lý</button>` : '—'}</td>
    </tr>
  `).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:22px;">Không có cảnh báo sâu bệnh nào.</td></tr>`;
  tbody.querySelectorAll('[data-resolve-pest]').forEach(btn => btn.addEventListener('click', async () => {
    const res = await apiCall(`/api/pest-reports/${btn.dataset.resolvePest}/resolve`, 'PUT');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function renderSnapshotsTab() {
  const tbody = document.getElementById('snapshots-tbody');
  if (tbody) {
    tbody.innerHTML = (state.data.snapshots || []).map(sn => {
      const s = sn.summary || {};
      return `<tr>
        <td><strong style="color:var(--emerald-400);">${escapeHtml(sn.version_tag)}</strong></td>
        <td><code>${escapeHtml(sn.period_code)}</code></td><td>${escapeHtml(sn.created_at)}</td><td>${escapeHtml(sn.note)}</td>
        <td style="font-size:12px;color:var(--text-dim);">${s.plots_count || 3} khu • ${s.rows_count || 0} hàng${s.custom_trees_count !== undefined ? ` • ${s.custom_trees_count} cây ghim` : ''} • DT ${fmtVnd(s.total_revenue_vnd)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-amber btn-sm" data-restore-snap="${sn.id}">↺ Khôi phục</button>
          <a class="btn btn-secondary btn-sm" href="/api/snapshots/${sn.id}/download" style="text-decoration:none;">⬇ JSON</a>
        </td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('[data-restore-snap]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/snapshots/${btn.dataset.restoreSnap}/restore`, 'POST');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }
  const cl = document.getElementById('changelog-viewer');
  if (cl) cl.textContent = state.data.changelog_md || '';
  const ag = document.getElementById('agents-viewer');
  if (ag) ag.textContent = state.data.agents_md || '';
}

function syncEstNormInputs() {
  document.querySelectorAll('[data-est-norm]').forEach(inp => {
    const key = inp.dataset.estNorm;
    if (key in state.estNorms) {
      if (inp.dataset.moneyInput) setMoneyValue(inp, state.estNorms[key]);
      else inp.value = String(state.estNorms[key]);
    }
  });
}

function fmtTonsFixed(kg) {
  return (Number(kg || 0) / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tấn';
}

function openPrefilledExpense(item) {
  openExpenseModal();
  const nameEl = document.querySelector('#form-expense input[name="item_name"]');
  const qtyEl = document.getElementById('exp-qty');
  const unitEl = document.getElementById('exp-unit-select');
  const priceEl = document.getElementById('exp-unit-price');
  const totalEl = document.getElementById('exp-total');
  const scopeEl = document.getElementById('expense-scope-select');
  const catEl = document.getElementById('expense-category-select');
  const noteEl = document.querySelector('#form-expense input[name="note"]');

  if (nameEl) nameEl.value = item.name;
  if (qtyEl) qtyEl.value = String(item.qty);
  if (unitEl) {
    if (![...unitEl.options].some(o => o.value === item.unit)) {
      const opt = document.createElement('option');
      opt.value = item.unit;
      opt.textContent = item.unit;
      unitEl.appendChild(opt);
    }
    unitEl.value = item.unit;
  }
  if (priceEl) setMoneyValue(priceEl, item.price);
  syncExpensePriceUnitOptions(item.unit);
  if (totalEl) setMoneyValue(totalEl, item.total);
  updateExpenseTotalPreview();
  if (scopeEl && [...scopeEl.options].some(o => o.value === item.scope)) scopeEl.value = item.scope;
  if (catEl && item.cat) {
    const expCats = state.data?.expense_categories || [];
    let matchedCode = [...catEl.options].some(o => o.value === item.cat) ? item.cat : null;
    if (!matchedCode) {
      const kwMap = {
        IRRIGATION: ['ống', 'tưới', 'nước', 'béc', 'irrigation', 'water'],
        PESTICIDE: ['thuốc', 'bvtv', 'trừ sâu', 'sinh học', 'pesticide'],
        FERTILIZER: ['phân', 'npk', 'fertilizer'],
        LABOR: ['nhân công', 'thuê', 'công', 'labor'],
      };
      const kws = kwMap[item.cat] || [];
      const found = expCats.find(c => {
        const nm = String(c.name || '').toLowerCase();
        return kws.some(kw => nm.includes(kw));
      });
      if (found) matchedCode = found.code;
    }
    if (matchedCode) catEl.value = matchedCode;
  }
  if (noteEl) noteEl.value = `Lập từ bảng Dự trù vật tư (${item.basis})`;

  const fixedChk = document.getElementById('exp-is-fixed-asset');
  const lifeEl = document.getElementById('exp-useful-life');
  if (fixedChk) {
    fixedChk.checked = Boolean(item.depYears && item.depYears >= 2);
    if (lifeEl && item.depYears >= 2) lifeEl.value = String(item.depYears);
    updateDepreciationPreview();
  }
}

function renderMaterialEstimateTab() {
  if (!state.data) return;
  const n = state.estNorms;
  const allPlots = state.data.plots || [];
  const plots = state.estPlotFilter === 'ALL'
    ? allPlots
    : allPlots.filter(p => p.id === state.estPlotFilter);

  const slackFactor = 1 + Math.max(0, Number(n.pipe_slack_pct || 0)) / 100;
  const coilLen = Math.max(10, Number(n.coil_length_m || 200));

  const rowsCalc = plots.map(p => {
    const rt = p.row_totals || {};
    const rowCnt = Number(rt.rows || p.row_count || 0);
    const coffee = Number(rt.coffee ?? p.tree_count ?? 0);
    const intercrop = Number(rt.pepper || 0) + Number(rt.durian || 0) + Number(rt.areca || 0) + Number(rt.other_fruit || 0);
    const totalTrees = coffee + intercrop;
    const areaHa = Number(p.area_m2 || 0) / 10000;
    const rs = Number(p.row_spacing_m || 3.0);
    const ts = Number(p.tree_spacing_m || 3.0);

    // Dây ống nhánh dọc theo từng hàng: khoảng giữa các cây trong hàng + 2m dư đầu/cuối mỗi hàng + dự phòng %
    const lateralRaw = Math.max(0, coffee - rowCnt) * ts + rowCnt * 2.0;
    const lateralM = Math.ceil(lateralRaw * slackFactor);
    // Ống chính: gom qua các đầu hàng + đường ống dẫn từ ao tới khu
    const headerRaw = Math.max(0, rowCnt - 1) * rs + Number(n.main_feed_per_plot_m || 0);
    const mainM = Math.ceil(headerRaw * (1 + (Math.max(0, Number(n.pipe_slack_pct || 0)) * 0.5) / 100));
    const emitters = Math.ceil(totalTrees * Number(n.emitters_per_tree || 1));

    const npkKg = coffee * Number(n.npk_kg_per_coffee || 0);
    const orgKg = coffee * Number(n.organic_kg_per_coffee || 0);
    const kaliKg = coffee * Number(n.kali_kg_per_coffee || 0);
    const limeKg = coffee * Number(n.lime_kg_per_coffee || 0);
    const interKg = intercrop * Number(n.intercrop_fert_kg_per_tree || 0);
    const pestL = areaHa * Number(n.pesticide_liter_per_ha_round || 0) * Number(n.pesticide_rounds_per_year || 0);
    const laborDays = areaHa * Number(n.labor_days_per_ha || 0);

    const cost =
      lateralM * Number(n.lateral_pipe_price_vnd || 0) +
      mainM * Number(n.main_pipe_price_vnd || 0) +
      emitters * Number(n.emitter_price_vnd || 0) +
      npkKg * Number(n.npk_price_vnd || 0) +
      orgKg * Number(n.organic_price_vnd || 0) +
      kaliKg * Number(n.kali_price_vnd || 0) +
      limeKg * Number(n.lime_price_vnd || 0) +
      interKg * Number(n.intercrop_fert_price_vnd || 0) +
      pestL * Number(n.pesticide_price_vnd || 0) +
      laborDays * Number(n.labor_price_vnd || 0);

    return { p, rowCnt, coffee, intercrop, totalTrees, areaHa, rs, ts, lateralM, mainM, emitters, npkKg, orgKg, kaliKg, limeKg, interKg, pestL, laborDays, cost };
  });

  const sum = (f) => rowsCalc.reduce((acc, r) => acc + r[f], 0);
  const totCoffee = sum('coffee');
  const totInter = sum('intercrop');
  const totRows = sum('rowCnt');
  const totLateral = sum('lateralM');
  const totMain = sum('mainM');
  const totPipe = totLateral + totMain;
  const totEmitters = sum('emitters');
  const totNpk = sum('npkKg');
  const totOrg = sum('orgKg');
  const totKali = sum('kaliKg');
  const totLime = sum('limeKg');
  const totInterFert = sum('interKg');
  const totFertKg = totNpk + totOrg + totKali + totLime + totInterFert;
  const totPestL = Math.round(sum('pestL') * 10) / 10;
  const totLabor = Math.ceil(sum('laborDays'));
  const totCost = Math.round(sum('cost'));
  const extraPinned = (state.data.custom_trees || []).filter(t => String(t.id || '').startsWith('CT-')).length;

  const kpiBox = document.getElementById('est-kpi-cards');
  if (kpiBox) {
    kpiBox.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-header"><span>Tổng dây ống tưới</span><span>💧</span></div>
        <div class="kpi-value" style="color:#38bdf8;">${fmtNum(totPipe)} m</div>
        <div class="kpi-sub">Nhánh PE: ${fmtNum(totLateral)} m (${Math.ceil(totLateral / coilLen)} cuộn) • Chính: ${fmtNum(totMain)} m</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-header"><span>Tổng phân bón / năm</span><span>🌱</span></div>
        <div class="kpi-value emerald">${fmtTonsFixed(totFertKg)}</div>
        <div class="kpi-sub">~${fmtNum(Math.ceil(totFertKg / 50))} bao 50kg (NPK + Hữu cơ + Kali + Vôi + Xen)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-header"><span>Béc phun &amp; Phụ kiện</span><span>🔌</span></div>
        <div class="kpi-value">${fmtNum(totEmitters)} bộ</div>
        <div class="kpi-sub">${totRows} khởi thủy đầu hàng • ${totRows} bịt cuối hàng</div>
      </div>
      <div class="kpi-card" style="border-color:var(--amber-500);">
        <div class="kpi-header"><span>Kinh phí dự trù</span><span>💰</span></div>
        <div class="kpi-value amber">${fmtVnd(totCost)}</div>
        <div class="kpi-sub">Vật tư + BVTV (${totPestL} lít) + Công (${totLabor} công)</div>
      </div>
    `;
  }

  const noteBox = document.getElementById('est-formula-note');
  if (noteBox) {
    noteBox.innerHTML = `📐 <strong>Cơ sở tính live:</strong> <strong>${plots.length}</strong> khu (${totRows} hàng • <strong>${fmtNum(totCoffee)}</strong> cà phê • ${fmtNum(totInter)} cây xen). ` +
      `Ống nhánh = <code>[(cây − hàng) × KC cây + hàng × 2m] × (1 + ${n.pipe_slack_pct}%)</code>; ` +
      `Ống chính = <code>[(hàng − 1) × KC hàng + ${n.main_feed_per_plot_m}m dẫn từ ao] × (1 + ${Math.round(n.pipe_slack_pct * 0.5)}%)</code>.` +
      (extraPinned > 0 ? ` <em>(Chưa cộng ${extraPinned} cây ghim lẻ ngoài hàng.)</em>` : '');
  }

  const items = [
    { name: 'Dây ống nhánh PE tưới theo hàng', basis: `${fmtNum(totCoffee)} cây, ${totRows} hàng (+${n.pipe_slack_pct}% dư)`, qty: totLateral, unit: 'mét', conv: `${Math.ceil(totLateral / coilLen)} cuộn (${coilLen}m/cuộn)`, price: n.lateral_pipe_price_vnd, total: totLateral * n.lateral_pipe_price_vnd, scope: 'WHOLE_FARM', cat: 'IRRIGATION', depYears: 5 },
    { name: 'Ống chính PVC / HDPE cấp nước', basis: `Gom ${totRows} đầu hàng + ${n.main_feed_per_plot_m}m/khu từ ao`, qty: totMain, unit: 'mét', conv: `${Math.ceil(totMain / 4)} ống 4m`, price: n.main_pipe_price_vnd, total: totMain * n.main_pipe_price_vnd, scope: 'WHOLE_FARM', cat: 'IRRIGATION', depYears: 10 },
    { name: 'Béc phun mưa / nhỏ giọt + khởi thủy', basis: `${fmtNum(totCoffee + totInter)} cây × ${n.emitters_per_tree} béc/cây`, qty: totEmitters, unit: 'cái', conv: `+ ${totRows} van/khởi thủy + ${totRows} bịt cuối`, price: n.emitter_price_vnd, total: totEmitters * n.emitter_price_vnd, scope: 'WHOLE_FARM', cat: 'IRRIGATION', depYears: 5 },
    { name: 'Phân bón NPK (cà phê)', basis: `${fmtNum(totCoffee)} cây × ${n.npk_kg_per_coffee} kg/năm`, qty: Math.round(totNpk), unit: 'kg', conv: `${fmtTonsFixed(totNpk)} (${Math.ceil(totNpk / 50)} bao 50kg)`, price: n.npk_price_vnd, total: totNpk * n.npk_price_vnd, scope: 'COFFEE', cat: 'FERTILIZER' },
    { name: 'Phân hữu cơ vi sinh', basis: `${fmtNum(totCoffee)} cây × ${n.organic_kg_per_coffee} kg/năm`, qty: Math.round(totOrg), unit: 'kg', conv: `${fmtTonsFixed(totOrg)} (${Math.ceil(totOrg / 50)} bao 50kg)`, price: n.organic_price_vnd, total: totOrg * n.organic_price_vnd, scope: 'COFFEE', cat: 'FERTILIZER' },
    { name: 'Phân Kali nuôi hạt', basis: `${fmtNum(totCoffee)} cây × ${n.kali_kg_per_coffee} kg/năm`, qty: Math.round(totKali), unit: 'kg', conv: `${fmtTonsFixed(totKali)} (${Math.ceil(totKali / 50)} bao 50kg)`, price: n.kali_price_vnd, total: totKali * n.kali_price_vnd, scope: 'COFFEE', cat: 'FERTILIZER' },
    { name: 'Vôi bột cải tạo đất (nâng pH)', basis: `${fmtNum(totCoffee)} cây × ${n.lime_kg_per_coffee} kg/năm`, qty: Math.round(totLime), unit: 'kg', conv: `${fmtTonsFixed(totLime)} (${Math.ceil(totLime / 50)} bao 50kg)`, price: n.lime_price_vnd, total: totLime * n.lime_price_vnd, scope: 'COFFEE', cat: 'FERTILIZER' },
    { name: 'Phân bón cây xen (Tiêu/SR/Cau)', basis: `${fmtNum(totInter)} cây xen × ${n.intercrop_fert_kg_per_tree} kg/năm`, qty: Math.round(totInterFert), unit: 'kg', conv: `${fmtTonsFixed(totInterFert)} (${Math.ceil(totInterFert / 50)} bao 50kg)`, price: n.intercrop_fert_price_vnd, total: totInterFert * n.intercrop_fert_price_vnd, scope: 'WHOLE_FARM', cat: 'FERTILIZER' },
    { name: 'Thuốc BVTV / Chế phẩm sinh học', basis: `${sum('areaHa').toFixed(2)} ha × ${n.pesticide_liter_per_ha_round} lít × ${n.pesticide_rounds_per_year} đợt`, qty: totPestL, unit: 'lít', conv: `${Math.ceil(totPestL)} chai/lít`, price: n.pesticide_price_vnd, total: totPestL * n.pesticide_price_vnd, scope: 'WHOLE_FARM', cat: 'PESTICIDE' },
    { name: 'Nhân công dự trù cả năm', basis: `${sum('areaHa').toFixed(2)} ha × ${n.labor_days_per_ha} công/ha`, qty: totLabor, unit: 'công', conv: `~${Math.ceil(totLabor / 12)} công/tháng`, price: n.labor_price_vnd, total: totLabor * n.labor_price_vnd, scope: 'WHOLE_FARM', cat: 'LABOR' },
  ];

  const sumTbody = document.getElementById('est-summary-tbody');
  if (sumTbody) {
    sumTbody.innerHTML = items.map((it, idx) => `
      <tr>
        <td><strong>${escapeHtml(it.name)}</strong></td>
        <td style="font-size:12px;color:var(--text-dim);">${escapeHtml(it.basis)}</td>
        <td style="white-space:nowrap;"><strong>${fmtNum(it.qty)}</strong> ${escapeHtml(it.unit)}</td>
        <td style="white-space:nowrap;color:#a7f3d0;">${escapeHtml(it.conv)}</td>
        <td style="white-space:nowrap;">${fmtVnd(it.price)}/${escapeHtml(it.unit)}</td>
        <td style="white-space:nowrap;color:#fbbf24;font-weight:700;">${fmtVnd(it.total)}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" data-est-to-exp="${idx}" title="Chuyển thành khoản chi phí mua vào">+ Ghi chi</button></td>
      </tr>
    `).join('') + `
      <tr class="est-total-row">
        <td colspan="5">💰 TỔNG KINH PHÍ DỰ TRÙ CẢ NĂM (Vụ ${escapeHtml(state.season === 'ALL' ? '2027' : state.season)})</td>
        <td colspan="2" style="color:var(--emerald-400);">${fmtVnd(totCost)}</td>
      </tr>
    `;
    sumTbody.querySelectorAll('[data-est-to-exp]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = items[Number(btn.dataset.estToExp)];
        if (it) openPrefilledExpense(it);
      });
    });
  }

  const plotTbody = document.getElementById('est-plots-tbody');
  if (plotTbody) {
    plotTbody.innerHTML = rowsCalc.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.p.code)}</strong><div style="font-size:11px;color:var(--text-dim);">${escapeHtml(r.p.name)}</div></td>
        <td style="white-space:nowrap;">${r.rowCnt} hàng • ${fmtNum(r.coffee)} CF</td>
        <td style="white-space:nowrap;"><strong>${r.rs.toFixed(1)}m × ${r.ts.toFixed(1)}m</strong></td>
        <td style="white-space:nowrap;color:#38bdf8;font-weight:600;">${fmtNum(r.lateralM)} m</td>
        <td style="white-space:nowrap;color:#38bdf8;">${fmtNum(r.mainM)} m</td>
        <td>${fmtNum(r.emitters)}</td>
        <td>${(r.npkKg / 1000).toFixed(2)}</td>
        <td>${(r.orgKg / 1000).toFixed(2)}</td>
        <td>${(r.kaliKg / 1000).toFixed(2)}</td>
        <td>${(r.limeKg / 1000).toFixed(2)}</td>
        <td style="white-space:nowrap;color:#fbbf24;font-weight:700;">${fmtVnd(r.cost)}</td>
      </tr>
    `).join('');
  }
}

function updateEditPlotDensityPreview() {
  const rs = Number(document.getElementById('edit-plot-row-spacing')?.value || 0);
  const ts = Number(document.getElementById('edit-plot-tree-spacing')?.value || 0);
  const area = Number(document.getElementById('edit-plot-area')?.value || 0);
  const el = document.getElementById('edit-plot-density-preview');
  if (!el) return;
  if (rs > 0 && ts > 0) {
    const perHa = Math.round(10000 / (rs * ts));
    const estForArea = area > 0 ? Math.round(area / (rs * ts)) : 0;
    el.textContent = `📏 Mật độ lý thuyết: ~${fmtNum(perHa)} cây/ha • Với ${fmtNum(area)} m² ≈ ${fmtNum(estForArea)} cây (tự động đồng bộ sang tab Dự trù vật tư).`;
  } else {
    el.textContent = 'Nhập khoảng cách hàng & cây lớn hơn 0m để tính mật độ.';
  }
}

function openEditPlotModal(plotId) {
  const p = (state.data?.plots || []).find(x => x.id === plotId);
  if (!p) return;
  document.getElementById('edit-plot-id').value = p.id;
  document.getElementById('edit-plot-name').value = p.name;
  document.getElementById('edit-plot-status').value = p.status;
  document.getElementById('edit-plot-variety').value = p.variety;
  document.getElementById('edit-plot-intercrop').value = p.intercrop_variety || '';
  document.getElementById('edit-plot-area').value = p.area_m2;
  document.getElementById('edit-plot-year').value = p.planted_year;
  document.getElementById('edit-plot-trees').value = p.tree_count;
  document.getElementById('edit-plot-intercrop-count').value = p.intercrop_count || 0;
  document.getElementById('edit-plot-orientation').value = p.row_orientation || 'HORIZONTAL';
  document.getElementById('edit-plot-row-spacing').value = p.row_spacing_m ?? 3.0;
  document.getElementById('edit-plot-tree-spacing').value = p.tree_spacing_m ?? 3.0;
  document.getElementById('edit-plot-moisture').value = p.moisture_percent;
  document.getElementById('edit-plot-ph').value = p.soil_ph;
  document.getElementById('edit-plot-notes').value = p.notes || '';
  updateEditPlotDensityPreview();
  openModal('modal-edit-plot');
}

function todayIn2027() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `2027-${mm}-${dd}`;
}

function updateDepreciationPreview() {
  const chk = document.getElementById('exp-is-fixed-asset');
  const box = document.getElementById('exp-depreciation-fields');
  if (!chk || !box) return;
  box.style.display = chk.checked ? '' : 'none';
  if (!chk.checked) return;
  const total = parseMoney(document.getElementById('exp-total')?.value);
  const life = Math.max(2, Number(document.getElementById('exp-useful-life')?.value || 5));
  const salvage = Math.max(0, Math.min(total, parseMoney(document.getElementById('exp-salvage-val')?.value)));
  const startYr = Number(document.getElementById('exp-dep-start-year')?.value || 2027);
  const annual = Math.round(Math.max(0, total - salvage) / life);
  const endYr = startYr + life - 1;
  const prev = document.getElementById('exp-dep-preview');
  if (prev) {
    prev.innerHTML = `🔄 <strong>Phân bổ khấu hao đường thẳng:</strong> Mỗi năm tính vào chi phí Lãi/Lỗ <strong>${fmtVnd(annual)}/năm</strong> (từ vụ <strong>${startYr}</strong> đến hết vụ <strong>${endYr}</strong>).`;
  }
}

function syncExpensePriceUnitOptions(keepUnit = null) {
  const uEl = document.getElementById('exp-unit-select');
  const puEl = document.getElementById('exp-price-unit');
  if (!uEl || !puEl) return;
  const u = (uEl.value || 'kg').trim();
  const uLow = u.toLowerCase();
  const prev = keepUnit || puEl.value;
  if (uLow in UNIT_TO_KG) {
    puEl.innerHTML = `<option value="kg">₫/kg</option><option value="yến">₫/yến</option><option value="tạ">₫/tạ</option><option value="tấn">₫/tấn</option>`;
    puEl.value = (prev && prev.toLowerCase() in UNIT_TO_KG) ? prev : u;
  } else {
    puEl.innerHTML = `<option value="${escapeHtml(u)}">₫/${escapeHtml(u)}</option>`;
    puEl.value = u;
  }
}

function openExpenseModal() {
  populateFormSelects();
  document.getElementById('edit-expense-id').value = '';
  const titleEl = document.getElementById('modal-expense-title');
  if (titleEl) titleEl.textContent = '💸 Nhập Chi Phí Mua Vào — Trang trại T&P';
  const btnEl = document.getElementById('btn-submit-expense');
  if (btnEl) btnEl.textContent = 'Lưu Chi Phí';

  const d = todayIn2027();
  document.getElementById('expense-date-input').value = d;
  document.querySelector('#form-expense input[name="item_name"]').value = '';
  document.getElementById('exp-qty').value = '1';
  setMoneyValue(document.getElementById('exp-unit-price'), 0);
  setMoneyValue(document.getElementById('exp-total'), 0);
  document.querySelector('#form-expense input[name="note"]').value = '';
  const chk = document.getElementById('exp-is-fixed-asset');
  if (chk) chk.checked = false;
  const lifeEl = document.getElementById('exp-useful-life');
  if (lifeEl) lifeEl.value = '5';
  setMoneyValue(document.getElementById('exp-salvage-val'), 0);
  const startEl = document.getElementById('exp-dep-start-year');
  if (startEl) startEl.value = d.slice(0, 4);
  syncExpensePriceUnitOptions();
  updateExpenseTotalPreview();
  updateDepreciationPreview();
  openModal('modal-expense');
}

function openEditExpenseModal(expenseId) {
  const e = (state.data?.expenses || []).find(x => x.id === expenseId) ||
    (state.data?.depreciation_summary?.items || []).find(x => x.id === expenseId);
  if (!e) return;
  populateFormSelects();
  document.getElementById('edit-expense-id').value = e.id;
  const titleEl = document.getElementById('modal-expense-title');
  if (titleEl) titleEl.textContent = '✏️ Sửa Chi Phí Mua Vào';
  const btnEl = document.getElementById('btn-submit-expense');
  if (btnEl) btnEl.textContent = 'Lưu Thay Đổi';

  document.getElementById('expense-scope-select').value = e.target_scope || 'WHOLE_FARM';
  const catSel = document.getElementById('expense-category-select');
  if (catSel && [...catSel.options].some(o => o.value === e.category)) catSel.value = e.category;
  document.getElementById('expense-date-input').value = e.expense_date || todayIn2027();
  document.querySelector('#form-expense select[name="season"]').value = e.season || '2027';
  document.querySelector('#form-expense input[name="item_name"]').value = e.item_name || '';
  document.getElementById('exp-qty').value = String(e.quantity ?? 1);

  const unitSel = document.getElementById('exp-unit-select');
  if (unitSel && e.unit) {
    if (![...unitSel.options].some(o => o.value === e.unit)) {
      const opt = document.createElement('option');
      opt.value = e.unit;
      opt.textContent = e.unit;
      unitSel.appendChild(opt);
    }
    unitSel.value = e.unit;
  }
  syncExpensePriceUnitOptions(e.price_unit || e.unit);
  setMoneyValue(document.getElementById('exp-unit-price'), e.unit_price_vnd || 0);
  setMoneyValue(document.getElementById('exp-total'), e.total_amount_vnd || 0);
  document.getElementById('expense-plot-select').value = e.plot_id || '';
  document.querySelector('#form-expense input[name="note"]').value = e.note || '';

  const isFixed = Number(e.is_fixed_asset || 0) === 1 && Number(e.useful_life_years || 1) >= 2;
  document.getElementById('exp-is-fixed-asset').checked = isFixed;
  document.getElementById('exp-useful-life').value = String(Math.max(2, Number(e.useful_life_years || 5)));
  setMoneyValue(document.getElementById('exp-salvage-val'), e.salvage_value_vnd || 0);
  document.getElementById('exp-dep-start-year').value = String(e.depreciation_start_year || String(e.expense_date || '2027').slice(0, 4));

  updateExpenseTotalPreview();
  // Bảo toàn đúng tổng thành tiền đã lưu nếu người dùng từng nhập tay
  if (Number(e.total_amount_vnd || 0) > 0) setMoneyValue(document.getElementById('exp-total'), e.total_amount_vnd);
  updateDepreciationPreview();
  openModal('modal-expense');
}

function openHarvestModal() {
  populateFormSelects();
  document.getElementById('edit-harvest-id').value = '';
  const titleEl = document.getElementById('modal-harvest-title');
  if (titleEl) titleEl.textContent = '⚖️ Ghi Nhận Thu Hoạch — Trang trại T&P';
  const btnEl = document.getElementById('btn-submit-harvest');
  if (btnEl) btnEl.textContent = 'Lưu Sản Lượng & Doanh Thu';
  document.getElementById('harvest-date-input').value = todayIn2027();
  document.getElementById('harv-qty').value = '1';
  setMoneyValue(document.getElementById('harv-unit-price'), 0);
  document.querySelector('#form-harvest input[name="product_form"]').value = '';
  updateHarvestRevenuePreview();
  openModal('modal-harvest');
}

function openEditHarvestModal(harvestId) {
  const h = (state.data?.harvests || []).find(x => x.id === harvestId);
  if (!h) return;
  populateFormSelects();
  document.getElementById('edit-harvest-id').value = h.id;
  const titleEl = document.getElementById('modal-harvest-title');
  if (titleEl) titleEl.textContent = '✏️ Sửa Bản Ghi Thu Hoạch / Doanh Thu';
  const btnEl = document.getElementById('btn-submit-harvest');
  if (btnEl) btnEl.textContent = 'Lưu Thay Đổi';

  document.getElementById('harv-crop-category').value = h.crop_category || 'COFFEE';
  document.getElementById('harv-product-state').value = h.product_state || 'Nhân';
  document.getElementById('harvest-plot-select').value = h.plot_id;
  document.getElementById('harvest-date-input').value = h.harvest_date || todayIn2027();
  document.querySelector('#form-harvest select[name="season"]').value = h.season || '2027';

  const unit = h.unit || 'kg';
  const qty = Number(h.quantity || 0) > 0 ? Number(h.quantity) : ((Number(h.dry_weight_kg || h.fresh_weight_kg || 0)) / (UNIT_TO_KG[unit] || 1));
  document.getElementById('harv-qty').value = String(qty);
  document.getElementById('harv-unit').value = unit;
  const pUnit = h.price_unit || 'kg';
  document.getElementById('harv-price-unit').value = pUnit;
  const displayPrice = Number(h.unit_price_vnd || 0) * (UNIT_TO_KG[pUnit] || 1);
  setMoneyValue(document.getElementById('harv-unit-price'), displayPrice);
  document.querySelector('#form-harvest input[name="product_form"]').value = h.product_form || '';
  updateHarvestRevenuePreview();
  openModal('modal-harvest');
}

function updateExpenseTotalPreview() {
  const q = Number(document.getElementById('exp-qty')?.value || 0);
  const p = parseMoney(document.getElementById('exp-unit-price')?.value);
  const u = (document.getElementById('exp-unit-select')?.value || 'lần').trim();
  const puEl = document.getElementById('exp-price-unit');
  const pu = (puEl?.value || u).trim();
  const t = document.getElementById('exp-total');
  const prev = document.getElementById('exp-calc-preview');

  const uLow = u.toLowerCase();
  const puLow = pu.toLowerCase();
  let computed = 0;
  let formulaHtml = '';

  if (uLow in UNIT_TO_KG && puLow in UNIT_TO_KG) {
    const totalKg = q * UNIT_TO_KG[uLow];
    const pricePerKg = p / UNIT_TO_KG[puLow];
    computed = Math.round(totalKg * pricePerKg);
    const kgNote = uLow !== 'kg' ? ` (<strong>= ${fmtNum(totalKg)} kg</strong>)` : '';
    formulaHtml = `⚖️ <strong>${fmtNum(q)} ${escapeHtml(u)}</strong>${kgNote} × <strong>${fmtVnd(p)}/${escapeHtml(pu)}</strong> = <strong style="color:var(--emerald-400);">${fmtVnd(computed)}</strong>`;
    if (uLow !== 'kg' && puLow === uLow && p >= 1000 && pricePerKg < 1000) {
      const asPerKg = Math.round(totalKg * p);
      formulaHtml += `<div style="margin-top:4px;color:#fde68a;">💡 Đang tính theo <strong>₫/${escapeHtml(u)}</strong> (${fmtVnd(pricePerKg)}/kg). Nếu giá là <strong>${fmtVnd(p)}/kg</strong>: <button type="button" id="btn-switch-exp-per-kg" style="margin-left:4px;padding:2px 8px;border-radius:6px;border:1px solid #fbbf24;background:rgba(245,158,11,0.22);color:#fef3c7;font-size:11px;font-weight:700;cursor:pointer;">Đổi sang ₫/kg → ${fmtVnd(asPerKg)}</button></div>`;
    }
  } else {
    computed = Math.round(q * p);
    formulaHtml = `🧮 <strong>${fmtNum(q)} ${escapeHtml(u)}</strong> × <strong>${fmtVnd(p)}/${escapeHtml(u)}</strong> = <strong style="color:var(--emerald-400);">${fmtVnd(computed)}</strong>`;
  }

  if (t && q > 0 && p > 0) setMoneyValue(t, computed);
  if (prev) {
    prev.style.display = (q > 0 && p > 0) ? '' : 'none';
    prev.innerHTML = formulaHtml;
    const swBtn = document.getElementById('btn-switch-exp-per-kg');
    if (swBtn && puEl) {
      swBtn.addEventListener('click', () => {
        puEl.value = 'kg';
        updateExpenseTotalPreview();
      });
    }
  }
  updateDepreciationPreview();
}

function updateHarvestRevenuePreview() {
  const qty = Number(document.getElementById('harv-qty')?.value || 0);
  const unit = document.getElementById('harv-unit')?.value || 'kg';
  const price = parseMoney(document.getElementById('harv-unit-price')?.value);
  const priceUnit = document.getElementById('harv-price-unit')?.value || 'kg';
  const totalKg = qty * (UNIT_TO_KG[unit] || 1);
  const pricePerKg = price / (UNIT_TO_KG[priceUnit] || 1);
  const rev = Math.round(totalKg * pricePerKg);
  const el = document.getElementById('harv-preview-revenue');
  if (el) el.textContent = `${fmtNum(totalKg)} kg (${(totalKg / 1000).toFixed(3)} tấn) → ${fmtVnd(rev)}`;
}

function setPinModeUi(enabled) {
  const banner = document.getElementById('pin-mode-banner');
  const btn = document.getElementById('btn-pin-tree');
  if (banner) banner.style.display = enabled ? 'flex' : 'none';
  if (btn) btn.classList.toggle('active', enabled);
  state.farm3d?.setPinMode(enabled);
}

function renderPinnedTreesList() {
  const box = document.getElementById('pinned-trees-list');
  const countEl = document.getElementById('pinned-trees-count');
  const list = state.data?.custom_trees || state.data?.special_trees || [];
  if (countEl) countEl.textContent = String(list.length);
  if (!box) return;
  if (!list.length) {
    box.innerHTML = `<div style="font-size:12px;color:var(--text-dim);padding:6px 2px;">Chưa có cây nào được ghim. Bấm <strong>📍 Ghim cây</strong> rồi chọn vị trí trên bản đồ!</div>`;
    return;
  }
  box.innerHTML = list.map(t => {
    const ic = PIN_TREE_ICONS[(t.type || 'OTHER').toUpperCase()] || '🌱';
    const noteHtml = t.note ? `<div style="font-size:11px;color:var(--text-dim);">${escapeHtml(t.note)}</div>` : '';
    return `<div class="pinned-tree-item">
      <div style="min-width:0;flex:1 1 auto;">
        <strong>${ic} ${escapeHtml(t.name)}</strong>
        <span style="font-size:11px;color:var(--text-dim);margin-left:6px;">(${Number(t.x).toFixed(1)}, ${Number(t.z).toFixed(1)})</span>
        ${noteHtml}
      </div>
      <div style="display:flex;gap:5px;flex-shrink:0;">
        <button type="button" class="btn btn-secondary btn-sm" data-focus-pin-x="${t.x}" data-focus-pin-z="${t.z}" title="Bay tới xem cây này trên bản đồ 5D">🎯 Xem</button>
        <button type="button" class="btn btn-danger btn-sm" data-del-pin-id="${t.id}" data-del-pin-name="${(t.name || '').replace(/"/g, '&quot;')}" title="Gỡ cây khỏi bản đồ">✕</button>
      </div>
    </div>`;
  }).join('');

  box.querySelectorAll('[data-focus-pin-x]').forEach(btn => btn.addEventListener('click', () => {
    closeModal('modal-pin-tree');
    switchTab('tab-overview');
    state.farm3d?.focusPoint3D(Number(btn.dataset.focusPinX), Number(btn.dataset.focusPinZ));
  }));
  box.querySelectorAll('[data-del-pin-id]').forEach(btn => btn.addEventListener('click', async () => {
    if (!confirm(`Gỡ "${btn.dataset.delPinName}" khỏi bản đồ 5D?`)) return;
    const res = await apiCall(`/api/custom-trees/${encodeURIComponent(btn.dataset.delPinId)}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function openPinTreeModal(pt = null) {
  if (pt) {
    document.getElementById('pin-tree-x').value = String(pt.x);
    document.getElementById('pin-tree-z').value = String(pt.z);
    const preview = document.getElementById('pin-coord-preview');
    if (preview) preview.textContent = `X: ${Number(pt.x).toFixed(1)} • Z: ${Number(pt.z).toFixed(1)} • ${pt.elevation_m || 695}m`;
  }
  renderPinnedTreesList();
  openModal('modal-pin-tree');
}

function bindUiEvents() {
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  document.querySelectorAll('[data-cost-subtab]').forEach(b => b.addEventListener('click', () => switchCostSubTab(b.dataset.costSubtab)));
  document.querySelectorAll('[data-open-picker]').forEach(btn => btn.addEventListener('click', () => openDatePicker(btn.dataset.openPicker)));

  // Bấm thẻ KPI "Cảnh Báo Vận Hành" hoặc badge "1 sắp hết" -> mở thẳng danh sách vật tư sắp hết / sâu bệnh!
  const openAlertsTarget = (forceSupplies = false) => {
    const kpis = state.data?.kpis || {};
    if (forceSupplies || (kpis.low_stock_supplies > 0 && !(kpis.open_pest_alerts > 0))) {
      switchTab('tab-care');
      switchCostSubTab('sub-supplies');
      setTimeout(() => {
        const card = document.querySelector('.supply-card-item.low-stock');
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.remove('highlight-jump');
          void card.offsetWidth;
          card.classList.add('highlight-jump');
        }
      }, 60);
    } else if (kpis.open_pest_alerts > 0) {
      switchTab('tab-pests');
      if (kpis.low_stock_supplies > 0) {
        showToast(`Còn ${kpis.low_stock_supplies} vật tư sắp hết ở tab Chi phí → Kho vật tư nông nghiệp.`);
      }
    } else {
      switchTab('tab-care');
      switchCostSubTab('sub-supplies');
      showToast('Hiện không có cảnh báo sâu bệnh hay vật tư sắp hết!');
    }
  };
  const kpiAlertsCard = document.getElementById('kpi-card-alerts');
  kpiAlertsCard?.addEventListener('click', () => openAlertsTarget(false));
  kpiAlertsCard?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openAlertsTarget(false);
    }
  });
  document.getElementById('badge-low-stock')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openAlertsTarget(true);
  });

  document.getElementById('link-quick-add-exp-cat')?.addEventListener('click', (e) => { e.preventDefault(); closeModal('modal-expense'); switchTab('tab-categories'); });
  document.getElementById('link-quick-add-rev-cat')?.addEventListener('click', (e) => { e.preventDefault(); closeModal('modal-harvest'); switchTab('tab-categories'); });

  document.getElementById('filter-season').addEventListener('change', (e) => { state.season = e.target.value; loadBootstrapData(); });
  document.getElementById('filter-month').addEventListener('change', (e) => { state.month = e.target.value; loadBootstrapData(); });
  document.getElementById('expense-filter-scope').addEventListener('change', (e) => { state.expenseScopeFilter = e.target.value; renderCostTab(); });
  document.getElementById('care-filter-plot').addEventListener('change', (e) => { state.carePlotFilter = e.target.value; renderCostTab(); });
  document.getElementById('est-filter-plot')?.addEventListener('change', (e) => { state.estPlotFilter = e.target.value; renderMaterialEstimateTab(); });
  document.querySelectorAll('[data-est-norm]').forEach(inp => {
    inp.addEventListener('input', () => {
      const val = inp.dataset.moneyInput ? parseMoney(inp.value) : Math.max(0, Number(inp.value || 0));
      state.estNorms[inp.dataset.estNorm] = val;
      renderMaterialEstimateTab();
    });
  });
  document.getElementById('btn-est-reset')?.addEventListener('click', () => {
    state.estNorms = { ...DEFAULT_EST_NORMS };
    syncEstNormInputs();
    renderMaterialEstimateTab();
    showToast('Đã đặt lại định mức mặc định (bấm Lưu định mức để ghi vào CSDL).');
  });
  document.getElementById('btn-est-save')?.addEventListener('click', async () => {
    const res = await apiCall('/api/estimation-norms', 'PUT', state.estNorms);
    state.estNorms = { ...DEFAULT_EST_NORMS, ...res.norms };
    syncEstNormInputs();
    renderMaterialEstimateTab();
    showToast(res.message);
  });
  ['edit-plot-row-spacing', 'edit-plot-tree-spacing', 'edit-plot-area'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateEditPlotDensityPreview);
  });

  // 3D / 5D Toolbar
  const btnIso = document.getElementById('btn-view-iso');
  const btnWalk = document.getElementById('btn-view-walk');
  const btnRows = document.getElementById('btn-view-rows');
  const btnSlope = document.getElementById('btn-view-slope');
  const btnTop = document.getElementById('btn-view-top');
  const btnTerrain = document.getElementById('btn-toggle-terrain');
  const setV = (el) => [btnIso, btnWalk, btnRows, btnSlope, btnTop].forEach(b => b?.classList.toggle('active', b === el));
  btnIso.addEventListener('click', () => { setV(btnIso); state.farm3d?.setViewMode('DEFAULT'); });
  btnSlope?.addEventListener('click', () => { setV(btnSlope); state.farm3d?.setViewMode('SLOPE'); });
  btnTop.addEventListener('click', () => { setV(btnTop); state.farm3d?.setViewMode('TOP'); });
  btnWalk?.addEventListener('click', () => {
    setV(btnWalk);
    state.farm3d?.selectPlot(null);
    state.farm3d?.startWalkMode('GATE');
    showToast('Chế độ Street View 5D: kéo chuột nhìn 360°, bấm mũi tên xanh trên đường hoặc phím W/A/S/D!');
  });
  btnRows?.addEventListener('click', () => {
    setV(btnRows);
    state.farm3d?.selectPlot(null);
    const pId = document.getElementById('nav5d-plot')?.value || (state.data?.plots?.[0]?.id);
    const rNo = Number(document.getElementById('nav5d-row')?.value || 1);
    if (pId) state.farm3d?.goToTreeRow(pId, rNo);
  });
  btnTerrain?.addEventListener('click', (e) => {
    const n = !state.farm3d.useGoogleTerrain;
    state.farm3d.setGoogleTerrainMode(n);
    e.currentTarget.classList.toggle('active', n);
    showToast(n ? 'Đã bật lớp Địa hình Google Maps (đất đỏ Bazan).' : 'Đã chuyển về lớp màu trạng thái khu đất.');
  });
  document.getElementById('btn-exit-5d')?.addEventListener('click', () => {
    setV(btnIso);
    state.farm3d?.stopWalkMode(true);
  });
  document.querySelectorAll('[data-walk-spot]').forEach(btn => {
    btn.addEventListener('click', () => {
      setV(btnWalk);
      state.farm3d?.jumpToWalkSpot(btn.dataset.walkSpot);
    });
  });
  document.getElementById('btn-tour-prev')?.addEventListener('click', () => {
    setV(btnWalk);
    state.farm3d?.stepAlongTour(-1);
  });
  document.getElementById('btn-tour-next')?.addEventListener('click', () => {
    setV(btnWalk);
    state.farm3d?.stepAlongTour(1);
  });
  document.querySelectorAll('[data-walk-dir]').forEach(btn => {
    btn.addEventListener('click', () => {
      setV(btnWalk);
      state.farm3d?.stepWalk(btn.dataset.walkDir, 7.0);
    });
  });
  document.getElementById('nav5d-plot')?.addEventListener('change', (e) => {
    syncNav5dRowOptions(e.target.value, 1);
    setV(btnRows);
    state.farm3d?.goToTreeRow(e.target.value, 1);
  });
  document.getElementById('nav5d-row')?.addEventListener('change', (e) => {
    const pId = document.getElementById('nav5d-plot')?.value;
    if (pId) {
      setV(btnRows);
      state.farm3d?.goToTreeRow(pId, Number(e.target.value || 1));
    }
  });
  document.getElementById('nav5d-row-prev')?.addEventListener('click', () => {
    const rowEl = document.getElementById('nav5d-row');
    const pId = document.getElementById('nav5d-plot')?.value;
    if (rowEl && pId) {
      const next = Math.max(1, Number(rowEl.value || 1) - 1);
      rowEl.value = String(next);
      setV(btnRows);
      state.farm3d?.goToTreeRow(pId, next);
    }
  });
  document.getElementById('nav5d-row-next')?.addEventListener('click', () => {
    const rowEl = document.getElementById('nav5d-row');
    const pId = document.getElementById('nav5d-plot')?.value;
    if (rowEl && pId) {
      const next = Math.min(rowEl.options.length || 1, Number(rowEl.value || 1) + 1);
      rowEl.value = String(next);
      setV(btnRows);
      state.farm3d?.goToTreeRow(pId, next);
    }
  });
  document.getElementById('hud-compass')?.addEventListener('click', () => {
    setV(btnTop);
    state.farm3d?.setViewMode('TOP');
    showToast('Đã căn thẳng hướng Bắc lên trên (2D/GPS).');
  });
  document.getElementById('btn-toggle-contours')?.addEventListener('click', (e) => { const n = !state.farm3d.showContours; state.farm3d.setContoursVisible(n); e.currentTarget.classList.toggle('active', n); });
  document.getElementById('btn-toggle-gps')?.addEventListener('click', (e) => { const n = !state.farm3d.showGpsMarkers; state.farm3d.setGpsMarkersVisible(n); e.currentTarget.classList.toggle('active', n); });
  document.getElementById('btn-toggle-labels')?.addEventListener('click', (e) => { const n = !state.farm3d.showPlotLabels; state.farm3d.setPlotLabelsVisible(n); e.currentTarget.classList.toggle('active', n); });

  // Chế độ Ghim cây tự do lên bản đồ 5D
  document.getElementById('btn-pin-tree')?.addEventListener('click', () => {
    const next = !state.farm3d?.pinMode;
    setPinModeUi(next);
    if (next) {
      state.farm3d?.selectPlot(null);
      showToast('Chế độ Ghim cây: bấm vào vị trí bất kỳ trên bản đồ để ghim thêm cây (cam, xoài, bơ, mít...).');
    }
  });
  document.getElementById('btn-cancel-pin')?.addEventListener('click', () => setPinModeUi(false));
  document.getElementById('btn-open-pinned-list')?.addEventListener('click', () => {
    setPinModeUi(false);
    openPinTreeModal(null);
  });
  document.querySelectorAll('#pin-type-grid .pin-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#pin-type-grid .pin-type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('pin-tree-type').value = btn.dataset.pinType;
      const nameInput = document.getElementById('pin-tree-name');
      if (nameInput) nameInput.value = btn.dataset.pinName;
    });
  });
  document.getElementById('form-pin-tree')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const x = Number(document.getElementById('pin-tree-x')?.value || 0);
    const z = Number(document.getElementById('pin-tree-z')?.value || 0);
    const tree_type = document.getElementById('pin-tree-type')?.value || 'ORANGE';
    const name = (document.getElementById('pin-tree-name')?.value || '').trim();
    const note = (document.getElementById('pin-tree-note')?.value || '').trim();
    if (!name) {
      showToast('Vui lòng nhập tên cây!', true);
      return;
    }
    const res = await apiCall('/api/custom-trees', 'POST', { tree_type, name, x, z, note });
    showToast(res.message);
    document.getElementById('pin-tree-note').value = '';
    await loadBootstrapData();
    closeModal('modal-pin-tree');
    state.farm3d?.focusPoint3D(x, z);
  });

  // Drawer
  document.getElementById('btn-close-drawer').addEventListener('click', () => state.farm3d?.selectPlot(null));
  document.getElementById('btn-drawer-rows').addEventListener('click', () => { if (state.selectedPlotId) openRowsEditorModal(state.selectedPlotId); });
  document.getElementById('btn-drawer-expense').addEventListener('click', openExpenseModal);
  document.getElementById('btn-drawer-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('btn-drawer-edit').addEventListener('click', () => { if (state.selectedPlotId) openEditPlotModal(state.selectedPlotId); });

  // Quick bar
  document.getElementById('qa-btn-expense').addEventListener('click', openExpenseModal);
  document.getElementById('qa-btn-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('qa-btn-care').addEventListener('click', () => { document.getElementById('care-date-input').value = todayIn2027(); openModal('modal-care'); });
  document.getElementById('qa-btn-pest').addEventListener('click', () => { document.getElementById('pest-date-input').value = todayIn2027(); openModal('modal-pest'); });
  document.getElementById('qa-btn-backup').addEventListener('click', () => openModal('modal-backup'));
  document.getElementById('qa-btn-reset3d').addEventListener('click', () => {
    if (state.activeTab !== 'tab-overview') switchTab('tab-overview');
    setV(btnIso); state.farm3d?.selectPlot(null); state.farm3d?.resetDefaultView();
  });

  // Tab buttons
  document.getElementById('btn-open-expense-modal').addEventListener('click', openExpenseModal);
  document.getElementById('btn-tab-add-care').addEventListener('click', () => { document.getElementById('care-date-input').value = todayIn2027(); openModal('modal-care'); });
  document.getElementById('btn-add-supply').addEventListener('click', () => openModal('modal-supply'));
  document.getElementById('btn-tab-add-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('btn-tab-add-pest').addEventListener('click', () => { document.getElementById('pest-date-input').value = todayIn2027(); openModal('modal-pest'); });
  document.getElementById('btn-tab-create-snapshot').addEventListener('click', () => openModal('modal-backup'));
  document.getElementById('btn-open-gps-photo')?.addEventListener('click', () => openModal('modal-gps-photo'));
  document.getElementById('btn-sidebar-version')?.addEventListener('click', () => switchTab('tab-snapshots'));
  document.getElementById('btn-theme-toggle')?.addEventListener('click', cycleThemePreference);
  document.getElementById('btn-mobile-menu')?.addEventListener('click', openMobileSidebar);
  document.getElementById('btn-sidebar-close')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  document.getElementById('form-pin-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = document.getElementById('pin-input')?.value || '';
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        showPinOverlay(json.detail || 'Mã PIN không đúng!');
        return;
      }
      document.getElementById('pin-input').value = '';
      hidePinOverlay();
      await loadBootstrapData(false);
    } catch (err) {
      showPinOverlay('Lỗi kết nối máy chủ!');
    }
  });

  document.querySelectorAll('[data-pick-target]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.pickTarget;
      openIconPicker((chosenIcon) => {
        const hiddenInput = document.getElementById(targetId);
        if (hiddenInput) hiddenInput.value = chosenIcon;
        btn.textContent = chosenIcon;
      });
    });
  });

  document.getElementById('btn-add-new-row').addEventListener('click', async () => {
    if (!state.activeRowsPlotId) return;
    const res = await apiCall(`/api/plots/${state.activeRowsPlotId}/rows`, 'POST', { coffee_count: 35, note: 'Hàng mới' });
    showToast(res.message);
    await loadBootstrapData();
  });

  ['exp-qty', 'exp-unit-price'].forEach(id => document.getElementById(id)?.addEventListener('input', updateExpenseTotalPreview));
  document.getElementById('exp-unit-select')?.addEventListener('change', () => {
    syncExpensePriceUnitOptions();
    updateExpenseTotalPreview();
  });
  document.getElementById('exp-price-unit')?.addEventListener('change', updateExpenseTotalPreview);
  ['exp-total', 'exp-useful-life', 'exp-salvage-val', 'exp-dep-start-year'].forEach(id => document.getElementById(id)?.addEventListener('input', updateDepreciationPreview));
  document.getElementById('exp-is-fixed-asset')?.addEventListener('change', updateDepreciationPreview);
  document.getElementById('expense-date-input')?.addEventListener('change', (e) => {
    const startEl = document.getElementById('exp-dep-start-year');
    if (startEl && e.target.value && e.target.value.length >= 4) {
      startEl.value = e.target.value.slice(0, 4);
      updateDepreciationPreview();
    }
  });
  document.querySelectorAll('[data-dep-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lifeEl = document.getElementById('exp-useful-life');
      if (lifeEl) lifeEl.value = btn.dataset.depPreset;
      updateDepreciationPreview();
    });
  });
  ['harv-qty', 'harv-unit', 'harv-unit-price', 'harv-price-unit'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateHarvestRevenuePreview);
    document.getElementById(id)?.addEventListener('change', updateHarvestRevenuePreview);
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.closeModal === 'modal-rows') state.activeRowsPlotId = null;
    closeModal(btn.dataset.closeModal);
  }));
  document.querySelectorAll('.modal-backdrop').forEach(bd => bd.addEventListener('click', (e) => {
    if (e.target === bd) {
      if (bd.id === 'modal-rows') state.activeRowsPlotId = null;
      bd.classList.remove('open');
    }
  }));

  // Forms
  document.getElementById('form-add-exp-cat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/categories', 'POST', { type: 'EXPENSE', icon: fd.get('icon'), name: fd.get('name') });
    showToast(res.message); e.target.reset();
    document.getElementById('exp-cat-icon-val').value = '💧';
    document.querySelector('[data-pick-target="exp-cat-icon-val"]').textContent = '💧';
    await loadBootstrapData();
  });
  document.getElementById('form-add-rev-cat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/categories', 'POST', { type: 'REVENUE', icon: fd.get('icon'), name: fd.get('name') });
    showToast(res.message); e.target.reset();
    document.getElementById('rev-cat-icon-val').value = '🥑';
    document.querySelector('[data-pick-target="rev-cat-icon-val"]').textContent = '🥑';
    await loadBootstrapData();
  });
  document.getElementById('form-add-unit-cat')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/categories', 'POST', { type: 'UNIT', icon: fd.get('icon'), name: fd.get('name') });
    showToast(res.message); e.target.reset();
    document.getElementById('unit-cat-icon-val').value = '📦';
    document.querySelector('[data-pick-target="unit-cat-icon-val"]').textContent = '📦';
    await loadBootstrapData();
  });

  document.getElementById('form-expense').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const editId = (document.getElementById('edit-expense-id')?.value || '').trim();
    const isFixed = Boolean(document.getElementById('exp-is-fixed-asset')?.checked);
    const payload = {
      season: fd.get('season'), expense_date: fd.get('expense_date'), target_scope: fd.get('target_scope'),
      plot_id: fd.get('plot_id') || null, category: fd.get('category'), item_name: fd.get('item_name'),
      quantity: Number(fd.get('quantity') || 1), unit: fd.get('unit') || 'lần',
      unit_price_vnd: parseMoney(fd.get('unit_price_vnd')),
      price_unit: fd.get('price_unit') || fd.get('unit') || 'lần',
      total_amount_vnd: parseMoney(fd.get('total_amount_vnd')),
      is_fixed_asset: isFixed,
      useful_life_years: isFixed ? Math.max(2, Number(fd.get('useful_life_years') || 5)) : 1,
      salvage_value_vnd: isFixed ? Math.max(0, parseMoney(fd.get('salvage_value_vnd'))) : 0,
      depreciation_start_year: isFixed ? Number(fd.get('depreciation_start_year') || String(fd.get('expense_date') || '2027').slice(0, 4)) : 0,
      note: fd.get('note') || '',
    };
    const res = editId
      ? await apiCall(`/api/expenses/${encodeURIComponent(editId)}`, 'PUT', payload)
      : await apiCall('/api/expenses', 'POST', payload);
    document.getElementById('edit-expense-id').value = '';
    showToast(res.message); closeModal('modal-expense'); e.target.reset(); await loadBootstrapData();
  });

  document.getElementById('form-harvest').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const editId = (document.getElementById('edit-harvest-id')?.value || '').trim();
    const payload = {
      plot_id: fd.get('plot_id'), season: fd.get('season'), harvest_date: fd.get('harvest_date'),
      crop_category: fd.get('crop_category'), product_state: fd.get('product_state'),
      product_form: fd.get('product_form'),
      quantity: Number(document.getElementById('harv-qty').value || 0),
      unit: document.getElementById('harv-unit').value || 'kg',
      price_unit: document.getElementById('harv-price-unit').value || 'kg',
      unit_price_vnd: parseMoney(fd.get('unit_price_vnd')),
    };
    const res = editId
      ? await apiCall(`/api/harvests/${encodeURIComponent(editId)}`, 'PUT', payload)
      : await apiCall('/api/harvests', 'POST', payload);
    document.getElementById('edit-harvest-id').value = '';
    showToast(res.message); closeModal('modal-harvest'); await loadBootstrapData();
  });

  document.getElementById('form-care').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/care-logs', 'POST', {
      plot_id: fd.get('plot_id'), season: fd.get('season'), log_date: fd.get('log_date'),
      activity_type: fd.get('activity_type'), title: fd.get('title'),
      supply_id: fd.get('supply_id') || null, supply_qty: Number(fd.get('supply_qty') || 0),
      labor_cost_vnd: parseMoney(fd.get('labor_cost_vnd')), update_plot_status: fd.get('update_plot_status') || null,
    });
    showToast(res.message); closeModal('modal-care'); e.target.reset(); await loadBootstrapData();
  });

  document.getElementById('form-pest').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/pest-reports', 'POST', {
      plot_id: fd.get('plot_id'), season: state.season === 'ALL' ? '2027' : state.season,
      report_date: fd.get('report_date'), pest_name: fd.get('pest_name'),
      severity: fd.get('severity'), affected_trees: Number(fd.get('affected_trees') || 1), treatment_plan: fd.get('treatment_plan'),
    });
    showToast(res.message); closeModal('modal-pest'); e.target.reset(); await loadBootstrapData();
  });

  document.getElementById('form-edit-plot').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall(`/api/plots/${fd.get('plot_id')}`, 'PUT', {
      name: fd.get('name'), status: fd.get('status'), variety: fd.get('variety'), intercrop_variety: fd.get('intercrop_variety'),
      area_m2: Number(fd.get('area_m2')), planted_year: Number(fd.get('planted_year')), tree_count: Number(fd.get('tree_count')),
      intercrop_count: Number(fd.get('intercrop_count') || 0),
      row_orientation: fd.get('row_orientation') || 'HORIZONTAL',
      row_spacing_m: Number(fd.get('row_spacing_m') || 3.0),
      tree_spacing_m: Number(fd.get('tree_spacing_m') || 3.0),
      moisture_percent: Number(fd.get('moisture_percent')), soil_ph: Number(fd.get('soil_ph')), notes: fd.get('notes'),
    });
    showToast(res.message); closeModal('modal-edit-plot'); await loadBootstrapData();
  });

  document.getElementById('form-supply').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/supplies', 'POST', {
      name: fd.get('name'), category: fd.get('category'), unit: fd.get('unit'),
      stock_quantity: Number(fd.get('stock_quantity')), min_threshold: Number(fd.get('min_threshold')), unit_price_vnd: parseMoney(fd.get('unit_price_vnd')),
    });
    showToast(res.message); closeModal('modal-supply'); e.target.reset(); await loadBootstrapData();
  });

  document.getElementById('form-backup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/snapshots', 'POST', { custom_period: fd.get('custom_period'), note: fd.get('note') });
    showToast(res.message); closeModal('modal-backup'); await loadBootstrapData();
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  state.farm3d = new Farm3DEngine(
    document.getElementById('farm-3d-container'),
    document.getElementById('labels-3d-layer'),
    {
      onSelectPlot: (p) => renderPlotInspectorDrawer(p),
      onPinMapClick: (pt) => {
        setPinModeUi(false);
        openPinTreeModal(pt);
      },
      onPinTreeClick: (tree) => {
        if (!tree) return;
        showToast(`${PIN_TREE_ICONS[(tree.type || 'OTHER').toUpperCase()] || '🌱'} ${tree.name}${tree.note ? ' — ' + tree.note : ''}`);
        openPinTreeModal({ x: tree.x, z: tree.z, elevation_m: Math.round(684 + (state.farm3d?.getTerrainHeight(tree.x, tree.z) || 0)) });
      },
      onWalkMeta: (txt) => {
        const el = document.getElementById('walk-5d-meta');
        if (el) el.textContent = txt;
      },
      onModeChange: (mode) => {
        const panel = document.getElementById('walk-5d-panel');
        const badge = document.getElementById('walk-5d-status');
        const jBar = document.getElementById('walk-junction-bar');
        if (panel) panel.style.display = (mode === 'WALK' || mode === 'ROW') ? 'flex' : 'none';
        if (badge) badge.textContent = mode === 'ROW' ? '🌳 Đang xem hàng cây' : '🚶 Street View 5D';
        if (jBar && mode !== 'WALK') jBar.style.display = 'none';
      },
      onJunctionChange: (junction) => {
        const jBar = document.getElementById('walk-junction-bar');
        if (!jBar) return;
        if (!junction) {
          jBar.style.display = 'none';
          jBar.innerHTML = '';
          return;
        }
        jBar.style.display = 'flex';
        jBar.innerHTML = `<span class="walk-junction-label">🔀 ${junction.name}:</span>` +
          junction.exits.map((ex, idx) => `<button type="button" class="walk-turn-btn" data-j-idx="${idx}">${ex.label}</button>`).join('');
        jBar.querySelectorAll('[data-j-idx]').forEach(btn => {
          btn.addEventListener('click', () => {
            const ex = junction.exits[Number(btn.dataset.jIdx)];
            if (ex) {
              if (typeof ex.tourIdx === 'number' && state.farm3d) state.farm3d.tourIndex = ex.tourIdx;
              state.farm3d?.moveWalkCameraSmooth(ex.x, ex.z, ex.yaw, -0.02, ex.name);
            }
          });
        });
      },
    }
  );
  applyTheme();
  bindMoneyInputs();
  bindUiEvents();
  await loadBootstrapData(false);
});
