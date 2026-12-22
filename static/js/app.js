// ============================================================================
// MAIN FRONTEND CONTROLLER — HỆ THỐNG QUẢN LÝ TRANG TRẠI THÔNG MINH 3D
// Đồng bộ dữ liệu thời gian thực giữa Mô hình 3D, KPI, Bộ lọc Mùa vụ,
// Nhật ký canh tác, Vật tư, Thu hoạch, Cảnh báo sâu bệnh & Sao lưu Snapshot.
// ============================================================================

import { Farm3DEngine } from '/static/js/farm3d.js?v=2.1';

const STATUS_LABELS = {
  HEALTHY: 'Đang phát triển tốt',
  NEEDS_CARE: 'Cần tưới nước / Bón phân',
  HARVESTING: 'Đang thu hoạch',
  PEST_ALERT: 'Cảnh báo sâu bệnh',
};

const ACTIVITY_LABELS = {
  IRRIGATION: '💧 Tưới nước',
  FERTILIZING: '🌱 Bón phân',
  PEST_CONTROL: '🛡️ Phun BVTV / Sinh học',
  PRUNING: '✂️ Cắt tỉa cành',
  WEEDING: '🌿 Làm cỏ / Vệ sinh',
};

const CROP_TYPE_LABELS = {
  COFFEE_OLD: '☕ Khu cà già (trồng lâu năm)',
  COFFEE_MID: '☕ Khu cà trung (dưới 10 năm)',
  COFFEE_YOUNG: '🌱 Khu cà nhỏ (dưới 6 năm)',
  COFFEE: '☕ Cà phê chuyên canh',
  PEPPER: '🌶️ Hồ tiêu chuyên canh',
  INTERCROP: '🌳 Khu vực xen canh',
};

const TAB_TITLES = {
  'tab-overview': 'Bản Sao Số 3D Trang Trại & Điều Hành Trực Quan',
  'tab-plots': 'Quản Lý Phân Khu Lô Đất, Cây Trồng & Lịch Sử Cải Tạo Đất',
  'tab-care': 'Nhật Ký Canh Tác, Tồn Kho Vật Tư & Chi Phí Theo Lô',
  'tab-harvest': 'Quản Lý Thu Hoạch, Năng Suất & Phân Tích Lợi Nhuận',
  'tab-pests': 'Giám Sát Dịch Hại & Cảnh Báo Sâu Bệnh Trực Tuyến',
  'tab-snapshots': 'Quản Trị Phiên Bản, Sao Lưu Snapshot & Lịch Sử Hệ Thống',
};

const state = {
  season: '2026-2027',
  month: 'ALL',
  activeTab: 'tab-overview',
  selectedPlotId: null,
  carePlotFilter: 'ALL',
  data: null,
  farm3d: null,
  profitChart: null,
  yieldChart: null,
};

function fmtVnd(val) {
  const num = Number(val || 0);
  return new Intl.NumberFormat('vi-VN').format(Math.round(num)) + ' ₫';
}

function fmtNum(val) {
  return new Intl.NumberFormat('vi-VN').format(Number(val || 0));
}

function todayStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function showToast(msg, isError = false) {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

async function apiCall(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body !== null) {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.detail || json.message || `Lỗi HTTP ${res.status}`);
  }
  return json;
}

function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.add('open');
}

function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.remove('open');
}

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === tabId);
  });
  const heading = document.getElementById('page-heading');
  if (heading && TAB_TITLES[tabId]) {
    heading.textContent = TAB_TITLES[tabId];
  }
  if (tabId === 'tab-overview' && state.farm3d) {
    setTimeout(() => state.farm3d.handleResize(), 40);
  }
  if (tabId === 'tab-harvest') {
    setTimeout(() => renderCharts(), 50);
  }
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
    renderCareAndSuppliesTab();
    renderHarvestTab();
    renderPestsTab();
    renderSnapshotsTab();
    renderGpsReferenceTable();

    if (state.farm3d) {
      state.farm3d.buildFarmScene(data);
      if (preserveSelection && state.selectedPlotId) {
        const stillExists = data.plots.find(p => p.id === state.selectedPlotId);
        if (stillExists) {
          state.farm3d.selectPlot(state.selectedPlotId, false);
        }
      }
    }

    if (state.activeTab === 'tab-harvest') {
      renderCharts();
    }

    window.__APP_READY__ = true;
  } catch (err) {
    console.error('Lỗi tải dữ liệu trang trại:', err);
    showToast(`Không thể tải dữ liệu: ${err.message}`, true);
  }
}

