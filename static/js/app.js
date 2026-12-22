// ============================================================================
// MAIN FRONTEND CONTROLLER v3.0 (Mùa vụ 2027)
// - Bản đồ 3D đồi dốc + Bản phác thảo giấy (31 hàng, 19 hàng, cau, *sầu riêng, *cam, *ổi)
// - Thêm / bớt số lượng cây cà phê, tiêu, sầu riêng, cau... trên từng hàng
// - Tab "Chi phí": mua vào riêng từng loại cây hoặc dùng chung toàn trang trại
// - Tab "Thu hoạch & Lãi/Lỗ": sản lượng theo TẤN, đơn giá bán từng loại, Bảng Lãi/Lỗ rõ ràng
// ============================================================================

import { Farm3DEngine } from '/static/js/farm3d.js?v=3.1';

const STATUS_LABELS = {
  HEALTHY: 'Đang phát triển tốt',
  NEEDS_CARE: 'Cần tưới nước / Bón phân',
  HARVESTING: 'Đang thu hoạch',
  PEST_ALERT: 'Cảnh báo sâu bệnh',
};

const SCOPE_LABELS = {
  COFFEE: '☕ Cà phê',
  PEPPER: '🌶️ Hồ tiêu',
  DURIAN: '🌳 Sầu riêng',
  FRUIT_OTHER: '🍊 Cam / Ổi / Khác',
  WHOLE_FARM: '🌐 Dùng chung toàn vườn',
};

const EXPENSE_CAT_LABELS = {
  FERTILIZER: '🌱 Phân bón',
  PESTICIDE: '🛡️ Thuốc BVTV',
  LABOR: '👷 Nhân công',
  EQUIPMENT: '🚰 Ống nước / Thiết bị',
  IRRIGATION: '⚡ Điện / Bơm tưới',
  OTHER: '🧾 Chi phí khác',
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
  'tab-overview': 'Bản Sao Số 3D Trang Trại & Điều Hành Trực Quan (Vụ 2027)',
  'tab-plots': 'Khu Cà Phê & Quản Lý Thêm/Bớt Cây Trên Từng Hàng',
  'tab-care': 'Chi Phí Mua Vào Theo Loại Cây, Nhật Ký & Kho Vật Tư',
  'tab-harvest': 'Thu Hoạch Theo Tấn • Đơn Giá Bán & Bảng Lãi / Lỗ',
  'tab-pests': 'Giám Sát Dịch Hại & Cảnh Báo Sâu Bệnh',
  'tab-snapshots': 'Sao Lưu Phiên Bản (Snapshots) & CHANGELOG',
};

const state = {
  season: '2027',
  month: 'ALL',
  activeTab: 'tab-overview',
  costSubTab: 'sub-expenses',
  expenseScopeFilter: 'ALL',
  carePlotFilter: 'ALL',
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

function defaultDate2027() {
  return '2027-02-15';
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
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== null) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.detail || json.message || `Lỗi HTTP ${res.status}`);
  return json;
}

function openModal(id) { document.getElementById(id)?.classList.add('open'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === tabId));
  const h = document.getElementById('page-heading');
  if (h && TAB_TITLES[tabId]) h.textContent = TAB_TITLES[tabId];
  if (tabId === 'tab-overview' && state.farm3d) setTimeout(() => state.farm3d.handleResize(), 40);
  if (tabId === 'tab-harvest') setTimeout(() => renderCharts(), 50);
}

function switchCostSubTab(subId) {
  state.costSubTab = subId;
  ['sub-expenses', 'sub-carelogs', 'sub-supplies'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = id === subId ? '' : 'none';
  });
  document.querySelectorAll('[data-cost-subtab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.costSubtab === subId);
  });
}

async function loadBootstrapData(preserveSelection = true) {
  try {
    const url = `/api/bootstrap?season=${encodeURIComponent(state.season)}&month=${encodeURIComponent(state.month)}`;
    const data = await apiCall(url);
    state.data = data;

    renderKpisAndBadges();
    populateFormSelects();
    renderHudPlotPills();
    renderPlotsTab();
    renderCostTab();
    renderHarvestAndPnlTab();
    renderPestsTab();
    renderSnapshotsTab();

    if (state.farm3d) {
      state.farm3d.buildFarmScene(data);
      if (preserveSelection && state.selectedPlotId) {
        const exists = data.plots.find(p => p.id === state.selectedPlotId);
        if (exists) state.farm3d.selectPlot(state.selectedPlotId, false);
      }
    }

    if (state.activeRowsPlotId) {
      renderRowsEditorModalContent(state.activeRowsPlotId);
    }

    if (state.activeTab === 'tab-harvest') renderCharts();
    window.__APP_READY__ = true;
  } catch (err) {
    console.error('Lỗi tải dữ liệu:', err);
    showToast(`Không thể tải dữ liệu: ${err.message}`, true);
  }
}

