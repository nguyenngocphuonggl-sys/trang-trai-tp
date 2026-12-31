// =========================================================================
// OVERVIEW 3D/5D ENHANCEMENT MODULE — TRANG TRẠI T&P v6.18.0
// - 1) Thu gọn 5 thẻ KPI thành 1 hàng (<= 66px) bấm xem chi tiết + Ẩn/Hiện KPI
// - 2) Mở rộng khung bản đồ 3D gốc (>= 75% màn hình) + nút Toàn màn hình + Vừa khung
// - 3) Thêm "💧 Thiết kế tưới" vẽ thẳng lên farm3d.scene (WebGL) VÀ canvas 2.5D fallback
// - 4) Thêm "🔄 Quay 180°" + chọn "Cây số" ngay trong thanh #walk-5d-panel gốc
// =========================================================================

import * as THREE from 'three';
import { FarmStreetView } from './streetview_2d.js?v=6.29.1';

// Đọc đơn giá vật tư tưới ĐỘNG trực tiếp từ estimation_norms trong CSDL (khớp 100% với tab Dự trù!)
// Khởi tạo mặc định: ống chính 18.000 ₫/m, ống nhánh PE 3.500 ₫/m, béc 8.500 ₫/cái.
function getUnitPrices() {
  const n = getData()?.estimation_norms || {};
  const mainBase = Number(n.main_pipe_price_vnd ?? 18000);
  const latBase = Number(n.lateral_pipe_price_vnd ?? 3500);
  const emBase = Number(n.emitter_price_vnd ?? 8500);
  return {
    PIPE_MAIN: { PVC: mainBase, HDPE: Math.round(mainBase * 1.25), PE: Math.round(mainBase * 0.78) },
    PIPE_BRANCH: { PVC: Math.round(latBase * 2.5), HDPE: Math.round(latBase * 3.2), PE: latBase },
    EMITTER: emBase,
    VALVE: 65000,
    PUMP: 6000000,
  };
}
const LS_KEY = 'tp_farm_irr_overlay_plans_v2';
const fmtVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + ' ₫';
const fmtNum = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0));

const DEFAULT_PLAN = {
  id: 'PA-1',
  name: 'PA1: Thiết kế tưới mới',
  pumps: [],
  valves: [],
  pipes: [],
  emitters: [],
};

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const hit = ((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function inferPlotIdAt(x, z) {
  const plots = getData()?.plots || [];
  for (const p of plots) {
    if (Array.isArray(p.polygon_xz) && p.polygon_xz.length >= 3 && pointInPoly(x, z, p.polygon_xz)) {
      return p.id;
    }
  }
  return null;
}

function getItemZone(item) {
  if (!item) return null;
  if (item.plotId && item.plotId !== 'ALL') return item.plotId;
  if (item.targetZone && item.targetZone !== 'ALL') return item.targetZone;
  if (typeof item.x === 'number' && typeof item.z === 'number') return inferPlotIdAt(item.x, item.z);
  if (Array.isArray(item.pts) && item.pts.length) {
    const mid = item.pts[Math.floor(item.pts.length / 2)];
    return inferPlotIdAt(mid[0], mid[1]);
  }
  return null;
}

const CROP_ZONES = new Set(['PEPPER', 'DURIAN', 'FRUIT', 'ARECA']);
const zoneCodes = {
  ALL: 'Tất cả',
  'LOT-CF-GIA': 'CF-GIA',
  'LOT-CF-TRUNG': 'CF-TRUNG',
  'LOT-CF-NHO': 'CF-NHO',
  PEPPER: 'Tiêu',
  DURIAN: 'Sầu riêng',
  FRUIT: 'Ăn trái',
  ARECA: 'Cau',
};

function getTargetTreesForZone(zoneId) {
  const f3d = getEngine();
  const data = getData() || {};
  const specials = data.special_trees || f3d?.specialTrees || [];
  const treeOv = data.tree_overrides || {};
  const out = [];
  if (zoneId === 'PEPPER') {
    if (f3d?.plotPepperPoints) {
      f3d.plotPepperPoints.forEach((arr, pid) => {
        (arr || []).forEach((pp, i) => {
          const ovI = treeOv[`PP:${pid}:${pp.rowNumber}:${pp.slotIndex ?? i}`] || {};
          if (ovI.status === 'REMOVED') return;
          out.push({ id: `PP-${pid}-${pp.rowNumber}-${i}`, plotId: 'PEPPER', hostPlotId: pid, x: pp.x, z: pp.z });
        });
      });
    }
    specials.filter(s => (s.type || '').toUpperCase() === 'PEPPER').forEach(s => {
      if ((treeOv[`CT:${s.id}`] || {}).status === 'REMOVED') return;
      out.push({ id: `SP-${s.id}`, plotId: 'PEPPER', hostPlotId: inferPlotIdAt(s.x, s.z), x: s.x, z: s.z });
    });
  } else if (zoneId === 'DURIAN') {
    specials.filter(s => (s.type || '').toUpperCase() === 'DURIAN').forEach(s => {
      if ((treeOv[`CT:${s.id}`] || {}).status === 'REMOVED') return;
      out.push({ id: `SP-${s.id}`, plotId: 'DURIAN', hostPlotId: inferPlotIdAt(s.x, s.z), x: s.x, z: s.z });
    });
  } else if (zoneId === 'FRUIT') {
    const fTypes = new Set(['MANGO', 'ORANGE', 'GUAVA', 'AVOCADO', 'JACKFRUIT', 'OTHER']);
    specials.filter(s => fTypes.has((s.type || 'OTHER').toUpperCase())).forEach(s => {
      if ((treeOv[`CT:${s.id}`] || {}).status === 'REMOVED') return;
      out.push({ id: `SP-${s.id}`, plotId: 'FRUIT', hostPlotId: inferPlotIdAt(s.x, s.z), x: s.x, z: s.z });
    });
  } else if (zoneId === 'ARECA') {
    (f3d?.arecaPoints || []).forEach(([x, z], i) => {
      const ovI = treeOv[`AR:${i}`] || {};
      if (ovI.status === 'REMOVED') return;
      const ax = ovI.x != null ? Number(ovI.x) : x, az = ovI.z != null ? Number(ovI.z) : z;
      out.push({ id: `AR-${i}`, plotId: 'ARECA', hostPlotId: inferPlotIdAt(ax, az), x: ax, z: az });
    });
    specials.filter(s => (s.type || '').toUpperCase() === 'ARECA').forEach(s => {
      if ((treeOv[`CT:${s.id}`] || {}).status === 'REMOVED') return;
      out.push({ id: `SP-${s.id}`, plotId: 'ARECA', hostPlotId: inferPlotIdAt(s.x, s.z), x: s.x, z: s.z });
    });
  } else {
    getAllCoffeePoints().forEach(t => {
      if (zoneId === 'ALL' || t.plotId === zoneId) out.push({ ...t, hostPlotId: t.plotId });
    });
  }
  return out;
}

function getPipeLength(pp) {
  let len = 0;
  const pts = pp?.pts || [];
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return len;
}

function splitRowSegmentsAroundYard(trees, isH, tPid, yard) {
  if (isH || tPid !== 'LOT-CF-NHO' || !yard?.center || !yard?.size || trees.length < 2) return [trees];
  // Mở rộng vùng chắn +/-4.2m để bắt trọn cả hàng H1 sát mép Tây (không chạy đè qua hiên/bồn rửa/vườn rau/kho!)
  const minX = yard.center.x - yard.size.width * 0.5 - 4.2;
  const maxX = yard.center.x + yard.size.width * 0.5 + 2.2;
  const minZ = yard.center.z - yard.size.depth * 0.5 - 8.5; // bao trọn cả Nhà kho phía Bắc sân cỏ
  const maxZ = yard.center.z + yard.size.depth * 0.5 + 2.5;
  const segs = [[]];
  for (let i = 0; i < trees.length; i++) {
    const cur = trees[i];
    if (i > 0) {
      const prev = trees[i - 1];
      const rx = (prev.x + cur.x) * 0.5;
      const inBoxX = rx >= minX && rx <= maxX;
      const crossesGap = inBoxX && prev.z <= maxZ && cur.z >= minZ && (cur.z - prev.z) > 10;
      const bigEmptyGap = (cur.z - prev.z) > 18;
      if (crossesGap || bigEmptyGap) segs.push([]);
    }
    segs[segs.length - 1].push(cur);
  }
  return segs.filter(s => s.length >= 1);
}

function getPlotHostIdsForCropZone(zoneId) {
  if (!CROP_ZONES.has(zoneId)) return new Set();
  const s = new Set();
  getTargetTreesForZone(zoneId).forEach(t => {
    const hp = t.hostPlotId || inferPlotIdAt(t.x, t.z);
    if (hp) s.add(hp);
  });
  return s;
}

function getSharedHeaderCoord(tPid, plot, fallbackPts = []) {
  const isH = (plot?.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';
  const allCoffee = getAllCoffeePoints().filter(t => t.plotId === tPid);
  const srcPts = allCoffee.length ? allCoffee : fallbackPts;
  if (!srcPts.length) return 0;
  if (isH) return Math.round((Math.max(...srcPts.map(t => t.x)) + 1.8) * 10) / 10;
  if (tPid === 'LOT-CF-TRUNG') return Math.round((Math.max(...srcPts.map(t => t.z)) + 1.8) * 10) / 10;
  return Math.round((Math.min(...srcPts.map(t => t.z)) - 2.0) * 10) / 10;
}

function mergeIntoSharedMainHeader(tPid, isH, newHeadPts, nowTag) {
  if (!newHeadPts || !newHeadPts.length) return null;
  let hdr = ov.plan.pipes.find(p => p.autoHeader && (p.plotId === tPid || p.targetZone === tPid));
  const combined = hdr ? [...(hdr.pts || []), ...newHeadPts] : [...newHeadPts];
  // Khử điểm gần trùng dọc trục ống chính để giữ đúng 1 đường thẳng gọn
  combined.sort((a, b) => (isH ? (a[1] - b[1]) : (a[0] - b[0])));
  const clean = [];
  combined.forEach(pt => {
    const rounded = [Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10];
    if (!clean.length || Math.hypot(rounded[0] - clean[clean.length - 1][0], rounded[1] - clean[clean.length - 1][1]) > 0.6) {
      clean.push(rounded);
    }
  });
  if (clean.length < 2) return hdr || null;
  const existingMain = ov.plan.pipes.find(p => p.kind === 'MAIN' && !p.autoHeader && (p.targetZone === tPid || p.plotId === tPid));
  if (existingMain && existingMain.pts && existingMain.pts.length) {
    const nearA = existingMain.pts.reduce((best, ep) => {
      const d = Math.hypot(ep[0] - clean[0][0], ep[1] - clean[0][1]);
      return d < best.d ? { ep, d } : best;
    }, { ep: clean[0], d: Infinity });
    const nearB = existingMain.pts.reduce((best, ep) => {
      const d = Math.hypot(ep[0] - clean[clean.length - 1][0], ep[1] - clean[clean.length - 1][1]);
      return d < best.d ? { ep, d } : best;
    }, { ep: clean[clean.length - 1], d: Infinity });
    if (nearA.d <= nearB.d && nearA.d > 0.8 && nearA.d < 35) clean.unshift([nearA.ep[0], nearA.ep[1]]);
    else if (nearB.d < nearA.d && nearB.d > 0.8 && nearB.d < 35) clean.push([nearB.ep[0], nearB.ep[1]]);
  }
  if (hdr) {
    hdr.pts = clean;
    hdr.kind = 'MAIN';
    hdr.dia = 49;
    hdr.sourceLabel = `Ống chính chung ${zoneCodes[tPid] || tPid}`;
    return hdr;
  }
  hdr = {
    id: `HDR-${zoneCodes[tPid] || tPid}-${nowTag}`,
    kind: 'MAIN', mat: 'PVC', dia: 49,
    plotId: tPid, targetZone: tPid, autoHeader: true,
    sourceLabel: `Ống chính chung ${zoneCodes[tPid] || tPid}`,
    pts: clean,
  };
  ov.plan.pipes.push(hdr);
  return hdr;
}

function isInActiveZone(item, activeZone, isMainPipe = false) {
  if (!activeZone || activeZone === 'ALL') return true;
  if (item.targetZone === activeZone || item.plotId === activeZone) return true;
  if (CROP_ZONES.has(activeZone)) {
    // Khi xem riêng Tiêu / Sầu riêng / Ăn trái / Cau -> vẫn hiện 1 ống chính dùng chung của khu đất chứa cây đó!
    if (isMainPipe) {
      const hosts = getPlotHostIdsForCropZone(activeZone);
      if (hosts.has(item.targetZone) || hosts.has(item.plotId)) return true;
    }
    return false;
  }
  if (isMainPipe && (!item.targetZone || item.targetZone === 'ALL') && !item.plotId) return true;
  return getItemZone(item) === activeZone;
}

function loadPlans() {
  try {
    const a = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (Array.isArray(a) && a.length) return a.map(p => ({
      ...p,
      pumps: Array.isArray(p?.pumps) ? p.pumps : [],
      valves: Array.isArray(p?.valves) ? p.valves : [],
      emitters: Array.isArray(p?.emitters) ? p.emitters : [],
      pipes: Array.isArray(p?.pipes) ? p.pipes.map(pp => {
        if (!pp || typeof pp !== 'object') return null;
        let pts = Array.isArray(pp.pts) ? pp.pts.filter(pt => Array.isArray(pt) && pt.length >= 2) : [];
        if (pts.length < 2 && Array.isArray(pp.from) && Array.isArray(pp.to)) pts = [pp.from.slice(0, 2), pp.to.slice(0, 2)];
        return pts.length >= 2 ? { ...pp, kind: pp.kind === 'MAIN' ? 'MAIN' : 'BRANCH', mat: pp.mat || (pp.kind === 'MAIN' ? 'PVC' : 'PE'), pts } : null;
      }).filter(Boolean) : [],
    }));
  } catch {}
  return [structuredClone(DEFAULT_PLAN)];
}

const ov = {
  irrOpen: false,
  tool: 'SELECT',
  targetZone: 'ALL',
  showSpray: false,
  showDry: false,
  kpiHidden: false,
  plans: loadPlans(),
  activePlanId: 'PA-1',
  plan: null,
  undoStack: [],
  selected: null,
  draftPipe: null,
  dragging: null,
  irrGroup3D: null,
  dryMesh3D: null,
  drySet: new Set(),
};
ov.plan = structuredClone(ov.plans[0]);
ov.activePlanId = ov.plan.id;

const syncUndoBtn = () => {
  const btn = document.getElementById('irr-undo');
  const hasDraft = !!(ov.draftPipe && ov.draftPipe.pts && ov.draftPipe.pts.length > 0);
  if (btn) btn.disabled = !ov.undoStack.length && !hasDraft;
};

const _normalizePipe = (pp) => {
  if (!pp || typeof pp !== 'object') return null;
  let pts = Array.isArray(pp.pts) ? pp.pts.filter(pt => Array.isArray(pt) && pt.length >= 2) : [];
  if (pts.length < 2 && Array.isArray(pp.from) && Array.isArray(pp.to)) {
    pts = [pp.from.slice(0, 2), pp.to.slice(0, 2)];
  }
  if (pts.length < 2) return null;
  return {
    ...pp,
    id: pp.id || `PP-${Math.random().toString(36).slice(2, 7)}`,
    kind: pp.kind === 'MAIN' ? 'MAIN' : 'BRANCH',
    mat: pp.mat || (pp.kind === 'MAIN' ? 'PVC' : 'PE'),
    pts,
  };
};

const safeClonePlan = (obj) => {
  let out = null;
  try { out = structuredClone(obj); } catch {}
  if (!out) { try { out = JSON.parse(JSON.stringify(obj)); } catch {} }
  if (!out || typeof out !== 'object') {
    return { id: obj?.id || 'PA-1', name: obj?.name || 'PA1: Thiết kế tưới mới', pumps: [], valves: [], pipes: [], emitters: [] };
  }
  out.pumps = Array.isArray(out.pumps) ? out.pumps : [];
  out.valves = Array.isArray(out.valves) ? out.valves : [];
  out.pipes = Array.isArray(out.pipes) ? out.pipes.map(_normalizePipe).filter(Boolean) : [];
  out.emitters = Array.isArray(out.emitters) ? out.emitters : [];
  return out;
};

let _irrServerSyncTimer = null;
let _irrServerHydrated = false;

const _planToApiPayload = (pl, isActive = false) => ({
  id: pl.id,
  name: pl.name || 'Phương án tưới',
  is_active: !!isActive,
  data: {
    pumps: pl.pumps || [],
    valves: pl.valves || [],
    pipes: pl.pipes || [],
    emitters: pl.emitters || [],
  },
});

const _apiPlanToLocal = (row) => {
  const d = row?.data || {};
  return {
    id: row.id,
    name: row.name || 'Phương án tưới',
    is_active: !!row.is_active,
    updated_at: row.updated_at || '',
    pumps: Array.isArray(d.pumps) ? d.pumps : [],
    valves: Array.isArray(d.valves) ? d.valves : [],
    pipes: Array.isArray(d.pipes) ? d.pipes.map(_normalizePipe).filter(Boolean) : [],
    emitters: Array.isArray(d.emitters) ? d.emitters : [],
  };
};

const _pushActivePlanToServer = (immediate = false) => {
  const run = async () => {
    try {
      const resp = await fetch('/api/irrigation-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-TP-Fresh': '6.29.1' },
        body: JSON.stringify(_planToApiPayload(ov.plan, true)),
      });
      if (resp.ok) {
        const j = await resp.json().catch(() => ({}));
        if (j?.plan?.updated_at) ov.plan.updated_at = j.plan.updated_at;
      }
    } catch {}
  };
  if (_irrServerSyncTimer) { clearTimeout(_irrServerSyncTimer); _irrServerSyncTimer = null; }
  if (immediate) run();
  else _irrServerSyncTimer = setTimeout(run, 700);
};

async function hydrateIrrPlansFromServer() {
  if (_irrServerHydrated) return;
  _irrServerHydrated = true;
  try {
    const resp = await fetch('/api/irrigation-plans', { headers: { 'X-TP-Fresh': '6.29.1' } });
    if (!resp.ok) return;
    const j = await resp.json();
    const serverPlans = Array.isArray(j.plans) ? j.plans.map(_apiPlanToLocal) : [];
    const localHasItems = ov.plans.some(p => (p.pipes?.length || 0) + (p.emitters?.length || 0) + (p.pumps?.length || 0) + (p.valves?.length || 0) > 0);
    const serverIds = new Set(serverPlans.map(p => p.id));
    const localOnlyWithData = ov.plans.filter(p =>
      !serverIds.has(p.id) &&
      ((p.pipes?.length || 0) + (p.emitters?.length || 0) + (p.pumps?.length || 0) + (p.valves?.length || 0) > 0)
    );
    if (localOnlyWithData.length > 0 && localHasItems) {
      // Chuyển an toàn (merge — không ghi đè mất phương án đã có trên server!)
      const syncResp = await fetch('/api/irrigation-plans/sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-TP-Fresh': '6.29.1' },
        body: JSON.stringify({
          plans: localOnlyWithData.map(p => _planToApiPayload(p, p.id === ov.activePlanId)),
          active_plan_id: ov.activePlanId,
          mode: 'merge',
        }),
      });
      if (syncResp.ok) {
        const sj = await syncResp.json();
        const merged = Array.isArray(sj.plans) ? sj.plans.map(_apiPlanToLocal) : serverPlans;
        if (merged.length) {
          ov.plans = merged;
          const act = ov.plans.find(p => p.is_active) || ov.plans[0];
          ov.activePlanId = act.id;
          ov.plan = safeClonePlan(act);
          renderPlans(); rebuildIrrigation(false);
          if (sj.inserted > 0) showDemoToast(`Đã đồng bộ ${sj.inserted} phương án tưới cũ từ trình duyệt lên máy chủ!`);
        }
        return;
      }
    }
    if (serverPlans.length > 0) {
      ov.plans = serverPlans;
      const act = ov.plans.find(p => p.is_active) || ov.plans[0];
      ov.activePlanId = act.id;
      ov.plan = safeClonePlan(act);
      localStorage.setItem(LS_KEY, JSON.stringify(ov.plans));
      renderPlans(); rebuildIrrigation(false);
    }
  } catch {}
}

const persistPlans = (syncServer = true) => {
  try {
    const idx = ov.plans.findIndex(p => p.id === ov.activePlanId);
    const snap = { ...safeClonePlan(ov.plan), id: ov.activePlanId, name: (idx >= 0 ? ov.plans[idx].name : null) || ov.plan.name || 'PA1: Thiết kế tưới mới' };
    if (idx >= 0) ov.plans[idx] = snap;
    else ov.plans.push(snap);
    localStorage.setItem(LS_KEY, JSON.stringify(ov.plans));
  } catch {
    // Khôi phục khi localStorage đầy dung lượng (QuotaExceededError) để lệnh xóa luôn lưu được!
    try {
      const only = [{ ...safeClonePlan(ov.plan), id: ov.activePlanId, name: ov.plan.name || 'PA1: Thiết kế tưới mới' }];
      ov.plans = only;
      localStorage.setItem(LS_KEY, JSON.stringify(only));
    } catch {}
  }
  if (syncServer) _pushActivePlanToServer(false);
};

const pushUndo = () => {
  try {
    ov.undoStack.push(safeClonePlan(ov.plan));
    if (ov.undoStack.length > 20) ov.undoStack.shift();
  } catch {}
  syncUndoBtn();
};

function getAppState() { return window.__tpFarmState || null; }
function getData() { return getAppState()?.data || getEngine()?.rawFarmData || null; }
function getEngine() { return getAppState()?.farm3d || null; }
function getAllCoffeePoints() {
  const f3d = getEngine();
  if (!f3d || !f3d.plotCropPoints) return [];
  const out = [];
  f3d.plotCropPoints.forEach((pts, plotId) => {
    (pts || []).forEach(([x, z], idx) => out.push({ id: `${plotId}-${idx}`, plotId, idx, x, z }));
  });
  return out;
}

function showDemoToast(msg) {
  const c = document.getElementById('toast-container');
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// ==================== 1. ĐỒNG BỘ HÀNG 5 THẺ KPI THU NHỎ (<= 66px) ====================
function injectCompactKpis() {
  const tab = document.getElementById('tab-overview');
  if (!tab || document.getElementById('ov-compact-kpis')) return;

  const strip = document.createElement('div');
  strip.id = 'ov-compact-kpis';
  strip.innerHTML = `
    <button type="button" class="ov-kchip c-rev" data-ov-kpi="rev">
      <span class="ov-kchip-lbl">Doanh thu <span class="ov-kchip-more">Xem ›</span></span>
      <span class="ov-kchip-val" id="ov-kv-rev">—</span>
    </button>
    <button type="button" class="ov-kchip c-cost" data-ov-kpi="cost">
      <span class="ov-kchip-lbl">Chi phí <span class="ov-kchip-more">Xem ›</span></span>
      <span class="ov-kchip-val" id="ov-kv-cost">—</span>
    </button>
    <button type="button" class="ov-kchip c-pnl" data-ov-kpi="pnl">
      <span class="ov-kchip-lbl">Lãi / Lỗ <span class="ov-kchip-more">Xem ›</span></span>
      <span class="ov-kchip-val" id="ov-kv-pnl">—</span>
    </button>
    <button type="button" class="ov-kchip c-area" data-ov-kpi="area">
      <span class="ov-kchip-lbl">Diện tích, cây &amp; ao <span class="ov-kchip-more">Xem ›</span></span>
      <span class="ov-kchip-val" id="ov-kv-area">—</span>
    </button>
    <button type="button" class="ov-kchip c-alert" data-ov-kpi="alert" id="ov-kc-alert">
      <span class="ov-kchip-lbl">Cảnh báo <span class="ov-kchip-more">Xem ›</span></span>
      <span class="ov-kchip-val" id="ov-kv-alert">—</span>
    </button>
  `;
  tab.insertBefore(strip, tab.firstChild);

  // Modal chi tiết KPI
  const modal = document.createElement('div');
  modal.id = 'modal-ov-kpi-detail';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-card" style="max-width:560px;">
      <div class="modal-header">
        <h3 id="ov-modal-title">Chi tiết</h3>
        <button type="button" class="drawer-close" id="ov-modal-close">✕</button>
      </div>
      <div class="modal-body" id="ov-modal-body" style="font-size:14px;"></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" id="ov-modal-ok">Đóng</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  ['ov-modal-close', 'ov-modal-ok'].forEach(id => {
    document.getElementById(id).addEventListener('click', () => modal.classList.remove('open'));
  });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

  strip.querySelectorAll('[data-ov-kpi]').forEach(btn => {
    btn.addEventListener('click', () => openKpiDetail(btn.dataset.ovKpi));
  });
}

function syncCompactKpis() {
  const bs = getData();
  if (!bs?.kpis) return;
  const k = bs.kpis;
  const rev = k.season_revenue_vnd || 0;
  const cost = k.season_cost_vnd || 0;
  const pnl = k.season_profit_vnd != null ? k.season_profit_vnd : (rev - cost);
  const alerts = (k.open_pest_alerts || 0) + (k.low_stock_supplies || 0);

  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('ov-kv-rev', fmtVnd(rev));
  set('ov-kv-cost', fmtVnd(cost));
  set('ov-kv-pnl', (pnl >= 0 ? '+' : '') + fmtVnd(pnl));
  set('ov-kv-area', `${Number(k.cultivated_area_ha || 2.87).toFixed(2)} ha • ${fmtNum(k.total_trees || 2788)} cây • Ao ${Math.round(k.total_pond_area_m2 || 159)} m²`);
  set('ov-kv-alert', alerts > 0 ? `${alerts} cảnh báo` : '0 cảnh báo');
  const ac = document.getElementById('ov-kc-alert');
  if (ac) ac.classList.toggle('has-warn', alerts > 0);
}