function renderKpisAndBadges() {
  const { kpis, farm_meta, snapshots } = state.data;
  document.getElementById('sidebar-total-area').textContent = `${kpis.farm_total_area_ha} ha`;
  document.getElementById('badge-plots-count').textContent = String(state.data.plots.length);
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
    `Canh tác ${kpis.cultivated_area_ha} ha (đã bán ${kpis.sold_area_ha || 0.25} ha) • ${fmtNum(kpis.main_trees)} cà phê + ${fmtNum(kpis.intercrop_trees)} cau`;

  document.getElementById('kpi-revenue').textContent = fmtVnd(kpis.season_revenue_vnd);
  document.getElementById('kpi-yield-sub').textContent =
    `Nhân/xen canh: ${fmtNum(kpis.coffee_and_intercrop_dry_kg)} kg • Tiêu khô: ${fmtNum(kpis.pepper_dry_kg)} kg`;

  document.getElementById('kpi-cost').textContent = fmtVnd(kpis.season_cost_vnd);

  const profitEl = document.getElementById('kpi-profit');
  profitEl.textContent = fmtVnd(kpis.season_profit_vnd);
  profitEl.className = `kpi-value ${kpis.season_profit_vnd >= 0 ? 'emerald' : 'danger'}`;

  const margin = kpis.season_revenue_vnd > 0
    ? Math.round((kpis.season_profit_vnd / kpis.season_revenue_vnd) * 100)
    : 0;
  document.getElementById('kpi-margin-sub').textContent =
    `Tỷ suất lợi nhuận ròng: ${margin}% (${state.season === 'ALL' ? 'Tất cả vụ' : 'Vụ ' + state.season})`;

  const totalAlerts = kpis.open_pest_alerts + kpis.low_stock_supplies;
  const alertEl = document.getElementById('kpi-alerts');
  alertEl.textContent = totalAlerts > 0 ? `${totalAlerts} cần chú ý` : 'An toàn 100%';
  alertEl.className = `kpi-value ${kpis.open_pest_alerts > 0 ? 'danger' : (totalAlerts > 0 ? 'amber' : 'emerald')}`;
  document.getElementById('kpi-alerts-sub').textContent =
    `${kpis.open_pest_alerts} ổ sâu bệnh mở • ${kpis.low_stock_supplies} vật tư chạm ngưỡng`;
}

function populateFormSelects() {
  const plots = state.data.plots || [];
  const supplies = state.data.supplies || [];

  const plotOptionsHtml = plots
    .map(p => `<option value="${p.id}">${p.code} — ${p.name} (${p.area_ha} ha)</option>`)
    .join('');

  ['care-plot-select', 'harvest-plot-select', 'pest-plot-select'].forEach(selId => {
    const el = document.getElementById(selId);
    if (el) {
      el.innerHTML = plotOptionsHtml;
      if (state.selectedPlotId) el.value = state.selectedPlotId;
    }
  });

  const filterPlotEl = document.getElementById('care-filter-plot');
  if (filterPlotEl) {
    const prev = state.carePlotFilter;
    filterPlotEl.innerHTML = `<option value="ALL">Tất cả lô đất</option>` + plotOptionsHtml;
    filterPlotEl.value = prev;
  }

  const supEl = document.getElementById('care-supply-select');
  if (supEl) {
    supEl.innerHTML = `<option value="">-- Không sử dụng vật tư kho --</option>` +
      supplies.map(s =>
        `<option value="${s.id}">${s.name} (Tồn: ${fmtNum(s.stock_quantity)} ${s.unit} • ${fmtVnd(s.unit_price_vnd)}/${s.unit})</option>`
      ).join('');
  }
}