function renderKpisAndBadges() {
  const { kpis, pnl_summary, snapshots } = state.data;
  document.getElementById('sidebar-total-area').textContent = `${kpis.farm_total_area_ha} ha`;
  document.getElementById('badge-plots-count').textContent = `${kpis.total_rows} hàng`;
  document.getElementById('badge-snapshots-count').textContent = String(snapshots.length);

  const pestBadge = document.getElementById('badge-pests-count');
  pestBadge.textContent = String(kpis.open_pest_alerts);
  pestBadge.style.display = kpis.open_pest_alerts > 0 ? '' : 'none';

  const stockBadge = document.getElementById('badge-low-stock');
  if (kpis.low_stock_supplies > 0) {
    stockBadge.style.display = '';
    stockBadge.className = 'nav-badge danger';
    stockBadge.textContent = `${kpis.low_stock_supplies} sắp hết`;
  } else {
    stockBadge.style.display = 'none';
  }

  document.getElementById('kpi-area-trees').textContent = `${kpis.farm_total_area_ha} ha (${fmtNum(kpis.total_trees)} cây)`;
  document.getElementById('kpi-trees-sub').textContent =
    `${fmtNum(kpis.main_trees)} cà phê • ${kpis.total_pepper} tiêu • ${kpis.total_durian} sầu riêng • ${kpis.total_areca} cau`;

  document.getElementById('kpi-revenue').textContent = fmtVnd(kpis.season_revenue_vnd);
  document.getElementById('kpi-yield-sub').textContent =
    `CF ${kpis.coffee_dry_tons}t • Tiêu ${kpis.pepper_dry_tons}t • SR ${kpis.durian_tons}t`;

  document.getElementById('kpi-cost').textContent = fmtVnd(kpis.season_cost_vnd);
  document.getElementById('kpi-cost-sub').textContent =
    `Mua vào: ${fmtVnd(pnl_summary.total_expenses_vnd)} • Nhật ký: ${fmtVnd(pnl_summary.total_care_logs_cost_vnd)}`;

  const profitEl = document.getElementById('kpi-profit');
  const isProfit = pnl_summary.is_profit;
  profitEl.textContent = (isProfit ? '+' : '') + fmtVnd(pnl_summary.net_profit_vnd);
  profitEl.className = `kpi-value ${isProfit ? 'emerald' : 'danger'}`;
  document.getElementById('kpi-margin-sub').textContent =
    `${isProfit ? 'LÃI RÒNG' : 'LỖ RÒNG'} ${pnl_summary.margin_percent}% (Vụ ${state.season === 'ALL' ? 'từ 2027' : state.season})`;

  const totalAlerts = kpis.open_pest_alerts + kpis.low_stock_supplies;
  const alertEl = document.getElementById('kpi-alerts');
  alertEl.textContent = totalAlerts > 0 ? `${totalAlerts} cần chú ý` : 'An toàn 100%';
  alertEl.className = `kpi-value ${kpis.open_pest_alerts > 0 ? 'danger' : (totalAlerts > 0 ? 'amber' : 'emerald')}`;
  document.getElementById('kpi-alerts-sub').textContent =
    `${kpis.open_pest_alerts} sâu bệnh mở • ${kpis.low_stock_supplies} vật tư sắp hết`;

  const sl = document.getElementById('cost-season-label');
  if (sl) sl.textContent = state.season === 'ALL' ? 'Tất cả từ 2027' : state.season;
}