function openKpiDetail(kind) {
  const bs = getData();
  const k = bs?.kpis || {};
  const pa = bs?.pond_areas || {};
  const modal = document.getElementById('modal-ov-kpi-detail');
  const title = document.getElementById('ov-modal-title');
  const body = document.getElementById('ov-modal-body');

  if (kind === 'rev') {
    const rows = (bs?.harvests || []).map(h =>
      `<tr><td>${h.harvest_date || ''}</td><td>${h.crop_label || h.crop_type || ''}</td><td style="text-align:right;font-weight:700;">${fmtVnd(h.total_revenue_vnd)}</td></tr>`
    ).join('') || '<tr><td colspan="3">Chưa có phiếu thu hoạch</td></tr>';
    title.textContent = 'Chi tiết Doanh thu mùa vụ';
    body.innerHTML = `<p style="margin:0 0 8px;">Tổng doanh thu: <strong>${fmtVnd(k.season_revenue_vnd)}</strong> (Cà phê tươi: ${k.coffee_fresh_tons || 0} tấn).</p>
      <table class="data-table"><thead><tr><th>Ngày</th><th>Loại</th><th class="num-col">Thành tiền</th></tr></thead><tbody>${rows}</tbody></table>`;
  } else if (kind === 'cost') {
    title.textContent = 'Chi tiết Chi phí tính lãi/lỗ';
    body.innerHTML = `<div class="irr-kv" style="font-size:14px;gap:6px;">
      <span>Chi phí tính lãi/lỗ mùa vụ</span><span class="v">${fmtVnd(k.season_cost_vnd)}</span>
      <span>Tồn kho vật tư cuối kỳ (chưa tính CP)</span><span class="v">${fmtVnd(k.ending_inventory_value_vnd)}</span>
    </div>`;
  } else if (kind === 'pnl') {
    const rev = k.season_revenue_vnd || 0, cost = k.season_cost_vnd || 0, pnl = rev - cost;
    title.textContent = 'Chi tiết Lãi / Lỗ ròng';
    body.innerHTML = `<div class="irr-kv" style="font-size:14.5px;gap:6px;">
      <span>Doanh thu</span><span class="v" style="color:#065f46;">${fmtVnd(rev)}</span>
      <span>Chi phí tính lãi/lỗ</span><span class="v" style="color:#9a3412;">${fmtVnd(cost)}</span>
      <span>Lãi / Lỗ ròng</span><span class="v">${pnl >= 0 ? '+' : ''}${fmtVnd(pnl)}</span>
      <span>Biên lãi ròng</span><span class="v">${rev ? ((pnl / rev) * 100).toFixed(1) : '0'}%</span>
    </div>`;
  } else if (kind === 'area') {
    const p1 = pa.pond_1 || { width_m: 7, length_m: 12, area_m2: 84 };
    const p2 = pa.pond_2 || { width_m: 5, length_m: 15, area_m2: 75 };
    const rows = (bs?.plots || []).map(p =>
      `<tr><td><strong>${p.code}</strong></td><td style="text-align:right;">${Number(p.area_ha || 0).toFixed(2)} ha</td><td style="text-align:right;">${p.row_count}</td><td style="text-align:right;font-weight:700;">${fmtNum(p.tree_count)}</td></tr>`
    ).join('');
    title.textContent = 'Diện tích, cây trồng & 2 Ao tưới';
    body.innerHTML = `
      <p style="margin:0 0 8px;">Tổng diện tích: <strong>${Number(k.cultivated_area_ha || 2.87).toFixed(2)} ha</strong> • Tổng cây: <strong>${fmtNum(k.total_trees || 2788)} cây</strong> (${fmtNum(k.main_trees || 2760)} cà phê, ${k.total_pepper || 3} tiêu, ${k.total_durian || 2} sầu riêng, ${k.total_areca || 21} cau).</p>
      <table class="data-table"><thead><tr><th>Khu</th><th class="num-col">Diện tích</th><th class="num-col">Hàng</th><th class="num-col">Cà phê</th></tr></thead><tbody>${rows}</tbody></table>
      <div style="background:#e0f2fe;border:1.5px solid #0284c7;border-radius:10px;padding:10px 12px;margin-top:10px;color:#0c4a6e;">
        <strong>Diện tích 2 ao chứa nước:</strong><br/>
        • Ao 1 (Ao nằm ngang): <strong>${p1.width_m} m × ${p1.length_m} m = ${p1.area_m2} m²</strong><br/>
        • Ao 2 (Ao nằm dọc): <strong>${p2.width_m} m × ${p2.length_m} m = ${p2.area_m2} m²</strong><br/>
        • <strong>Tổng diện tích mặt ao: ${pa.total_m2 || 159} m²</strong>
      </div>`;
  } else {
    title.textContent = 'Cảnh báo vận hành';
    body.innerHTML = `<div class="irr-kv" style="font-size:14px;gap:6px;">
      <span>Sâu bệnh đang mở</span><span class="v">${k.open_pest_alerts || 0}</span>
      <span>Vật tư sắp hết tồn kho</span><span class="v">${k.low_stock_supplies || 0}</span>
    </div><p style="margin:10px 0 0;color:#374151;">Tất cả chỉ số hiện ổn định.</p>`;
  }
  modal.classList.add('open');
}