function renderHudPlotPills() {
  const box = document.getElementById('hud-plot-pills');
  if (!box) return;
  box.innerHTML = (state.data.plots || []).map(p => `
    <button class="plot-pill-btn ${state.selectedPlotId === p.id ? 'active' : ''}" data-pill-plot="${p.id}">
      <span class="status-dot ${p.status}"></span>
      <span>${p.code}: ${p.name}</span>
    </button>
  `).join('');

  box.querySelectorAll('[data-pill-plot]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.pillPlot;
      state.farm3d?.selectPlot(pid, true);
    });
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

  document.getElementById('drawer-plot-badge').innerHTML =
    `<span class="badge ${plot.status}"><span class="status-dot ${plot.status}"></span>${STATUS_LABELS[plot.status] || plot.status}</span>`;
  document.getElementById('drawer-plot-name').textContent = `${plot.code} — ${plot.name}`;
  document.getElementById('drawer-plot-variety').textContent =
    plot.intercrop_variety
      ? `${plot.variety} • Xen canh: ${plot.intercrop_variety}`
      : plot.variety;

  const pestHtml = plot.open_pests && plot.open_pests.length > 0
    ? `<div style="background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.4);padding:9px 11px;border-radius:8px;font-size:12px;">
        <strong style="color:#fca5a5;">🚨 Cảnh báo sâu bệnh đang mở (${plot.open_pests.length}):</strong>
        ${plot.open_pests.map(pr => `<div style="margin-top:4px;color:#fee2e2;">• ${pr.pest_name} (${pr.affected_trees} cây) — <em>${pr.treatment_plan}</em></div>`).join('')}
      </div>`
    : `<div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.25);padding:8px 10px;border-radius:8px;font-size:12px;color:#a7f3d0;">
        ✅ Không có ổ dịch hại mở trên lô này.
      </div>`;

  const logsHtml = plot.recent_logs && plot.recent_logs.length > 0
    ? plot.recent_logs.slice(0, 3).map(l => `
        <div style="padding:7px 0;border-bottom:1px solid rgba(16,185,129,0.12);font-size:12px;">
          <div style="display:flex;justify-content:space-between;font-weight:600;">
            <span>${ACTIVITY_LABELS[l.activity_type] || l.activity_type}</span>
            <span style="color:var(--text-dim);">${l.log_date}</span>
          </div>
          <div style="color:#d1fae5;margin-top:2px;">${l.title}</div>
          <div style="color:#fbbf24;font-size:11px;margin-top:2px;">Chi phí: ${fmtVnd(l.total_cost_vnd)}</div>
        </div>
      `).join('')
    : `<div style="font-size:12px;color:var(--text-dim);">Chưa có nhật ký trong kỳ lọc.</div>`;

  document.getElementById('drawer-body-content').innerHTML = `
    <div class="drawer-metrics-grid">
      <div class="metric-mini"><span>Diện tích lô</span><strong>${fmtNum(plot.area_m2)} m² (${plot.area_ha} ha)</strong></div>
      <div class="metric-mini"><span>Năm trồng / Tuổi cây</span><strong>${plot.planted_year} (${plot.age_years} năm tuổi)</strong></div>
      <div class="metric-mini"><span>Số lượng cây trồng</span><strong>${fmtNum(plot.tree_count)} gốc${plot.intercrop_count ? ` + ${plot.intercrop_count} xen` : ''}</strong></div>
      <div class="metric-mini"><span>Mật độ quy đổi</span><strong>${fmtNum(plot.density_per_ha)} cây/ha</strong></div>
      <div class="metric-mini"><span>Độ ẩm &amp; pH đất</span><strong>Ẩm ${plot.moisture_percent}% • pH ${plot.soil_ph}</strong></div>
      <div class="metric-mini"><span>Cao độ &amp; độ dốc đồi</span><strong>${Math.round(plot.elevation_m || 695)} m • Dốc ${plot.slope_percent || 11.5}%</strong></div>
      <div class="metric-mini"><span>Hệ thống tưới</span><strong>${plot.irrigation_mode || 'Tưới tiêu chuẩn'}</strong></div>
      <div class="metric-mini"><span>Doanh thu kỳ lọc</span><strong style="color:var(--emerald-400);">${fmtVnd(plot.season_revenue_vnd)}</strong></div>
      <div class="metric-mini"><span>Chi phí kỳ lọc</span><strong style="color:#fbbf24;">${fmtVnd(plot.season_cost_vnd)}</strong></div>
    </div>

    ${pestHtml}

    <div>
      <div style="font-size:12px;font-weight:700;color:var(--text-secondary);margin-bottom:4px;">📋 Lịch sử chăm sóc gần nhất</div>
      ${logsHtml}
    </div>

    <div style="font-size:12px;color:var(--text-dim);background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;">
      <strong>Ghi chú nông học:</strong> ${plot.notes || 'Không có ghi chú.'}
    </div>
  `;

  drawer.classList.add('open');
}