function populateFormSelects() {
  const plots = state.data.plots || [];
  const supplies = state.data.supplies || [];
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

  const supEl = document.getElementById('care-supply-select');
  if (supEl) {
    supEl.innerHTML = `<option value="">-- Không dùng vật tư kho --</option>` +
      supplies.map(s => `<option value="${s.id}">${s.name} (Tồn: ${fmtNum(s.stock_quantity)} ${s.unit})</option>`).join('');
  }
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

  document.getElementById('drawer-plot-badge').innerHTML =
    `<span class="badge ${plot.status}"><span class="status-dot ${plot.status}"></span>${STATUS_LABELS[plot.status] || plot.status}</span>`;
  document.getElementById('drawer-plot-name').textContent = `${plot.name}`;
  document.getElementById('drawer-plot-variety').textContent = plot.variety;

  document.getElementById('drawer-body-content').innerHTML = `
    <div class="drawer-metrics-grid">
      <div class="metric-mini"><span>Số hàng / Diện tích</span><strong>${rt.rows || plot.row_count} hàng • ${plot.area_ha} ha</strong></div>
      <div class="metric-mini"><span>Cao độ / Độ dốc</span><strong>${Math.round(plot.elevation_m || 695)} m • Dốc ${plot.slope_percent || 11.5}%</strong></div>
      <div class="metric-mini"><span>☕ Cây cà phê</span><strong>${fmtNum(rt.coffee ?? plot.tree_count)} cây</strong></div>
      <div class="metric-mini"><span>Cây xen (Tiêu/SR/Cau)</span><strong>${rt.pepper || 0} tiêu • ${rt.durian || 0} SR • ${rt.areca || 0} cau</strong></div>
      <div class="metric-mini"><span>Độ ẩm / pH đất</span><strong>${plot.moisture_percent}% • pH ${plot.soil_ph}</strong></div>
      <div class="metric-mini"><span>Doanh thu vụ</span><strong style="color:var(--emerald-400);">${fmtVnd(plot.season_revenue_vnd)}</strong></div>
    </div>
    <div style="font-size:12px;color:var(--text-dim);background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;">
      <strong>Ghi chú sơ đồ:</strong> ${plot.notes || ''}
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
          <span style="font-size:12px;color:var(--text-dim);">Diện tích ${p.area_ha} ha • Cao độ ${Math.round(p.elevation_m || 695)}m (dốc ${p.slope_percent || 11}%)</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-primary btn-sm" data-open-rows="${p.id}">🌿 Thêm / Bớt cây từng hàng</button>
            <button class="btn btn-secondary btn-sm" data-focus-3d="${p.id}">🗺️ Xem 3D</button>
            <button class="btn btn-amber btn-sm" data-edit-plot="${p.id}">✏️</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  box.querySelectorAll('[data-open-rows]').forEach(btn => {
    btn.addEventListener('click', () => openRowsEditorModal(btn.dataset.openRows));
  });
  box.querySelectorAll('[data-focus-3d]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab('tab-overview');
      setTimeout(() => state.farm3d?.selectPlot(btn.dataset.focus3d, true), 80);
    });
  });
  box.querySelectorAll('[data-edit-plot]').forEach(btn => {
    btn.addEventListener('click', () => openEditPlotModal(btn.dataset.editPlot));
  });
}

// ==================== ROW EDITOR MODAL (THÊM / BỚT CÂY TRÊN TỪNG HÀNG) ====================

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
      <td><input type="text" class="form-control" data-row-note="${rw.id}" value="${(rw.note || '').replace(/"/g, '&quot;')}" style="padding:4px 7px;font-size:12px;min-width:130px;" /></td>
      <td style="white-space:nowrap;">
        <button class="btn btn-primary btn-sm" data-save-row="${rw.id}" title="Lưu hàng">💾</button>
        <button class="btn btn-danger btn-sm" data-del-row="${rw.id}" title="Xóa hàng">✕</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-step-btn]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const rowId = Number(btn.dataset.rowId);
      const field = btn.dataset.field;
      const delta = Number(btn.dataset.delta);
      const input = tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${field}"]`);
      if (input) {
        input.value = String(Math.max(0, Number(input.value || 0) + delta));
        await saveRowChanges(rowId, tbody);
      }
    });
  });

  tbody.querySelectorAll('[data-save-row]').forEach(btn => {
    btn.addEventListener('click', () => saveRowChanges(Number(btn.dataset.saveRow), tbody));
  });

  tbody.querySelectorAll('[data-del-row]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiCall(`/api/rows/${btn.dataset.delRow}`, 'DELETE');
        showToast(res.message);
        await loadBootstrapData();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });
}

function makeQtyControl(field, val, rowId) {
  return `
    <div class="row-qty-box">
      <button type="button" class="row-qty-btn" data-step-btn="1" data-row-id="${rowId}" data-field="${field}" data-delta="-1">−</button>
      <input type="number" min="0" class="row-qty-input" data-row-id="${rowId}" data-field="${field}" value="${val || 0}" />
      <button type="button" class="row-qty-btn" data-step-btn="1" data-row-id="${rowId}" data-field="${field}" data-delta="1">+</button>
    </div>
  `;
}