// ==================== 2. BỔ SUNG NÚT VÀO ĐÚNG .hud-toolbar GỐC ====================
function injectToolbarAndPanels() {
  const tb = document.querySelector('#tab-overview .hud-toolbar');
  if (!tb || document.getElementById('btn-ov-irr')) return;

  const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
  let topRight = document.getElementById('ov-hud-top-right');
  if (!topRight && wrap) {
    topRight = document.createElement('div');
    topRight.id = 'ov-hud-top-right';
    topRight.className = 'ov-hud-top-right';
    wrap.appendChild(topRight);
  }
  const mkBtn = (id, text, title, parent = tb) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hud-btn';
    b.id = id;
    b.textContent = text;
    b.title = title || text;
    parent.appendChild(b);
    return b;
  };
  const btnIrr = mkBtn('btn-ov-irr', '💧 Ống & Béc', 'Ghim ống nước chính/nhánh, máy bơm, van khóa và béc tưới lên trang trại', topRight || tb);
  const btnHouse = mkBtn('btn-ov-house-cutaway', '🏠 Nội thất', 'Chuyển đổi giữa mái tôn đỏ cam bên ngoài và sơ đồ nội thất bên trong Nhà ở', topRight || tb);
  const btnKpi = mkBtn('btn-ov-kpi-toggle', 'Ẩn KPI', 'Ẩn / hiện hàng 5 thẻ tổng hợp', topRight || tb);
  const btnFs = mkBtn('btn-ov-fullscreen', '⛶ Full', 'Mở rộng bản đồ 3D toàn màn hình', topRight || tb);

  btnHouse.addEventListener('click', () => {
    const f3d = getEngine();
    if (!f3d) return;
    const next = !f3d.houseCutaway;
    if (typeof f3d.setHouseCutaway === 'function') f3d.setHouseCutaway(next);
    else f3d.houseCutaway = next;
    btnHouse.classList.toggle('active', next);
    btnHouse.textContent = next ? '🏠 Hiện mái' : '🏠 Nội thất';
    if (!f3d.webglReady && f3d.fbCamera) {
      f3d.fbCamera.targetPanX = -6.8;
      f3d.fbCamera.targetPanZ = 49.5;
      f3d.fbCamera.targetZoom = next ? 2.55 : 2.1;
    }
    showDemoToast(next ? 'Đang xem sơ đồ nội thất Nhà ở!' : 'Đã đóng mái tôn đỏ cam Nhà ở');
  });

  btnKpi.addEventListener('click', () => {
    ov.kpiHidden = !ov.kpiHidden;
    document.body.classList.toggle('ov-kpi-hidden', ov.kpiHidden);
    btnKpi.textContent = ov.kpiHidden ? 'Hiện KPI' : 'Ẩn KPI';
    window.dispatchEvent(new Event('resize'));
  });

  btnFs.addEventListener('click', async () => {
    const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
    if (!wrap) return;
    if (!wrap.classList.contains('is-ov-fullscreen')) {
      wrap.classList.add('is-ov-fullscreen');
      btnFs.textContent = '✕ Thu nhỏ';
      try { if (wrap.requestFullscreen) await wrap.requestFullscreen(); } catch {}
    } else {
      wrap.classList.remove('is-ov-fullscreen');
      btnFs.textContent = '⛶ Full';
      try { if (document.fullscreenElement) await document.exitFullscreen(); } catch {}
    }
    setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
  });

  const panel = document.createElement('aside');
  panel.id = 'irr-demo-panel';
  panel.innerHTML = `
    <div class="irr-hd">
      <h4>💧 Ghim ống nước &amp; Béc tưới</h4>
      <button type="button" class="irr-btn" id="irr-close" style="min-height:26px;padding:0 7px;">✕</button>
    </div>
    <div class="irr-bd">
      <div class="irr-sec" style="background:#eff6ff;border-color:#2563eb;">
        <div class="irr-sec-t" style="color:#1e3a8a;">🎯 Khu vực thiết kế ống &amp; béc</div>
        <div class="irr-fld">
          <select id="irr-target-zone">
            <option value="ALL">Toàn trang trại (cả 3 khu cà)</option>
            <option value="LOT-CF-GIA">Khu cà già (CF-GIA • 1,05 ha)</option>
            <option value="LOT-CF-TRUNG">Khu cà trung (CF-TRUNG • 0,88 ha)</option>
            <option value="LOT-CF-NHO">Khu cà nhỏ (CF-NHO • 0,94 ha)</option>
            <option value="PEPPER">Hồ tiêu (trụ tiêu &amp; cây tiêu)</option>
            <option value="DURIAN">Sầu riêng (cây sầu riêng)</option>
            <option value="FRUIT">Cây ăn trái (Xoài, Cam, Ổi...)</option>
            <option value="ARECA">Hàng cau (dọc đường &amp; ao)</option>
          </select>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3px;" id="irr-zone-pills">
          <button type="button" class="irr-btn active" data-irr-zone="ALL" style="min-height:25px;font-size:11px;padding:0 2px;">Tất cả</button>
          <button type="button" class="irr-btn" data-irr-zone="LOT-CF-GIA" style="min-height:25px;font-size:11px;padding:0 2px;">Cà già</button>
          <button type="button" class="irr-btn" data-irr-zone="LOT-CF-TRUNG" style="min-height:25px;font-size:11px;padding:0 2px;">Cà trung</button>
          <button type="button" class="irr-btn" data-irr-zone="LOT-CF-NHO" style="min-height:25px;font-size:11px;padding:0 2px;">Cà nhỏ</button>
          <button type="button" class="irr-btn" data-irr-zone="PEPPER" style="min-height:25px;font-size:11px;padding:0 2px;">Tiêu</button>
          <button type="button" class="irr-btn" data-irr-zone="DURIAN" style="min-height:25px;font-size:11px;padding:0 2px;">Sầu riêng</button>
          <button type="button" class="irr-btn" data-irr-zone="FRUIT" style="min-height:25px;font-size:11px;padding:0 2px;">Ăn trái</button>
          <button type="button" class="irr-btn" data-irr-zone="ARECA" style="min-height:25px;font-size:11px;padding:0 2px;">Cau</button>
        </div>
        <div id="irr-zone-badge" style="font-size:11.5px;color:#1d4ed8;font-weight:700;">Đang làm: Toàn trang trại</div>
      </div>

      <div class="irr-sec">
        <div class="irr-sec-t">1. Công cụ đặt / vẽ</div>
        <div class="irr-grid" id="irr-tool-grid">
          <button type="button" class="irr-btn active" data-tool="SELECT">Di chuyển / Sửa</button>
          <button type="button" class="irr-btn" data-tool="PUMP">+ Máy bơm</button>
          <button type="button" class="irr-btn" data-tool="VALVE">+ Van khóa</button>
          <button type="button" class="irr-btn" data-tool="MAIN_PIPE">Ống chính</button>
          <button type="button" class="irr-btn" data-tool="BRANCH_PIPE">Ống nhánh</button>
          <button type="button" class="irr-btn" data-tool="EMITTER">+ Béc tưới</button>
          <button type="button" class="irr-btn" data-tool="DELETE" style="color:#991b1b;border-color:#991b1b;">Xóa</button>
          <button type="button" class="irr-btn" id="irr-undo" disabled>↩ Quay lại</button>
        </div>
        <div id="irr-handle-legend" style="font-size:11.5px;color:#334155;margin-top:4px;line-height:1.35;">
          <span style="color:#15803d;font-weight:700;">Xanh lá: đầu ống</span> • <span style="color:#c2410c;font-weight:700;">Cam: cuối ống</span> <span style="color:#475569;">(bấm chọn 1 ống để kéo)</span>
        </div>
        <div class="irr-fld" style="margin-top:5px;">
          <label for="irr-source-select">Nguồn nước bơm chính</label>
          <select id="irr-source-select">
            <option value="AO1">Ao 1 (7×12m = 84 m²)</option>
            <option value="AO2">Ao 2 (5×15m = 75 m²)</option>
            <option value="WELL">Giếng nước (bơm trực tiếp)</option>
          </select>
        </div>
        <button type="button" class="irr-btn primary" id="irr-quick-main" style="width:100%;margin-top:4px;">⚡ Tự ghim ống chính từ Ao 1</button>
        <div id="irr-pipe-hint" style="display:none;background:#fef3c7;color:#111827;border-radius:6px;padding:5px 7px;font-size:12px;">
          <span id="irr-pipe-hint-txt">Bấm các điểm trên bản đồ rồi bấm:</span>
          <div style="display:flex;gap:4px;margin-top:4px;">
            <button type="button" class="irr-btn primary" id="irr-finish-pipe" style="flex:1;">Hoàn tất</button>
            <button type="button" class="irr-btn danger" id="irr-cancel-pipe">Hủy</button>
          </div>
        </div>
      </div>

      <div class="irr-sec">
        <div class="irr-sec-t">2. Tự động đặt béc theo hàng</div>
        <div class="irr-fld-row">
          <div class="irr-fld">
            <label>Khu</label>
            <select id="irr-auto-plot">
              <option value="ALL">Cả 3 khu cà</option>
              <option value="LOT-CF-GIA">CF-GIA (Cà già)</option>
              <option value="LOT-CF-TRUNG">CF-TRUNG (Cà trung)</option>
              <option value="LOT-CF-NHO">CF-NHO (Cà nhỏ)</option>
              <option value="PEPPER">Hồ tiêu</option>
              <option value="DURIAN">Sầu riêng</option>
              <option value="FRUIT">Cây ăn trái</option>
              <option value="ARECA">Hàng cau</option>
            </select>
          </div>
          <div class="irr-fld">
            <label>Bước béc (m)</label>
            <input type="number" id="irr-auto-step" value="9" min="3" max="24" />
          </div>
        </div>
        <div class="irr-fld-row">
          <div class="irr-fld">
            <label>Bán kính phun (m)</label>
            <input type="number" id="irr-auto-rad" value="5.5" min="1.5" max="15" step="0.5" />
          </div>
          <div class="irr-fld" style="display:flex;align-items:flex-end;">
            <button type="button" class="irr-btn primary" id="irr-auto-go" style="width:100%;">Rải tự động</button>
          </div>
        </div>
        <div style="display:flex;gap:10px;font-size:12px;margin-top:2px;flex-wrap:wrap;">
          <label style="cursor:pointer;"><input type="checkbox" id="irr-chk-branch" checked /> Tự vẽ ống nhánh dọc hàng</label>
          <label style="cursor:pointer;"><input type="checkbox" id="irr-chk-spray" /> Vùng phun</label>
          <label style="cursor:pointer;"><input type="checkbox" id="irr-chk-dry" /> Cây chưa tưới</label>
        </div>
      </div>

      <div class="irr-sec" id="irr-prop-sec">
        <div class="irr-sec-t">3. Di chuyển / Sửa đối tượng</div>
        <div id="irr-prop-empty" style="font-size:11.5px;color:#475569;">Ở chế độ <strong>Di chuyển / Sửa</strong>: kéo <strong>chấm xanh (đầu) / cam (cuối)</strong> để dời, kéo dài hoặc thu ngắn ống; kéo <strong>thân ống</strong> hoặc <strong>bơm/van/béc</strong> để dời chỗ khác.</div>
        <div id="irr-prop-form" style="display:none;flex-direction:column;gap:5px;">
          <div id="irr-prop-badge" style="font-weight:600;color:#1d4ed8;font-size:12px;"></div>
          <div id="irr-prop-len" style="display:none;font-size:11.5px;color:#0f172a;font-weight:600;"></div>
          <div class="irr-fld-row" id="irr-prop-pipe-row">
            <div class="irr-fld">
              <label>Loại ống</label>
              <select id="irr-prop-mat"><option value="PVC">PVC</option><option value="HDPE">HDPE</option><option value="PE">PE mềm</option></select>
            </div>
            <div class="irr-fld">
              <label>Đường kính</label>
              <select id="irr-prop-dia"><option value="60">Ø60</option><option value="49">Ø49</option><option value="34">Ø34</option><option value="27">Ø27</option><option value="20">Ø20</option><option value="16">Ø16</option></select>
            </div>
          </div>
          <div class="irr-grid" id="irr-prop-pipe-actions" style="display:none;gap:4px;">
            <button type="button" class="irr-btn" id="irr-pipe-extend">+ Kéo dài 5m</button>
            <button type="button" class="irr-btn" id="irr-pipe-shorten">− Thu ngắn 5m</button>
            <button type="button" class="irr-btn" id="irr-pipe-addnode">+ Điểm uốn</button>
            <button type="button" class="irr-btn" id="irr-pipe-delnode">− Xóa điểm uốn</button>
            <button type="button" class="irr-btn" id="irr-pipe-split">✂️ Cắt đôi ống</button>
            <button type="button" class="irr-btn" id="irr-pipe-toggle-kind">⇄ Chính/Nhánh</button>
            <button type="button" class="irr-btn" id="irr-pipe-continue">↳ Vẽ tiếp đầu cuối</button>
            <button type="button" class="irr-btn" id="irr-pipe-flip">⇄ Đảo 2 đầu</button>
          </div>
          <div class="irr-fld-row" id="irr-prop-em-row">
            <div class="irr-fld"><label>Bán kính phun (m)</label><input type="number" id="irr-prop-rad" min="1" max="15" step="0.5" /></div>
            <div class="irr-fld"><label>Bước béc (m)</label><input type="number" id="irr-prop-spc" min="2" max="24" step="1" /></div>
          </div>
          <button type="button" class="irr-btn danger" id="irr-prop-del">Xóa đối tượng này</button>
        </div>
      </div>

      <div class="irr-sec">
        <div class="irr-sec-t">4. Tổng hợp &amp; chi phí dự kiến</div>
        <div class="irr-kv">
          <span>Ống chính:</span><span class="v" id="irr-st-main">0 m</span>
          <span>Ống nhánh:</span><span class="v" id="irr-st-branch">0 m</span>
          <span>Máy bơm / Van:</span><span class="v" id="irr-st-pv">0 / 0</span>
          <span>Số béc:</span><span class="v" id="irr-st-em">0</span>
          <span>Cây đã tưới:</span><span class="v" id="irr-st-cov" style="color:#065f46;">0</span>
          <span>Chưa tưới:</span><span class="v" id="irr-st-dry" style="color:#9a3412;">0</span>
          <span>Dự kiến:</span><span class="v" id="irr-st-cost" style="color:#9a3412;">0 ₫</span>
        </div>
        <button type="button" class="irr-btn primary" id="irr-btn-est" style="width:100%;">Xem bảng Dự trù (không ghi thật)</button>
      </div>

      <div class="irr-sec">
        <div class="irr-sec-t">5. Xóa nhanh ống nước / béc đã ghim</div>
        <div class="irr-grid" style="grid-template-columns:1fr 1fr;gap:4px;">
          <button type="button" class="irr-btn danger" id="irr-del-emitters">Xóa tất cả béc</button>
          <button type="button" class="irr-btn danger" id="irr-del-branch">Xóa ống nhánh</button>
          <button type="button" class="irr-btn danger" id="irr-del-main">Xóa ống chính</button>
          <button type="button" class="irr-btn danger" id="irr-del-pv">Xóa bơm &amp; van</button>
        </div>
        <button type="button" class="irr-btn danger" id="irr-del-zone" style="width:100%;margin-top:4px;font-weight:600;display:none;">Xóa ống &amp; béc khu đang chọn</button>
        <button type="button" class="irr-btn danger" id="irr-clear-all" style="width:100%;margin-top:4px;font-weight:600;">🗑️ Xóa sạch toàn bộ đã ghim</button>
        <div id="irr-pinned-list" style="display:flex;flex-direction:column;gap:3px;max-height:145px;overflow-y:auto;margin-top:5px;"></div>
      </div>

      <div class="irr-sec">
        <div class="irr-sec-t">6. Lưu nhiều phương án</div>
        <div style="display:flex;gap:4px;">
          <input type="text" id="irr-plan-name" placeholder="Tên phương án..." style="flex:1;height:29px;padding:0 6px;border-radius:6px;border:1px solid #64748b;" />
          <button type="button" class="irr-btn primary" id="irr-plan-save">Lưu</button>
        </div>
        <div id="irr-plans-list" style="display:flex;flex-direction:column;gap:4px;"></div>
      </div>
    </div>
  `;
  wrap.appendChild(panel);

  const syncIrrCursor = () => {
    const active = ov.irrOpen ? ov.tool : 'SELECT';
    window.__tpIrrActiveTool = active;
    document.body.classList.toggle('ov-irr-drawing', active !== 'SELECT');
    const stWrap = document.querySelector('#tab-overview .stage-3d-wrapper');
    if (stWrap) {
      stWrap.style.cursor = active === 'DELETE' ? 'pointer' : (active === 'SELECT' ? '' : 'crosshair');
    }
  };
  btnIrr.addEventListener('click', () => {
    ov.irrOpen = !ov.irrOpen;
    btnIrr.classList.toggle('active', ov.irrOpen);
    panel.classList.toggle('open', ov.irrOpen);
    syncIrrCursor();
    rebuildIrrigation(false);
  });
  document.getElementById('irr-close').addEventListener('click', () => {
    ov.irrOpen = false;
    btnIrr.classList.remove('active');
    panel.classList.remove('open');
    syncIrrCursor();
  });
  panel.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => {
    ov.tool = b.dataset.tool; ov.draftPipe = null;
    document.getElementById('irr-pipe-hint').style.display = 'none';
    panel.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x === b));
    syncIrrCursor();
    syncUndoBtn();
    rebuildIrrigation(false);
    if (ov.tool === 'DELETE') showDemoToast('Chế độ Xóa: bấm vào ống, béc, van hoặc bơm trên bản đồ để xóa!');
    else if (ov.tool === 'MAIN_PIPE' || ov.tool === 'BRANCH_PIPE') showDemoToast('Bấm các điểm trên bản đồ để vẽ đường ống, sau đó bấm Hoàn tất!');
    else if (['EMITTER', 'PUMP', 'VALVE'].includes(ov.tool)) showDemoToast('Bấm lên vị trí bất kỳ trên bản đồ để ghim đối tượng!');
  }));
  const bulkDel = (label, fn) => {
    pushUndo();
    fn();
    ov.draftPipe = null;
    ov.selected = null;
    ov.selectedNodeIdx = null;
    ov.dragging = null;
    const hint = document.getElementById('irr-pipe-hint');
    if (hint) hint.style.display = 'none';
    persistPlans();
    renderIrrProps();
    rebuildIrrigation();
    syncUndoBtn();
    showDemoToast(`Đã ${label}! (Bấm Quay lại để khôi phục)`);
  };
  document.getElementById('irr-del-emitters')?.addEventListener('click', () => {
    if (!ov.plan.emitters.length) return showDemoToast('Không có béc nào để xóa.');
    bulkDel(`xóa ${ov.plan.emitters.length} béc tưới`, () => { ov.plan.emitters = []; });
  });
  document.getElementById('irr-del-branch')?.addEventListener('click', () => {
    const cnt = ov.plan.pipes.filter(p => p.kind === 'BRANCH').length;
    if (!cnt) return showDemoToast('Không có ống nhánh nào để xóa.');
    bulkDel(`xóa ${cnt} ống nhánh`, () => { ov.plan.pipes = ov.plan.pipes.filter(p => p.kind !== 'BRANCH'); });
  });
  document.getElementById('irr-del-main')?.addEventListener('click', () => {
    const cnt = ov.plan.pipes.filter(p => p.kind === 'MAIN').length;
    if (!cnt) return showDemoToast('Không có ống chính nào để xóa.');
    bulkDel(`xóa ${cnt} ống chính`, () => { ov.plan.pipes = ov.plan.pipes.filter(p => p.kind !== 'MAIN'); });
  });
  document.getElementById('irr-del-pv')?.addEventListener('click', () => {
    if (!ov.plan.pumps.length && !ov.plan.valves.length) return showDemoToast('Không có bơm/van nào để xóa.');
    bulkDel(`xóa ${ov.plan.pumps.length} bơm & ${ov.plan.valves.length} van`, () => { ov.plan.pumps = []; ov.plan.valves = []; });
  });
  document.getElementById('irr-del-zone')?.addEventListener('click', () => {
    const z = ov.targetZone;
    if (!z || z === 'ALL') return showDemoToast('Hãy chọn 1 khu cụ thể (Cà già / Cà trung / Cà nhỏ).');
    bulkDel(`xóa ống & béc riêng của ${zoneLabels[z] || z}`, () => {
      ov.plan.emitters = ov.plan.emitters.filter(em => getItemZone(em) !== z);
      ov.plan.pipes = ov.plan.pipes.filter(pp => pp.targetZone !== z && getItemZone(pp) !== z);
      ov.plan.valves = ov.plan.valves.filter(v => getItemZone(v) !== z);
    });
  });
  document.getElementById('irr-clear-all')?.addEventListener('click', () => {
    const total = ov.plan.pipes.length + ov.plan.emitters.length + ov.plan.pumps.length + ov.plan.valves.length + (ov.draftPipe?.pts?.length || 0);
    if (!total) {
      // Vẫn đồng bộ lại danh sách, chỉ số & localStorage phòng trường hợp DOM/cache cũ
      ov.plan.pipes = []; ov.plan.emitters = []; ov.plan.pumps = []; ov.plan.valves = [];
      ov.draftPipe = null; ov.selected = null; ov.selectedNodeIdx = null; ov.dragging = null;
      persistPlans(); renderIrrProps(); rebuildIrrigation(); renderPinnedIrrList();
      return showDemoToast('Phương án đang trống!');
    }
    bulkDel('xóa sạch toàn bộ ống nước & béc tưới', () => {
      ov.plan.pipes = []; ov.plan.emitters = []; ov.plan.pumps = []; ov.plan.valves = [];
      ov.plans.forEach(pl => {
        if (pl.id === ov.activePlanId) {
          pl.pipes = []; pl.emitters = []; pl.pumps = []; pl.valves = [];
        }
      });
    });
  });
  const srcSel = document.getElementById('irr-source-select');
  const quickMainBtn = document.getElementById('irr-quick-main');
  const zoneSel = document.getElementById('irr-target-zone');
  const autoPlotSel = document.getElementById('irr-auto-plot');
  const zoneBadge = document.getElementById('irr-zone-badge');
  const srcLabels = { AO1: 'Ao 1', AO2: 'Ao 2', WELL: 'Giếng nước' };
  const zoneLabels = {
    ALL: 'Toàn trang trại',
    'LOT-CF-GIA': 'Khu cà già',
    'LOT-CF-TRUNG': 'Khu cà trung',
    'LOT-CF-NHO': 'Khu cà nhỏ',
    PEPPER: 'Hồ tiêu',
    DURIAN: 'Sầu riêng',
    FRUIT: 'Cây ăn trái',
    ARECA: 'Hàng cau',
  };
  const updateQuickMainLabel = () => {
    const s = srcSel?.value || 'AO1';
    const z = ov.targetZone || 'ALL';
    if (quickMainBtn) quickMainBtn.textContent = z === 'ALL'
      ? `⚡ Tự ghim ống chính từ ${srcLabels[s] || 'Ao 1'}`
      : `⚡ Ghim ống chính ${srcLabels[s]} → ${zoneCodes[z]}`;
  };
  const applyTargetZone = (zoneId, shouldFocus = true) => {
    ov.targetZone = zoneId || 'ALL';
    if (zoneSel) zoneSel.value = ov.targetZone;
    if (autoPlotSel) autoPlotSel.value = ov.targetZone;
    if (zoneBadge) zoneBadge.textContent = ov.targetZone === 'ALL'
      ? 'Đang làm: Toàn trang trại (cả 3 khu)'
      : `Đang lọc riêng: ${zoneLabels[ov.targetZone] || ov.targetZone}`;
    const dzBtn = document.getElementById('irr-del-zone');
    if (dzBtn) {
      dzBtn.style.display = ov.targetZone === 'ALL' ? 'none' : '';
      dzBtn.textContent = `Xóa ống & béc của ${zoneLabels[ov.targetZone] || ov.targetZone}`;
    }
    panel.querySelectorAll('[data-irr-zone]').forEach(btn => btn.classList.toggle('active', btn.dataset.irrZone === ov.targetZone));
    updateQuickMainLabel();
    const f3d = getEngine();
    if (shouldFocus && f3d && ov.targetZone !== 'ALL') {
      let cx = null, cz = null;
      if (CROP_ZONES.has(ov.targetZone)) {
        const tgts = getTargetTreesForZone(ov.targetZone);
        if (tgts.length) {
          cx = tgts.reduce((s, p) => s + p.x, 0) / tgts.length;
          cz = tgts.reduce((s, p) => s + p.z, 0) / tgts.length;
        }
        const radEl = document.getElementById('irr-auto-rad');
        if (radEl) radEl.value = ov.targetZone === 'PEPPER' ? '3.5' : (ov.targetZone === 'ARECA' ? '3.0' : (ov.targetZone === 'DURIAN' ? '5.5' : '4.5'));
      } else {
        const radEl = document.getElementById('irr-auto-rad');
        if (radEl) radEl.value = '5.0';
        const plot = getData()?.plots?.find(p => p.id === ov.targetZone);
        const poly = plot?.polygon_xz || [];
        if (poly.length) {
          cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
          cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
        }
      }
      if (cx !== null && cz !== null) {
        if (typeof f3d.focusPoint3D === 'function') f3d.focusPoint3D(cx, cz);
        else if (f3d.fbCamera) { f3d.fbCamera.targetPanX = cx; f3d.fbCamera.targetPanZ = cz; f3d.fbCamera.targetZoom = 1.55; }
      }
    }
    rebuildIrrigation();
  };
  zoneSel?.addEventListener('change', () => applyTargetZone(zoneSel.value, true));
  autoPlotSel?.addEventListener('change', () => applyTargetZone(autoPlotSel.value, true));
  panel.querySelectorAll('[data-irr-zone]').forEach(btn => btn.addEventListener('click', () => applyTargetZone(btn.dataset.irrZone, true)));
  srcSel?.addEventListener('change', updateQuickMainLabel);
  quickMainBtn?.addEventListener('click', () => {
    const src = srcSel?.value || 'AO1';
    const srcName = srcLabels[src] || 'Ao 1';
    const zId = ov.targetZone || 'ALL';
    const zTag = zId === 'ALL' ? srcName : `${srcName} → ${zoneCodes[zId]}`;
    const autoKey = `${src}_${zId}`;
    const infra = getData()?.infrastructure_3d || {};
    pushUndo();
    // Thay thế bộ ống/bơm tự động cũ cùng nguồn+khu để tránh chồng trùng khi bấm lại
    ov.plan.pipes = ov.plan.pipes.filter(p => p.autoSource !== autoKey && p.autoSource !== src);
    ov.plan.pumps = ov.plan.pumps.filter(p => p.autoSource !== src);
    const id = `MN-${src}-${Date.now() % 10000}`;
    let pumpPos = [-19.5, -14.0];
    let routeGia = [];
    let routeTrung = [];
    let routeNho = [];
    if (src === 'AO1') {
      const p1 = infra.pond_1?.center || { x: -7.5, z: -14.0 };
      const p1w = (infra.pond_1?.size?.width || 24.0) / 2;
      pumpPos = [Math.round((p1.x - p1w) * 10) / 10, p1.z];
      routeGia = [pumpPos, [-22.0, -6.0], [-24.0, 16.0], [-26.0, 54.0]];
      routeTrung = [pumpPos, [-22.0, -6.0], [10.0, -7.0], [24.0, -8.0], [24.0, -40.0], [18.0, -74.0]];
      routeNho = [pumpPos, [-22.0, -6.0], [10.0, -7.0], [42.0, -9.0], [42.0, 42.0]];
    } else if (src === 'AO2') {
      const p2 = infra.pond_2?.center || { x: 12.0, z: -21.5 };
      const p2w = (infra.pond_2?.size?.width || 13.5) / 2;
      pumpPos = [Math.round((p2.x + p2w + 0.6) * 10) / 10, -14.0];
      routeTrung = [pumpPos, [24.0, -8.0], [24.0, -40.0], [18.0, -74.0]];
      routeNho = [pumpPos, [24.0, -8.0], [42.0, -9.0], [42.0, 56.0]];
      routeGia = [pumpPos, [24.0, -8.0], [10.0, -7.0], [-22.0, -6.0], [-24.0, 16.0]];
    } else {
      const wl = infra.well?.center || { x: 3.2, z: 63.0 };
      pumpPos = [Math.round((wl.x - 2.2) * 10) / 10, Math.round((wl.z - 1.2) * 10) / 10];
      routeNho = [pumpPos, [24.0, pumpPos[1]], [42.0, 56.0], [42.0, -9.0]];
      routeGia = [pumpPos, [-26.0, pumpPos[1]], [-26.0, 54.0], [-24.0, 16.0], [-22.0, -6.0]];
      routeTrung = [pumpPos, [-26.0, pumpPos[1]], [-26.0, 54.0], [-24.0, 16.0], [-22.0, -6.0], [10.0, -7.0], [24.0, -8.0], [24.0, -40.0]];
    }
    let routeList = [];
    if (CROP_ZONES.has(zId)) {
      const hostIds = Array.from(getPlotHostIdsForCropZone(zId));
      if (!hostIds.length) { showDemoToast(`Chưa có cây ${zoneLabels[zId]} nào trên bản đồ!`); return; }
      // Dùng chung ĐÚNG 1 đường ống chính cho từng khu đất (Cà già / Cà trung / Cà nhỏ) chứa cây đó!
      hostIds.forEach(hp => {
        if (hp === 'LOT-CF-GIA') routeList.push({ pts: routeGia, tz: 'LOT-CF-GIA' });
        else if (hp === 'LOT-CF-TRUNG') routeList.push({ pts: routeTrung, tz: 'LOT-CF-TRUNG' });
        else if (hp === 'LOT-CF-NHO') routeList.push({ pts: routeNho, tz: 'LOT-CF-NHO' });
      });
    } else {
      routeList = zId === 'LOT-CF-GIA' ? [{ pts: routeGia, tz: 'LOT-CF-GIA' }]
        : (zId === 'LOT-CF-TRUNG' ? [{ pts: routeTrung, tz: 'LOT-CF-TRUNG' }]
          : (zId === 'LOT-CF-NHO' ? [{ pts: routeNho, tz: 'LOT-CF-NHO' }]
            : [{ pts: routeGia, tz: 'LOT-CF-GIA' }, { pts: routeTrung, tz: 'LOT-CF-TRUNG' }, { pts: routeNho, tz: 'LOT-CF-NHO' }]));
    }
    // Mỗi khu đất chỉ giữ DUY NHẤT 1 ống chính nguồn (tránh chồng nhiều ống chính khi bấm cả Cà phê & Tiêu!)
    const hostSet = new Set(routeList.map(r => r.tz));
    ov.plan.pipes = ov.plan.pipes.filter(p => !(p.kind === 'MAIN' && !p.autoHeader && hostSet.has(p.targetZone || p.plotId)));
    ov.plan.pumps.push({ id: `P-${src}-${Date.now() % 10000}`, x: pumpPos[0], z: pumpPos[1], source: src, sourceLabel: srcName, autoSource: src, targetZone: zId });
    let firstPipeId = null;
    routeList.forEach(({ pts, tz }, i) => {
      const pidNew = `${id}-${i + 1}`;
      if (!firstPipeId) firstPipeId = pidNew;
      ov.plan.pipes.push({
        id: pidNew, kind: 'MAIN', mat: 'PVC', dia: 49,
        pts, source: src, sourceLabel: `${srcName} → Ống chính ${zoneCodes[tz] || tz}`, autoSource: `${src}_${tz}`, targetZone: tz, plotId: tz,
      });
    });
    if (firstPipeId) {
      ov.selected = { type: 'PIPE', id: firstPipeId };
      ov.tool = 'SELECT';
      panel.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x.dataset.tool === 'SELECT'));
      syncIrrCursor();
    }
    ov.draftPipe = null;
    const hint = document.getElementById('irr-pipe-hint');
    if (hint) hint.style.display = 'none';
    renderIrrProps();
    rebuildIrrigation();
    syncUndoBtn();
    showDemoToast(`Đã ghim ống chính gọn (${zTag}) — kéo chấm xanh/cam/vàng hoặc bấm nút sửa!`);
  });
  document.getElementById('irr-undo').addEventListener('click', () => {
    if (ov.draftPipe && ov.draftPipe.pts.length > 0) {
      ov.draftPipe.pts.pop();
      const hint = document.getElementById('irr-pipe-hint');
      const hintTxt = document.getElementById('irr-pipe-hint-txt');
      if (!ov.draftPipe.pts.length) {
        ov.draftPipe = null;
        if (hint) hint.style.display = 'none';
      } else if (hintTxt) {
        hintTxt.textContent = `Đang vẽ ${ov.draftPipe.kind === 'MAIN' ? 'ống chính' : 'ống nhánh'}: ${ov.draftPipe.pts.length} điểm — bấm Hoàn tất khi xong:`;
      }
      syncUndoBtn();
      rebuildIrrigation();
      showDemoToast('Đã quay lại bỏ điểm cuối của đường ống!');
      return;
    }
    if (!ov.undoStack.length) return;
    ov.plan = ov.undoStack.pop();
    syncUndoBtn();
    rebuildIrrigation(); showDemoToast('Đã quay lại bước trước!');
  });
  document.getElementById('irr-finish-pipe').addEventListener('click', () => {
    if (ov.draftPipe && ov.draftPipe.pts.length >= 2) {
      pushUndo();
      if (ov.draftPipe.editPipeId) {
        const ex = ov.plan.pipes.find(p => p.id === ov.draftPipe.editPipeId);
        if (ex) {
          ex.pts = ov.draftPipe.pts;
          ov.selected = { type: 'PIPE', id: ex.id };
        }
        showDemoToast('Đã cập nhật nối tiếp đường ống!');
      } else {
        const newId = `PP-${Date.now() % 10000}`;
        ov.plan.pipes.push({
          id: newId, kind: ov.draftPipe.kind,
          mat: ov.draftPipe.kind === 'MAIN' ? 'PVC' : 'PE',
          dia: ov.draftPipe.kind === 'MAIN' ? 49 : 16,
          plotId: ov.targetZone !== 'ALL' ? ov.targetZone : null,
          targetZone: ov.targetZone !== 'ALL' ? ov.targetZone : null,
          pts: ov.draftPipe.pts,
        });
        ov.selected = { type: 'PIPE', id: newId };
        showDemoToast('Đã thêm đường ống — có thể kéo chỉnh ngay!');
      }
      ov.tool = 'SELECT';
      panel.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x.dataset.tool === 'SELECT'));
      syncIrrCursor();
    }
    ov.draftPipe = null; document.getElementById('irr-pipe-hint').style.display = 'none';
    syncUndoBtn();
    renderIrrProps();
    rebuildIrrigation();
  });
  document.getElementById('irr-cancel-pipe').addEventListener('click', () => {
    ov.draftPipe = null; document.getElementById('irr-pipe-hint').style.display = 'none';
    syncUndoBtn(); rebuildIrrigation();
  });
  document.getElementById('irr-chk-spray').addEventListener('change', (e) => { ov.showSpray = e.target.checked; rebuildIrrigation(); });
  document.getElementById('irr-chk-dry').addEventListener('change', (e) => { ov.showDry = e.target.checked; rebuildIrrigation(); });
  document.getElementById('irr-auto-go').addEventListener('click', () => {
    const pid = ov.targetZone || document.getElementById('irr-auto-plot').value || 'ALL';
    const step = Math.max(3, Number(document.getElementById('irr-auto-step').value || 9));
    const rad = Math.max(1.5, Number(document.getElementById('irr-auto-rad').value || 5.5));
    const addBranch = !!document.getElementById('irr-chk-branch')?.checked;
    if (CROP_ZONES.has(pid)) {
      const tgts = getTargetTreesForZone(pid);
      if (!tgts.length) { showDemoToast(`Chưa có cây ${zoneLabels[pid]} nào trên bản đồ!`); return; }
      pushUndo();
      // Xóa sạch béc & ống nhánh CŨ của riêng loại cây này (giữ nguyên ống chính dùng chung của khu đất!)
      ov.plan.emitters = ov.plan.emitters.filter(em => em.targetZone !== pid && em.plotId !== pid);
      ov.plan.pipes = ov.plan.pipes.filter(pp => !(pp.kind === 'BRANCH' && (pp.targetZone === pid || pp.plotId === pid)));
      const nowTag = Date.now() % 10000;
      const byHostPlot = new Map();
      tgts.forEach(tr => {
        const hp = tr.hostPlotId || inferPlotIdAt(tr.x, tr.z) || 'LOT-CF-NHO';
        if (!byHostPlot.has(hp)) byHostPlot.set(hp, []);
        byHostPlot.get(hp).push(tr);
      });
      let placed = 0, branches = 0, rowsDone = 0;
      const emitSubBranchesForDetached = (detachedSegs, fullRows, isH, tPid, targetZone, nowTagStr) => {
        if (!detachedSegs.length || !fullRows.length) return 0;
        const groups = new Map();
        detachedSegs.forEach(ds => {
          const entryAlong = ds.entryAlong;
          let bestAnchor = null, bestDist = Infinity;
          for (const fr of fullRows) {
            const covers = entryAlong >= fr.minAlong - 8 && entryAlong <= fr.maxAlong + 8;
            if (!covers) continue;
            const d = Math.abs(fr.rAvg - ds.rAvg);
            if (d < bestDist) { bestDist = d; bestAnchor = fr; }
          }
          if (!bestAnchor) {
            for (const fr of fullRows) {
              const d = Math.abs(fr.rAvg - ds.rAvg);
              if (d < bestDist) { bestDist = d; bestAnchor = fr; }
            }
          }
          if (!bestAnchor) return;
          const side = ds.rAvg < bestAnchor.rAvg ? 'L' : 'R';
          const band = Math.round(entryAlong / 16) * 16;
          const gKey = `${bestAnchor.rAvg}|${side}|${band}`;
          if (!groups.has(gKey)) groups.set(gKey, { anchor: bestAnchor, items: [] });
          groups.get(gKey).items.push(ds);
        });
        let added = 0;
        let gi = 0;
        groups.forEach(({ anchor, items }) => {
          gi++;
          const feedAlong = Math.round(Math.min(...items.map(it => it.entryAlong)) * 10) / 10;
          const clampedAlong = Math.max(anchor.minAlong, Math.min(anchor.maxAlong, feedAlong));
          const allPts = [...items.map(it => (isH ? [clampedAlong, it.rAvg] : [it.rAvg, clampedAlong])), (isH ? [clampedAlong, anchor.rAvg] : [anchor.rAvg, clampedAlong])];
          allPts.sort((a, b) => (isH ? (a[1] - b[1]) : (a[0] - b[0])));
          const dedup = [];
          allPts.forEach(pt => {
            if (!dedup.length || Math.hypot(pt[0] - dedup[dedup.length - 1][0], pt[1] - dedup[dedup.length - 1][1]) > 0.4) {
              dedup.push([Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10]);
            }
          });
          if (dedup.length >= 2) {
            ov.plan.pipes.push({
              id: `SUB-${zoneCodes[targetZone] || targetZone}-${nowTagStr}-${gi}`,
              kind: 'BRANCH', subBranch: true, mat: 'PE', dia: 20,
              plotId: tPid, targetZone,
              sourceLabel: `Nhánh 3 ${zoneCodes[targetZone] || targetZone} (tách từ nhánh phụ)`,
              pts: dedup,
            });
            added++;
          }
        });
        return added;
      };
      byHostPlot.forEach((pts, tPid) => {
        const plot = getData()?.plots?.find(p => p.id === tPid);
        const isH = (plot?.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';
        const isOld = plot?.crop_type === 'COFFEE_OLD';
        const isYoung = plot?.crop_type === 'COFFEE_YOUNG';
        const rowStep = isH ? (isOld ? 4.1 : (isYoung ? 6.8 : 4.8)) : (isOld ? 5.0 : (isYoung ? 5.4 : 4.8));
        // Gom cây theo ĐÚNG hướng hàng của khu đất (ví dụ CF-NHO chạy dọc Bắc-Nam -> KHÔNG cắt ngang!)
        const sorted = [...pts].sort((a, b) => (isH ? (a.z - b.z) : (a.x - b.x)));
        const rowClusters = [];
        sorted.forEach(tr => {
          const coord = isH ? tr.z : tr.x;
          const last = rowClusters[rowClusters.length - 1];
          if (!last || Math.abs(coord - last.avg) > rowStep * 0.48) {
            rowClusters.push({ sum: coord, avg: coord, trees: [tr] });
          } else {
            last.sum += coord; last.trees.push(tr); last.avg = last.sum / last.trees.length;
          }
        });
        const headerCoord = getSharedHeaderCoord(tPid, plot, pts);
        const yard = getData()?.infrastructure_3d?.yard;
        const newHeadPts = [];
        const detachedSegs = [];
        const fullRows = [];
        rowClusters.forEach(cl => {
          cl.trees.sort((a, b) => (isH ? (a.x - b.x) : (a.z - b.z)));
          const segs = splitRowSegmentsAroundYard(cl.trees, isH, tPid, yard);
          const rAvg = Math.round(cl.avg * 10) / 10;
          const headPt = isH ? [headerCoord, rAvg] : [rAvg, headerCoord];
          const first0 = segs[0]?.[0];
          const distFromHead = first0 ? Math.hypot(first0.x - headPt[0], first0.z - headPt[1]) : 999;
          if (distFromHead <= 14 && segs[0]?.length >= 2) {
            const s0 = segs[0];
            fullRows.push({
              rAvg,
              minAlong: isH ? s0[0].x : s0[0].z,
              maxAlong: isH ? s0[s0.length - 1].x : s0[s0.length - 1].z,
            });
          }
        });
        rowClusters.forEach((cl, ci) => {
          rowsDone++;
          // Đặt béc giãn đều theo bước `step` (KHÔNG đặt chồng lên từng trụ tiêu!)
          const rowPlaced = [];
          cl.trees.forEach((tr, ti) => {
            if (ti === 0 || Math.hypot(tr.x - rowPlaced[rowPlaced.length - 1].x, tr.z - rowPlaced[rowPlaced.length - 1].z) >= step) {
              rowPlaced.push(tr);
            }
          });
          if (!rowPlaced.length) rowPlaced.push(cl.trees[0]);
          rowPlaced.forEach(tr => {
            placed++;
            ov.plan.emitters.push({
              id: `EM-${pid}-${nowTag}-${placed}`,
              x: tr.x, z: tr.z, radius: rad, spacing: step,
              plotId: tPid, targetZone: pid,
            });
          });
          if (addBranch) {
            const rAvg = Math.round(cl.avg * 10) / 10;
            const headPt = isH ? [headerCoord, rAvg] : [rAvg, headerCoord];
            const segs = splitRowSegmentsAroundYard(cl.trees, isH, tPid, yard);
            const firstSeg0 = segs[0]?.[0];
            const distFromHead = firstSeg0 ? Math.hypot(firstSeg0.x - headPt[0], firstSeg0.z - headPt[1]) : 0;
            // KHÔNG kéo ống phụ chạy rỗng >14m từ ống chính (kể cả hàng lẻ Col 1 / Col 21!)
            const attachToMain = distFromHead <= 14 || !fullRows.length;
            if (attachToMain) newHeadPts.push(headPt);
            segs.forEach((seg, si) => {
              const first = seg[0], last = seg[seg.length - 1];
              const isAttached = si === 0 && attachToMain;
              const rawPts = isAttached
                ? (isH
                  ? [headPt, [last.x, rAvg], [first.x, rAvg]]
                  : (tPid === 'LOT-CF-TRUNG' ? [headPt, [rAvg, last.z], [rAvg, first.z]] : [headPt, [rAvg, first.z], [rAvg, last.z]]))
                : (isH ? [[first.x, rAvg], [last.x, rAvg]] : [[rAvg, first.z], [rAvg, last.z]]);
              const cleanPts = [];
              rawPts.forEach(pt => {
                const rp = [Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10];
                if (!cleanPts.length || Math.hypot(rp[0] - cleanPts[cleanPts.length - 1][0], rp[1] - cleanPts[cleanPts.length - 1][1]) > 0.4) {
                  cleanPts.push(rp);
                }
              });
              if (cleanPts.length >= 2) {
                ov.plan.pipes.push({
                  id: `BR-${pid}-${nowTag}-${ci + 1}-${si + 1}`, kind: 'BRANCH', mat: 'PE', dia: 16,
                  plotId: tPid, targetZone: pid,
                  sourceLabel: `Nhánh ${zoneCodes[pid]} H${ci + 1}${segs.length > 1 ? (si === 0 ? ' (Bắc)' : ' (Nam)') : ''}`,
                  pts: cleanPts,
                });
                branches++;
              }
              if (!isAttached && seg.length >= 1) {
                detachedSegs.push({ rAvg, entryAlong: Math.round((isH ? first.x : first.z) * 10) / 10 });
              }
            });
          }
        });
        if (addBranch) {
          branches += emitSubBranchesForDetached(detachedSegs, fullRows, isH, tPid, pid, nowTag);
        }
        // Gộp thẳng vào 1 ống chính chung duy nhất của khu đất (KHÔNG sinh thêm ống chính mới!)
        if (addBranch && newHeadPts.length) mergeIntoSharedMainHeader(tPid, isH, newHeadPts, nowTag);
      });
      rebuildIrrigation();
      showDemoToast(`Đã rải gọn ${rowsDone} hàng (${placed} béc theo bước ${step}m, ${branches} ống phụ mảnh) nối vào ống chính chung cho ${zoneLabels[pid]}!`);
      return;
    }
    const targetPlots = pid === 'ALL'
      ? (getData()?.plots || []).map(p => p.id)
      : [pid];
    const allPts = getAllCoffeePoints();
    if (!allPts.length) { showDemoToast('Đang tải dữ liệu cây, vui lòng thử lại!'); return; }
    pushUndo();
    // Thay thế sạch béc & ống nhánh CŨ của riêng cà phê đúng khu đang chọn (dùng chung 1 ống chính với tiêu!)
    const tSet = new Set(targetPlots);
    ov.plan.emitters = ov.plan.emitters.filter(em => !(tSet.has(getItemZone(em)) && !CROP_ZONES.has(em.targetZone)));
    ov.plan.pipes = ov.plan.pipes.filter(pp => !(pp.kind === 'BRANCH' && tSet.has(getItemZone(pp)) && !CROP_ZONES.has(pp.targetZone)));
    let totalPlaced = 0, totalBranches = 0, totalRows = 0;
    const nowTag = Date.now() % 10000;
    targetPlots.forEach(tPid => {
      const plot = getData()?.plots?.find(p => p.id === tPid);
      const poly = plot?.polygon_xz || [];
      const pts = allPts.filter(t => t.plotId === tPid && (!poly.length || pointInPoly(t.x, t.z, poly)));
      if (!pts.length) return;
      const isH = (plot?.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';
      const isOld = plot?.crop_type === 'COFFEE_OLD';
      const isYoung = plot?.crop_type === 'COFFEE_YOUNG';
      const rowStep = isH ? (isOld ? 4.1 : (isYoung ? 6.8 : 4.8)) : (isOld ? 5.0 : (isYoung ? 5.4 : 4.8));

      // 1) Gom TOÀN BỘ cây vào từng hàng thực tế TRƯỚC (không bỏ sót bất kỳ hàng nào!)
      const sortedAll = [...pts].sort((a, b) => (isH ? (a.z - b.z) : (a.x - b.x)));
      const rowClusters = [];
      sortedAll.forEach(tr => {
        const coord = isH ? tr.z : tr.x;
        const last = rowClusters[rowClusters.length - 1];
        if (!last || Math.abs(coord - last.avg) > rowStep * 0.48) {
          rowClusters.push({ sum: coord, avg: coord, trees: [tr] });
        } else {
          last.sum += coord;
          last.trees.push(tr);
          last.avg = last.sum / last.trees.length;
        }
      });

      // 2) Tính tọa độ ống chính gom đầu hàng (header manifold) nối liền MỌI ống nhánh!
      const headerPts = [];
      let headerCoord = 0;
      if (isH) {
        // CF-GIA: ống gom chạy dọc mép Đông sát đường trục chính
        const maxX = Math.max(...pts.map(t => t.x));
        headerCoord = Math.round((maxX + 1.8) * 10) / 10;
      } else if (tPid === 'LOT-CF-TRUNG') {
        // CF-TRUNG: ống gom chạy ngang mép Nam sát đường Ao 1/Ao 2
        const maxZ = Math.max(...pts.map(t => t.z));
        headerCoord = Math.round((maxZ + 1.8) * 10) / 10;
      } else {
        // CF-NHO: ống gom chạy ngang mép Bắc sát Ao 1/Ao 2 nối kín từng hàng
        const minZ = Math.min(...pts.map(t => t.z));
        headerCoord = Math.round((minZ - 2.0) * 10) / 10;
      }

      // 3) Trên TỪNG hàng độc lập: đặt béc theo bước `step` & tự nối MỌI đoạn rời (Col 1, Nam khu nhà, Col 21...) bằng nhánh 3 (SUB) ngắn!
      const yardCf = getData()?.infrastructure_3d?.yard;
      const cfDetachedSegs = [];
      const cfFullRows = [];
      rowClusters.forEach(cl => {
        cl.trees.sort((a, b) => (isH ? (a.x - b.x) : (a.z - b.z)));
        const segs = splitRowSegmentsAroundYard(cl.trees, isH, tPid, yardCf);
        const rAvg = Math.round(cl.avg * 10) / 10;
        const headPt = isH ? [headerCoord, rAvg] : [rAvg, headerCoord];
        const first0 = segs[0]?.[0];
        const distFromHead = first0 ? Math.hypot(first0.x - headPt[0], first0.z - headPt[1]) : 999;
        if (distFromHead <= 14 && segs[0]?.length >= 2) {
          const s0 = segs[0];
          cfFullRows.push({
            rAvg,
            minAlong: isH ? s0[0].x : s0[0].z,
            maxAlong: isH ? s0[s0.length - 1].x : s0[s0.length - 1].z,
          });
        }
      });
      rowClusters.forEach(cl => {
        totalRows++;
        const rowPlaced = [];
        cl.trees.forEach((tr, ti) => {
          if (ti === 0 || Math.hypot(tr.x - rowPlaced[rowPlaced.length - 1].x, tr.z - rowPlaced[rowPlaced.length - 1].z) >= step) {
            rowPlaced.push(tr);
          }
        });
        if (!rowPlaced.length) rowPlaced.push(cl.trees[0]);
        rowPlaced.forEach(tr => {
          totalPlaced++;
          ov.plan.emitters.push({
            id: `EM-${nowTag}-${totalPlaced}`,
            x: tr.x, z: tr.z, radius: rad, spacing: step,
            plotId: tPid, targetZone: tPid,
          });
        });

        if (addBranch) {
          const rAvg = Math.round(cl.avg * 10) / 10;
          const headPt = isH ? [headerCoord, rAvg] : [rAvg, headerCoord];
          const segs = splitRowSegmentsAroundYard(cl.trees, isH, tPid, yardCf);
          const firstSeg0 = segs[0]?.[0];
          const distFromHead = firstSeg0 ? Math.hypot(firstSeg0.x - headPt[0], firstSeg0.z - headPt[1]) : 0;
          // KHÔNG kéo ống phụ chạy không có cây >14m từ ống chính (bỏ đoạn trống West Col 1 & North-East Col 21!)
          const attachToMain = distFromHead <= 14 || !cfFullRows.length;
          if (attachToMain) headerPts.push(headPt);
          segs.forEach((seg, si) => {
            const first = seg[0], last = seg[seg.length - 1];
            const isAttached = si === 0 && attachToMain;
            let branchPts;
            if (!isAttached) {
              branchPts = isH ? [[first.x, rAvg], [last.x, rAvg]] : [[rAvg, first.z], [rAvg, last.z]];
            } else if (isH) {
              branchPts = [headPt, [last.x, rAvg], [first.x, rAvg]];
            } else if (tPid === 'LOT-CF-TRUNG') {
              branchPts = [headPt, [rAvg, last.z], [rAvg, first.z]];
            } else {
              branchPts = [headPt, [rAvg, first.z], [rAvg, last.z]];
            }
            const cleanPts = [];
            branchPts.forEach(pt => {
              if (!cleanPts.length || Math.hypot(pt[0] - cleanPts[cleanPts.length - 1][0], pt[1] - cleanPts[cleanPts.length - 1][1]) > 0.4) {
                cleanPts.push([Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10]);
              }
            });
            if (cleanPts.length >= 2) {
              ov.plan.pipes.push({
                id: `BR-${nowTag}-${totalBranches++}`,
                kind: 'BRANCH', mat: 'PE', dia: 16,
                plotId: tPid, targetZone: tPid,
                pts: cleanPts,
              });
            }
            if (!isAttached && seg.length >= 1) {
              cfDetachedSegs.push({ rAvg, entryAlong: Math.round((isH ? first.x : first.z) * 10) / 10 });
            }
          });
        }
      });
      if (addBranch && cfDetachedSegs.length && cfFullRows.length) {
        const groups = new Map();
        cfDetachedSegs.forEach(ds => {
          let bestAnchor = null, bestDist = Infinity;
          for (const fr of cfFullRows) {
            if (ds.entryAlong < fr.minAlong - 8 || ds.entryAlong > fr.maxAlong + 8) continue;
            const d = Math.abs(fr.rAvg - ds.rAvg);
            if (d < bestDist) { bestDist = d; bestAnchor = fr; }
          }
          if (!bestAnchor) {
            for (const fr of cfFullRows) {
              const d = Math.abs(fr.rAvg - ds.rAvg);
              if (d < bestDist) { bestDist = d; bestAnchor = fr; }
            }
          }
          if (!bestAnchor) return;
          const side = ds.rAvg < bestAnchor.rAvg ? 'L' : 'R';
          const band = Math.round(ds.entryAlong / 16) * 16;
          const gKey = `${bestAnchor.rAvg}|${side}|${band}`;
          if (!groups.has(gKey)) groups.set(gKey, { anchor: bestAnchor, items: [] });
          groups.get(gKey).items.push(ds);
        });
        let gi = 0;
        groups.forEach(({ anchor, items }) => {
          gi++;
          const feedAlong = Math.round(Math.min(...items.map(it => it.entryAlong)) * 10) / 10;
          const clampedAlong = Math.max(anchor.minAlong, Math.min(anchor.maxAlong, feedAlong));
          const allPts = [...items.map(it => (isH ? [clampedAlong, it.rAvg] : [it.rAvg, clampedAlong])), (isH ? [clampedAlong, anchor.rAvg] : [anchor.rAvg, clampedAlong])];
          allPts.sort((a, b) => (isH ? (a[1] - b[1]) : (a[0] - b[0])));
          const dedup = [];
          allPts.forEach(pt => {
            if (!dedup.length || Math.hypot(pt[0] - dedup[dedup.length - 1][0], pt[1] - dedup[dedup.length - 1][1]) > 0.4) {
              dedup.push([Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10]);
            }
          });
          if (dedup.length >= 2) {
            ov.plan.pipes.push({
              id: `SUB-${zoneCodes[tPid] || tPid}-${nowTag}-${gi}`, kind: 'BRANCH', subBranch: true, mat: 'PE', dia: 20,
              plotId: tPid, targetZone: tPid,
              sourceLabel: `Nhánh 3 ${zoneCodes[tPid] || tPid} (tách từ nhánh phụ)`,
              pts: dedup,
            });
            totalBranches++;
          }
        });
      }

      // 4) Gộp thẳng vào 1 ống chính chung (MAIN header manifold) duy nhất của khu đất!
      if (addBranch && headerPts.length >= 2) {
        mergeIntoSharedMainHeader(tPid, isH, headerPts, nowTag);
      }
    });
    rebuildIrrigation();
    showDemoToast(`Đã rải đủ ${totalRows} hàng (${totalPlaced} béc, ${totalBranches} ống nhánh nối kín ống chính) cho ${pid === 'ALL' ? 'toàn trang trại' : (zoneLabels[pid] || pid)}!`);
  });
  document.getElementById('irr-prop-del').addEventListener('click', () => {
    if (!ov.selected) return;
    pushUndo(); deleteIrrItem(ov.selected.type, ov.selected.id);
  });
  const adjustPipeEnd = (deltaM) => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp || !pp.pts || pp.pts.length < 2) return;
    const n = pp.pts.length;
    const a = pp.pts[n - 2], b = pp.pts[n - 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    if (deltaM < 0 && len <= 5.5 && n <= 2) {
      showDemoToast('Ống đã ngắn tối thiểu (~5m).'); return;
    }
    pushUndo();
    const newLen = Math.max(2.0, len + deltaM);
    pp.pts[n - 1] = [Math.round((a[0] + (dx / len) * newLen) * 10) / 10, Math.round((a[1] + (dz / len) * newLen) * 10) / 10];
    renderIrrProps(); rebuildIrrigation();
    showDemoToast(`${deltaM > 0 ? 'Đã kéo dài' : 'Đã thu ngắn'} ống (${Math.round(getPipeLength(pp))} m)`);
  };
  document.getElementById('irr-pipe-extend')?.addEventListener('click', () => adjustPipeEnd(5));
  document.getElementById('irr-pipe-shorten')?.addEventListener('click', () => adjustPipeEnd(-5));
  document.getElementById('irr-pipe-addnode')?.addEventListener('click', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp || !pp.pts || pp.pts.length < 2) return;
    pushUndo();
    const i = Math.floor((pp.pts.length - 1) / 2);
    const a = pp.pts[i], b = pp.pts[i + 1];
    pp.pts.splice(i + 1, 0, [Math.round(((a[0] + b[0]) * 0.5) * 10) / 10, Math.round(((a[1] + b[1]) * 0.5) * 10) / 10]);
    renderIrrProps(); rebuildIrrigation();
    showDemoToast('Đã thêm chấm vàng điểm uốn giữa ống — kéo để uốn!');
  });
  document.getElementById('irr-pipe-delnode')?.addEventListener('click', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp || !pp.pts || pp.pts.length <= 2) {
      showDemoToast('Ống cần tối thiểu 2 mốc đầu & cuối.'); return;
    }
    pushUndo();
    const delIdx = (ov.selectedNodeIdx != null && ov.selectedNodeIdx > 0 && ov.selectedNodeIdx < pp.pts.length - 1)
      ? ov.selectedNodeIdx
      : (pp.pts.length - 2);
    pp.pts.splice(delIdx, 1);
    ov.selectedNodeIdx = null;
    renderIrrProps(); rebuildIrrigation();
    showDemoToast('Đã xóa 1 điểm uốn khỏi ống!');
  });
  document.getElementById('irr-pipe-split')?.addEventListener('click', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp || !pp.pts || pp.pts.length < 2) return;
    pushUndo();
    const tag = Date.now() % 10000;
    let firstPts = [], secondPts = [];
    if (pp.pts.length === 2) {
      const a = pp.pts[0], b = pp.pts[1];
      const mid = [Math.round(((a[0] + b[0]) * 0.5) * 10) / 10, Math.round(((a[1] + b[1]) * 0.5) * 10) / 10];
      firstPts = [a, mid];
      secondPts = [[mid[0], mid[1]], b];
    } else {
      const midIdx = Math.floor(pp.pts.length / 2);
      firstPts = pp.pts.slice(0, midIdx + 1);
      secondPts = pp.pts.slice(midIdx);
    }
    pp.pts = firstPts;
    const part2 = { ...structuredClone(pp), id: `${pp.id}-B${tag}`, pts: secondPts, autoSource: undefined, autoHeader: false };
    ov.plan.pipes.push(part2);
    ov.selected = { type: 'PIPE', id: pp.id };
    renderIrrProps(); rebuildIrrigation();
    showDemoToast('Đã cắt đôi ống thành 2 đoạn độc lập — dời từng đoạn thoải mái!');
  });
  document.getElementById('irr-pipe-toggle-kind')?.addEventListener('click', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp) return;
    pushUndo();
    if (pp.kind === 'MAIN') { pp.kind = 'BRANCH'; pp.mat = 'PE'; pp.dia = 16; }
    else { pp.kind = 'MAIN'; pp.mat = 'PVC'; pp.dia = 49; }
    renderIrrProps(); rebuildIrrigation();
    showDemoToast(`Đã đổi thành ${pp.kind === 'MAIN' ? 'Ống chính PVC Ø49' : 'Ống nhánh PE Ø16'}!`);
  });
  document.getElementById('irr-pipe-continue')?.addEventListener('click', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp || !pp.pts || !pp.pts.length) return;
    ov.draftPipe = { kind: pp.kind, editPipeId: pp.id, pts: pp.pts.map(p => [p[0], p[1]]) };
    ov.tool = pp.kind === 'MAIN' ? 'MAIN_PIPE' : 'BRANCH_PIPE';
    panel.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x.dataset.tool === ov.tool));
    syncIrrCursor();
    const hint = document.getElementById('irr-pipe-hint');
    const hintTxt = document.getElementById('irr-pipe-hint-txt');
    if (hint) hint.style.display = '';
    if (hintTxt) hintTxt.textContent = `Đang vẽ tiếp ${pp.kind === 'MAIN' ? 'ống chính' : 'ống nhánh'}: ${ov.draftPipe.pts.length} điểm — bấm thêm rồi Hoàn tất:`;
    syncUndoBtn();
    rebuildIrrigation();
    showDemoToast('Bấm tiếp trên bản đồ để nối dài đầu cuối ống!');
  });
  document.getElementById('irr-pipe-flip')?.addEventListener('click', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id);
    if (!pp || !pp.pts || pp.pts.length < 2) return;
    pushUndo();
    pp.pts.reverse();
    renderIrrProps(); rebuildIrrigation();
    showDemoToast('Đã đảo 2 đầu ống!');
  });
  ['irr-prop-mat', 'irr-prop-dia'].forEach(id => document.getElementById(id).addEventListener('change', () => {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected?.id); if (!pp) return;
    pushUndo();
    pp.mat = document.getElementById('irr-prop-mat').value;
    pp.dia = Number(document.getElementById('irr-prop-dia').value);
    rebuildIrrigation();
  }));
  ['irr-prop-rad', 'irr-prop-spc'].forEach(id => document.getElementById(id).addEventListener('input', () => {
    const em = ov.plan.emitters.find(x => x.id === ov.selected?.id); if (!em) return;
    em.radius = Math.max(1, Number(document.getElementById('irr-prop-rad').value || 5));
    em.spacing = Math.max(2, Number(document.getElementById('irr-prop-spc').value || 9));
    rebuildIrrigation();
  }));
  document.getElementById('irr-btn-est').addEventListener('click', () => {
    const st = computeStats();
    const up = getUnitPrices();
    const modal = document.getElementById('modal-ov-kpi-detail');
    document.getElementById('ov-modal-title').textContent = 'Dự trù vật tư tưới (đơn giá động từ CSDL — không ghi thật)';
    document.getElementById('ov-modal-body').innerHTML = `
      <p style="margin:0 0 8px;"><strong>Không tự ghi vào chi phí thực tế.</strong> Độ phủ: <strong>${fmtNum(st.covered)} / ${fmtNum(st.total)}</strong> cây. Đơn giá đọc trực tiếp từ <strong>Tab Dự trù</strong>.</p>
      <table class="data-table">
        <thead><tr><th>Hạng mục</th><th class="num-col">SL</th><th class="num-col">Thành tiền</th></tr></thead>
        <tbody>
          <tr><td>Ống chính (PVC ${fmtVnd(up.PIPE_MAIN.PVC)}/m)</td><td style="text-align:right;">${fmtNum(st.mainM)} m</td><td style="text-align:right;">${fmtVnd(st.mainCost)}</td></tr>
          <tr><td>Ống nhánh (PE ${fmtVnd(up.PIPE_BRANCH.PE)}/m)</td><td style="text-align:right;">${fmtNum(st.branchM)} m</td><td style="text-align:right;">${fmtVnd(st.branchCost)}</td></tr>
          <tr><td>Béc tưới (${fmtVnd(up.EMITTER)}/cái)</td><td style="text-align:right;">${fmtNum(ov.plan.emitters.length)}</td><td style="text-align:right;">${fmtVnd(ov.plan.emitters.length * up.EMITTER)}</td></tr>
          <tr><td>Van khóa (${fmtVnd(up.VALVE)}/cái)</td><td style="text-align:right;">${ov.plan.valves.length}</td><td style="text-align:right;">${fmtVnd(ov.plan.valves.length * up.VALVE)}</td></tr>
          <tr><td>Máy bơm (${fmtVnd(up.PUMP)})</td><td style="text-align:right;">${ov.plan.pumps.length}</td><td style="text-align:right;">${fmtVnd(ov.plan.pumps.length * up.PUMP)}</td></tr>
          <tr style="font-weight:800;background:#f3f4f6;"><td colspan="2">Tổng dự kiến</td><td style="text-align:right;">${fmtVnd(st.cost)}</td></tr>
        </tbody>
      </table>`;
    modal.classList.add('open');
  });
  document.getElementById('irr-plan-save').addEventListener('click', () => {
    const nm = (document.getElementById('irr-plan-name').value || '').trim() || `Phương án ${ov.plans.length + 1}`;
    const c = safeClonePlan(ov.plan); c.id = `PA-${Date.now()}`; c.name = nm;
    ov.plans.push(c); ov.activePlanId = c.id; ov.plan = safeClonePlan(c);
    persistPlans(false);
    _pushActivePlanToServer(true);
    document.getElementById('irr-plan-name').value = '';
    renderPlans(); showDemoToast(`Đã lưu & đồng bộ "${nm}" lên máy chủ!`);
  });

  renderPlans();
}