function renderPlotsTab() {
  const box = document.getElementById('plots-cards-container');
  if (!box) return;

  box.innerHTML = (state.data.plots || []).map(p => {
    const soilHtml = (p.soil_history || []).map(sh => `
      <div style="font-size:12px;padding:6px 8px;background:rgba(255,255,255,0.03);border-radius:6px;margin-top:5px;">
        <div style="display:flex;justify-content:space-between;color:var(--text-secondary);font-weight:600;">
          <span>📅 ${sh.action_date} • pH đạt ${sh.soil_ph_after}</span>
          <span>${fmtVnd(sh.cost_vnd)}</span>
        </div>
        <div style="color:#d1fae5;margin-top:2px;">${sh.action}</div>
      </div>
    `).join('') || '<div style="font-size:12px;color:var(--text-dim);">Chưa có dữ liệu cải tạo đất.</div>';

    return `
      <div class="plot-manage-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div style="font-size:11.5px;color:var(--emerald-400);font-weight:700;">${CROP_TYPE_LABELS[p.crop_type] || p.crop_type}</div>
            <h3 style="font-size:16px;margin-top:2px;">${p.code} — ${p.name}</h3>
            <div style="font-size:12.5px;color:var(--text-dim);">
              Giống chính: <strong style="color:#fff;">${p.variety}</strong>
              ${p.intercrop_variety ? ` • Xen canh: <strong style="color:#a7f3d0;">${p.intercrop_variety} (${p.intercrop_count} cây)</strong>` : ''}
            </div>
          </div>
          <span class="badge ${p.status}">${STATUS_LABELS[p.status] || p.status}</span>
        </div>

        <div class="drawer-metrics-grid" style="grid-template-columns: repeat(4, 1fr);">
          <div class="metric-mini"><span>Diện tích</span><strong>${p.area_ha} ha</strong></div>
          <div class="metric-mini"><span>Cao độ / Dốc</span><strong>${Math.round(p.elevation_m || 695)}m (${p.slope_percent || 11}%)</strong></div>
          <div class="metric-mini"><span>Năm trồng</span><strong>${p.planted_year} (${p.age_years}t)</strong></div>
          <div class="metric-mini"><span>Ẩm / pH đất</span><strong>${p.moisture_percent}% / ${p.soil_ph}</strong></div>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:700;color:var(--text-secondary);">🌱 Lịch sử cải tạo đất đỏ Bazan</span>
            <button class="btn btn-secondary btn-sm" data-add-soil="${p.id}">+ Ghi cải tạo đất</button>
          </div>
          ${soilHtml}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid rgba(16,185,129,0.12);">
          <span style="font-size:12px;color:var(--text-dim);">Lợi nhuận lô kỳ này: <strong style="color:var(--emerald-400);">${fmtVnd(p.season_profit_vnd)}</strong></span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-secondary btn-sm" data-focus-3d="${p.id}">🗺️ Xem trên 3D</button>
            <button class="btn btn-primary btn-sm" data-edit-plot="${p.id}">✏️ Chỉnh sửa lô</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  box.querySelectorAll('[data-edit-plot]').forEach(btn => {
    btn.addEventListener('click', () => openEditPlotModal(btn.dataset.editPlot));
  });

  box.querySelectorAll('[data-add-soil]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('soil-plot-id').value = btn.dataset.addSoil;
      document.getElementById('soil-date-input').value = todayStr();
      openModal('modal-soil');
    });
  });

  box.querySelectorAll('[data-focus-3d]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.focus3d;
      switchTab('tab-overview');
      setTimeout(() => state.farm3d?.selectPlot(pid, true), 80);
    });
  });
}

function renderCareAndSuppliesTab() {
  const logsTbody = document.getElementById('care-logs-tbody');
  const logs = (state.data.care_logs || []).filter(
    l => state.carePlotFilter === 'ALL' || l.plot_id === state.carePlotFilter
  );

  if (logsTbody) {
    logsTbody.innerHTML = logs.map(l => `
      <tr>
        <td style="white-space:nowrap;">${l.log_date}<div style="font-size:11px;color:var(--text-dim);">Vụ ${l.season}</div></td>
        <td><strong>${l.plot_code}</strong><div style="font-size:11.5px;color:var(--text-dim);">${l.plot_name}</div></td>
        <td>
          <span style="font-weight:600;color:var(--text-secondary);">${ACTIVITY_LABELS[l.activity_type] || l.activity_type}</span>
          <div style="font-size:12px;">${l.title}</div>
        </td>
        <td>
          ${l.supply_name
            ? `${l.supply_name}<div style="font-size:11.5px;color:var(--text-dim);">${fmtNum(l.supply_qty)} ${l.supply_unit} (${fmtVnd(l.supply_cost_vnd)})</div>`
            : '<span style="color:var(--text-dim);">Nhân công trực tiếp</span>'}
        </td>
        <td>
          <strong style="color:#fbbf24;">${fmtVnd(l.total_cost_vnd)}</strong>
          <div style="font-size:11px;color:var(--text-dim);">Công: ${fmtVnd(l.labor_cost_vnd)}</div>
        </td>
        <td>
          <button class="btn btn-danger btn-sm" data-del-care="${l.id}" title="Xóa & hoàn kho">✕</button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:22px;">Không có nhật ký canh tác trong bộ lọc hiện tại.</td></tr>`;

    logsTbody.querySelectorAll('[data-del-care]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const res = await apiCall(`/api/care-logs/${btn.dataset.delCare}`, 'DELETE');
          showToast(res.message);
          await loadBootstrapData();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  // Kho vật tư
  const supBox = document.getElementById('supplies-list-container');
  if (supBox) {
    supBox.innerHTML = (state.data.supplies || []).map(s => {
      const ratio = Math.min(100, Math.round((s.stock_quantity / Math.max(s.min_threshold * 3, 1)) * 100));
      return `
        <div style="background:var(--bg-card);border:1px solid ${s.is_low_stock ? 'rgba(239,68,68,0.5)' : 'var(--border-subtle)'};padding:11px 13px;border-radius:10px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <strong style="font-size:13.5px;">${s.name}</strong>
              <div style="font-size:11.5px;color:var(--text-dim);">Đơn giá: ${fmtVnd(s.unit_price_vnd)} / ${s.unit} • Ngưỡng tối thiểu: ${fmtNum(s.min_threshold)} ${s.unit}</div>
            </div>
            <button class="btn btn-secondary btn-sm" data-restock-id="${s.id}" data-restock-step="${s.unit === 'kg' ? 200 : 20}">
              + Nhập ${s.unit === 'kg' ? '200' : '20'} ${s.unit}
            </button>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:6px;">
            <span>Tồn kho hiện tại: <strong style="color:${s.is_low_stock ? '#f87171' : 'var(--emerald-400)'};">${fmtNum(s.stock_quantity)} ${s.unit}</strong></span>
            ${s.is_low_stock ? '<span style="color:#f87171;font-weight:700;">⚠️ Sắp hết hàng</span>' : '<span style="color:var(--text-dim);">Đủ dùng</span>'}
          </div>
          <div class="stock-bar-bg">
            <div class="stock-bar-fill ${s.is_low_stock ? 'low' : ''}" style="width:${Math.max(6, ratio)}%;"></div>
          </div>
        </div>
      `;
    }).join('');

    supBox.querySelectorAll('[data-restock-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const added = Number(btn.dataset.restockStep || 100);
          const res = await apiCall(`/api/supplies/${btn.dataset.restockId}/restock`, 'POST', { added_quantity: added });
          showToast(res.message);
          await loadBootstrapData();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }
}

function renderHarvestTab() {
  const tbody = document.getElementById('harvest-tbody');
  if (!tbody) return;

  const list = state.data.harvests || [];
  tbody.innerHTML = list.map(h => `
    <tr>
      <td>${h.harvest_date}</td>
      <td><strong>${h.plot_code}</strong> — ${h.plot_name}</td>
      <td>${h.season}</td>
      <td>${h.product_form}<div style="font-size:11px;color:var(--text-dim);">${h.quality_note || ''}</div></td>
      <td>${fmtNum(h.fresh_weight_kg)} kg</td>
      <td><strong style="color:var(--text-secondary);">${fmtNum(h.dry_weight_kg)} kg</strong></td>
      <td>${fmtVnd(h.unit_price_vnd)}</td>
      <td><strong style="color:var(--emerald-400);">${fmtVnd(h.revenue_vnd)}</strong></td>
      <td><button class="btn btn-danger btn-sm" data-del-harv="${h.id}">✕</button></td>
    </tr>
  `).join('') || `<tr><td colspan="9" style="text-align:center;color:var(--text-dim);padding:22px;">Chưa có dữ liệu thu hoạch trong kỳ lọc.</td></tr>`;

  tbody.querySelectorAll('[data-del-harv]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiCall(`/api/harvests/${btn.dataset.delHarv}`, 'DELETE');
        showToast(res.message);
        await loadBootstrapData();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });
}

function renderCharts() {
  if (!window.Chart || !state.data) return;
  const plots = state.data.plots || [];
  const labels = plots.map(p => `${p.code} (${p.area_ha}ha)`);

  const ctxProfit = document.getElementById('chart-profit-by-plot');
  if (ctxProfit) {
    if (state.profitChart) state.profitChart.destroy();
    state.profitChart = new window.Chart(ctxProfit, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Doanh thu (Triệu ₫)',
            data: plots.map(p => +(p.season_revenue_vnd / 1e6).toFixed(2)),
            backgroundColor: 'rgba(16, 185, 129, 0.78)',
            borderRadius: 6,
          },
          {
            label: 'Chi phí (Triệu ₫)',
            data: plots.map(p => +(p.season_cost_vnd / 1e6).toFixed(2)),
            backgroundColor: 'rgba(245, 158, 11, 0.82)',
            borderRadius: 6,
          },
          {
            label: 'Lợi nhuận ròng (Triệu ₫)',
            data: plots.map(p => +(p.season_profit_vnd / 1e6).toFixed(2)),
            backgroundColor: 'rgba(59, 130, 246, 0.82)',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#d1fae5' } },
        },
        scales: {
          x: { ticks: { color: '#a7f3d0' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#a7f3d0' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        },
      },
    });
  }

  const ctxYield = document.getElementById('chart-yield-by-plot');
  if (ctxYield) {
    if (state.yieldChart) state.yieldChart.destroy();
    state.yieldChart = new window.Chart(ctxYield, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Sản lượng Tươi (kg)',
            data: plots.map(p => p.season_fresh_kg),
            backgroundColor: 'rgba(52, 211, 153, 0.45)',
            borderColor: '#34d399',
            borderWidth: 1,
            borderRadius: 6,
          },
          {
            label: 'Sản lượng Nhân / Tiêu Khô (kg)',
            data: plots.map(p => p.season_dry_kg),
            backgroundColor: 'rgba(139, 92, 246, 0.82)',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#d1fae5' } },
        },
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
  const list = state.data.pest_reports || [];

  tbody.innerHTML = list.map(pr => `
    <tr>
      <td>${pr.report_date}</td>
      <td><strong>${pr.plot_code}</strong> — ${pr.plot_name}</td>
      <td><strong>${pr.pest_name}</strong></td>
      <td>
        <span class="badge ${pr.severity === 'HIGH' ? 'PEST_ALERT' : (pr.severity === 'MEDIUM' ? 'NEEDS_CARE' : 'HARVESTING')}">
          ${pr.severity}
        </span>
      </td>
      <td>${pr.affected_trees} cây/trụ</td>
      <td style="max-width:290px;font-size:12px;color:#d1fae5;">${pr.treatment_plan}</td>
      <td>
        ${pr.status === 'OPEN'
          ? '<span class="badge PEST_ALERT">Đang cảnh báo 3D</span>'
          : '<span class="badge HEALTHY">Đã xử lý dứt điểm</span>'}
      </td>
      <td>
        ${pr.status === 'OPEN'
          ? `<button class="btn btn-primary btn-sm" data-resolve-pest="${pr.id}">✔ Xác nhận đã xử lý</button>`
          : `<button class="btn btn-secondary btn-sm" data-view-pest-3d="${pr.plot_id}">Xem 3D</button>`}
      </td>
    </tr>
  `).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:22px;">Không có báo cáo sâu bệnh nào.</td></tr>`;

  tbody.querySelectorAll('[data-resolve-pest]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiCall(`/api/pest-reports/${btn.dataset.resolvePest}/resolve`, 'PUT');
        showToast(res.message);
        await loadBootstrapData();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  tbody.querySelectorAll('[data-view-pest-3d]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab('tab-overview');
      setTimeout(() => state.farm3d?.selectPlot(btn.dataset.viewPest3d, true), 80);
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
          <td style="font-size:12px;color:var(--text-dim);">
            ${s.plots_count || 5} lô • ${s.care_logs_count || 0} nhật ký • ${s.harvests_count || 0} đợt thu • DT: ${fmtVnd(s.total_revenue_vnd)}
          </td>
          <td style="white-space:nowrap;">
            <button class="btn btn-amber btn-sm" data-restore-snap="${sn.id}">↺ Khôi phục</button>
            <a class="btn btn-secondary btn-sm" href="/api/snapshots/${sn.id}/download" style="text-decoration:none;">⬇ JSON</a>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-restore-snap]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const res = await apiCall(`/api/snapshots/${btn.dataset.restoreSnap}/restore`, 'POST');
          showToast(res.message);
          await loadBootstrapData();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  const clEl = document.getElementById('changelog-viewer');
  if (clEl) clEl.textContent = state.data.changelog_md || '';

  const agEl = document.getElementById('agents-viewer');
  if (agEl) agEl.textContent = state.data.agents_md || '';
}

function renderGpsReferenceTable() {
  const tbody = document.getElementById('gps-vertices-tbody');
  if (!tbody || !state.data) return;
  tbody.innerHTML = (state.data.boundary_vertices_27 || []).map(v => `
    <tr>
      <td><strong>Mốc ${v.id}</strong></td>
      <td><code>(${v.x}m, ${v.z}m)</code></td>
      <td><strong style="color:#fde68a;">${String(v.edge_m).replace('.', ',')} m</strong></td>
      <td style="font-size:11.5px;color:var(--text-dim);">${v.note || ''}</td>
    </tr>
  `).join('');
}

function openEditPlotModal(plotId) {
  const plot = (state.data?.plots || []).find(p => p.id === plotId);
  if (!plot) return;
  document.getElementById('edit-plot-id').value = plot.id;
  document.getElementById('edit-plot-name').value = plot.name;
  document.getElementById('edit-plot-status').value = plot.status;
  document.getElementById('edit-plot-variety').value = plot.variety;
  document.getElementById('edit-plot-intercrop').value = plot.intercrop_variety || '';
  document.getElementById('edit-plot-area').value = plot.area_m2;
  document.getElementById('edit-plot-year').value = plot.planted_year;
  document.getElementById('edit-plot-trees').value = plot.tree_count;
  document.getElementById('edit-plot-intercrop-count').value = plot.intercrop_count || 0;
  document.getElementById('edit-plot-moisture').value = plot.moisture_percent;
  document.getElementById('edit-plot-ph').value = plot.soil_ph;
  document.getElementById('edit-plot-irrigation').value = plot.irrigation_mode || '';
  document.getElementById('edit-plot-notes').value = plot.notes || '';
  openModal('modal-edit-plot');
}

function openQuickCareModal(preselectPlotId = null) {
  populateFormSelects();
  document.getElementById('care-date-input').value = todayStr();
  if (preselectPlotId) {
    document.getElementById('care-plot-select').value = preselectPlotId;
  }
  openModal('modal-care');
}

function openQuickHarvestModal(preselectPlotId = null) {
  populateFormSelects();
  document.getElementById('harvest-date-input').value = todayStr();
  if (preselectPlotId) {
    document.getElementById('harvest-plot-select').value = preselectPlotId;
  }
  openModal('modal-harvest');
}

function openQuickPestModal(preselectPlotId = null) {
  populateFormSelects();
  document.getElementById('pest-date-input').value = todayStr();
  if (preselectPlotId) {
    document.getElementById('pest-plot-select').value = preselectPlotId;
  }
  openModal('modal-pest');
}

function bindUiEvents() {
  // Left Sidebar Navigation
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Global Synchronized Filters
  document.getElementById('filter-season').addEventListener('change', (e) => {
    state.season = e.target.value;
    loadBootstrapData();
  });

  document.getElementById('filter-month').addEventListener('change', (e) => {
    state.month = e.target.value;
    loadBootstrapData();
  });

  document.getElementById('care-filter-plot').addEventListener('change', (e) => {
    state.carePlotFilter = e.target.value;
    renderCareAndSuppliesTab();
  });

  // 3D HUD Toolbar Buttons
  const btnIso = document.getElementById('btn-view-iso');
  const btnSlope = document.getElementById('btn-view-slope');
  const btnTop = document.getElementById('btn-view-top');
  const setActiveViewBtn = (activeEl) => {
    [btnIso, btnSlope, btnTop].forEach(el => el?.classList.toggle('active', el === activeEl));
  };
  btnIso.addEventListener('click', () => {
    setActiveViewBtn(btnIso);
    state.farm3d?.setViewMode('DEFAULT');
  });
  btnSlope?.addEventListener('click', () => {
    setActiveViewBtn(btnSlope);
    state.farm3d?.setViewMode('SLOPE');
  });
  btnTop.addEventListener('click', () => {
    setActiveViewBtn(btnTop);
    state.farm3d?.setViewMode('TOP');
  });

  const btnContours = document.getElementById('btn-toggle-contours');
  btnContours?.addEventListener('click', () => {
    const next = !state.farm3d.showContours;
    state.farm3d.setContoursVisible(next);
    btnContours.classList.toggle('active', next);
  });

  const btnGps = document.getElementById('btn-toggle-gps');
  btnGps.addEventListener('click', () => {
    const next = !state.farm3d.showGpsMarkers;
    state.farm3d.setGpsMarkersVisible(next);
    btnGps.classList.toggle('active', next);
  });

  const btnLabels = document.getElementById('btn-toggle-labels');
  btnLabels.addEventListener('click', () => {
    const next = !state.farm3d.showPlotLabels;
    state.farm3d.setPlotLabelsVisible(next);
    btnLabels.classList.toggle('active', next);
  });

  // Plot Inspector Drawer Buttons
  document.getElementById('btn-close-drawer').addEventListener('click', () => {
    state.farm3d?.selectPlot(null);
  });
  document.getElementById('btn-drawer-care').addEventListener('click', () => openQuickCareModal(state.selectedPlotId));
  document.getElementById('btn-drawer-harvest').addEventListener('click', () => openQuickHarvestModal(state.selectedPlotId));
  document.getElementById('btn-drawer-pest').addEventListener('click', () => openQuickPestModal(state.selectedPlotId));
  document.getElementById('btn-drawer-edit').addEventListener('click', () => {
    if (state.selectedPlotId) openEditPlotModal(state.selectedPlotId);
  });

  // Floating Quick Action Shortcuts Bar (1 chạm cố định)
  document.getElementById('qa-btn-care').addEventListener('click', () => openQuickCareModal(state.selectedPlotId));
  document.getElementById('qa-btn-harvest').addEventListener('click', () => openQuickHarvestModal(state.selectedPlotId));
  document.getElementById('qa-btn-pest').addEventListener('click', () => openQuickPestModal(state.selectedPlotId));
  document.getElementById('qa-btn-backup').addEventListener('click', () => {
    const now = new Date();
    document.getElementById('backup-period-input').value = `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
    openModal('modal-backup');
  });
  document.getElementById('qa-btn-reset3d').addEventListener('click', () => {
    if (state.activeTab !== 'tab-overview') switchTab('tab-overview');
    setActiveViewBtn(btnIso);
    state.farm3d?.selectPlot(null);
    state.farm3d?.resetDefaultView();
    showToast('Đã đưa mô hình 3D về góc nghiêng sườn đồi mặc định.');
  });

  // Tab Action Buttons
  document.getElementById('btn-tab-add-care').addEventListener('click', () => openQuickCareModal(state.selectedPlotId));
  document.getElementById('btn-tab-add-harvest').addEventListener('click', () => openQuickHarvestModal(state.selectedPlotId));
  document.getElementById('btn-tab-add-pest').addEventListener('click', () => openQuickPestModal(state.selectedPlotId));
  document.getElementById('btn-add-supply').addEventListener('click', () => openModal('modal-supply'));
  document.getElementById('btn-tab-create-snapshot').addEventListener('click', () => openModal('modal-backup'));
  document.getElementById('btn-open-gps-photo').addEventListener('click', () => openModal('modal-gps-photo'));

  // Close Modal Handlers
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.remove('open');
    });
  });

  // Form Submissions
  document.getElementById('form-care').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      plot_id: fd.get('plot_id'),
      season: fd.get('season'),
      log_date: fd.get('log_date'),
      activity_type: fd.get('activity_type'),
      title: fd.get('title'),
      supply_id: fd.get('supply_id') || null,
      supply_qty: Number(fd.get('supply_qty') || 0),
      labor_cost_vnd: Number(fd.get('labor_cost_vnd') || 0),
      performer: fd.get('performer'),
      update_plot_status: fd.get('update_plot_status') || null,
    };
    try {
      const res = await apiCall('/api/care-logs', 'POST', payload);
      showToast(res.message);
      closeModal('modal-care');
      e.target.reset();
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-harvest').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      plot_id: fd.get('plot_id'),
      season: fd.get('season'),
      harvest_date: fd.get('harvest_date'),
      crop_category: fd.get('crop_category'),
      product_form: fd.get('product_form'),
      fresh_weight_kg: Number(fd.get('fresh_weight_kg') || 0),
      dry_weight_kg: Number(fd.get('dry_weight_kg') || 0),
      unit_price_vnd: Number(fd.get('unit_price_vnd') || 0),
      quality_note: fd.get('quality_note'),
    };
    try {
      const res = await apiCall('/api/harvests', 'POST', payload);
      showToast(res.message);
      closeModal('modal-harvest');
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-pest').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      plot_id: fd.get('plot_id'),
      season: state.season === 'ALL' ? '2026-2027' : state.season,
      report_date: fd.get('report_date'),
      pest_name: fd.get('pest_name'),
      severity: fd.get('severity'),
      affected_trees: Number(fd.get('affected_trees') || 1),
      treatment_plan: fd.get('treatment_plan'),
    };
    try {
      const res = await apiCall('/api/pest-reports', 'POST', payload);
      showToast(res.message);
      closeModal('modal-pest');
      e.target.reset();
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-edit-plot').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const plotId = fd.get('plot_id');
    const payload = {
      name: fd.get('name'),
      status: fd.get('status'),
      variety: fd.get('variety'),
      intercrop_variety: fd.get('intercrop_variety'),
      area_m2: Number(fd.get('area_m2')),
      planted_year: Number(fd.get('planted_year')),
      tree_count: Number(fd.get('tree_count')),
      intercrop_count: Number(fd.get('intercrop_count') || 0),
      moisture_percent: Number(fd.get('moisture_percent')),
      soil_ph: Number(fd.get('soil_ph')),
      irrigation_mode: fd.get('irrigation_mode'),
      notes: fd.get('notes'),
    };
    try {
      const res = await apiCall(`/api/plots/${plotId}`, 'PUT', payload);
      showToast(res.message);
      closeModal('modal-edit-plot');
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-soil').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const plotId = fd.get('plot_id');
    const payload = {
      action_date: fd.get('action_date'),
      action: fd.get('action'),
      soil_ph_after: Number(fd.get('soil_ph_after')),
      cost_vnd: Number(fd.get('cost_vnd') || 0),
    };
    try {
      const res = await apiCall(`/api/plots/${plotId}/soil-history`, 'POST', payload);
      showToast(res.message);
      closeModal('modal-soil');
      e.target.reset();
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-supply').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      name: fd.get('name'),
      category: fd.get('category'),
      unit: fd.get('unit'),
      stock_quantity: Number(fd.get('stock_quantity')),
      min_threshold: Number(fd.get('min_threshold')),
      unit_price_vnd: Number(fd.get('unit_price_vnd')),
    };
    try {
      const res = await apiCall('/api/supplies', 'POST', payload);
      showToast(res.message);
      closeModal('modal-supply');
      e.target.reset();
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('form-backup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      custom_period: fd.get('custom_period'),
      note: fd.get('note'),
    };
    try {
      const res = await apiCall('/api/snapshots', 'POST', payload);
      showToast(res.message);
      closeModal('modal-backup');
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const container3d = document.getElementById('farm-3d-container');
  const labelsLayer = document.getElementById('labels-3d-layer');

  state.farm3d = new Farm3DEngine(container3d, labelsLayer, {
    onSelectPlot: (plotData) => renderPlotInspectorDrawer(plotData),
  });

  bindUiEvents();
  await loadBootstrapData(false);
});