async function saveRowChanges(rowId, tbody) {
  const getVal = (field) => Number(tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${field}"]`)?.value || 0);
  const note = tbody.querySelector(`input[data-row-note="${rowId}"]`)?.value || '';
  try {
    await apiCall(`/api/rows/${rowId}`, 'PUT', {
      coffee_count: getVal('coffee_count'),
      pepper_count: getVal('pepper_count'),
      durian_count: getVal('durian_count'),
      areca_count: getVal('areca_count'),
      other_fruit_count: getVal('other_fruit_count'),
      note,
    });
    showToast('Đã cập nhật số lượng cây & đồng bộ tổng lô!');
    await loadBootstrapData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ==================== TAB CHI PHÍ (MUA VÀO + NHẬT KÝ + KHO VẬT TƯ) ====================

function renderCostTab() {
  const es = state.data.expense_summary || {};
  const pnl = state.data.pnl_summary || {};
  const cardsBox = document.getElementById('expense-summary-cards');
  if (cardsBox) {
    cardsBox.innerHTML = `
      <div class="kpi-card"><div class="kpi-header"><span>Riêng Cà Phê</span><span>☕</span></div><div class="kpi-value emerald" style="font-size:17px;">${fmtVnd((es.COFFEE || 0) + (pnl.total_care_logs_cost_vnd || 0))}</div><div class="kpi-sub">Mua vào + Nhật ký chăm sóc</div></div>
      <div class="kpi-card"><div class="kpi-header"><span>Riêng Hồ Tiêu</span><span>🌶️</span></div><div class="kpi-value" style="font-size:17px;">${fmtVnd(es.PEPPER || 0)}</div><div class="kpi-sub">Phân bón / thuốc riêng cho tiêu</div></div>
      <div class="kpi-card"><div class="kpi-header"><span>Riêng Sầu Riêng</span><span>🌳</span></div><div class="kpi-value" style="font-size:17px;">${fmtVnd(es.DURIAN || 0)}</div><div class="kpi-sub">Phân thuốc dưỡng sầu riêng</div></div>
      <div class="kpi-card"><div class="kpi-header"><span>Dùng Chung Toàn Vườn</span><span>🌐</span></div><div class="kpi-value amber" style="font-size:17px;">${fmtVnd(es.WHOLE_FARM || 0)}</div><div class="kpi-sub">Ống nước, điện bơm, đầu tư chung</div></div>
      <div class="kpi-card" style="border-color:var(--amber-500);"><div class="kpi-header"><span>TỔNG CHI PHÍ</span><span>💸</span></div><div class="kpi-value amber" style="font-size:17px;">${fmtVnd(pnl.total_all_cost_vnd || 0)}</div><div class="kpi-sub">Cộng tất cả các khoản chi</div></div>
    `;
  }

  // Expenses table
  const expTbody = document.getElementById('expenses-tbody');
  const expList = (state.data.expenses || []).filter(
    e => state.expenseScopeFilter === 'ALL' || e.target_scope === state.expenseScopeFilter
  );
  if (expTbody) {
    expTbody.innerHTML = expList.map(e => `
      <tr>
        <td style="white-space:nowrap;">${e.expense_date}<div style="font-size:11px;color:var(--text-dim);">Vụ ${e.season}</div></td>
        <td><span class="badge ${e.target_scope === 'WHOLE_FARM' ? 'NEEDS_CARE' : 'HEALTHY'}">${SCOPE_LABELS[e.target_scope] || e.target_scope}</span></td>
        <td style="white-space:nowrap;">${EXPENSE_CAT_LABELS[e.category] || e.category}</td>
        <td><strong>${e.item_name}</strong><div style="font-size:11.5px;color:var(--text-dim);">${e.note || ''}${e.plot_name ? ` • ${e.plot_code}` : ''}</div></td>
        <td style="white-space:nowrap;">${fmtNum(e.quantity)} ${e.unit} × ${fmtVnd(e.unit_price_vnd)}</td>
        <td><strong style="color:#fbbf24;">${fmtVnd(e.total_amount_vnd)}</strong></td>
        <td><button class="btn btn-danger btn-sm" data-del-exp="${e.id}">✕</button></td>
      </tr>
    `).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--text-dim);padding:20px;">Chưa có khoản chi phí nào trong bộ lọc.</td></tr>`;

    expTbody.querySelectorAll('[data-del-exp]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const res = await apiCall(`/api/expenses/${btn.dataset.delExp}`, 'DELETE');
          showToast(res.message);
          await loadBootstrapData();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  // Care logs table
  const logsTbody = document.getElementById('care-logs-tbody');
  const logs = (state.data.care_logs || []).filter(
    l => state.carePlotFilter === 'ALL' || l.plot_id === state.carePlotFilter
  );
  if (logsTbody) {
    logsTbody.innerHTML = logs.map(l => `
      <tr>
        <td>${l.log_date}</td>
        <td><strong>${l.plot_code}</strong></td>
        <td><strong>${ACTIVITY_LABELS[l.activity_type] || l.activity_type}</strong><div style="font-size:12px;">${l.title}</div></td>
        <td>${l.supply_name ? `${l.supply_name} (${l.supply_qty} ${l.supply_unit})` : 'Nhân công'}</td>
        <td><strong style="color:#fbbf24;">${fmtVnd(l.total_cost_vnd)}</strong></td>
        <td><button class="btn btn-danger btn-sm" data-del-care="${l.id}">✕</button></td>
      </tr>
    `).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:20px;">Chưa có nhật ký.</td></tr>`;

    logsTbody.querySelectorAll('[data-del-care]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await apiCall(`/api/care-logs/${btn.dataset.delCare}`, 'DELETE');
        showToast(res.message);
        await loadBootstrapData();
      });
    });
  }

  // Supplies
  const supBox = document.getElementById('supplies-list-container');
  if (supBox) {
    supBox.innerHTML = (state.data.supplies || []).map(s => {
      const ratio = Math.min(100, Math.round((s.stock_quantity / Math.max(s.min_threshold * 3, 1)) * 100));
      return `
        <div style="background:var(--bg-card);border:1px solid ${s.is_low_stock ? 'rgba(239,68,68,0.5)' : 'var(--border-subtle)'};padding:11px 13px;border-radius:10px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <strong>${s.name}</strong>
              <div style="font-size:11.5px;color:var(--text-dim);">${fmtVnd(s.unit_price_vnd)}/${s.unit}</div>
            </div>
            <button class="btn btn-secondary btn-sm" data-restock-id="${s.id}" data-restock-step="${s.unit === 'kg' ? 200 : 20}">+ Nhập</button>
          </div>
          <div style="font-size:12px;margin-top:5px;">Tồn: <strong style="color:${s.is_low_stock ? '#f87171' : 'var(--emerald-400)'};">${fmtNum(s.stock_quantity)} ${s.unit}</strong></div>
          <div class="stock-bar-bg"><div class="stock-bar-fill ${s.is_low_stock ? 'low' : ''}" style="width:${Math.max(6, ratio)}%;"></div></div>
        </div>
      `;
    }).join('');
    supBox.querySelectorAll('[data-restock-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await apiCall(`/api/supplies/${btn.dataset.restockId}/restock`, 'POST', { added_quantity: Number(btn.dataset.restockStep || 100) });
        showToast(res.message);
        await loadBootstrapData();
      });
    });
  }
}

// ==================== TAB THU HOẠCH & BẢNG LÃI / LỖ ====================