function renderPlans() {
  const box = document.getElementById('irr-plans-list');
  if (!box) return;
  box.innerHTML = ov.plans.map(pl => `
    <div class="irr-plan-item ${pl.id === ov.activePlanId ? 'active' : ''}">
      <span style="flex:1;cursor:pointer;" data-load-p="${pl.id}">${pl.name}</span>
      <button type="button" class="irr-btn danger" data-del-p="${pl.id}" style="min-height:22px;padding:0 6px;font-size:11px;">✕</button>
    </div>`).join('');
  box.querySelectorAll('[data-load-p]').forEach(el => el.addEventListener('click', () => {
    const f = ov.plans.find(x => x.id === el.dataset.loadP); if (!f) return;
    ov.activePlanId = f.id; ov.plan = safeClonePlan(f); rebuildIrrigation(false); renderPlans(); showDemoToast(`Đã nạp: ${f.name}`);
  }));
  box.querySelectorAll('[data-del-p]').forEach(b => b.addEventListener('click', async () => {
    if (ov.plans.length <= 1) return;
    const delId = b.dataset.delP;
    ov.plans = ov.plans.filter(x => x.id !== delId);
    try { localStorage.setItem(LS_KEY, JSON.stringify(ov.plans)); } catch {}
    try { await fetch(`/api/irrigation-plans/${encodeURIComponent(delId)}`, { method: 'DELETE', headers: { 'X-TP-Fresh': '6.29.1' } }); } catch {}
    if (ov.activePlanId === delId) { ov.activePlanId = ov.plans[0].id; ov.plan = safeClonePlan(ov.plans[0]); _pushActivePlanToServer(true); }
    rebuildIrrigation(false); renderPlans();
  }));
}

function renderPinnedIrrList() {
  const box = document.getElementById('irr-pinned-list');
  if (!box) return;
  const z = (ov.irrOpen && ov.targetZone && ov.targetZone !== 'ALL') ? ov.targetZone : 'ALL';
  const rows = [];
  ov.plan.pumps.forEach(pm => {
    const srcTag = pm.sourceLabel ? ` ${pm.sourceLabel}` : '';
    rows.push({ type: 'PUMP', id: pm.id, label: `⚡ Bơm${srcTag} (${Math.round(pm.x)}, ${Math.round(pm.z)})` });
  });
  ov.plan.valves.filter(v => z === 'ALL' || isInActiveZone(v, z)).forEach(v => rows.push({ type: 'VALVE', id: v.id, label: `🔴 Van (${Math.round(v.x)}, ${Math.round(v.z)})` }));
  ov.plan.pipes.filter(pp => z === 'ALL' || isInActiveZone(pp, z, pp.kind === 'MAIN')).forEach(pp => {
    let len = 0;
    for (let i = 1; i < (pp.pts || []).length; i++) len += Math.hypot(pp.pts[i][0] - pp.pts[i - 1][0], pp.pts[i][1] - pp.pts[i - 1][1]);
    const srcTag = pp.sourceLabel ? ` (${pp.sourceLabel})` : '';
    rows.push({ type: 'PIPE', id: pp.id, label: `${pp.kind === 'MAIN' ? '🔵 Ống chính' : '💠 Ống nhánh'}${srcTag} Ø${pp.dia || 16} · ${Math.round(len)} m` });
  });
  const visEm = ov.plan.emitters.filter(em => z === 'ALL' || isInActiveZone(em, z));
  visEm.slice(0, 18).forEach(em => rows.push({ type: 'EMITTER', id: em.id, label: `💧 Béc (${Math.round(em.x)}, ${Math.round(em.z)})` }));
  const moreEm = Math.max(0, visEm.length - 18);
  if (!rows.length) {
    box.innerHTML = `<div style="font-size:11.5px;color:#64748b;padding:3px 2px;">${z === 'ALL' ? 'Chưa có ống/béc nào được ghim.' : 'Khu đang chọn chưa có ống/béc nào.'}</div>`;
    return;
  }
  box.innerHTML = rows.map(r => `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:11.5px;padding:3px 6px;border-radius:6px;background:${ov.selected?.id === r.id ? '#dbeafe' : '#f8fafc'};border:1px solid ${ov.selected?.id === r.id ? '#2563eb' : '#cbd5e1'};color:#0f172a;">
      <span data-pin-sel-type="${r.type}" data-pin-sel-id="${r.id}" title="Bấm để chọn & chỉnh sửa đối tượng này trên bản đồ" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;color:#1d4ed8;font-weight:600;flex:1;">${r.label}</span>
      <button type="button" class="irr-btn danger" data-pin-del-type="${r.type}" data-pin-del-id="${r.id}" style="min-height:20px;padding:0 6px;font-size:10.5px;flex-shrink:0;">Xóa</button>
    </div>`).join('') + (moreEm > 0 ? `<div style="font-size:11px;color:#475569;text-align:center;padding:2px;">...và ${moreEm} béc nữa (dùng nút "Xóa tất cả béc" ở trên)</div>` : '');
  box.querySelectorAll('[data-pin-sel-id]').forEach(el => el.addEventListener('click', () => {
    const tp = el.dataset.pinSelType, id = el.dataset.pinSelId;
    ov.selected = { type: tp, id };
    ov.tool = 'SELECT';
    const pan = document.getElementById('irr-demo-panel');
    pan?.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x.dataset.tool === 'SELECT'));
    const f3d = getEngine();
    if (f3d && tp === 'PIPE') {
      const pp = ov.plan.pipes.find(x => x.id === id);
      if (pp?.pts?.length) {
        const mid = pp.pts[Math.floor(pp.pts.length / 2)];
        if (typeof f3d.focusPoint3D === 'function') f3d.focusPoint3D(mid[0], mid[1]);
      }
    }
    const stWrap = document.querySelector('#tab-overview .stage-3d-wrapper');
    if (stWrap) stWrap.style.cursor = '';
    window.__tpIrrActiveTool = 'SELECT';
    document.body.classList.remove('ov-irr-drawing');
    renderIrrProps();
    rebuildIrrigation();
    showDemoToast('Đã chọn đối tượng — kéo chấm xanh/vàng/cam hoặc dùng nút sửa mục 3!');
  }));
  box.querySelectorAll('[data-pin-del-id]').forEach(btn => btn.addEventListener('click', () => {
    pushUndo();
    deleteIrrItem(btn.dataset.pinDelType, btn.dataset.pinDelId);
  }));
}

function deleteIrrItem(type, id) {
  if (type === 'PUMP') ov.plan.pumps = ov.plan.pumps.filter(x => x.id !== id);
  if (type === 'VALVE') ov.plan.valves = ov.plan.valves.filter(x => x.id !== id);
  if (type === 'PIPE' || type === 'PIPE_NODE') ov.plan.pipes = ov.plan.pipes.filter(x => x.id !== id);
  if (type === 'EMITTER') ov.plan.emitters = ov.plan.emitters.filter(x => x.id !== id);
  ov.selected = null; renderIrrProps(); rebuildIrrigation();
  showDemoToast('Đã xóa đối tượng tưới');
}

function renderIrrProps() {
  const emp = document.getElementById('irr-prop-empty');
  const frm = document.getElementById('irr-prop-form');
  if (!emp || !frm) return;
  if (!ov.selected) { emp.style.display = ''; frm.style.display = 'none'; return; }
  emp.style.display = 'none'; frm.style.display = 'flex';
  const names = { PUMP: 'Máy bơm', VALVE: 'Van khóa', PIPE: 'Đường ống', EMITTER: 'Béc tưới' };
  document.getElementById('irr-prop-badge').textContent = `${names[ov.selected.type] || ''} • ${ov.selected.id}`;
  const isPipe = ov.selected.type === 'PIPE';
  document.getElementById('irr-prop-pipe-row').style.display = isPipe ? '' : 'none';
  const pipeActs = document.getElementById('irr-prop-pipe-actions');
  if (pipeActs) pipeActs.style.display = isPipe ? 'grid' : 'none';
  const lenEl = document.getElementById('irr-prop-len');
  if (lenEl) lenEl.style.display = isPipe ? '' : 'none';
  document.getElementById('irr-prop-em-row').style.display = ov.selected.type === 'EMITTER' ? '' : 'none';
  if (isPipe) {
    const pp = ov.plan.pipes.find(x => x.id === ov.selected.id);
    if (pp) {
      document.getElementById('irr-prop-mat').value = pp.mat;
      document.getElementById('irr-prop-dia').value = String(pp.dia);
      if (lenEl) lenEl.textContent = `Chiều dài: ${fmtNum(getPipeLength(pp))} m • ${pp.pts.length} mốc (kéo chấm xanh/cam để dời 2 đầu)`;
    }
  } else if (ov.selected.type === 'EMITTER') {
    const em = ov.plan.emitters.find(x => x.id === ov.selected.id);
    if (em) { document.getElementById('irr-prop-rad').value = em.radius; document.getElementById('irr-prop-spc').value = em.spacing || 9; }
  }
}

function showTreeCard(title, rows) {
  let card = document.getElementById('ov-tree-card');
  if (!card) {
    const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
    card = document.createElement('div'); card.id = 'ov-tree-card';
    card.innerHTML = `<div class="ov-tc-hd"><span id="ov-tc-title"></span><button type="button" class="irr-btn" id="ov-tc-close" style="min-height:24px;padding:0 6px;">✕</button></div><div class="ov-tc-bd"><div class="irr-kv" id="ov-tc-body"></div></div>`;
    wrap.appendChild(card);
    document.getElementById('ov-tc-close').addEventListener('click', () => card.classList.remove('open'));
  }
  document.getElementById('ov-tc-title').textContent = title;
  document.getElementById('ov-tc-body').innerHTML = rows;
  card.classList.add('open');
}

// ==================== 3. BỔ SUNG QUAY 180° & ĐI TỚI TỪNG CÂY TRONG #walk-5d-panel GỐC ====================
function enhanceWalk5DPanel() {
  const dpad = document.querySelector('#walk-5d-panel .walk-dpad');
  const picker = document.querySelector('#walk-5d-panel .walk-row-picker');
  if (dpad && !document.getElementById('btn-ov-flip-180')) {
    const flip = document.createElement('button');
    flip.type = 'button';
    flip.id = 'btn-ov-flip-180';
    flip.className = 'walk-move-btn';
    flip.style.cssText = 'background:rgba(245,158,11,0.3);border-color:#f59e0b;';
    flip.textContent = '🔄 Quay 180°';
    flip.addEventListener('click', () => {
      const f3d = getEngine();
      if (!f3d) return;
      f3d.walkTargetYaw = (f3d.walkTargetYaw || f3d.walkYaw || 0) + Math.PI;
      showDemoToast('Đã quay đầu 180°!');
    });
    dpad.appendChild(flip);
  }
  if (picker && !document.getElementById('nav5d-tree-go')) {
    const sel = document.createElement('select');
    sel.id = 'nav5d-tree'; sel.className = 'walk-select'; sel.title = 'Chọn số cây';
    const syncTreeCount = () => {
      const plotId = document.getElementById('nav5d-plot')?.value;
      const rowNo = Number(document.getElementById('nav5d-row')?.value || 1);
      const plot = getData()?.plots?.find(p => p.id === plotId);
      const rd = plot?.plot_rows?.find(r => r.row_number === rowNo);
      const maxTrees = Math.max(1, Number(rd?.coffee_count || 35));
      const prev = Number(sel.value || 1);
      sel.innerHTML = Array.from({ length: maxTrees }, (_, i) => `<option value="${i + 1}">Cây ${i + 1}/${maxTrees}</option>`).join('');
      sel.value = String(Math.min(prev, maxTrees));
    };
    syncTreeCount();
    document.getElementById('nav5d-plot')?.addEventListener('change', () => setTimeout(syncTreeCount, 60));
    document.getElementById('nav5d-row')?.addEventListener('change', syncTreeCount);
    document.getElementById('nav5d-row-prev')?.addEventListener('click', () => setTimeout(syncTreeCount, 60));
    document.getElementById('nav5d-row-next')?.addEventListener('click', () => setTimeout(syncTreeCount, 60));

    const go = document.createElement('button');
    go.type = 'button'; go.id = 'nav5d-tree-go'; go.className = 'walk-chip';
    go.style.background = 'rgba(16,185,129,0.28)'; go.textContent = 'Tới cây';
    go.addEventListener('click', () => {
      const f3d = getEngine(); if (!f3d) return;
      const plotId = document.getElementById('nav5d-plot')?.value;
      const rowNo = Number(document.getElementById('nav5d-row')?.value || 1);
      const treeNo = Number(sel.value || 1);
      const plot = getData()?.plots?.find(p => p.id === plotId);
      const seg = plot ? f3d.getRowSegmentInPlot(plot, rowNo) : null;
      if (!seg) { showDemoToast('Chưa tìm thấy hàng cây này!'); return; }
      const rd = plot?.plot_rows?.find(r => r.row_number === rowNo);
      const maxTrees = Math.max(1, Number(rd?.coffee_count || 35));
      const f = maxTrees === 1 ? 0.5 : Math.max(0, Math.min(1, (treeNo - 1) / (maxTrees - 1)));
      const [sx, sz] = seg.startXZ, [ex, ez] = seg.endXZ;
      const x = sx + (ex - sx) * f;
      const z = sz + (ez - sz) * f;
      const yaw = Math.atan2(-(ex - sx), -(ez - sz));
      f3d.walkMode = true; f3d.viewMode = 'WALK';
      if (f3d.controls) f3d.controls.enabled = false;
      f3d.moveWalkCameraSmooth(x, z, yaw, -0.04, `${plot.code} • H${rowNo} • Cây ${treeNo}/${maxTrees}`);
      const elev = Math.round(684 + f3d.getTerrainHeight(x, z));
      const covered = ov.plan.emitters.some(em => Math.hypot(x - em.x, z - em.z) <= Number(em.radius || 5.5));
      showTreeCard(`Cà phê • ${plot.code} H${rowNo} #${treeNo}`, `
        <span>Vị trí</span><span class="v">${plot.code} • Hàng ${rowNo}</span>
        <span>Cây số</span><span class="v">${treeNo} / ${maxTrees}</span>
        <span>Tuổi cây</span><span class="v">${plot.age_years || (2027 - (plot.planted_year || 2018))} năm</span>
        <span>Cao độ</span><span class="v">${elev} m</span>
        <span>Tưới tiêu</span><span class="v" style="color:${covered ? '#065f46' : '#9a3412'};">${covered ? 'Đã phủ béc' : 'Chưa tưới'}</span>
        <span>Sâu bệnh</span><span class="v">${(plot.open_pests_count || 0) > 0 ? 'Cần kiểm tra' : 'Bình thường'}</span>
      `);
      showDemoToast(`Đã đi tới ${plot.code} • Hàng ${rowNo} • Cây ${treeNo}`);
    });
    picker.append(sel, go);
  }
}

// ==================== 4. TÍNH TOÁN & VẼ TƯỚI LÊN CẢ WEBGL 3D GỐC VÀ 2.5D FALLBACK GỐC ====================
function computeStats() {
  const up = getUnitPrices();
  const z = (ov.irrOpen && ov.targetZone && ov.targetZone !== 'ALL') ? ov.targetZone : 'ALL';
  const visPipes = z === 'ALL' ? ov.plan.pipes : ov.plan.pipes.filter(pp => isInActiveZone(pp, z, pp.kind === 'MAIN'));
  const visEmitters = z === 'ALL' ? ov.plan.emitters : ov.plan.emitters.filter(em => isInActiveZone(em, z));
  const visValves = z === 'ALL' ? ov.plan.valves : ov.plan.valves.filter(v => isInActiveZone(v, z));
  const visPumps = ov.plan.pumps;
  let mainM = 0, branchM = 0, mainCost = 0, branchCost = 0;
  visPipes.forEach(pp => {
    if (!Array.isArray(pp?.pts) || pp.pts.length < 2) return;
    let len = 0;
    for (let i = 1; i < pp.pts.length; i++) len += Math.hypot(pp.pts[i][0] - pp.pts[i - 1][0], pp.pts[i][1] - pp.pts[i - 1][1]);
    if (pp.kind === 'MAIN') { mainM += len; mainCost += len * (up.PIPE_MAIN[pp.mat] ?? up.PIPE_MAIN.PVC); }
    else { branchM += len; branchCost += len * (up.PIPE_BRANCH[pp.mat] ?? up.PIPE_BRANCH.PE); }
  });
  const targetTrees = z === 'ALL' ? getAllCoffeePoints() : getTargetTreesForZone(z);
  const dry = new Set(); let cov = 0;
  targetTrees.forEach(tr => {
    if (visEmitters.some(em => Math.hypot(tr.x - em.x, tr.z - em.z) <= Number(em.radius || 5))) cov++;
    else dry.add(tr.id);
  });
  const cost = Math.round(mainCost + branchCost + visEmitters.length * up.EMITTER + visValves.length * up.VALVE + visPumps.length * up.PUMP);
  return { mainM, branchM, mainCost: Math.round(mainCost), branchCost: Math.round(branchCost), covered: cov, total: targetTrees.length, dry, cost, visPipes, visEmitters, visValves, visPumps };
}

function rebuildIrrigation(syncServer = true) {
  // Tự động lưu phương án vào cache local + đồng bộ DB server (chịu lỗi QuotaExceededError)
  persistPlans(syncServer);
  window.__tpGetIrrPlan = () => ov.plan;
  const st = computeStats();
  ov.drySet = st.dry;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('irr-st-main', `${fmtNum(st.mainM)} m`);
  set('irr-st-branch', `${fmtNum(st.branchM)} m`);
  set('irr-st-pv', `${st.visPumps.length} / ${st.visValves.length}`);
  set('irr-st-em', fmtNum(st.visEmitters.length));
  set('irr-st-cov', `${fmtNum(st.covered)} / ${fmtNum(st.total)}`);
  set('irr-st-dry', `${fmtNum(st.dry.size)} cây`);
  set('irr-st-cost', fmtVnd(st.cost));
  renderPinnedIrrList();

  const f3d = getEngine();
  if (!f3d?.scene || !f3d.webglReady) return;
  if (!ov.irrGroup3D) { ov.irrGroup3D = new THREE.Group(); f3d.scene.add(ov.irrGroup3D); }
  while (ov.irrGroup3D.children.length) {
    const ch = ov.irrGroup3D.children[0];
    ov.irrGroup3D.remove(ch);
    try { ch.geometry?.dispose?.(); if (ch.material && typeof ch.material.dispose === 'function') ch.material.dispose(); } catch {}
  }
  const hasAny = (st.visPipes.length + st.visEmitters.length + st.visPumps.length + st.visValves.length + (ov.draftPipe?.pts?.length || 0)) > 0;
  if (!ov.irrOpen && !hasAny) return;

  const hAt = (x, z) => f3d.getTerrainHeight(x, z);
  // Viền sáng đánh dấu khu vực cà phê HOẶC vòng tròn quanh cây Hồ tiêu / Sầu riêng / Ăn trái / Cau đang chọn
  if (ov.irrOpen && ov.targetZone && ov.targetZone !== 'ALL') {
    if (CROP_ZONES.has(ov.targetZone)) {
      const tgts = getTargetTreesForZone(ov.targetZone);
      // Chỉ vẽ vòng tròn quanh từng cây khi số cây ít (<=25: Sầu riêng / Ăn trái / Cau).
      // Với >25 cây (ví dụ 760 trụ tiêu): KHÔNG vẽ vòng xanh chồng đặc quanh gốc — chỉ kẻ viền mảnh quanh khu đất!
      if (tgts.length <= 25) {
        tgts.forEach(tr => {
          const rg = new THREE.Mesh(
            new THREE.RingGeometry(1.4, 1.65, 18),
            new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
          );
          rg.rotation.x = -Math.PI / 2;
          rg.position.set(tr.x, hAt(tr.x, tr.z) + 0.65, tr.z);
          rg.renderOrder = 24;
          ov.irrGroup3D.add(rg);
        });
      } else {
        getPlotHostIdsForCropZone(ov.targetZone).forEach(hp => {
          const zp = getData()?.plots?.find(p => p.id === hp);
          const poly = zp?.polygon_xz || [];
          if (poly.length >= 3) {
            const zPts = poly.map(([px, pz]) => new THREE.Vector3(px, hAt(px, pz) + 1.45, pz));
            zPts.push(zPts[0].clone());
            const zLine = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(zPts),
              new THREE.LineBasicMaterial({ color: 0x06b6d4 })
            );
            zLine.renderOrder = 25;
            ov.irrGroup3D.add(zLine);
          }
        });
      }
    } else {
      const zp = getData()?.plots?.find(p => p.id === ov.targetZone);
      const poly = zp?.polygon_xz || [];
      if (poly.length >= 3) {
        const zPts = poly.map(([px, pz]) => new THREE.Vector3(px, hAt(px, pz) + 1.45, pz));
        zPts.push(zPts[0].clone());
        const zLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(zPts),
          new THREE.LineBasicMaterial({ color: 0x06b6d4 })
        );
        zLine.renderOrder = 25;
        ov.irrGroup3D.add(zLine);
      }
    }
  }
  const samplePipePoints = (rawPts, lift) => {
    const out = [];
    for (let i = 0; i < rawPts.length; i++) {
      const a = rawPts[i];
      if (i === 0) { out.push(new THREE.Vector3(a[0], hAt(a[0], a[1]) + lift, a[1])); continue; }
      const p = rawPts[i - 1];
      const segLen = Math.hypot(a[0] - p[0], a[1] - p[1]);
      const steps = Math.max(1, Math.ceil(segLen / 4.0));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const sx = p[0] + (a[0] - p[0]) * t;
        const sz = p[1] + (a[1] - p[1]) * t;
        out.push(new THREE.Vector3(sx, hAt(sx, sz) + lift, sz));
      }
    }
    return out;
  };
  st.visPipes.forEach(pp => {
    if (!Array.isArray(pp?.pts) || pp.pts.length < 2) return;
    const isSel = ov.selected?.type === 'PIPE' && ov.selected?.id === pp.id;
    // Nâng cao hơn & lấy mẫu dày 4m theo dốc đồi -> ống chính & nhánh cuối hàng ven đường KHÔNG bị đất/tán che!
    const lift = pp.kind === 'MAIN' ? 2.10 : 1.62;
    const pts = samplePipePoints(pp.pts, lift);
    const r = pp.kind === 'MAIN'
      ? Math.max(0.32, Math.min(0.42, (pp.dia || 49) / 132)) * (isSel ? 1.2 : 1.0)
      : Math.max(0.14, Math.min(0.18, (pp.dia || 16) / 114)) * (isSel ? 1.25 : 1.0);
    // Ống chính LUÔN màu vàng đậm (kể cả khi chọn chỉ đậm + dày hơn, KHÔNG đổi đỏ!)
    const pCol = pp.kind === 'MAIN'
      ? (isSel ? 0xf59e0b : 0xd97706)
      : (isSel ? 0xf59e0b : (pp.subBranch ? 0x06b6d4 : 0x0ea5e9));
    const m = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(12, pts.length * 3), r, 7, false),
      new THREE.MeshBasicMaterial({ color: pCol })
    );
    m.renderOrder = pp.kind === 'MAIN' ? 16 : 12;
    m.userData = { irrType: 'PIPE', irrId: pp.id };
    ov.irrGroup3D.add(m);
    if (pp.kind === 'BRANCH') {
      const tip = pp.pts[pp.pts.length - 1];
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), new THREE.MeshBasicMaterial({ color: pCol }));
      cap.position.set(tip[0], hAt(tip[0], tip[1]) + lift, tip[1]);
      cap.renderOrder = 13;
      ov.irrGroup3D.add(cap);
    }
    // Chỉ hiện 2 đầu kéo (Xanh lá = đầu, Cam = cuối) & các điểm uốn khi người dùng bấm chọn đúng 1 đường ống
    if (ov.irrOpen && ov.tool === 'SELECT' && isSel) {
      pp.pts.forEach(([x, z], idx) => {
        const isStart = idx === 0;
        const isEnd = idx === pp.pts.length - 1;
        const ndR = isStart || isEnd ? 0.95 : 0.72;
        const ndCol = isStart ? 0x16a34a : (isEnd ? 0xea580c : 0xf472b6);
        const nd = new THREE.Mesh(new THREE.SphereGeometry(ndR, 10, 10), new THREE.MeshBasicMaterial({ color: ndCol }));
        nd.position.set(x, hAt(x, z) + lift + 0.5, z);
        nd.renderOrder = 26;
        nd.userData = { irrType: 'PIPE_NODE', irrId: pp.id, nodeIdx: idx };
        ov.irrGroup3D.add(nd);
      });
    }
  });
  // Xem trước đường ống đang chấm dở (màu cam rực để không trùng đường đồng mức vàng)
  if (ov.draftPipe && ov.draftPipe.pts.length) {
    ov.draftPipe.pts.forEach(([x, z]) => {
      const nd = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      nd.position.set(x, hAt(x, z) + 2.0, z);
      nd.renderOrder = 22;
      ov.irrGroup3D.add(nd);
    });
    if (ov.draftPipe.pts.length >= 2) {
      const dPts = samplePipePoints(ov.draftPipe.pts, 1.9);
      const dm = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dPts), Math.max(8, dPts.length * 3), 0.22, 6, false),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      dm.renderOrder = 21;
      ov.irrGroup3D.add(dm);
    }
  }
  st.visPumps.forEach(pm => {
    const sel = ov.selected?.type === 'PUMP' && ov.selected?.id === pm.id;
    const m = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.5, 2.7), new THREE.MeshStandardMaterial({ color: sel ? 0xfbbf24 : 0x1d4ed8, emissive: sel ? 0x92400e : 0x1e3a8a, emissiveIntensity: 0.35 }));
    m.position.set(pm.x, hAt(pm.x, pm.z) + 1.45, pm.z); m.renderOrder = 18; m.userData = { irrType: 'PUMP', irrId: pm.id }; ov.irrGroup3D.add(m);
  });
  st.visValves.forEach(vl => {
    const sel = ov.selected?.type === 'VALVE' && ov.selected?.id === vl.id;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), new THREE.MeshStandardMaterial({ color: sel ? 0xfbbf24 : 0xf97316, emissive: sel ? 0x92400e : 0x9a3412, emissiveIntensity: 0.35 }));
    m.position.set(vl.x, hAt(vl.x, vl.z) + 1.65, vl.z); m.renderOrder = 18; m.userData = { irrType: 'VALVE', irrId: vl.id }; ov.irrGroup3D.add(m);
  });
  st.visEmitters.forEach(em => {
    const sel = ov.selected?.type === 'EMITTER' && ov.selected?.id === em.id;
    const gy = hAt(em.x, em.z);
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.35, 7), new THREE.MeshBasicMaterial({ color: sel ? 0xfbbf24 : 0x0284c7 }));
    hd.position.set(em.x, gy + 0.85, em.z); hd.renderOrder = 18; hd.userData = { irrType: 'EMITTER', irrId: em.id }; ov.irrGroup3D.add(hd);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 7), new THREE.MeshBasicMaterial({ color: sel ? 0xfef08a : 0x38bdf8 }));
    cap.position.set(em.x, gy + 1.60, em.z); cap.renderOrder = 19; cap.userData = { irrType: 'EMITTER', irrId: em.id }; ov.irrGroup3D.add(cap);
    if (ov.showSpray) {
      const rg = new THREE.Mesh(
        new THREE.CircleGeometry(Number(em.radius || 5.5), 24),
        new THREE.MeshBasicMaterial({ color: sel ? 0xfbbf24 : 0x38bdf8, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
      );
      rg.rotation.x = -Math.PI / 2; rg.position.set(em.x, gy + 0.72, em.z); rg.renderOrder = 6; ov.irrGroup3D.add(rg);
    }
  });
  // Vòng cam đánh dấu cây chưa được tưới (InstancedMesh mượt)
  if (ov.showDry && st.dry.size) {
    const zDry = (ov.irrOpen && ov.targetZone && ov.targetZone !== 'ALL') ? ov.targetZone : 'ALL';
    const dryPts = (zDry === 'ALL' ? getAllCoffeePoints() : getTargetTreesForZone(zDry)).filter(tr => st.dry.has(tr.id));
    if (dryPts.length) {
      const rgGeo = new THREE.RingGeometry(1.25, 1.6, 10); rgGeo.rotateX(-Math.PI / 2);
      const dm = new THREE.InstancedMesh(rgGeo, new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.78, side: THREE.DoubleSide }), dryPts.length);
      const dummy = new THREE.Object3D();
      dryPts.forEach((tr, i) => { dummy.position.set(tr.x, hAt(tr.x, tr.z) + 0.55, tr.z); dummy.updateMatrix(); dm.setMatrixAt(i, dummy.matrix); });
      dm.instanceMatrix.needsUpdate = true;
      ov.irrGroup3D.add(dm);
    }
  }
}