function renderHarvestAndPnlTab() {
  const hbc = state.data.harvest_by_crop || {};
  const pnl = state.data.pnl_summary || { rows: [] };

  // 4 Thẻ thu hoạch từng loại cây (Cà phê, Tiêu, Sầu riêng, Cam/Ổi)
  const cardsBox = document.getElementById('harvest-crop-cards');
  if (cardsBox) {
    cardsBox.innerHTML = ['COFFEE', 'PEPPER', 'DURIAN', 'FRUIT_OTHER'].map(key => {
      const c = hbc[key] || { label: SCOPE_LABELS[key], fresh_tons: 0, dry_tons: 0, avg_price_per_kg: 0, revenue_vnd: 0 };
      const saleTons = c.dry_tons > 0 ? c.dry_tons : c.fresh_tons;
      return `
        <div class="kpi-card">
          <div class="kpi-header"><span>${SCOPE_LABELS[key]}</span><span>⚖️</span></div>
          <div class="kpi-value emerald" style="font-size:19px;">${fmtTons(saleTons)}</div>
          <div class="kpi-sub">Tươi: ${fmtTons(c.fresh_tons)} • Giá TB: <strong>${fmtVnd(c.avg_price_per_kg)}/kg</strong></div>
          <div style="font-size:12.5px;font-weight:700;color:#a7f3d0;margin-top:2px;">DT: ${fmtVnd(c.revenue_vnd)}</div>
        </div>
      `;
    }).join('');
  }

  // Bảng Lãi / Lỗ (P&L)
  const pnlPill = document.getElementById('pnl-status-pill');
  if (pnlPill) {
    pnlPill.className = `badge ${pnl.is_profit ? 'HEALTHY' : 'PEST_ALERT'}`;
    pnlPill.textContent = `${pnl.is_profit ? '📈 ĐANG LÃI' : '📉 ĐANG LỖ'}: ${pnl.is_profit ? '+' : ''}${fmtVnd(pnl.net_profit_vnd)} (${pnl.margin_percent}%)`;
  }

  const pnlTbody = document.getElementById('pnl-tbody');
  if (pnlTbody) {
    const rowsHtml = (pnl.rows || []).map(r => {
      const profitColor = r.profit_vnd >= 0 ? 'var(--emerald-400)' : '#f87171';
      return `
        <tr>
          <td><strong>${SCOPE_LABELS[r.key] || r.label}</strong></td>
          <td>${r.tons_saleable > 0 ? fmtTons(r.tons_saleable) : '—'}</td>
          <td>${r.avg_price_per_kg > 0 ? `${fmtVnd(r.avg_price_per_kg)}/kg` : '—'}</td>
          <td style="color:var(--emerald-400);font-weight:600;">${fmtVnd(r.revenue_vnd)}</td>
          <td style="color:#fbbf24;font-weight:600;">${fmtVnd(r.cost_vnd)}</td>
          <td style="color:${profitColor};font-weight:700;">${r.profit_vnd >= 0 ? '+' : ''}${fmtVnd(r.profit_vnd)}</td>
        </tr>
      `;
    }).join('');

    const totalRow = `
      <tr class="pnl-total-row ${pnl.is_profit ? '' : 'loss'}">
        <td colspan="3">${pnl.is_profit ? '🎉 TỔNG KẾT TOÀN TRANG TRẠI (LÃI RÒNG)' : '⚠️ TỔNG KẾT TOÀN TRANG TRẠI (LỖ RÒNG)'}</td>
        <td style="color:var(--emerald-400);">${fmtVnd(pnl.total_revenue_vnd)}</td>
        <td style="color:#fbbf24;">${fmtVnd(pnl.total_all_cost_vnd)}</td>
        <td style="color:${pnl.is_profit ? '#34d399' : '#f87171'};">${pnl.is_profit ? '+' : ''}${fmtVnd(pnl.net_profit_vnd)}</td>
      </tr>
    `;
    pnlTbody.innerHTML = rowsHtml + totalRow;
  }

  // Sổ thu hoạch chi tiết
  const tbody = document.getElementById('harvest-tbody');
  if (tbody) {
    tbody.innerHTML = (state.data.harvests || []).map(h => `
      <tr>
        <td>${h.harvest_date}</td>
        <td><span class="badge HEALTHY">${SCOPE_LABELS[h.crop_category] || h.crop_category}</span></td>
        <td><strong>${h.plot_code}</strong></td>
        <td>${h.product_form}<div style="font-size:11px;color:var(--text-dim);">${h.quality_note || ''}</div></td>
        <td>${fmtTons(h.fresh_weight_kg / 1000)}</td>
        <td><strong>${fmtTons(h.dry_weight_kg / 1000)}</strong></td>
        <td>${fmtVnd(h.unit_price_vnd)}</td>
        <td><strong style="color:var(--emerald-400);">${fmtVnd(h.revenue_vnd)}</strong></td>
        <td><button class="btn btn-danger btn-sm" data-del-harv="${h.id}">✕</button></td>
      </tr>
    `).join('') || `<tr><td colspan="9" style="text-align:center;color:var(--text-dim);padding:20px;">Chưa có bản ghi thu hoạch.</td></tr>`;

    tbody.querySelectorAll('[data-del-harv]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await apiCall(`/api/harvests/${btn.dataset.delHarv}`, 'DELETE');
        showToast(res.message);
        await loadBootstrapData();
      });
    });
  }
}

function renderCharts() {
  if (!window.Chart || !state.data) return;
  const pnlRows = state.data.pnl_summary?.rows || [];
  const labels = pnlRows.map(r => r.key === 'WHOLE_FARM' ? 'Dùng chung' : (SCOPE_LABELS[r.key] || r.label).replace(/[^\p{L}\p{N}\s/]/gu, '').trim());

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
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#d1fae5' } } },
        scales: {
          x: { ticks: { color: '#a7f3d0' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#a7f3d0' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        },
      },
    });
  }

  const hbc = state.data.harvest_by_crop || {};
  const cropKeys = ['COFFEE', 'PEPPER', 'DURIAN', 'FRUIT_OTHER'];
  const ctxYield = document.getElementById('chart-yield-by-plot');
  if (ctxYield) {
    if (state.yieldChart) state.yieldChart.destroy();
    state.yieldChart = new window.Chart(ctxYield, {
      type: 'bar',
      data: {
        labels: ['Cà phê', 'Hồ tiêu', 'Sầu riêng', 'Cam/Ổi/Khác'],
        datasets: [
          { label: 'Tấn tươi', data: cropKeys.map(k => hbc[k]?.fresh_tons || 0), backgroundColor: 'rgba(52,211,153,0.45)', borderColor: '#34d399', borderWidth: 1, borderRadius: 6 },
          { label: 'Tấn nhân / bán', data: cropKeys.map(k => hbc[k]?.dry_tons || 0), backgroundColor: 'rgba(139,92,246,0.85)', borderRadius: 6 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#d1fae5' } } },
        scales: {
          x: { ticks: { color: '#a7f3d0' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#a7f3d0' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        },
      },
    });
  }
}

function renderPestsTab() {
  const tbody = document.getElementById('pests-tbody');
  if (!tbody) return;
  tbody.innerHTML = (state.data.pest_reports || []).map(pr => `
    <tr>
      <td>${pr.report_date}</td>
      <td><strong>${pr.plot_code}</strong></td>
      <td><strong>${pr.pest_name}</strong></td>
      <td><span class="badge ${pr.severity === 'HIGH' ? 'PEST_ALERT' : 'NEEDS_CARE'}">${pr.severity}</span></td>
      <td>${pr.affected_trees} cây</td>
      <td>${pr.treatment_plan}</td>
      <td>${pr.status === 'OPEN' ? '<span class="badge PEST_ALERT">Đang mở</span>' : '<span class="badge HEALTHY">Đã xử lý</span>'}</td>
      <td>${pr.status === 'OPEN' ? `<button class="btn btn-primary btn-sm" data-resolve-pest="${pr.id}">✔ Xử lý xong</button>` : '—'}</td>
    </tr>
  `).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:20px;">Không có cảnh báo sâu bệnh.</td></tr>`;

  tbody.querySelectorAll('[data-resolve-pest]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/pest-reports/${btn.dataset.resolvePest}/resolve`, 'PUT');
      showToast(res.message);
      await loadBootstrapData();
    });
  });
}

function renderSnapshotsTab() {
  const tbody = document.getElementById('snapshots-tbody');
  if (tbody) {
    tbody.innerHTML = (state.data.snapshots || []).map(sn => {
      const s = sn.summary || {};
      return `
        <tr>
          <td><strong style="color:var(--emerald-400);">${sn.version_tag}</strong></td>
          <td><code>${sn.period_code}</code></td>
          <td>${sn.created_at}</td>
          <td>${sn.note}</td>
          <td style="font-size:12px;color:var(--text-dim);">${s.plots_count || 3} khu • ${s.rows_count || 0} hàng • DT ${fmtVnd(s.total_revenue_vnd)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-amber btn-sm" data-restore-snap="${sn.id}">↺ Khôi phục</button>
            <a class="btn btn-secondary btn-sm" href="/api/snapshots/${sn.id}/download" style="text-decoration:none;">⬇ JSON</a>
          </td>
        </tr>
      `;
    }).join('');
    tbody.querySelectorAll('[data-restore-snap]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await apiCall(`/api/snapshots/${btn.dataset.restoreSnap}/restore`, 'POST');
        showToast(res.message);
        await loadBootstrapData();
      });
    });
  }
  const cl = document.getElementById('changelog-viewer');
  if (cl) cl.textContent = state.data.changelog_md || '';
  const ag = document.getElementById('agents-viewer');
  if (ag) ag.textContent = state.data.agents_md || '';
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
  document.getElementById('edit-plot-moisture').value = p.moisture_percent;
  document.getElementById('edit-plot-ph').value = p.soil_ph;
  document.getElementById('edit-plot-notes').value = p.notes || '';
  openModal('modal-edit-plot');
}

function openExpenseModal() {
  populateFormSelects();
  document.getElementById('expense-date-input').value = defaultDate2027();
  openModal('modal-expense');
}

function openHarvestModal() {
  populateFormSelects();
  document.getElementById('harvest-date-input').value = '2027-11-25';
  updateHarvestRevenuePreview();
  openModal('modal-harvest');
}