function attachEngineHooks() {
  const f3d = getEngine();
  if (!f3d || f3d._ovHooked) return;
  f3d._ovHooked = true;
  if (!f3d.webglReady && !document.getElementById('ov-nowebgl-notice')) {
    const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
    if (wrap) {
      const note = document.createElement('div');
      note.id = 'ov-nowebgl-notice';
      note.style.cssText = 'position:absolute;bottom:14px;left:120px;z-index:38;background:rgba(254,243,199,0.96);color:#78350f;border:1.5px solid #d97706;border-radius:9px;padding:5px 12px;font-size:12px;font-weight:700;display:flex;align-items:center;gap:8px;max-width:min(600px, calc(100% - 480px));box-shadow:0 4px 12px rgba(0,0,0,0.22);';
      note.innerHTML = '<span>ℹ️ Cửa sổ này đang khóa 3D WebGL (nên hiển thị 2.5D). Mở <strong>http://127.0.0.1:8686/</strong> bằng <strong>Google Chrome</strong> để xem đầy đủ mô hình 3D.</span><button type="button" style="border:none;background:transparent;font-weight:900;cursor:pointer;color:#78350f;" onclick="this.parentElement.remove()">✕</button>';
      wrap.appendChild(note);
    }
  }
  f3d.onFallbackAfterDraw = (ctx, w, h) => {
    // Vẽ đầy đủ cả 3 nhánh đường (nhánh phụ mờ, nhánh đang đi vàng đậm) + 2 Ngã 3 + người đi bộ 5D
    if (hike.active && (hike.route.length || hike.branchRoutes?.MAIN?.length)) {
      const pr = (x, z) => f3d.projectFallbackPoint(x, f3d.getTerrainHeight(x, z) + 1.15, z, w, h);
      ctx.save();
      ROAD_BRANCHES.forEach(br => {
        const isAct = br.id === hike.activeBranchId;
        ctx.beginPath();
        br.pts.forEach(([x, z], i) => { const p = pr(x, z); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.strokeStyle = isAct ? 'rgba(255,176,0,0.95)' : 'rgba(255,235,170,0.55)';
        ctx.lineWidth = isAct ? 3.8 : 2.2;
        if (isAct) ctx.setLineDash([7, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      });
      ROAD_JUNCTIONS.forEach(jc => {
        const p = pr(jc.x, jc.z);
        ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      HIKE_CHECKPOINTS.forEach(cp => {
        const p = pr(cp.x, cp.z);
        ctx.fillStyle = hike.visited.has(cp.id) ? '#10b981' : '#38bdf8';
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.4; ctx.stroke();
      });
      if (f3d.walkPos) {
        const wp = pr(f3d.walkPos.x, f3d.walkPos.z);
        const yaw = f3d.walkYaw || 0;
        const look = pr(f3d.walkPos.x - Math.sin(yaw) * 14, f3d.walkPos.z - Math.cos(yaw) * 14);
        const ang = Math.atan2(look.y - wp.y, look.x - wp.x);
        ctx.fillStyle = 'rgba(255,176,0,0.34)';
        ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.arc(wp.x, wp.y, 26, ang - 0.52, ang + 0.52); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,140,0,0.38)';
        ctx.beginPath(); ctx.arc(wp.x, wp.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff6b00'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(wp.x, wp.y, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
    const hasAnyIrr = (ov.plan.pipes.length + ov.plan.emitters.length + ov.plan.pumps.length + ov.plan.valves.length + (ov.draftPipe?.pts?.length || 0)) > 0;
    if (!ov.irrOpen && !hasAnyIrr) return;
    const pr = (x, z) => f3d.projectFallbackPoint(x, f3d.getTerrainHeight(x, z) + 0.85, z, w, h);
    if (ov.irrOpen && ov.targetZone && ov.targetZone !== 'ALL') {
      if (CROP_ZONES.has(ov.targetZone)) {
        const tgts = getTargetTreesForZone(ov.targetZone);
        ctx.save();
        if (tgts.length <= 25) {
          ctx.strokeStyle = 'rgba(8,145,178,0.72)'; ctx.lineWidth = 1.8;
          tgts.forEach(tr => {
            const p = pr(tr.x, tr.z);
            ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.stroke();
          });
        } else {
          ctx.setLineDash([8, 5]); ctx.strokeStyle = '#0891b2'; ctx.lineWidth = 2.4;
          getPlotHostIdsForCropZone(ov.targetZone).forEach(hp => {
            const zp = getData()?.plots?.find(p => p.id === hp);
            const poly = zp?.polygon_xz || [];
            if (poly.length >= 3) {
              ctx.beginPath();
              poly.forEach(([px, pz], idx) => { const p = pr(px, pz); if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
              ctx.closePath();
              ctx.stroke();
            }
          });
        }
        ctx.restore();
      } else {
        const zp = getData()?.plots?.find(p => p.id === ov.targetZone);
        const poly = zp?.polygon_xz || [];
        if (poly.length >= 3) {
          ctx.save();
          ctx.beginPath();
          poly.forEach(([px, pz], idx) => { const p = pr(px, pz); if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
          ctx.closePath();
          ctx.fillStyle = 'rgba(6,182,212,0.12)';
          ctx.fill();
          ctx.setLineDash([8, 5]);
          ctx.strokeStyle = '#0891b2';
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    const fbZone = (ov.irrOpen && ov.targetZone && ov.targetZone !== 'ALL') ? ov.targetZone : 'ALL';
    const fbPipes = fbZone === 'ALL' ? ov.plan.pipes : ov.plan.pipes.filter(pp => isInActiveZone(pp, fbZone, pp.kind === 'MAIN'));
    const fbEmitters = fbZone === 'ALL' ? ov.plan.emitters : ov.plan.emitters.filter(em => isInActiveZone(em, fbZone));
    const fbValves = fbZone === 'ALL' ? ov.plan.valves : ov.plan.valves.filter(v => isInActiveZone(v, fbZone));
    fbPipes.forEach(pp => {
      const isSel = ov.selected?.type === 'PIPE' && ov.selected?.id === pp.id;
      ctx.beginPath();
      pp.pts.forEach(([x, z], i) => { const p = pr(x, z); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.strokeStyle = pp.kind === 'MAIN' ? (isSel ? '#b45309' : '#d97706') : (isSel ? '#f59e0b' : (pp.subBranch ? '#06b6d4' : '#0ea5e9'));
      ctx.lineWidth = pp.kind === 'MAIN' ? (isSel ? 5.2 : 4.2) : (isSel ? 2.8 : 2.0); ctx.stroke();
      if (ov.irrOpen && ov.tool === 'SELECT' && isSel) {
        pp.pts.forEach(([x, z], idx) => {
          const isStart = idx === 0, isEnd = idx === pp.pts.length - 1;
          const p = pr(x, z);
          ctx.fillStyle = isStart ? '#16a34a' : (isEnd ? '#ea580c' : '#f472b6');
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(p.x, p.y, isStart || isEnd ? 4.8 : 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });
      }
    });
    if (ov.draftPipe && ov.draftPipe.pts.length) {
      ctx.save();
      ctx.beginPath();
      ov.draftPipe.pts.forEach(([x, z], i) => { const p = pr(x, z); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.setLineDash([6, 4]); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.setLineDash([]);
      ov.draftPipe.pts.forEach(([x, z]) => {
        const p = pr(x, z); ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      ctx.restore();
    }
    fbEmitters.forEach(em => {
      const p = pr(em.x, em.z);
      if (ov.showSpray) {
        const edge = pr(em.x + Number(em.radius || 5), em.z);
        const r = Math.max(6, Math.hypot(edge.x - p.x, edge.y - p.y));
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56,189,248,0.12)'; ctx.fill();
        ctx.strokeStyle = 'rgba(2,132,199,0.38)'; ctx.lineWidth = 0.85; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.7, 0, Math.PI * 2); ctx.fillStyle = '#0284c7'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.0; ctx.stroke();
    });
    ov.plan.pumps.forEach(pm => { const p = pr(pm.x, pm.z); ctx.fillStyle = '#1d4ed8'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.fillRect(p.x - 5.5, p.y - 5.5, 11, 11); ctx.strokeRect(p.x - 5.5, p.y - 5.5, 11, 11); });
    fbValves.forEach(vl => { const p = pr(vl.x, vl.z); ctx.fillStyle = '#f97316'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
    if (ov.irrOpen && ov.showDry && ov.drySet.size) {
      ctx.strokeStyle = 'rgba(234,88,12,0.72)'; ctx.lineWidth = 1.1;
      getAllCoffeePoints().forEach(tr => {
        if (!ov.drySet.has(tr.id)) return;
        const p = pr(tr.x, tr.z);
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.stroke();
      });
    }
  };

  // Hàm xử lý ghim/xóa trực tiếp theo tọa độ (x, z) dùng chung cho cả 3D WebGL và 2.5D Fallback
  const applyIrrClickAt = (rawX, rawZ, pickedUd = null) => {
    const x = Math.round(rawX * 10) / 10, z = Math.round(rawZ * 10) / 10;
    if (ov.tool === 'DELETE') {
      if (pickedUd) { pushUndo(); deleteIrrItem(pickedUd.irrType, pickedUd.irrId); return; }
      let best = null, bestD = 4.2;
      const tryPt = (type, id, px, pz) => { const d = Math.hypot(px - x, pz - z); if (d < bestD) { bestD = d; best = { type, id }; } };
      ov.plan.pumps.forEach(p => tryPt('PUMP', p.id, p.x, p.z));
      ov.plan.valves.forEach(v => tryPt('VALVE', v.id, v.x, v.z));
      ov.plan.emitters.forEach(em => tryPt('EMITTER', em.id, em.x, em.z));
      ov.plan.pipes.forEach(pp => {
        const pts = pp.pts || [];
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
          const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
          tryPt('PIPE', pp.id, ax + t * (bx - ax), az + t * (bz - az));
        }
      });
      if (best) { pushUndo(); deleteIrrItem(best.type, best.id); }
      return;
    }
    const clickedZone = inferPlotIdAt(x, z) || (ov.targetZone !== 'ALL' ? ov.targetZone : null);
    if (ov.tool === 'PUMP') { pushUndo(); ov.plan.pumps.push({ id: `P-${Date.now() % 10000}`, x, z, plotId: clickedZone }); rebuildIrrigation(); showDemoToast('Đã đặt máy bơm'); }
    else if (ov.tool === 'VALVE') { pushUndo(); ov.plan.valves.push({ id: `V-${Date.now() % 10000}`, x, z, plotId: clickedZone }); rebuildIrrigation(); showDemoToast('Đã đặt van khóa'); }
    else if (ov.tool === 'EMITTER') {
      pushUndo();
      const rad = Number(document.getElementById('irr-auto-rad')?.value || 5.5);
      ov.plan.emitters.push({ id: `EM-${Date.now() % 10000}`, x, z, radius: rad, spacing: 9, plotId: clickedZone, targetZone: clickedZone });
      rebuildIrrigation(); showDemoToast(`Đã đặt béc tưới${clickedZone ? ` (${zoneCodes[clickedZone] || clickedZone})` : ''}`);
    } else if (ov.tool === 'MAIN_PIPE' || ov.tool === 'BRANCH_PIPE') {
      if (!ov.draftPipe) ov.draftPipe = { kind: ov.tool === 'MAIN_PIPE' ? 'MAIN' : 'BRANCH', pts: [] };
      ov.draftPipe.pts.push([x, z]);
      const hint = document.getElementById('irr-pipe-hint');
      const hintTxt = document.getElementById('irr-pipe-hint-txt');
      if (hint) hint.style.display = '';
      if (hintTxt) hintTxt.textContent = `Đang vẽ ${ov.draftPipe.kind === 'MAIN' ? 'ống chính' : 'ống nhánh'}: ${ov.draftPipe.pts.length} điểm — bấm Hoàn tất khi xong:`;
      syncUndoBtn();
      rebuildIrrigation();
      showDemoToast(`Đã chấm điểm thứ ${ov.draftPipe.pts.length} — bấm Hoàn tất khi xong`);
    }
  };
  window.__tpOnFallbackIrrClick = (x, z) => {
    if (!ov.irrOpen || ov.tool === 'SELECT') return;
    applyIrrClickAt(x, z, null);
  };

  // Kéo thả bơm / van / béc / đỉnh ống & đặt mới trên bản đồ 3D WebGL
  const dom = f3d.container;
  if (dom && f3d.webglReady) {
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    let ovDownPos = null;
    const hitTerrainOrPlane = (clientX, clientY) => {
      const rect = dom.getBoundingClientRect();
      ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, f3d.camera);
      const targets = [f3d.terrainMesh, ...Array.from(f3d.plotMeshes?.values() || [])].filter(Boolean);
      if (targets.length) {
        const hits = ray.intersectObjects(targets, false);
        if (hits.length) return hits[0].point;
      }
      const pt = new THREE.Vector3();
      return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -10), pt) ? pt : null;
    };
    const pickIrr = (clientX, clientY) => {
      if (!ov.irrGroup3D) return null;
      const rect = dom.getBoundingClientRect();
      ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, f3d.camera);
      const hits = ray.intersectObjects(ov.irrGroup3D.children, false).filter(h => h.object.userData?.irrType);
      return hits.length ? hits[0].object.userData : null;
    };

    dom.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#irr-demo-panel, .hud-toolbar, .ov-hud-top-right, #walk-5d-panel, #plot-inspector-drawer, .label-3d-infra')) {
        ovDownPos = null;
        return;
      }
      ovDownPos = { x: e.clientX, y: e.clientY };
      if (!ov.irrOpen || ov.tool !== 'SELECT' || !f3d.camera) return;
      const ud = pickIrr(e.clientX, e.clientY);
      if (ud) {
        if (ud.irrType === 'PIPE_NODE') {
          ov.selected = { type: 'PIPE', id: ud.irrId };
          ov.selectedNodeIdx = ud.nodeIdx;
          ov.dragging = { ...ud, moved: false };
          if (f3d.controls) f3d.controls.enabled = false;
          renderIrrProps(); rebuildIrrigation();
        } else if (ud.irrType === 'PIPE') {
          const pp = ov.plan.pipes.find(x => x.id === ud.irrId);
          const pt0 = hitTerrainOrPlane(e.clientX, e.clientY);
          ov.selected = { type: 'PIPE', id: ud.irrId };
          if (pp && pt0) {
            ov.dragging = { irrType: 'PIPE_BODY', irrId: ud.irrId, startX: pt0.x, startZ: pt0.z, origPts: pp.pts.map(p => [p[0], p[1]]), moved: false };
            if (f3d.controls) f3d.controls.enabled = false;
          }
          renderIrrProps(); rebuildIrrigation();
        } else {
          ov.selected = { type: ud.irrType, id: ud.irrId };
          if (['PUMP', 'VALVE', 'EMITTER'].includes(ud.irrType)) {
            ov.dragging = { ...ov.selected, moved: false };
            if (f3d.controls) f3d.controls.enabled = false;
          }
          renderIrrProps(); rebuildIrrigation();
        }
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!ov.dragging || !f3d.camera) return;
      const pt = hitTerrainOrPlane(e.clientX, e.clientY); if (!pt) return;
      if (!ov.dragging.moved) { pushUndo(); ov.dragging.moved = true; }
      const nx = Math.round(pt.x * 10) / 10, nz = Math.round(pt.z * 10) / 10;
      if (ov.dragging.irrType === 'PIPE_NODE') {
        const pp = ov.plan.pipes.find(x => x.id === ov.dragging.irrId);
        if (pp) pp.pts[ov.dragging.nodeIdx] = [nx, nz];
      } else if (ov.dragging.irrType === 'PIPE_BODY') {
        const pp = ov.plan.pipes.find(x => x.id === ov.dragging.irrId);
        if (pp && ov.dragging.origPts) {
          const dx = pt.x - ov.dragging.startX, dz = pt.z - ov.dragging.startZ;
          pp.pts = ov.dragging.origPts.map(([ox, oz]) => [Math.round((ox + dx) * 10) / 10, Math.round((oz + dz) * 10) / 10]);
        }
      } else {
        const coll = ov.dragging.type === 'PUMP' ? ov.plan.pumps : (ov.dragging.type === 'VALVE' ? ov.plan.valves : ov.plan.emitters);
        const obj = coll.find(x => x.id === ov.dragging.id);
        if (obj) { obj.x = nx; obj.z = nz; }
      }
      renderIrrProps(); rebuildIrrigation();
    });
    window.addEventListener('pointerup', (e) => {
      if (ov.dragging) {
        const mv = ov.dragging.moved; ov.dragging = null;
        if (f3d.controls && !f3d.walkMode) f3d.controls.enabled = true;
        if (mv) showDemoToast('Đã di chuyển (Ctrl+Z để quay lại)');
        return;
      }
      if (!ov.irrOpen || ov.tool === 'SELECT' || !f3d.camera) return;
      if (!ovDownPos || Math.hypot(e.clientX - ovDownPos.x, e.clientY - ovDownPos.y) > 6) return;
      if (e.target.closest('#irr-demo-panel, .hud-toolbar, .ov-hud-top-right, #walk-5d-panel, #plot-inspector-drawer, .label-3d-infra')) return;
      const ud = ov.tool === 'DELETE' ? pickIrr(e.clientX, e.clientY) : null;
      const pt = hitTerrainOrPlane(e.clientX, e.clientY);
      if (ud || pt) applyIrrClickAt(pt ? pt.x : 0, pt ? pt.z : 0, ud);
    });
  } else if (f3d.fallbackCanvas) {
    // Hỗ trợ kéo thả 2 đầu ống / thân ống / bơm / van / béc ngay trên bản đồ 2.5D Fallback
    const fb = f3d.fallbackCanvas;
    const screenToWorldFb = (clientX, clientY) => {
      const rect = fb.getBoundingClientRect();
      const mx = clientX - rect.left, my = clientY - rect.top;
      const w = rect.width, h = rect.height;
      let bx = 0, bz = 0, bd = Infinity;
      for (let x = -110; x <= 105; x += 2.5) {
        for (let z = -120; z <= 105; z += 2.5) {
          const p = f3d.projectFallbackPoint(x, f3d.getTerrainHeight(x, z) + 0.85, z, w, h);
          const d = Math.hypot(p.x - mx, p.y - my);
          if (d < bd) { bd = d; bx = x; bz = z; }
        }
      }
      return { x: Math.round(bx * 10) / 10, z: Math.round(bz * 10) / 10, mx, my, w, h };
    };
    fb.addEventListener('pointerdown', (e) => {
      if (!ov.irrOpen || ov.tool !== 'SELECT') return;
      const rect = fb.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const w = rect.width, h = rect.height;
      const pr = (x, z) => f3d.projectFallbackPoint(x, f3d.getTerrainHeight(x, z) + 0.85, z, w, h);
      const zAct = ov.targetZone || 'ALL';
      const pipes = zAct === 'ALL' ? ov.plan.pipes : ov.plan.pipes.filter(pp => isInActiveZone(pp, zAct, pp.kind === 'MAIN'));
      const ems = zAct === 'ALL' ? ov.plan.emitters : ov.plan.emitters.filter(em => isInActiveZone(em, zAct));
      // 1) 2 đầu / điểm uốn của đúng đường ống đang chọn
      for (const pp of pipes) {
        if (!(ov.selected?.type === 'PIPE' && ov.selected?.id === pp.id)) continue;
        for (let i = 0; i < pp.pts.length; i++) {
          const p = pr(pp.pts[i][0], pp.pts[i][1]);
          if (Math.hypot(p.x - mx, p.y - my) <= 13) {
            ov.selected = { type: 'PIPE', id: pp.id };
            ov.dragging = { irrType: 'PIPE_NODE', irrId: pp.id, nodeIdx: i, moved: false };
            f3d.fbCamera.dragging = false; e.stopPropagation();
            renderIrrProps(); rebuildIrrigation(false); return;
          }
        }
      }
      // 2) Bơm / Van / Béc
      for (const [arr, tp] of [[ov.plan.pumps, 'PUMP'], [ov.plan.valves, 'VALVE'], [ems, 'EMITTER']]) {
        for (const obj of arr) {
          const p = pr(obj.x, obj.z);
          if (Math.hypot(p.x - mx, p.y - my) <= 13) {
            ov.selected = { type: tp, id: obj.id };
            ov.dragging = { type: tp, id: obj.id, moved: false };
            f3d.fbCamera.dragging = false; e.stopPropagation();
            renderIrrProps(); rebuildIrrigation(); return;
          }
        }
      }
      // 3) Thân ống (dời nguyên ống)
      for (const pp of pipes) {
        for (let i = 0; i < pp.pts.length - 1; i++) {
          const a = pr(pp.pts[i][0], pp.pts[i][1]), b = pr(pp.pts[i + 1][0], pp.pts[i + 1][1]);
          const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((mx - a.x) * dx + (my - a.y) * dy) / l2));
          if (Math.hypot(mx - (a.x + t * dx), my - (a.y + t * dy)) <= 10) {
            const w0 = screenToWorldFb(e.clientX, e.clientY);
            ov.selected = { type: 'PIPE', id: pp.id };
            ov.dragging = { irrType: 'PIPE_BODY', irrId: pp.id, startX: w0.x, startZ: w0.z, origPts: pp.pts.map(p => [p[0], p[1]]), moved: false };
            f3d.fbCamera.dragging = false; e.stopPropagation();
            renderIrrProps(); rebuildIrrigation(); return;
          }
        }
      }
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!ov.dragging || f3d.webglReady) return;
      const wpt = screenToWorldFb(e.clientX, e.clientY);
      if (!ov.dragging.moved) { pushUndo(); ov.dragging.moved = true; }
      if (ov.dragging.irrType === 'PIPE_NODE') {
        const pp = ov.plan.pipes.find(x => x.id === ov.dragging.irrId);
        if (pp) pp.pts[ov.dragging.nodeIdx] = [wpt.x, wpt.z];
      } else if (ov.dragging.irrType === 'PIPE_BODY') {
        const pp = ov.plan.pipes.find(x => x.id === ov.dragging.irrId);
        if (pp && ov.dragging.origPts) {
          const dx = wpt.x - ov.dragging.startX, dz = wpt.z - ov.dragging.startZ;
          pp.pts = ov.dragging.origPts.map(([ox, oz]) => [Math.round((ox + dx) * 10) / 10, Math.round((oz + dz) * 10) / 10]);
        }
      } else {
        const coll = ov.dragging.type === 'PUMP' ? ov.plan.pumps : (ov.dragging.type === 'VALVE' ? ov.plan.valves : ov.plan.emitters);
        const obj = coll.find(x => x.id === ov.dragging.id);
        if (obj) { obj.x = wpt.x; obj.z = wpt.z; }
      }
      renderIrrProps(); rebuildIrrigation();
    });
    window.addEventListener('pointerup', () => {
      if (!ov.dragging || f3d.webglReady) return;
      const mv = ov.dragging.moved; ov.dragging = null;
      if (mv) showDemoToast('Đã di chuyển (Ctrl+Z để quay lại)');
    });
  }
  window.addEventListener('keydown', (e) => {
    if (ov.irrOpen && e.ctrlKey && e.key.toLowerCase() === 'z') {
      e.preventDefault(); document.getElementById('irr-undo')?.click();
    }
  });
}

function updateActiveTabClass() {
  const isOv = !!document.getElementById('tab-overview')?.classList.contains('active');
  document.body.classList.toggle('ov-demo-active', isOv);
}

// ==================== 5. BIỂU ĐỒ MẶT CẮT HÌNH CUNG KHI BẤM "MẶT CẮT DỐC" ====================
function buildSlopeArcSvg(f3d, axis = 'NS') {
  const W = 310, H = 96, padL = 30, padR = 12, padT = 14, padB = 22;
  const samples = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const x = axis === 'NS' ? -2 : -92 + t * 184;
    const z = axis === 'NS' ? 104 - t * 214 : -34;
    const h = f3d.getTerrainHeight(x, z);
    samples.push({ t, h, el: Math.round(684 + h) });
  }
  const minH = 2, maxH = 29;
  const sx = (t) => padL + t * (W - padL - padR);
  const sy = (h) => H - padB - ((h - minH) / (maxH - minH)) * (H - padT - padB);
  const lineD = samples.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.t).toFixed(1)},${sy(p.h).toFixed(1)}`).join(' ');
  const fillD = `${lineD} L${sx(1).toFixed(1)},${(H - padB).toFixed(1)} L${sx(0).toFixed(1)},${(H - padB).toFixed(1)} Z`;
  const peak = samples.reduce((a, b) => (b.h > a.h ? b : a), samples[0]);
  const sStart = samples[0], sEnd = samples[samples.length - 1];
  const sHouse = samples.find(p => Math.abs(p.t - 0.25) < 0.03) || sStart;
  const labels = axis === 'NS'
    ? [[0.06, `Cổng ${sStart.el}m`], [0.33, `Nhà ${sHouse.el}m`], [peak.t, `Đỉnh ${peak.el}m`], [0.94, `Bắc ${sEnd.el}m`]]
    : [[0.06, `Tây ${sStart.el}m`], [peak.t, `Đỉnh ${peak.el}m`], [0.94, `Đông ${sEnd.el}m`]];
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="display:block;">
    <path d="${fillD}" fill="rgba(22,163,74,0.22)" />
    <path d="${lineD}" fill="none" stroke="#065f46" stroke-width="2.5" />
    <circle cx="${sx(peak.t).toFixed(1)}" cy="${sy(peak.h).toFixed(1)}" r="3.5" fill="#dc2626" />
    <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#94a3b8" stroke-width="1" />
    <text x="4" y="${padT + 4}" font-size="10" font-weight="700" fill="#475569">710m</text>
    <text x="4" y="${H - padB}" font-size="10" font-weight="700" fill="#475569">686m</text>
    ${labels.map(([t, txt]) => `<text x="${sx(t).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e293b">${txt}</text>`).join('')}
  </svg>`;
}

function bindSlopeProfileCard() {
  const btnSlope = document.getElementById('btn-view-slope');
  if (!btnSlope || btnSlope._ovSlopeBound) return;
  btnSlope._ovSlopeBound = true;
  const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
  let card = document.getElementById('ov-slope-card');
  if (!card && wrap) {
    card = document.createElement('div');
    card.id = 'ov-slope-card';
    card.style.cssText = 'position:absolute;bottom:14px;right:14px;width:336px;max-width:calc(100% - 28px);background:rgba(255,255,255,0.96);color:#111827;border:2px solid #065f46;border-radius:12px;box-shadow:0 12px 28px rgba(0,0,0,0.28);z-index:39;display:none;overflow:hidden;';
    card.innerHTML = `<div style="background:#dcfce7;border-bottom:1.5px solid #065f46;padding:6px 10px;display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:12.5px;">
      <span>⛰️ Mặt cắt ngọn đồi nhỏ hình cung</span>
      <button type="button" id="ov-slope-close" style="border:none;background:transparent;font-weight:900;cursor:pointer;font-size:13px;">✕</button>
    </div>
    <div style="padding:7px 10px;display:flex;flex-direction:column;gap:5px;font-size:11.5px;font-weight:700;">
      <div style="color:#065f46;">Mặt cắt Nam → Bắc (Cổng → Ao → Đỉnh → Bắc)</div>
      <div id="ov-slope-svg-ns"></div>
      <div style="color:#065f46;">Mặt cắt Tây → Đông (qua sườn đồi)</div>
      <div id="ov-slope-svg-we"></div>
    </div>`;
    wrap.appendChild(card);
    document.getElementById('ov-slope-close').addEventListener('click', () => { card.style.display = 'none'; });
  }
  btnSlope.addEventListener('click', () => {
    const f3d = getEngine();
    if (!f3d || !card) return;
    document.getElementById('ov-slope-svg-ns').innerHTML = buildSlopeArcSvg(f3d, 'NS');
    document.getElementById('ov-slope-svg-we').innerHTML = buildSlopeArcSvg(f3d, 'WE');
    card.style.display = 'block';
  });
  ['btn-view-iso', 'btn-view-top', 'btn-view-walk', 'btn-view-rows'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => { if (card) card.style.display = 'none'; });
  });
}

// ==================== 6. ĐI DẠO 5D & MẠNG ĐƯỜNG RẼ NHÁNH (PEWAI + STREET VIEW) ====================
// Khớp 100% tọa độ internal_paths trong bootstrap.json
const ROAD_BRANCHES = [
  {
    id: 'MAIN',
    name: 'Trục chính (Ngoài cổng → Cổng sắt → Nhà ở → Nhà kho → Ngã 3 Ao 1 → Cà trung)',
    shortName: 'Trục chính',
    pts: [[-26, 108], [-26, 96], [-26, 54], [-24, 16], [-22, -6], [-22, -40], [-22, -74]],
  },
  {
    id: 'CROSS_PONDS',
    name: 'Đường ngang (Ngã 3 Ao 1 → Ao 1 & Ao 2 → Ranh Đông)',
    shortName: 'Ao 1 & Ao 2',
    pts: [[-22, -6], [-7.5, -6.5], [10, -7], [24, -8], [42, -9], [86, -11]],
  },
  {
    id: 'EAST_NORTH',
    name: 'Đường Đông (Ngã 3 Ao 2 → Cạnh phải Ao 2 → Đỉnh Đông)',
    shortName: 'Đường Đông',
    pts: [[24, -8], [24, -40], [18, -74]],
  },
];

const ROAD_JUNCTIONS = [
  {
    id: 'J1',
    name: 'Ngã 3 Ao 1',
    signText: 'Ngã 3: ▲ Cà trung · ➡ Ao 1 & 2',
    x: -22,
    z: -6,
    radius: 12,
    exits: [
      { id: 'J1_NORTH', label: 'Lên Vườn cà trung', short: 'Lên cà trung', branch: 'MAIN', targetX: -22, targetZ: -25, dir: 1, yawVec: [0, -1] },
      { id: 'J1_EAST', label: 'Qua Ao 1 & Ao 2', short: 'Ao 1 & Ao 2', branch: 'CROSS_PONDS', targetX: -4, targetZ: -6.5, dir: 1, yawVec: [1, -0.04] },
      { id: 'J1_SOUTH', label: 'Về Nhà kho / Cổng sắt', short: 'Về Nhà kho', branch: 'MAIN', targetX: -24, targetZ: 14, dir: -1, yawVec: [-0.09, 1] },
    ],
  },
  {
    id: 'J2',
    name: 'Ngã 3 Ao 2',
    signText: 'Ngã 3: ▲ Cạnh Ao 2 · ➡ Phía Đông',
    x: 24,
    z: -8,
    radius: 12,
    exits: [
      { id: 'J2_NORTH', label: 'Lên cạnh phải Ao 2', short: 'Cạnh Ao 2', branch: 'EAST_NORTH', targetX: 24, targetZ: -26, dir: 1, yawVec: [0, -1] },
      { id: 'J2_EAST', label: 'Đi tiếp phía Đông', short: 'Phía Đông', branch: 'CROSS_PONDS', targetX: 43, targetZ: -9, dir: 1, yawVec: [1, -0.05] },
      { id: 'J2_WEST', label: 'Quay lại Ao 1', short: 'Lại Ao 1', branch: 'CROSS_PONDS', targetX: 5, targetZ: -7, dir: -1, yawVec: [-1, 0.05] },
    ],
  },
];

const HIKE_CHECKPOINTS = [
  { id: 'GATE', name: 'Ngoài cổng sắt vào vườn', x: -26, z: 108, branch: 'MAIN', dir: 1, note: 'Bên ngoài cổng sắt lối vào chính' },
  { id: 'HOUSE', name: 'Nhà ở & Giếng nước', x: -26, z: 54, branch: 'MAIN', dir: 1, note: 'Khu sinh hoạt trung tâm' },
  { id: 'WH', name: 'Chuồng gà & Nhà kho', x: -24, z: 16, branch: 'MAIN', dir: 1, note: 'Sân kho chứa vật tư' },
  { id: 'J1', name: 'Ngã 3 Ao 1', x: -22, z: -6, branch: 'MAIN', dir: 1, note: 'Rẽ phải qua Ao 1 & Ao 2 hoặc đi thẳng lên cà trung' },
  { id: 'SUMMIT', name: 'Đỉnh Vườn cà trung', x: -22, z: -56, branch: 'MAIN', dir: 1, note: 'Đỉnh ngọn đồi nhỏ hình cung ~710 m' },
  { id: 'J2', name: 'Ngã 3 Ao 2', x: 24, z: -8, branch: 'CROSS_PONDS', dir: 1, note: 'Rẽ trái lên cạnh Ao 2 hoặc đi tiếp phía Đông' },
  { id: 'EAST_TOP', name: 'Đỉnh Đông Vườn cà trung', x: 18, z: -74, branch: 'EAST_NORTH', dir: 1, note: 'Nhánh Đông giáp Ao 2 & Vườn cà trung' },
];

const hike = {
  active: false,
  activeBranchId: 'MAIN',
  branchRoutes: {},
  progress: 0, // 0..1 trên nhánh hiện tại
  flying: false,
  dir: 1, // +1 tiến, -1 lùi
  speed: 1,
  mood: 'NOON', // MORNING | NOON | SUNSET
  visited: new Set(['GATE']),
  raf: null,
  lastT: 0,
  route: [],
  totalDist: 0,
  nearbyJunction: null,
};

function shortestAngleDelta(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildSingleBranchRoute(br) {
  const f3d = getEngine();
  if (!f3d) return [];
  const pts = [];
  let dist = 0, climb = 0;
  for (let i = 0; i < br.pts.length - 1; i++) {
    const [ax, az] = br.pts[i];
    const [bx, bz] = br.pts[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az) || 1;
    const steps = Math.max(4, Math.ceil(segLen / 2.6));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const el = Math.round(684 + f3d.getTerrainHeight(x, z));
      if (pts.length) {
        const prev = pts[pts.length - 1];
        dist += Math.hypot(x - prev.x, z - prev.z);
        if (el > prev.el) climb += (el - prev.el);
      }
      pts.push({ x, z, el, dist, climb, cp: null, name: br.shortName, branchId: br.id });
    }
  }
  const [lx, lz] = br.pts[br.pts.length - 1];
  const lel = Math.round(684 + f3d.getTerrainHeight(lx, lz));
  if (pts.length) {
    const prev = pts[pts.length - 1];
    dist += Math.hypot(lx - prev.x, lz - prev.z);
    if (lel > prev.el) climb += (lel - prev.el);
  }
  pts.push({ x: lx, z: lz, el: lel, dist, climb, cp: null, name: br.shortName, branchId: br.id });
  // Gán mỗi mốc Checkpoint đúng 1 điểm GẦN NHẤT duy nhất trên nhánh (không bao giờ lặp chữ!)
  HIKE_CHECKPOINTS.forEach(c => {
    const onBranch = c.branch === br.id || c.id === 'J1' || c.id === 'J2';
    if (!onBranch) return;
    let bestI = -1, bestD = 4.2;
    pts.forEach((p, idx) => {
      const dd = Math.hypot(p.x - c.x, p.z - c.z);
      if (dd < bestD) { bestD = dd; bestI = idx; }
    });
    if (bestI >= 0) {
      pts[bestI].cp = c;
      pts[bestI].name = c.name;
    }
  });
  return pts;
}

function buildHikeRoute() {
  hike.branchRoutes = {};
  ROAD_BRANCHES.forEach(br => { hike.branchRoutes[br.id] = buildSingleBranchRoute(br); });
  if (!hike.branchRoutes[hike.activeBranchId]) hike.activeBranchId = 'MAIN';
  hike.route = hike.branchRoutes[hike.activeBranchId] || [];
  hike.totalDist = hike.route.length ? (hike.route[hike.route.length - 1].dist || 1) : 1;
  return hike.route;
}

function findNearbyJunction(x, z) {
  if (hike.rowMode) return null;
  let best = null, bestD = Infinity;
  for (const jc of ROAD_JUNCTIONS) {
    const d = Math.hypot(x - jc.x, z - jc.z);
    if (d <= jc.radius && d < bestD) { bestD = d; best = jc; }
  }
  return best;
}

function computeJunctionNav(jc, walkYaw) {
  if (!jc) return [];
  const raw = jc.exits.map(ex => {
    const exitYaw = Math.atan2(-ex.yawVec[0], -ex.yawVec[1]);
    const dAng = shortestAngleDelta(exitYaw, walkYaw || 0);
    let slot = 'BACK', verb = 'Quay lại', icon = '⬇', isTurn = false;
    if (Math.abs(dAng) < 0.78) {
      slot = 'FWD'; verb = 'Đi thẳng'; icon = '⬆'; isTurn = false;
    } else if (dAng >= 0.78 && dAng <= 2.36) {
      slot = 'LEFT'; verb = 'Rẽ trái'; icon = '⬅'; isTurn = true;
    } else if (dAng <= -0.78 && dAng >= -2.36) {
      slot = 'RIGHT'; verb = 'Rẽ phải'; icon = '➡'; isTurn = true;
    }
    return {
      exit: ex,
      slot,
      isTurn,
      short: `${verb}: ${ex.short}`,
      btnLabel: `${icon} ${verb}: ${ex.label}`,
      action: { type: 'TURN_BRANCH', branch: ex.branch, targetX: ex.targetX, targetZ: ex.targetZ, dir: ex.dir, yaw: exitYaw, label: ex.label },
    };
  });
  // Đảm bảo không 2 nhánh bị chồng chung 1 ô mũi tên
  const used = new Set();
  const order = ['FWD', 'RIGHT', 'LEFT', 'BACK'];
  raw.forEach(item => {
    if (used.has(item.slot)) {
      const alt = order.find(s => !used.has(s));
      if (alt) item.slot = alt;
    }
    used.add(item.slot);
  });
  return raw;
}

function syncBranchPills() {
  document.querySelectorAll('[data-hk-branch]').forEach(b => {
    b.classList.toggle('active', b.dataset.hkBranch === hike.activeBranchId && !hike.rowMode);
  });
}

function updateJunctionBar() {
  const f3d = getEngine();
  const bar = document.getElementById('hk-junction-bar');
  if (!f3d || !bar) return;
  const cx = f3d.walkPos?.x ?? -26;
  const cz = f3d.walkPos?.z ?? 96;
  const jc = findNearbyJunction(cx, cz);
  hike.nearbyJunction = jc;
  if (!hike.active || !jc) {
    bar.classList.remove('open');
    return;
  }
  const nav = computeJunctionNav(jc, f3d.walkYaw || 0);
  bar.innerHTML = `<span class="hk-junc-title">🔀 ${jc.name}:</span>` + nav.map((n, i) =>
    `<button type="button" class="hk-junc-btn ${n.slot === 'BACK' ? 'is-back' : (n.isTurn ? 'is-turn' : '')}" data-junc-idx="${i}">${n.btnLabel}</button>`
  ).join('');
  bar.querySelectorAll('[data-junc-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const opt = nav[Number(btn.dataset.juncIdx)];
      if (opt) executeBranchAction(opt.action);
    });
  });
  bar.classList.add('open');
}

function switchBranch(branchId, targetX, targetZ, dir = 1, customYaw = null) {
  const f3d = getEngine(); if (!f3d) return;
  if (!hike.branchRoutes[branchId]) buildHikeRoute();
  hike.rowMode = null;
  hike.flying = false;
  hike.activeBranchId = branchId;
  hike.dir = dir >= 0 ? 1 : -1;
  hike.route = hike.branchRoutes[branchId] || [];
  if (!hike.route.length) return;
  hike.totalDist = hike.route[hike.route.length - 1].dist || 1;

  const fb = document.getElementById('hk-fly-btn');
  if (fb) fb.textContent = '▶ Bay ngắm';
  const brBtn = document.getElementById('hk-back-road');
  if (brBtn) brBtn.style.display = 'none';
  const rh = document.getElementById('hk-row-hint');
  if (rh) rh.textContent = 'Kéo biểu đồ độ cao để tua • Đến Ngã 3 có mũi tên rẽ nhánh';
  document.getElementById('ov-tree-card')?.classList.remove('open');

  let bestI = 0, bestD = Infinity;
  if (typeof targetX === 'number' && typeof targetZ === 'number') {
    hike.route.forEach((p, i) => {
      const d = Math.hypot(p.x - targetX, p.z - targetZ);
      if (d < bestD) { bestD = d; bestI = i; }
    });
  }
  hike.progress = bestI / Math.max(1, hike.route.length - 1);
  const cur = hike.route[bestI];
  if (cur.cp) hike.visited.add(cur.cp.id);
  const lookI = Math.max(0, Math.min(hike.route.length - 1, bestI + (hike.dir >= 0 ? 2 : -2)));
  const look = hike.route[lookI] || cur;
  const yaw = (typeof customYaw === 'number')
    ? customYaw
    : ((look.x === cur.x && look.z === cur.z) ? (f3d.walkYaw || 0) : Math.atan2(-(look.x - cur.x), -(look.z - cur.z)));

  f3d.walkAnim = null;
  f3d.walkMode = true; f3d.viewMode = 'WALK';
  f3d._externalWalkLoop = true;
  if (f3d.walkWaypointsGroup) f3d.walkWaypointsGroup.visible = true;
  if (f3d.controls) f3d.controls.enabled = false;
  if (f3d.camera && f3d.webglReady && f3d.camera.fov !== 56) { f3d.camera.fov = 56; f3d.camera.updateProjectionMatrix(); }
  if (f3d.walkPos && typeof f3d.walkPos.set === 'function') {
    f3d.walkPos.set(cur.x, f3d.getTerrainHeight(cur.x, cur.z) + 1.6, cur.z);
  }
  f3d.walkYaw = yaw;
  f3d.walkPitch = -0.015;
  if (!f3d.webglReady && f3d.fbCamera) {
    f3d.fbCamera.targetPanX = cur.x; f3d.fbCamera.targetPanZ = cur.z;
    f3d.fbCamera.targetZoom = Math.max(1.55, f3d.fbCamera.targetZoom || 1.55);
    f3d.fbCamera.targetPitch = 0.72;
  }

  const stampBtn = document.getElementById('hk-stamp-btn');
  if (stampBtn) stampBtn.textContent = `📍 Điểm ${hike.visited.size}/${HIKE_CHECKPOINTS.length}`;
  const bMeta = ROAD_BRANCHES.find(b => b.id === branchId);
  const tel = document.getElementById('ov-hike-telemetry');
  if (tel) tel.textContent = `🔀 ${bMeta?.shortName || branchId} · ${Math.round(cur.dist)} m · Cao ${cur.el} m · ${cur.name}`;
  syncBranchPills();
  updateJunctionBar();
  drawHikeProfile();
  if (hike.sv) hike.sv.render();
}

// Tính chiều tiến/lùi theo đúng HƯỚNG MẮT ĐANG NHÌN (walkYaw) để quay 180° xong bấm Tiến luôn đi đúng về phía trước / ra cổng!
function getLookSignAlongBranch(f3d) {
  if (!f3d || !hike.route.length) return hike.dir >= 0 ? 1 : -1;
  const idx = Math.max(0, Math.min(hike.route.length - 1, Math.round(hike.progress * (hike.route.length - 1))));
  const a = hike.route[Math.max(0, idx - 1)];
  const b = hike.route[Math.min(hike.route.length - 1, idx + 1)];
  const tx = b.x - a.x, tz = b.z - a.z;
  const fx = -Math.sin(f3d.walkYaw || 0), fz = -Math.cos(f3d.walkYaw || 0);
  return (fx * tx + fz * tz) >= 0 ? 1 : -1;
}

function walkToGroundPoint(wx, wz) {
  const f3d = getEngine(); if (!f3d) return;
  hike.flying = false;
  const fb = document.getElementById('hk-fly-btn');
  if (fb) fb.textContent = '▶ Bay ngắm';
  const curX = f3d.walkPos?.x ?? wx, curZ = f3d.walkPos?.z ?? wz;
  const eyeH = 1.6;
  f3d.walkAnim = null;
  f3d.walkMode = true; f3d.viewMode = 'WALK';
  if (f3d.walkPos && typeof f3d.walkPos.set === 'function') {
    f3d.walkPos.set(wx, f3d.getTerrainHeight(wx, wz) + eyeH, wz);
  }
  // Giữ hướng nhìn tự nhiên, chỉ cập nhật progress về điểm gần nhất trên tuyến đang đi
  if (hike.route.length) {
    let bestI = 0, bestD = Infinity;
    hike.route.forEach((p, i) => { const d = Math.hypot(p.x - wx, p.z - wz); if (d < bestD) { bestD = d; bestI = i; } });
    hike.progress = bestI / Math.max(1, hike.route.length - 1);
  }
  const el = Math.round(684 + f3d.getTerrainHeight(wx, wz));
  const bMeta = ROAD_BRANCHES.find(b => b.id === hike.activeBranchId);
  const tel = document.getElementById('ov-hike-telemetry');
  if (tel && !hike.rowMode) tel.textContent = `${bMeta?.shortName || 'Tự do'} · Đi tới (${Math.round(wx)}, ${Math.round(wz)}) · Cao ${el} m`;
  if (!f3d.webglReady && f3d.fbCamera) { f3d.fbCamera.targetPanX = wx; f3d.fbCamera.targetPanZ = wz; }
  void curX; void curZ;
  updateJunctionBar();
  drawHikeProfile();
  if (hike.sv) hike.sv.render();
}

function executeBranchAction(action) {
  const f3d = getEngine(); if (!f3d) return;
  if (action && typeof action === 'object') {
    if (action.type === 'TURN_BRANCH') {
      switchBranch(action.branch, action.targetX, action.targetZ, action.dir, action.yaw);
      showDemoToast(`Đã rẽ: ${action.label}`);
      return;
    }
    if (action.type === 'YAW') {
      f3d.walkYaw = (f3d.walkYaw || 0) + (action.delta || 0);
      updateJunctionBar();
      if (hike.sv) hike.sv.render();
      return;
    }
  }
  const dir = action >= 0 ? 1 : -1;
  hike.flying = false;
  const fb = document.getElementById('hk-fly-btn');
  if (fb) fb.textContent = '▶ Bay ngắm';
  if (hike.rowMode && typeof window.__ovGoToRowTree === 'function') {
    window.__ovGoToRowTree(hike.rowMode.plotId, hike.rowMode.rowNo, hike.rowMode.treeNo + dir);
  } else {
    // Đi đúng chiều mắt đang nhìn! Nếu ở ngoài biên tuyến, vẫn cho đi tự do thẳng theo hướng nhìn (ra khỏi cổng!)
    const sign = getLookSignAlongBranch(f3d);
    const nxt = hike.progress + dir * sign * 0.045;
    if (nxt < 0 || nxt > 1) {
      stepWalkerFree(dir, 0, 0.36);
    } else {
      moveToHikeProgress(nxt, false, true);
    }
  }
}

function drawHikeProfile() {
  const cv = document.getElementById('ov-hike-canvas');
  if (!cv || !hike.route.length) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = cv.clientWidth || 800, h = cv.clientHeight || 72;
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const padL = 38, padR = 16, padT = 14, padB = 18;
  const els = hike.route.map(p => p.el);
  const minE = Math.min(...els) - 2, maxE = Math.max(...els) + 3;
  const sx = (f) => padL + f * (w - padL - padR);
  const sy = (e) => h - padB - ((e - minE) / Math.max(1, maxE - minE)) * (h - padT - padB);

  // Lưới ngang nhẹ (đổi màu theo Light / Dark mode)
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.09)'; ctx.lineWidth = 1;
  [minE + 2, Math.round((minE + maxE) * 0.5), maxE - 3].forEach(ev => {
    const yy = sy(ev);
    ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(w - padR, yy); ctx.stroke();
    ctx.fillStyle = isLight ? '#475569' : '#94a3b8'; ctx.font = 'bold 9.5px "Segoe UI", sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(`${ev}m`, padL - 5, yy + 3);
  });

  // Tô gradient dưới đường độ cao
  const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
  grad.addColorStop(0, isLight ? 'rgba(37, 99, 235, 0.30)' : 'rgba(255, 176, 0, 0.48)');
  grad.addColorStop(1, isLight ? 'rgba(37, 99, 235, 0.03)' : 'rgba(255, 176, 0, 0.03)');
  ctx.beginPath();
  hike.route.forEach((p, i) => {
    const x = sx(i / (hike.route.length - 1)), y = sy(p.el);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.lineTo(sx(1), h - padB); ctx.lineTo(sx(0), h - padB); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();

  // Đường cong độ cao
  ctx.beginPath();
  hike.route.forEach((p, i) => {
    const x = sx(i / (hike.route.length - 1)), y = sy(p.el);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = isLight ? '#2563eb' : '#ffb000'; ctx.lineWidth = 2.4; ctx.stroke();

  // Các chấm mốc Checkpoint xanh dương / xanh lá (đã đi qua)
  hike.route.forEach((p, i) => {
    if (!p.cp) return;
    const x = sx(i / (hike.route.length - 1)), y = sy(p.el);
    const done = hike.visited.has(p.cp.id);
    ctx.fillStyle = done ? '#10b981' : '#38bdf8';
    ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isLight ? '#ffffff' : '#0f172a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = isLight ? '#0f172a' : '#e2e8f0'; ctx.font = 'bold 9.5px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
    const shortLbl = p.cp.id === 'GATE' ? 'Cổng' : (p.cp.id === 'HOUSE' ? 'Nhà ở' : (p.cp.id === 'WH' ? 'Kho' : (p.cp.id === 'J1' ? 'Ngã 3 Ao 1' : (p.cp.id === 'SUMMIT' ? 'Đỉnh' : (p.cp.id === 'J2' ? 'Ngã 3 Ao 2' : 'Đỉnh Đông')))));
    ctx.fillText(shortLbl, x, h - 5);
  });

  // Thanh gióng dọc trắng + chấm cam phát sáng tại vị trí hiện tại
  const idx = Math.max(0, Math.min(hike.route.length - 1, Math.round(hike.progress * (hike.route.length - 1))));
  const cur = hike.route[idx];
  const cx = sx(idx / (hike.route.length - 1)), cy = sy(cur.el);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(cx, padT - 2); ctx.lineTo(cx, h - padB); ctx.stroke();
  ctx.fillStyle = 'rgba(255,176,0,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff8c00'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx, cy, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function moveToHikeProgress(f, snap = true, preserveYaw = false) {
  const f3d = getEngine(); if (!f3d || !hike.route.length) return;
  hike.progress = Math.max(0, Math.min(1, f));
  const idx = Math.round(hike.progress * (hike.route.length - 1));
  const cur = hike.route[idx];
  const lookIdx = Math.max(0, Math.min(hike.route.length - 1, idx + (hike.dir >= 0 ? 2 : -2)));
  const look = hike.route[lookIdx] || cur;
  const yaw = preserveYaw
    ? (f3d.walkYaw || 0)
    : ((look.x === cur.x && look.z === cur.z)
      ? (f3d.walkYaw || 0)
      : Math.atan2(-(look.x - cur.x), -(look.z - cur.z)));

  if (cur.cp) hike.visited.add(cur.cp.id);
  const stampBtn = document.getElementById('hk-stamp-btn');
  if (stampBtn) stampBtn.textContent = `📍 Điểm ${hike.visited.size}/${HIKE_CHECKPOINTS.length}`;

  const bMeta = ROAD_BRANCHES.find(b => b.id === hike.activeBranchId);
  const tel = document.getElementById('ov-hike-telemetry');
  if (tel) {
    tel.textContent = `${bMeta?.shortName || 'Trục chính'} · ${Math.round(cur.dist)} m · Cao ${cur.el} m · +${Math.round(cur.climb)} m leo · ${cur.name}`;
  }

  f3d.walkMode = true; f3d.viewMode = 'WALK';
  f3d._externalWalkLoop = true;
  if (f3d.walkWaypointsGroup) f3d.walkWaypointsGroup.visible = false;
  if (f3d.controls) f3d.controls.enabled = false;
  const gy = f3d.getTerrainHeight(cur.x, cur.z);

  f3d.walkAnim = null;
  if (f3d.walkPos && typeof f3d.walkPos.set === 'function') {
    f3d.walkPos.set(cur.x, gy + 1.6, cur.z);
  }
  if (!preserveYaw) {
    f3d.walkYaw = yaw;
    f3d.walkPitch = -0.015;
  }
  if (!f3d.webglReady && f3d.fbCamera) {
    f3d.fbCamera.targetPanX = cur.x;
    f3d.fbCamera.targetPanZ = cur.z;
    f3d.fbCamera.targetZoom = Math.max(1.55, f3d.fbCamera.targetZoom || 1.55);
    f3d.fbCamera.targetPitch = 0.72;
  }
  syncBranchPills();
  updateJunctionBar();
  drawHikeProfile();
}

function stepWalkerFree(fwd, turn, dt) {
  const f3d = getEngine();
  if (!f3d || !f3d.walkPos || typeof f3d.walkPos.set !== 'function') return;
  if (turn !== 0) {
    // Quay trái (turn < 0 -> walkYaw tăng), quay phải (turn > 0 -> walkYaw giảm)
    f3d.walkYaw = (f3d.walkYaw || 0) - turn * 1.9 * dt;
  }
  let nx = f3d.walkPos.x, nz = f3d.walkPos.z;
  if (fwd !== 0) {
    const speed = 18 * hike.speed * dt;
    const fx = -Math.sin(f3d.walkYaw || 0);
    const fz = -Math.cos(f3d.walkYaw || 0);
    nx = Math.max(-100, Math.min(98, nx + fx * fwd * speed));
    nz = Math.max(-114, Math.min(114, nz + fz * fwd * speed));
  }
  f3d.walkAnim = null;
  f3d.walkMode = true; f3d.viewMode = 'WALK';
  const eyeH = 1.6;
  f3d.walkPos.set(nx, f3d.getTerrainHeight(nx, nz) + eyeH, nz);
  if (!f3d.webglReady && f3d.fbCamera) {
    f3d.fbCamera.targetPanX = nx;
    f3d.fbCamera.targetPanZ = nz;
    f3d.fbCamera.targetZoom = Math.max(1.55, f3d.fbCamera.targetZoom || 1.55);
  }
  const el = Math.round(684 + f3d.getTerrainHeight(nx, nz));
  const tel = document.getElementById('ov-hike-telemetry');
  const bMeta = ROAD_BRANCHES.find(b => b.id === hike.activeBranchId);
  if (tel && !hike.rowMode) {
    tel.textContent = `${bMeta?.shortName || 'Tự do'} · X:${Math.round(nx)} Z:${Math.round(nz)} · Cao ${el} m`;
  }
  if (hike.route.length) {
    let bestI = 0, bestD = Infinity;
    hike.route.forEach((p, i) => { const d = Math.hypot(p.x - nx, p.z - nz); if (d < bestD) { bestD = d; bestI = i; } });
    hike.progress = bestI / Math.max(1, hike.route.length - 1);
    drawHikeProfile();
  }
  updateJunctionBar();
}

function tickHike(now) {
  if (!hike.active) return;
  if (!hike.lastT) hike.lastT = now;
  const dt = Math.min(0.05, (now - hike.lastT) / 1000);
  hike.lastT = now;

  // Di chuyển tự do: ▲/▼ hoặc W/S tiến lùi; ↺/↻ hoặc A/D/Q/E/←/→ quay trái phải!
  const k = hike.keys || {};
  const fwd = (hike.holdFwd || 0) + (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0);
  const turn = (hike.holdTurn || 0) + (k.d || k.e || k.arrowright ? 1 : 0) - (k.a || k.q || k.arrowleft ? 1 : 0);
  if (fwd !== 0 || turn !== 0) {
    hike.flying = false;
    const fb = document.getElementById('hk-fly-btn');
    if (fb) fb.textContent = '▶ Bay ngắm';
    stepWalkerFree(Math.max(-1, Math.min(1, fwd)), Math.max(-1, Math.min(1, turn)), dt);
  } else if (hike.flying) {
    const nxt = hike.progress + hike.dir * dt * 0.085 * hike.speed;
    if (nxt >= 1 || nxt <= 0) {
      moveToHikeProgress(nxt >= 1 ? 1 : 0, false);
      hike.flying = false;
      const b = document.getElementById('hk-fly-btn');
      if (b) b.textContent = '▶ Bay ngắm';
    } else {
      moveToHikeProgress(nxt, false);
    }
  }
  if (hike.active) {
    if (hike.sv) hike.sv.render();
  }
  hike.raf = requestAnimationFrame(tickHike);
}

function set5DMood(mood) {
  hike.mood = mood;
  const overlay = document.getElementById('ov-5d-mood');
  if (overlay) {
    overlay.style.background = mood === 'MORNING'
      ? 'linear-gradient(180deg, rgba(254,243,199,0.22), rgba(14,165,233,0.06))'
      : (mood === 'SUNSET'
        ? 'linear-gradient(180deg, rgba(234,88,12,0.26), rgba(88,28,135,0.14))'
        : 'transparent');
  }
  document.querySelectorAll('[data-hk-mood]').forEach(b => b.classList.toggle('active', b.dataset.hkMood === mood));
}

function enterPewai5D() {
  buildHikeRoute();
  hike.active = true; hike.lastT = 0; hike.rowMode = null;
  document.getElementById('ov-tree-card')?.classList.remove('open');
  document.body.classList.add('ov-hike-active');
  document.getElementById('ov-slope-card')?.style.setProperty('display', 'none');
  // Đồng bộ danh sách khu/hàng/cây bên trong dock
  syncHikeTreePickers();
  // Khởi tạo Google-Maps-style First-Person Street View (chạy mượt kể cả khi khóa WebGL!)
  if (!hike.sv) {
    const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
    if (wrap) {
      hike.sv = new FarmStreetView(wrap, {
        getEngine,
        getData,
        getRoute: () => hike.route,
        getBranchInfo: () => {
          const f3d = getEngine();
          const jc = hike.nearbyJunction || (f3d?.walkPos ? findNearbyJunction(f3d.walkPos.x, f3d.walkPos.z) : null);
          return {
            activeBranchId: hike.activeBranchId,
            branches: ROAD_BRANCHES,
            junctions: ROAD_JUNCTIONS,
            nearbyJunction: jc,
            roadNav: jc ? computeJunctionNav(jc, f3d?.walkYaw || 0) : [],
          };
        },
        getVisited: () => hike.visited,
        getMood: () => hike.mood,
        getRowMode: () => hike.rowMode,
        onStepArrow: (action) => executeBranchAction(action),
        onWalkTo: (wx, wz) => walkToGroundPoint(wx, wz),
        onLookChange: () => { updateJunctionBar(); if (hike.sv) hike.sv.render(); },
      });
    }
  }
  // Dùng DUY NHẤT engine FarmStreetView đã chạy đúng ở bản demo trên MỌI trình duyệt (WebGL & không WebGL)!
  if (hike.sv) hike.sv.setVisible(true);
  const f3dEnter = getEngine();
  if (f3dEnter) {
    f3dEnter._externalWalkLoop = true;
    f3dEnter.walkMode = true;
    f3dEnter.viewMode = 'WALK';
    f3dEnter.walkAnim = null;
    f3dEnter.walkKeys = {};
    if (f3dEnter.walkWaypointsGroup) f3dEnter.walkWaypointsGroup.visible = false;
    if (f3dEnter.controls) f3dEnter.controls.enabled = false;
  }
  moveToHikeProgress(hike.progress || 0, false);
  if (hike.sv) hike.sv.render();
  if (!hike.raf) hike.raf = requestAnimationFrame(tickHike);
}

function exitPewai5D() {
  hike.active = false; hike.flying = false; hike.holdFwd = 0; hike.holdTurn = 0; hike.keys = {};
  document.getElementById('ov-tree-card')?.classList.remove('open');
  if (hike.raf) { cancelAnimationFrame(hike.raf); hike.raf = null; }
  if (hike.sv) hike.sv.setVisible(false);
  const f3dExit = getEngine();
  if (f3dExit) {
    f3dExit._externalWalkLoop = false;
    f3dExit.walkMode = false;
    f3dExit.walkAnim = null;
    f3dExit.walkKeys = {};
    if (f3dExit.walkWaypointsGroup) f3dExit.walkWaypointsGroup.visible = false;
    if (f3dExit.controls) f3dExit.controls.enabled = true;
    if (typeof f3dExit.setViewMode === 'function') f3dExit.setViewMode('DEFAULT');
  }
  document.body.classList.remove('ov-hike-active');
  set5DMood('NOON');
  ['btn-view-iso', 'btn-view-walk', 'btn-view-rows', 'btn-view-slope', 'btn-view-top'].forEach(id => {
    document.getElementById(id)?.classList.toggle('active', id === 'btn-view-iso');
  });
}

function syncHikeTreePickers() {
  const ps = document.getElementById('hk-pick-plot');
  const rs = document.getElementById('hk-pick-row');
  const ts = document.getElementById('hk-pick-tree');
  const plots = getData()?.plots || [];
  if (!ps || !plots.length) return;
  if (!ps.options.length) {
    ps.innerHTML = plots.map(p => `<option value="${p.id}">${p.code}</option>`).join('');
  }
  const fillRows = () => {
    const plot = plots.find(p => p.id === ps.value);
    const n = Math.max(1, Number(plot?.row_count || 16));
    rs.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">H${i + 1}/${n}</option>`).join('');
    fillTrees();
  };
  const fillTrees = () => {
    const plot = plots.find(p => p.id === ps.value);
    const rd = plot?.plot_rows?.find(r => r.row_number === Number(rs.value || 1));
    const maxT = Math.max(1, Number(rd?.coffee_count || 35));
    ts.innerHTML = Array.from({ length: maxT }, (_, i) => `<option value="${i + 1}">Cây ${i + 1}/${maxT}</option>`).join('');
  };
  if (!ps._hkBound) { ps._hkBound = true; ps.addEventListener('change', fillRows); rs.addEventListener('change', fillTrees); fillRows(); }
}

function injectPewai5DHud() {
  const wrap = document.querySelector('#tab-overview .stage-3d-wrapper');
  if (!wrap || document.getElementById('ov-hike-dock')) return;

  const mood = document.createElement('div'); mood.id = 'ov-5d-mood'; wrap.appendChild(mood);
  const tel = document.createElement('div'); tel.id = 'ov-hike-telemetry'; tel.textContent = '0 m từ cổng · Cao 690 m'; wrap.appendChild(tel);

  const dock = document.createElement('div');
  dock.id = 'ov-hike-dock';
  dock.innerHTML = `
    <div id="hk-junction-bar"></div>
    <div class="hk-row">
      <div class="hk-group">
        <button type="button" class="hk-pill primary" id="hk-fly-btn">▶ Bay ngắm</button>
        <button type="button" class="hk-pill" id="hk-hold-fwd" title="Giữ để đi tới (W/↑)">▲ Tới</button>
        <button type="button" class="hk-pill" id="hk-hold-back" title="Giữ để đi lùi (S/↓)">▼ Lùi</button>
        <button type="button" class="hk-pill" id="hk-hold-left" title="Bấm/giữ để quay trái (A/Q/←)">↺ Trái</button>
        <button type="button" class="hk-pill" id="hk-hold-right" title="Bấm/giữ để quay phải (D/E/→)">↻ Phải</button>
        <button type="button" class="hk-pill" id="hk-prev-btn">⏮</button>
        <button type="button" class="hk-pill" id="hk-next-btn">⏭</button>
        <button type="button" class="hk-pill" id="hk-flip-btn" title="Quay đầu 180°">🔄 180°</button>
        <button type="button" class="hk-pill" data-hk-spd="0.5">0.5×</button>
        <button type="button" class="hk-pill active" data-hk-spd="1">1×</button>
        <button type="button" class="hk-pill" data-hk-spd="2">2×</button>
        <button type="button" class="hk-pill stamp" id="hk-stamp-btn">📍 Điểm 1/7</button>
      </div>
      <div class="hk-group">
        <button type="button" class="hk-pill" data-hk-mood="MORNING">🌅 Sáng</button>
        <button type="button" class="hk-pill active" data-hk-mood="NOON">☀️ Trưa</button>
        <button type="button" class="hk-pill" data-hk-mood="SUNSET">🌇 Chiều</button>
        <button type="button" class="hk-pill danger" id="hk-exit-btn">✕ Thoát</button>
      </div>
    </div>
    <div class="hk-profile-wrap" id="hk-profile-wrap" title="Kéo hoặc bấm để tua tới / lùi trên ngọn đồi">
      <canvas id="ov-hike-canvas"></canvas>
    </div>
    <div class="hk-row" style="justify-content:flex-start;">
      <span style="font-size:11.5px;font-weight:800;" class="hk-lbl">Đi nhanh:</span>
      <button type="button" class="hk-branch-pill active" data-hk-branch="MAIN">Cổng</button>
      <button type="button" class="hk-branch-pill" data-hk-jump="HOUSE">Nhà ở</button>
      <button type="button" class="hk-branch-pill" data-hk-jump="WH">Kho</button>
      <button type="button" class="hk-branch-pill" data-hk-branch="CROSS_PONDS">Ao 1 &amp; 2</button>
      <button type="button" class="hk-branch-pill" data-hk-branch="EAST_NORTH">Đường Đông</button>
      <button type="button" class="hk-branch-pill" data-hk-jump="PEAK">Đỉnh</button>
      <span class="hk-sep"></span>
      <span style="font-size:11.5px;font-weight:800;" class="hk-lbl">Tới cây:</span>
      <select id="hk-pick-plot" class="hk-select"></select>
      <select id="hk-pick-row" class="hk-select"></select>
      <select id="hk-pick-tree" class="hk-select"></select>
      <button type="button" class="hk-pill primary" id="hk-go-tree">Đi đến cây</button>
      <button type="button" class="hk-pill" id="hk-back-road" style="display:none;">« Về đường</button>
      <span id="hk-row-hint" style="display:none;"></span>
    </div>
  `;
  wrap.appendChild(dock);

  // Scrubber kéo chuột / chạm trên biểu đồ độ cao
  const prof = document.getElementById('hk-profile-wrap');
  let scrubbing = false;
  const scrubAt = (clientX) => {
    const r = prof.getBoundingClientRect();
    const frac = (clientX - r.left - 38) / Math.max(1, r.width - 54);
    moveToHikeProgress(frac, true);
  };
  prof.addEventListener('pointerdown', (e) => { scrubbing = true; hike.flying = false; hike.rowMode = null; document.getElementById('hk-back-road').style.display = 'none'; document.getElementById('hk-fly-btn').textContent = '▶ Bay ngắm'; scrubAt(e.clientX); });
  window.addEventListener('pointermove', (e) => { if (scrubbing) scrubAt(e.clientX); });
  window.addEventListener('pointerup', () => { scrubbing = false; });

  // Nút giữ ▲ ▼ ◀ ▶ + bàn phím W/A/S/D/Mũi tên
  const bindHold = (id, fn) => {
    const el = document.getElementById(id); if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, () => fn(false)));
  };
  bindHold('hk-hold-fwd', on => {
    hike.holdFwd = on ? 1 : 0;
    if (on) stepWalkerFree(1, 0, 0.28);
  });
  bindHold('hk-hold-back', on => {
    hike.holdFwd = on ? -1 : 0;
    if (on) stepWalkerFree(-1, 0, 0.28);
  });
  bindHold('hk-hold-left', on => {
    hike.holdTurn = on ? -1 : 0;
    if (on) { const f3d = getEngine(); if (f3d) { f3d.walkYaw = (f3d.walkYaw || 0) + 0.28; updateJunctionBar(); if (hike.sv) hike.sv.render(); } }
  });
  bindHold('hk-hold-right', on => {
    hike.holdTurn = on ? 1 : 0;
    if (on) { const f3d = getEngine(); if (f3d) { f3d.walkYaw = (f3d.walkYaw || 0) - 0.28; updateJunctionBar(); if (hike.sv) hike.sv.render(); } }
  });
  dock.querySelectorAll('[data-hk-branch]').forEach(btn => {
    btn.addEventListener('click', () => {
      const bId = btn.dataset.hkBranch;
      if (bId === 'MAIN') switchBranch('MAIN', -26, 108, 1, 0);
      else if (bId === 'CROSS_PONDS') switchBranch('CROSS_PONDS', -22, -6, 1);
      else if (bId === 'EAST_NORTH') switchBranch('EAST_NORTH', 24, -8, 1);
    });
  });
  dock.querySelectorAll('[data-hk-jump]').forEach(btn => {
    btn.addEventListener('click', () => {
      const spot = btn.dataset.hkJump;
      if (spot === 'HOUSE') switchBranch('MAIN', -26, 52, 1, Math.atan2(-20, 2));
      else if (spot === 'WH') switchBranch('MAIN', -24, 24.5, 1, Math.atan2(-13.5, 0));
      else if (spot === 'PEAK') switchBranch('EAST_NORTH', 18, -74, -1, Math.atan2(2, 18));
    });
  });
  hike.keys = {};
  window.addEventListener('keydown', (e) => {
    if (!hike.active) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      hike.keys[k] = true;
    }
  });
  window.addEventListener('keyup', (e) => { if (hike.keys) delete hike.keys[e.key.toLowerCase()]; });
  window.addEventListener('blur', () => { hike.holdFwd = 0; hike.holdTurn = 0; hike.keys = {}; });
  window.addEventListener('pointerup', () => { hike.holdFwd = 0; hike.holdTurn = 0; });
  window.addEventListener('pointercancel', () => { hike.holdFwd = 0; hike.holdTurn = 0; });

  document.getElementById('hk-fly-btn').addEventListener('click', (e) => {
    hike.flying = !hike.flying;
    if (hike.flying && hike.progress >= 0.99) hike.progress = 0;
    e.currentTarget.textContent = hike.flying ? '⏸ Dừng' : '▶ Bay ngắm';
  });
  document.getElementById('hk-prev-btn').addEventListener('click', () => {
    hike.flying = false; document.getElementById('hk-fly-btn').textContent = '▶ Bay ngắm';
    if (hike.rowMode) { goToRowTree(hike.rowMode.plotId, hike.rowMode.rowNo, hike.rowMode.treeNo - 1); return; }
    executeBranchAction(-1);
  });
  document.getElementById('hk-next-btn').addEventListener('click', () => {
    hike.flying = false; document.getElementById('hk-fly-btn').textContent = '▶ Bay ngắm';
    if (hike.rowMode) { goToRowTree(hike.rowMode.plotId, hike.rowMode.rowNo, hike.rowMode.treeNo + 1); return; }
    executeBranchAction(1);
  });
  document.getElementById('hk-back-road').addEventListener('click', () => {
    const idx = Math.max(0, Math.min(hike.route.length - 1, Math.round((hike.progress || 0) * Math.max(1, hike.route.length - 1))));
    const pt = hike.route[idx];
    switchBranch(hike.activeBranchId || 'MAIN', pt?.x, pt?.z, hike.dir || 1);
  });
  document.getElementById('hk-flip-btn').addEventListener('click', () => {
    const f3d = getEngine(); if (!f3d) return;
    hike.dir *= -1;
    f3d.walkYaw = (f3d.walkYaw || 0) + Math.PI;
    updateJunctionBar();
    if (hike.sv) hike.sv.render();
    showDemoToast('Đã quay đầu 180°!');
  });
  dock.querySelectorAll('[data-hk-spd]').forEach(b => b.addEventListener('click', () => {
    hike.speed = Number(b.dataset.hkSpd);
    dock.querySelectorAll('[data-hk-spd]').forEach(x => x.classList.toggle('active', x === b));
  }));
  dock.querySelectorAll('[data-hk-mood]').forEach(b => b.addEventListener('click', () => set5DMood(b.dataset.hkMood)));
  document.getElementById('hk-exit-btn').addEventListener('click', exitPewai5D);
  document.getElementById('hk-stamp-btn').addEventListener('click', () => {
    const modal = document.getElementById('modal-ov-kpi-detail');
    document.getElementById('ov-modal-title').textContent = `Checkpoints đồi cà phê (${hike.visited.size}/${HIKE_CHECKPOINTS.length})`;
    document.getElementById('ov-modal-body').innerHTML = HIKE_CHECKPOINTS.map((cp, i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 8px;border-bottom:1px solid #e2e8f0;">
        <span>${hike.visited.has(cp.id) ? '✅' : '⬜'} <strong>${cp.name}</strong> — <span style="color:#475569;font-size:12.5px;">${cp.note}</span></span>
        <button type="button" class="btn btn-sm btn-primary" data-jump-cp="${i}">Tới</button>
      </div>`).join('');
    document.querySelectorAll('[data-jump-cp]').forEach(btn => btn.addEventListener('click', () => {
      const cp = HIKE_CHECKPOINTS[Number(btn.dataset.jumpCp)];
      if (cp) switchBranch(cp.branch || 'MAIN', cp.x, cp.z, cp.dir || 1);
      modal.classList.remove('open');
    }));
    modal.classList.add('open');
  });

  const goToRowTree = (plotId, rowNo, treeNo) => {
    const f3d = getEngine(); if (!f3d) return;
    const plot = getData()?.plots?.find(p => p.id === plotId);
    const seg = plot ? f3d.getRowSegmentInPlot(plot, rowNo) : null;
    if (!seg) { showDemoToast('Chưa tìm thấy hàng cây này!'); return; }
    const rd = plot?.plot_rows?.find(r => r.row_number === rowNo);
    const maxT = Math.max(1, Number(rd?.coffee_count || 35));
    const tClamp = Math.max(1, Math.min(maxT, Number(treeNo || 1)));
    const f = maxT === 1 ? 0.5 : (tClamp - 1) / (maxT - 1);
    const [sx, sz] = seg.startXZ, [ex, ez] = seg.endXZ;
    const dx = ex - sx, dz = ez - sz;
    const len = Math.hypot(dx, dz) || 1;
    // Tự dò độ lệch ngang tối ưu để đứng CHÍNH GIỮA lối đi đất giữa 2 hàng cây thật (xa thân cây nhất!)
    const cropPts = f3d.plotCropPoints?.get(plotId) || [];
    const perpX = -dz / len, perpZ = dx / len;
    const baseX = sx + dx * f, baseZ = sz + dz * f;
    let bestOff = 2.0, bestClear = -1;
    if (cropPts.length) {
      for (const off of [-3.2, -2.6, -2.1, -1.6, 1.6, 2.1, 2.6, 3.2]) {
        const cx0 = baseX + perpX * off, cz0 = baseZ + perpZ * off;
        let minD = Infinity;
        for (let i = 0; i < cropPts.length; i++) {
          const dd = Math.hypot(cropPts[i][0] - cx0, cropPts[i][1] - cz0);
          if (dd < minD) minD = dd;
        }
        if (minD > bestClear) { bestClear = minD; bestOff = off; }
      }
    }
    const sideX = perpX * bestOff, sideZ = perpZ * bestOff;
    const x = baseX + sideX;
    const z = baseZ + sideZ;
    const yaw = Math.atan2(-dx, -dz);

    hike.rowMode = {
      plotId, rowNo, treeNo: tClamp, maxT, seg,
      aisleStart: [sx + sideX, sz + sideZ],
      aisleEnd: [ex + sideX, ez + sideZ],
    };
    hike.flying = false;
    const fb = document.getElementById('hk-fly-btn');
    if (fb) fb.textContent = '▶ Bay ngắm';
    const br = document.getElementById('hk-back-road');
    if (br) br.style.display = '';
    const rh = document.getElementById('hk-row-hint');
    if (rh) rh.textContent = `Đang trong ${plot.code} • H${rowNo}: bấm mũi tên / Chặng để đi từng cây`;

    // Đồng bộ dropdown chọn cây
    const selT = document.getElementById('hk-pick-tree');
    if (selT && selT.value !== String(tClamp)) selT.value = String(tClamp);

    f3d.walkMode = true; f3d.viewMode = 'WALK';
    if (f3d.controls) f3d.controls.enabled = false;
    if (f3d.walkPos && typeof f3d.walkPos.set === 'function') f3d.walkPos.set(x, f3d.getTerrainHeight(x, z) + 1.65, z);
    f3d.walkYaw = yaw;
    if (!f3d.webglReady && f3d.fbCamera) {
      f3d.fbCamera.targetPanX = x; f3d.fbCamera.targetPanZ = z; f3d.fbCamera.targetZoom = 1.65;
    }
    if (hike.sv) hike.sv.render();
    updateJunctionBar();
    syncBranchPills();
    drawHikeProfile();

    const elev = Math.round(684 + f3d.getTerrainHeight(x, z));
    const covered = ov.plan.emitters.some(em => Math.hypot(x - em.x, z - em.z) <= Number(em.radius || 5.5));
    document.getElementById('ov-hike-telemetry').textContent = `🌿 ${plot.code} · Hàng ${rowNo} · Cây ${tClamp}/${maxT} · Cao ${elev} m`;
    showTreeCard(`Cà phê • ${plot.code} H${rowNo} #${tClamp}`, `
      <span>Vị trí</span><span class="v">${plot.code} • Hàng ${rowNo}</span>
      <span>Cây số</span><span class="v">${tClamp} / ${maxT}</span>
      <span>Tuổi cây</span><span class="v">${plot.age_years || (2027 - (plot.planted_year || 2018))} năm</span>
      <span>Cao độ</span><span class="v">${elev} m</span>
      <span>Tưới tiêu</span><span class="v" style="color:${covered ? '#065f46' : '#9a3412'};">${covered ? 'Đã phủ béc' : 'Chưa tưới'}</span>
      <span>Sâu bệnh</span><span class="v">${(plot.open_pests_count || 0) > 0 ? 'Cần kiểm tra' : 'Bình thường'}</span>
    `);
  };
  window.__ovGoToRowTree = goToRowTree;

  document.getElementById('hk-go-tree').addEventListener('click', () => {
    goToRowTree(
      document.getElementById('hk-pick-plot').value,
      Number(document.getElementById('hk-pick-row').value || 1),
      Number(document.getElementById('hk-pick-tree').value || 1)
    );
  });
  // Đổi nhanh hàng / cây là nhảy thẳng vào ngay hàng cây đó (không phải bấm lại nút!)
  document.getElementById('hk-pick-row').addEventListener('change', () => {
    if (hike.rowMode) {
      goToRowTree(document.getElementById('hk-pick-plot').value, Number(document.getElementById('hk-pick-row').value || 1), 1);
    }
  });
  document.getElementById('hk-pick-tree').addEventListener('change', () => {
    if (hike.rowMode) {
      goToRowTree(document.getElementById('hk-pick-plot').value, Number(document.getElementById('hk-pick-row').value || 1), Number(document.getElementById('hk-pick-tree').value || 1));
    }
  });

  // Một đầu mối DUY NHẤT điều khiển Đi dạo 5D (không còn hàm đi dạo cũ trong app.js / farm3d.js chạy đè!)
  window.__tpEnterWalk5D = () => {
    hike.rowMode = null;
    enterPewai5D();
  };
  window.__tpEnterRow5D = (plotId, rowNo, treeNo = 1) => {
    enterPewai5D();
    setTimeout(() => goToRowTree(plotId || document.getElementById('hk-pick-plot')?.value || 'LOT-CF-GIA', Number(rowNo || 1), Number(treeNo || 1)), 40);
  };
  window.__tpExitWalk5D = () => {
    exitPewai5D();
  };
  window.__tpJump5DSpot = (spotKey) => {
    enterPewai5D();
    if (spotKey === 'PONDS') switchBranch('CROSS_PONDS', -22, -6, 1);
    else if (spotKey === 'ARECA') switchBranch('MAIN', -24, 14, 1);
    else if (spotKey === 'TRUNG') switchBranch('EAST_NORTH', 24, -8, 1);
    else switchBranch('MAIN', -26, 108, 1, 0);
  };
  ['btn-view-iso', 'btn-view-top', 'btn-view-slope'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => {
      if (hike.active) {
        hike.active = false; hike.flying = false; hike.holdFwd = 0; hike.holdTurn = 0; hike.keys = {};
        if (hike.sv) hike.sv.setVisible(false);
        const f3dX = getEngine(); if (f3dX) { f3dX._externalWalkLoop = false; f3dX.walkMode = false; if (f3dX.controls) f3dX.controls.enabled = true; }
        document.body.classList.remove('ov-hike-active'); set5DMood('NOON');
      }
    });
  });
}

// Khởi động an toàn sau khi app.js tải xong dữ liệu
injectCompactKpis();
bindSlopeProfileCard();
injectPewai5DHud();
injectToolbarAndPanels();
enhanceWalk5DPanel();
updateActiveTabClass();

window.addEventListener('tp:bootstrap-loaded', () => {
  syncCompactKpis();
  hydrateIrrPlansFromServer();
  rebuildIrrigation(false);
});

const timer = setInterval(() => {
  syncCompactKpis();
  attachEngineHooks();
  updateActiveTabClass();
  if (getEngine()?.rawFarmData && getData()?.kpis) {
    hydrateIrrPlansFromServer();
    window.dispatchEvent(new Event('resize'));
    clearInterval(timer);
    // Theo dõi chuyển tab để bật/tắt bố cục thu gọn
    const obs = new MutationObserver(updateActiveTabClass);
    document.querySelectorAll('.tab-panel').forEach(p => obs.observe(p, { attributes: true, attributeFilter: ['class'] }));
  }
}, 250);