function updateHarvestRevenuePreview() {
  const dryTons = Number(document.getElementById('harv-dry-tons')?.value || 0);
  const freshTons = Number(document.getElementById('harv-fresh-tons')?.value || 0);
  const price = Number(document.getElementById('harv-unit-price')?.value || 0);
  const billableTons = dryTons > 0 ? dryTons : freshTons;
  const el = document.getElementById('harv-preview-revenue');
  if (el) el.textContent = fmtVnd(billableTons * 1000 * price);
}

function updateExpenseTotalPreview() {
  const q = Number(document.getElementById('exp-qty')?.value || 0);
  const p = Number(document.getElementById('exp-unit-price')?.value || 0);
  const t = document.getElementById('exp-total');
  if (t && q > 0 && p > 0) t.value = String(Math.round(q * p));
}

function bindUiEvents() {
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  document.querySelectorAll('[data-cost-subtab]').forEach(b => b.addEventListener('click', () => switchCostSubTab(b.dataset.costSubtab)));

  document.getElementById('filter-season').addEventListener('change', (e) => { state.season = e.target.value; loadBootstrapData(); });
  document.getElementById('filter-month').addEventListener('change', (e) => { state.month = e.target.value; loadBootstrapData(); });
  document.getElementById('expense-filter-scope').addEventListener('change', (e) => { state.expenseScopeFilter = e.target.value; renderCostTab(); });
  document.getElementById('care-filter-plot').addEventListener('change', (e) => { state.carePlotFilter = e.target.value; renderCostTab(); });

  // 3D HUD Toolbar
  const btnIso = document.getElementById('btn-view-iso');
  const btnSlope = document.getElementById('btn-view-slope');
  const btnTop = document.getElementById('btn-view-top');
  const setActiveViewBtn = (el) => [btnIso, btnSlope, btnTop].forEach(b => b?.classList.toggle('active', b === el));
  btnIso.addEventListener('click', () => { setActiveViewBtn(btnIso); state.farm3d?.setViewMode('DEFAULT'); });
  btnSlope?.addEventListener('click', () => { setActiveViewBtn(btnSlope); state.farm3d?.setViewMode('SLOPE'); });
  btnTop.addEventListener('click', () => { setActiveViewBtn(btnTop); state.farm3d?.setViewMode('TOP'); });

  const btnContours = document.getElementById('btn-toggle-contours');
  btnContours?.addEventListener('click', () => { const n = !state.farm3d.showContours; state.farm3d.setContoursVisible(n); btnContours.classList.toggle('active', n); });
  const btnGps = document.getElementById('btn-toggle-gps');
  btnGps.addEventListener('click', () => { const n = !state.farm3d.showGpsMarkers; state.farm3d.setGpsMarkersVisible(n); btnGps.classList.toggle('active', n); });
  const btnLabels = document.getElementById('btn-toggle-labels');
  btnLabels.addEventListener('click', () => { const n = !state.farm3d.showPlotLabels; state.farm3d.setPlotLabelsVisible(n); btnLabels.classList.toggle('active', n); });

  // Drawer buttons
  document.getElementById('btn-close-drawer').addEventListener('click', () => state.farm3d?.selectPlot(null));
  document.getElementById('btn-drawer-rows').addEventListener('click', () => { if (state.selectedPlotId) openRowsEditorModal(state.selectedPlotId); });
  document.getElementById('btn-drawer-expense').addEventListener('click', openExpenseModal);
  document.getElementById('btn-drawer-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('btn-drawer-edit').addEventListener('click', () => { if (state.selectedPlotId) openEditPlotModal(state.selectedPlotId); });

  // Quick bar
  document.getElementById('qa-btn-expense').addEventListener('click', openExpenseModal);
  document.getElementById('qa-btn-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('qa-btn-care').addEventListener('click', () => { document.getElementById('care-date-input').value = defaultDate2027(); openModal('modal-care'); });
  document.getElementById('qa-btn-pest').addEventListener('click', () => { document.getElementById('pest-date-input').value = defaultDate2027(); openModal('modal-pest'); });
  document.getElementById('qa-btn-backup').addEventListener('click', () => openModal('modal-backup'));
  document.getElementById('qa-btn-reset3d').addEventListener('click', () => {
    if (state.activeTab !== 'tab-overview') switchTab('tab-overview');
    setActiveViewBtn(btnIso);
    state.farm3d?.selectPlot(null);
    state.farm3d?.resetDefaultView();
  });

  // Tab buttons
  document.getElementById('btn-open-expense-modal').addEventListener('click', openExpenseModal);
  document.getElementById('btn-tab-add-care').addEventListener('click', () => { document.getElementById('care-date-input').value = defaultDate2027(); openModal('modal-care'); });
  document.getElementById('btn-add-supply').addEventListener('click', () => openModal('modal-supply'));
  document.getElementById('btn-tab-add-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('btn-tab-add-pest').addEventListener('click', () => { document.getElementById('pest-date-input').value = defaultDate2027(); openModal('modal-pest'); });
  document.getElementById('btn-tab-create-snapshot').addEventListener('click', () => openModal('modal-backup'));
  document.getElementById('btn-open-gps-photo').addEventListener('click', () => openModal('modal-gps-photo'));

  // Add new row button inside modal-rows
  document.getElementById('btn-add-new-row').addEventListener('click', async () => {
    if (!state.activeRowsPlotId) return;
    try {
      const res = await apiCall(`/api/plots/${state.activeRowsPlotId}/rows`, 'POST', {
        coffee_count: 35, pepper_count: 0, durian_count: 0, areca_count: 0, other_fruit_count: 0, note: 'Hàng mới bổ sung',
      });
      showToast(res.message);
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Auto-calculate previews
  ['exp-qty', 'exp-unit-price'].forEach(id => document.getElementById(id)?.addEventListener('input', updateExpenseTotalPreview));
  ['harv-fresh-tons', 'harv-dry-tons', 'harv-unit-price'].forEach(id => document.getElementById(id)?.addEventListener('input', updateHarvestRevenuePreview));

  // Close modals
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
  document.getElementById('form-expense').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiCall('/api/expenses', 'POST', {
        season: fd.get('season'),
        expense_date: fd.get('expense_date'),
        target_scope: fd.get('target_scope'),
        plot_id: fd.get('plot_id') || null,
        category: fd.get('category'),
        item_name: fd.get('item_name'),
        quantity: Number(fd.get('quantity') || 1),
        unit: fd.get('unit') || 'lần',
        unit_price_vnd: Number(fd.get('unit_price_vnd') || 0),
        total_amount_vnd: Number(fd.get('total_amount_vnd') || 0),
        note: fd.get('note') || '',
      });
      showToast(res.message);
      closeModal('modal-expense');
      e.target.reset();
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-harvest').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const freshTons = Number(document.getElementById('harv-fresh-tons').value || 0);
    const dryTons = Number(document.getElementById('harv-dry-tons').value || 0);
    try {
      const res = await apiCall('/api/harvests', 'POST', {
        plot_id: fd.get('plot_id'),
        season: fd.get('season'),
        harvest_date: fd.get('harvest_date'),
        crop_category: fd.get('crop_category'),
        product_form: fd.get('product_form'),
        fresh_weight_kg: Math.round(freshTons * 1000),
        dry_weight_kg: Math.round(dryTons * 1000),
        unit_price_vnd: Number(fd.get('unit_price_vnd') || 0),
        quality_note: `${dryTons} tấn nhân/bán`,
      });
      showToast(res.message);
      closeModal('modal-harvest');
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-care').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiCall('/api/care-logs', 'POST', {
        plot_id: fd.get('plot_id'), season: fd.get('season'), log_date: fd.get('log_date'),
        activity_type: fd.get('activity_type'), title: fd.get('title'),
        supply_id: fd.get('supply_id') || null, supply_qty: Number(fd.get('supply_qty') || 0),
        labor_cost_vnd: Number(fd.get('labor_cost_vnd') || 0), update_plot_status: fd.get('update_plot_status') || null,
      });
      showToast(res.message); closeModal('modal-care'); e.target.reset(); await loadBootstrapData();
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById('form-pest').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiCall('/api/pest-reports', 'POST', {
        plot_id: fd.get('plot_id'), season: state.season === 'ALL' ? '2027' : state.season,
        report_date: fd.get('report_date'), pest_name: fd.get('pest_name'),
        severity: fd.get('severity'), affected_trees: Number(fd.get('affected_trees') || 1), treatment_plan: fd.get('treatment_plan'),
      });
      showToast(res.message); closeModal('modal-pest'); e.target.reset(); await loadBootstrapData();
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById('form-edit-plot').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiCall(`/api/plots/${fd.get('plot_id')}`, 'PUT', {
        name: fd.get('name'), status: fd.get('status'), variety: fd.get('variety'),
        intercrop_variety: fd.get('intercrop_variety'), area_m2: Number(fd.get('area_m2')),
        planted_year: Number(fd.get('planted_year')), tree_count: Number(fd.get('tree_count')),
        intercrop_count: Number(fd.get('intercrop_count') || 0), moisture_percent: Number(fd.get('moisture_percent')),
        soil_ph: Number(fd.get('soil_ph')), notes: fd.get('notes'),
      });
      showToast(res.message); closeModal('modal-edit-plot'); await loadBootstrapData();
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById('form-supply').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiCall('/api/supplies', 'POST', {
        name: fd.get('name'), category: fd.get('category'), unit: fd.get('unit'),
        stock_quantity: Number(fd.get('stock_quantity')), min_threshold: Number(fd.get('min_threshold')), unit_price_vnd: Number(fd.get('unit_price_vnd')),
      });
      showToast(res.message); closeModal('modal-supply'); e.target.reset(); await loadBootstrapData();
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById('form-backup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiCall('/api/snapshots', 'POST', { custom_period: fd.get('custom_period'), note: fd.get('note') });
      showToast(res.message); closeModal('modal-backup'); await loadBootstrapData();
    } catch (err) { showToast(err.message, true); }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  state.farm3d = new Farm3DEngine(
    document.getElementById('farm-3d-container'),
    document.getElementById('labels-3d-layer'),
    { onSelectPlot: (p) => renderPlotInspectorDrawer(p) }
  );
  bindUiEvents();
  await loadBootstrapData(false);
});
