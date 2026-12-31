// ============================================================================
// FARM 3D HILLSIDE DIGITAL TWIN ENGINE v2.0
// (Three.js WebGL + Interactive 2.5D Hillside Canvas Fallback)
//
// Tái hiện chính xác bản vẽ tay thực địa & địa hình đồi dốc Đắk Nông:
// - Địa hình đồi dốc tự nhiên (Đỉnh Bắc ~711m -> Cổng chính Nam ~684m, dốc ~11.8%)
// - Đường đồng mức (Contour lines mỗi 3m) & bậc thang phẳng tại Ao 1, Ao 2, Nhà kho
// - 3 Khu cà phê: Khu cà già (lâu năm), Khu cà trung (<10 năm), Khu cà nhỏ (<6 năm)
// - Vùng "Đất trống đã múc bỏ, đã bán" (viền đỏ Tây Nam)
// - Ao 1 nằm ngang, Ao 2 nằm dọc, Nhà kho, CỔNG, 4 tuyến lối đi & HÀNG CAU bên trái lối đi chính
// ============================================================================

import * as THREE from 'three';
import { OrbitControls } from '/static/vendor/OrbitControls.js';

const STATUS_STYLE = {
  HEALTHY:    { surface: 0x166534, border: 0x34d399, emissive: 0x052e16, hexFill: '#166534', hexStroke: '#34d399', label: 'Đang phát triển tốt' },
  NEEDS_CARE: { surface: 0x92400e, border: 0xfbbf24, emissive: 0x3b1803, hexFill: '#92400e', hexStroke: '#fbbf24', label: 'Cần tưới / Bón phân' },
  HARVESTING: { surface: 0x1e40af, border: 0x60a5fa, emissive: 0x0d1f5c, hexFill: '#1e40af', hexStroke: '#60a5fa', label: 'Đang thu hoạch' },
  PEST_ALERT: { surface: 0x991b1b, border: 0xf87171, emissive: 0x4c0519, hexFill: '#991b1b', hexStroke: '#f87171', label: 'Cảnh báo sâu bệnh' },
};

const TREE_PIN_STYLES = {
  ORANGE:    { icon: '🍊', crown: 0x22c55e, fruit: 0xf97316, fruitEmissive: 0x7c2d12, r: 2.0,  trunkH: 2.3, fruitCount: 5, fruitR: 0.44, hex: '#f97316' },
  MANGO:     { icon: '🥭', crown: 0x15803d, fruit: 0xfacc15, fruitEmissive: 0x713f12, r: 2.55, trunkH: 3.1, fruitCount: 5, fruitR: 0.42, hex: '#eab308' },
  AVOCADO:   { icon: '🥑', crown: 0x166534, fruit: 0x65a30d, fruitEmissive: 0x1a2e05, r: 2.5,  trunkH: 3.0, fruitCount: 5, fruitR: 0.38, hex: '#84cc16' },
  JACKFRUIT: { icon: '🍈', crown: 0x14532d, fruit: 0xa3e635, fruitEmissive: 0x365314, r: 2.65, trunkH: 3.2, fruitCount: 4, fruitR: 0.48, hex: '#a3e635' },
  DURIAN:    { icon: '🌳', crown: 0x065f46, fruit: 0xca8a04, fruitEmissive: 0x422006, r: 3.0,  trunkH: 3.8, fruitCount: 4, fruitR: 0.44, hex: '#ca8a04' },
  GUAVA:     { icon: '🍏', crown: 0x4ade80, fruit: 0xd9f99d, fruitEmissive: 0x365314, r: 1.95, trunkH: 2.2, fruitCount: 4, fruitR: 0.36, hex: '#84cc16' },
  COFFEE:    { icon: '☕', crown: 0x15803d, fruit: 0xdc2626, fruitEmissive: 0x7f1d1d, r: 1.45, trunkH: 1.35, fruitCount: 5, fruitR: 0.28, hex: '#dc2626' },
  PEPPER:    { icon: '🌶️', crown: 0x16a34a, fruit: 0xef4444, fruitEmissive: 0x7f1d1d, r: 1.0,  trunkH: 3.6, fruitCount: 4, fruitR: 0.26, hex: '#ef4444' },
  ARECA:     { icon: '🌴', crown: 0x22c55e, fruit: 0x84cc16, fruitEmissive: 0x000000, r: 1.55, trunkH: 6.0, fruitCount: 0, fruitR: 0.0,  hex: '#22c55e' },
  OTHER:     { icon: '🌱', crown: 0x10b981, fruit: 0xf472b6, fruitEmissive: 0x831843, r: 1.9,  trunkH: 2.2, fruitCount: 4, fruitR: 0.34, hex: '#f472b6' },
};

function escLabelText(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Icon SVG sắc nét riêng cho từng loại cây (không bị lệch emoji trên Windows!)
function getTreePinSvg(type) {
  const t = String(type || 'OTHER').toUpperCase();
  const svgs = {
    DURIAN: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 2v3" stroke="#92400e" stroke-width="2.2" stroke-linecap="round"/><path d="M12 4.5l2.1 2.2 3-.2 1.2 2.7 2.5 1.7-.9 2.9 1.1 2.8-2.6 1.6-.9 2.8-3 .2-2.5 1.8-2.5-1.8-3-.2-.9-2.8-2.6-1.6 1.1-2.8-.9-2.9 2.5-1.7 1.2-2.7 3 .2z" fill="#84a020" stroke="#3f6212" stroke-width="1.3"/><ellipse cx="12" cy="13.2" rx="4.6" ry="5.4" fill="#a3c439" opacity="0.65"/></svg>`,
    MANGO: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M13 3c2.5 0 4.5 1.6 4.8 3.2-1.8.4-3.6-.3-4.8-1.8z" fill="#16a34a"/><path d="M12.5 6.2c3.8-.5 6.8 2.2 6.8 6.3 0 5-4 8.6-8.4 8.6-3.1 0-5.8-1.9-5.8-4.7 0-2.5 1.9-4.1 3.3-5.9 1.1-1.5 1.8-4 4.1-4.3z" fill="#facc15" stroke="#b45309" stroke-width="1.3"/><path d="M9.6 14.5c-.6-1.8.6-3.8 2.5-4.8" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`,
    ORANGE: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12.5 6c1.5-2.5 4.2-3.2 6-2.5-.6 2.1-2.4 3.5-5 3.3z" fill="#16a34a"/><circle cx="12" cy="13.5" r="7.5" fill="#f97316" stroke="#c2410c" stroke-width="1.3"/><circle cx="9.6" cy="10.8" r="1.4" fill="#fed7aa" opacity="0.8"/></svg>`,
    GUAVA: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 3v3" stroke="#713f12" stroke-width="2" stroke-linecap="round"/><path d="M12.2 5.4c2.4-1.8 5-.9 5.5 0-1.6 1.5-3.4 2-5.5 1.2z" fill="#15803d"/><ellipse cx="12" cy="14" rx="7" ry="6.8" fill="#86efac" stroke="#15803d" stroke-width="1.3"/><circle cx="12" cy="14.2" r="3.4" fill="#fda4af" opacity="0.9"/><circle cx="10.8" cy="13.6" r="0.6" fill="#fef08a"/><circle cx="13.2" cy="14.1" r="0.6" fill="#fef08a"/><circle cx="12" cy="15.4" r="0.6" fill="#fef08a"/></svg>`,
    AVOCADO: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 3c2.8 0 4.5 3.8 5.8 7.5 1.1 3.3 1.2 9.5-5.8 9.5s-6.9-6.2-5.8-9.5C7.5 6.8 9.2 3 12 3z" fill="#3f6212" stroke="#1a2e05" stroke-width="1.2"/><path d="M12 5.4c1.9 0 3.2 2.8 4.2 5.8.8 2.4.7 6.8-4.2 6.8s-5-4.4-4.2-6.8c1-3 2.3-5.8 4.2-5.8z" fill="#bef264"/><circle cx="12" cy="14.2" r="2.7" fill="#78350f"/></svg>`,
    JACKFRUIT: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><ellipse cx="12" cy="13" rx="6.8" ry="8.2" fill="#84cc16" stroke="#365314" stroke-width="1.3"/><circle cx="9.8" cy="10" r="0.9" fill="#3f6212"/><circle cx="14" cy="10.4" r="0.9" fill="#3f6212"/><circle cx="11.8" cy="13" r="0.9" fill="#3f6212"/><circle cx="9.6" cy="16" r="0.9" fill="#3f6212"/><circle cx="14.2" cy="15.8" r="0.9" fill="#3f6212"/></svg>`,
    PEPPER: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 4c-2 2-3.5 5.5-2.5 11M12 4c2.2 2.5 3.8 6 2.8 11.5M12 4v14" stroke="#15803d" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="9.5" cy="9.5" r="1.9" fill="#dc2626"/><circle cx="14.8" cy="10.5" r="1.9" fill="#dc2626"/><circle cx="11.8" cy="13.2" r="1.9" fill="#ef4444"/><circle cx="9.2" cy="15.2" r="1.7" fill="#16a34a"/><circle cx="14.6" cy="16.2" r="1.7" fill="#dc2626"/><circle cx="11.8" cy="18.2" r="1.7" fill="#dc2626"/></svg>`,
    COFFEE: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 5c-3-1-5.8.6-6.8 3.2 2.8.8 5.6-.4 6.8-3.2zM12 5c3-1 5.8.6 6.8 3.2-2.8.8-5.6-.4-6.8-3.2z" fill="#16a34a"/><circle cx="9.3" cy="14.5" r="4.8" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2"/><circle cx="14.7" cy="15.2" r="4.6" fill="#b91c1c" stroke="#7f1d1d" stroke-width="1.2"/><circle cx="8" cy="12.8" r="1.2" fill="#fca5a5" opacity="0.8"/></svg>`,
    ARECA: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 21V9" stroke="#78716c" stroke-width="2.6" stroke-linecap="round"/><path d="M12 9C8 5 4.5 6 3 9.5M12 9c-2.5-5-6.5-5.5-8-3M12 9c4-4 7.5-3 9 .5M12 9c2.5-5 6.5-5.5 8-3M12 9V3.5" stroke="#16a34a" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`,
    OTHER: `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;vertical-align:middle;"><path d="M12 20V11" stroke="#15803d" stroke-width="2.2" stroke-linecap="round"/><path d="M12 11c-4.5 0-7-2.5-7-6 4 0 6.8 2 7 6zM12 11c4.5 0 7-2.5 7-6-4 0-6.8 2-7 6z" fill="#22c55e" stroke="#15803d" stroke-width="1.1"/></svg>`,
  };
  return svgs[t] || svgs.OTHER;
}

function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const intersect = ((zi > z) !== (zj > z)) &&
      (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function distanceToPolygonEdges(x, z, poly) {
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

function distanceToPolyline(x, z, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

function getPolygonCentroid(poly) {
  let sx = 0, sz = 0;
  for (const [x, z] of poly) {
    sx += x;
    sz += z;
  }
  return { x: sx / poly.length, z: sz / poly.length };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / ((edge1 - edge0) || 1)));
  return t * t * (3 - 2 * t);
}

// Tạo lưới tam giác bề mặt bám sát địa hình đồi dốc cho bất kỳ đa giác XZ nào
function buildSlopedPolygonGeometry(polyXZ, heightFn, gridStep = 4.0, yOffset = 0.2) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of polyXZ) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const positions = [];
  const uvs = [];
  const pushTri = (ax, az, bx, bz, cx, cz) => {
    positions.push(
      ax, heightFn(ax, az) + yOffset, az,
      bx, heightFn(bx, bz) + yOffset, bz,
      cx, heightFn(cx, cz) + yOffset, cz
    );
    uvs.push(ax * 0.06, az * 0.06, bx * 0.06, bz * 0.06, cx * 0.06, cz * 0.06);
  };

  for (let x = minX; x < maxX; x += gridStep) {
    for (let z = minZ; z < maxZ; z += gridStep) {
      const nx = Math.min(x + gridStep, maxX);
      const nz = Math.min(z + gridStep, maxZ);
      const mx = (x + nx) * 0.5;
      const mz = (z + nz) * 0.5;
      if (!pointInPolygon(mx, mz, polyXZ)) continue;

      // Hai tam giác của ô lưới bám sườn đồi
      pushTri(x, z, x, nz, nx, nz);
      pushTri(x, z, nx, nz, nx, z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// Tạo viền gỗ kín khít bám mượt độ dốc đồi quanh hình chữ nhật luống rau/hoa (KHÔNG đứt bậc, KHÔNG lệch rotation.z!)
function buildSlopedRectCurbGeometry(cx, cz, hx, hz, heightFn, thick = 0.22, bottomOff = 0.36, topOff = 0.66, stepsPerEdge = 10) {
  const halfT = thick * 0.5;
  const corners = (pad) => [
    [cx - hx - pad, cz - hz - pad],
    [cx + hx + pad, cz - hz - pad],
    [cx + hx + pad, cz + hz + pad],
    [cx - hx - pad, cz + hz + pad],
  ];
  const outerC = corners(halfT);
  const innerC = corners(-halfT);
  const positions = [];
  const pushQuad = (a, b, c, d) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  for (let e = 0; e < 4; e++) {
    const oA = outerC[e], oB = outerC[(e + 1) % 4];
    const iA = innerC[e], iB = innerC[(e + 1) % 4];
    for (let s = 0; s < stepsPerEdge; s++) {
      const t0 = s / stepsPerEdge, t1 = (s + 1) / stepsPerEdge;
      const ox0 = oA[0] + (oB[0] - oA[0]) * t0, oz0 = oA[1] + (oB[1] - oA[1]) * t0;
      const ox1 = oA[0] + (oB[0] - oA[0]) * t1, oz1 = oA[1] + (oB[1] - oA[1]) * t1;
      const ix0 = iA[0] + (iB[0] - iA[0]) * t0, iz0 = iA[1] + (iB[1] - iA[1]) * t0;
      const ix1 = iA[0] + (iB[0] - iA[0]) * t1, iz1 = iA[1] + (iB[1] - iA[1]) * t1;
      const oy0 = heightFn(ox0, oz0), oy1 = heightFn(ox1, oz1);
      const iy0 = heightFn(ix0, iz0), iy1 = heightFn(ix1, iz1);
      const oTop0 = [ox0, oy0 + topOff, oz0], oTop1 = [ox1, oy1 + topOff, oz1];
      const oBot0 = [ox0, oy0 + bottomOff, oz0], oBot1 = [ox1, oy1 + bottomOff, oz1];
      const iTop0 = [ix0, iy0 + topOff, iz0], iTop1 = [ix1, iy1 + topOff, iz1];
      const iBot0 = [ix0, iy0 + bottomOff, iz0], iBot1 = [ix1, iy1 + bottomOff, iz1];
      pushQuad(oTop0, oTop1, iTop1, iTop0); // mặt trên
      pushQuad(oBot0, oBot1, oTop1, oTop0); // mặt ngoài
      pushQuad(iTop0, iTop1, iBot1, iBot0); // mặt trong
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export class Farm3DEngine {
  constructor(containerEl, labelsLayerEl, callbacks = {}) {
    this.container = containerEl;
    this.labelsLayer = labelsLayerEl;
    this.onSelectPlot = callbacks.onSelectPlot || (() => {});

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;

    this.plotsDataMap = new Map();
    this.rawFarmData = null;
    this.plotCropPoints = new Map();
    this.plotPepperPoints = new Map();
    this.arecaPoints = [];
    this.terrainConfig = {
      base_elevation_m: 684.0,
      max_rel_height: 27.0,
      north_slope_factor: 0.118,
      west_slope_factor: 0.024,
      undulation_amp: 1.15,
      contour_step_m: 3.0,
    };

    this.plotMeshes = new Map();
    this.plotBorders = new Map();
    this.plotLabelEls = new Map();
    this.infraLabelEls = [];
    this.compassLabelEls = [];
    this.gpsMarkerEls = [];
    this.landmarkLabelEls = [];
    this.compassDialEl = document.getElementById('compass-dial');

    this.gpsGroup3D = null;
    this.contourGroup3D = null;
    this.cropsGroup3D = null;
    this.waterMeshes = [];

    this.selectedPlotId = null;
    this.hoveredPlotId = null;
    this.showGpsMarkers = false;
    this.showPlotLabels = true;
    this.showContours = true;
    this.houseCutaway = false;
    this.houseRoofGroup3D = null;
    this.houseInteriorGroup3D = null;
    this.useGoogleTerrain = true;
    this.viewMode = 'DEFAULT';

    // 5D Street View & Row Navigation state
    this.walkMode = false;
    this.walkPos = new THREE.Vector3(-1.0, 4.0, 62.0);
    this.walkYaw = 0.25;
    this.walkPitch = -0.05;
    this.walkLooking = false;
    this.walkLastPtr = { x: 0, y: 0 };
    this.walkAnim = null;
    this.walkWaypoints = [];
    this.walkWaypointMeshes = [];
    this.walkWaypointsGroup = null;
    this.walkKeys = {};
    this.activeRowInfo = null;
    this.rowHighlightGroup = null;
    this.rowLabelEl = null;
    this.dynamicTextures = [];
    this.onWalkMeta = callbacks.onWalkMeta || (() => {});
    this.onModeChange = callbacks.onModeChange || (() => {});
    this.onJunctionChange = callbacks.onJunctionChange || (() => {});
    this.onPinMapClick = callbacks.onPinMapClick || (() => {});
    this.onPinTreeClick = callbacks.onPinTreeClick || (() => {});
    this.onPepperClick = callbacks.onPepperClick || (() => {});
    this.onTreeAction = callbacks.onTreeAction || (() => {});
    this.pinMode = false;
    this.terrainMesh = null;
    this.specialTreeMeshes = [];
    this.coopChickens3D = [];
    this.swayingGarden3D = [];
    this.yardDogs3D = [];
    this.pepperTreeMeshes = [];
    this.coffeeHitMeshes = [];
    this.arecaHitMeshes = [];
    this.coffeeRenderItems = [];
    this.arecaRenderItems = [];
    this._lastJunctionKey = '';
    this._dirVec = new THREE.Vector3();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    this.cameraAnim = null;
    this.clock = new THREE.Clock();
    this.webglReady = false;

    // Fallback 2.5D camera
    this.fallbackCanvas = null;
    this.fallbackCtx = null;
    this.fbCamera = {
      yaw: 0.16,
      pitch: 0.66,
      targetYaw: 0.16,
      targetPitch: 0.66,
      zoom: 1.06,
      targetZoom: 1.06,
      panX: -4,
      panZ: -10,
      targetPanX: -4,
      targetPanZ: -10,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };

    this.initEngine();
  }

  // Thực tế trang trại là 1 NGỌN ĐỒI NHỎ HÌNH CUNG (vòm tròn tự nhiên):
  // - Đỉnh đồi hình cung tại (-2, -34) ~711m (phía trên Ao 1 & Ao 2)
  // - Đổ thoải vòng cung đều về Nam (Cổng ~689m), Tây (~693m), Đông (~693m)
  //   và CONG HẲN xuống rõ rệt về mép Bắc (~690m) khớp 1:1 biểu đồ Mặt cắt dốc!
  rawHillHeight(x, z) {
    const cx = -2.0;
    const cz = -34.0;
    const dx = (x - cx) / 100.0;
    const dz = (z - cz) / (z < cz ? 62.0 : 108.0);
    const dome = Math.exp(-(dx * dx * 1.25 + dz * dz * 1.08));
    const wave =
      Math.sin((x + 18) * 0.024) * Math.cos((z - 8) * 0.022) * 0.35;
    const h = -1.5 + dome * 28.5 + wave;
    return Math.max(-3.0, Math.min(29.0, h));
  }

  getTerrainHeight(x, z) {
    let h = this.rawHillHeight(x, z);
    const infra = this.rawFarmData?.infrastructure_3d || {};

    // San bậc phẳng cho Ao 1 nằm ngang
    if (infra.pond_1) {
      const c = infra.pond_1.center;
      const d = Math.hypot((x - c.x) * 0.85, (z - c.z) * 1.35);
      const blend = 1 - smoothstep(10.0, 18.0, d);
      if (blend > 0) {
        const flatH = this.rawHillHeight(c.x, c.z) - 0.5;
        h = h * (1 - blend) + flatH * blend;
      }
    }

    // San bậc phẳng cho Ao 2 nằm dọc (cao hơn Ao 1 trên sườn đồi -> tưới tự chảy!)
    if (infra.pond_2) {
      const c = infra.pond_2.center;
      const d = Math.hypot((x - c.x) * 1.3, (z - c.z) * 0.88);
      const blend = 1 - smoothstep(9.0, 17.0, d);
      if (blend > 0) {
        const flatH = this.rawHillHeight(c.x, c.z) - 0.35;
        h = h * (1 - blend) + flatH * blend;
      }
    }

    // San sân phẳng cho Nhà kho & sân phơi (giảm biên gồ ghề tránh trồi gờ cạnh lối đi)
    if (infra.warehouse) {
      const c = infra.warehouse.center;
      const d = Math.hypot(x - c.x, z - c.z);
      const blend = 1 - smoothstep(6.5, 16.0, d);
      if (blend > 0) {
        const flatH = this.rawHillHeight(c.x, c.z);
        h = h * (1 - blend) + flatH * blend;
      }
    }

    return h;
  }

  initEngine() {
    const width = Math.max(this.container.clientWidth || 960, 360);
    const height = Math.max(this.container.clientHeight || 520, 280);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06140f);
    this.scene.fog = new THREE.FogExp2(0x06140f, 0.0012);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 1, 1400);
    // Góc nghiêng 3D mặc định từ Đông Nam - Nam nhìn lên đỉnh đồi Bắc để thấy rõ độ dốc
    // Tầm nhìn mặc định giữ đúng góc nhìn gốc (phóng gần ~18% cho bản đồ lớn rõ)
    this.camera.position.set(122, 114, 168);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
      this.renderer.setSize(width, height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.container.appendChild(this.renderer.domElement);
      this.webglReady = true;
    } catch (err) {
      this.webglReady = false;
      this.initFallback25DCanvas(width, height);
    }

    if (this.webglReady) {
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.07;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
      this.controls.minDistance = 40;
      this.controls.maxDistance = 480;
      this.controls.target.set(-10, 12, -8);

      const hemiLight = new THREE.HemisphereLight(0xeefcf0, 0x4a3222, 1.32);
      hemiLight.position.set(0, 260, 0);
      this.scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.50);
      sunLight.position.set(140, 220, 95);
      this.scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x4ade80, 0.56);
      rimLight.position.set(-150, 120, -130);
      this.scene.add(rimLight);

      this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (!this.webglReady) return;
        this.webglReady = false;
        try {
          if (this.renderer.domElement.parentNode) {
            this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
          }
          this.renderer.dispose();
        } catch (_) {}
        const w = Math.max(this.container.clientWidth || 960, 360);
        const h = Math.max(this.container.clientHeight || 520, 280);
        this.initFallback25DCanvas(w, h);
        this.exposeState();
      }, false);

      this.bindWebglEvents();
      window.addEventListener('beforeunload', () => {
        if (this.renderer) this.renderer.dispose();
      });
    }

    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('resize', () => this.handleResize());

    this.exposeState(0);
    this.animate();
  }

  initFallback25DCanvas(width, height) {
    this.fallbackCanvas = document.createElement('canvas');
    this.fallbackCanvas.width = width;
    this.fallbackCanvas.height = height;
    this.fallbackCanvas.style.width = '100%';
    this.fallbackCanvas.style.height = '100%';
    this.fallbackCanvas.style.cursor = 'grab';
    this.container.appendChild(this.fallbackCanvas);
    this.fallbackCtx = this.fallbackCanvas.getContext('2d');

    const c = this.fallbackCanvas;
    c.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.fbCamera.dragging = true;
      this.fbCamera.lastX = e.clientX;
      this.fbCamera.lastY = e.clientY;
      c.style.cursor = 'grabbing';
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.fbCamera.dragging) return;
      const dx = e.clientX - this.fbCamera.lastX;
      const dy = e.clientY - this.fbCamera.lastY;
      this.fbCamera.lastX = e.clientX;
      this.fbCamera.lastY = e.clientY;
      this.fbCamera.targetYaw -= dx * 0.007;
      this.fbCamera.targetPitch = Math.max(0.22, Math.min(1.56, this.fbCamera.targetPitch + dy * 0.006));
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.fbCamera.dragging) return;
      this.fbCamera.dragging = false;
      c.style.cursor = 'grab';
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved <= 5) {
        this.handleFallbackClick(e);
      }
    });

    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.92 : 1.09;
      this.fbCamera.targetZoom = Math.max(0.55, Math.min(2.6, this.fbCamera.targetZoom * factor));
    }, { passive: false });
  }

  projectFallbackPoint(x, y, z, width, height) {
    const cam = this.fbCamera;
    const rx = x - cam.panX;
    const rz = z - cam.panZ;
    const cosY = Math.cos(cam.yaw);
    const sinY = Math.sin(cam.yaw);
    const x1 = rx * cosY - rz * sinY;
    const z1 = rx * sinY + rz * cosY;

    const scale = Math.min(width, height) / 260 * cam.zoom;
    const sinP = Math.sin(cam.pitch);
    const cosP = Math.cos(cam.pitch);

    // Cường điệu nhẹ cao độ đồi (1.42x, mạnh hơn ở Mặt cắt dốc 1.72x) để thấy rõ đỉnh vòm cong xuống
    const boost = this.viewMode === 'SLOPE' ? 1.72 : 1.42;
    const elevBoost = y * boost;
    const sx = width * 0.5 + x1 * scale;
    const sy = height * 0.56 + (z1 * sinP - (elevBoost - 11.0) * cosP) * scale;
    return { x: sx, y: sy, depth: z1 };
  }

  handleFallbackClick(e) {
    if (!this.rawFarmData || !this.fallbackCanvas) return;
    const rect = this.fallbackCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const w = rect.width;
    const h = rect.height;

    if (this.pinMode || (window.__tpIrrActiveTool && window.__tpIrrActiveTool !== 'SELECT')) {
      // Dò gần đúng tọa độ thế giới (x, z) trên mặt đồi 2.5D gần điểm click nhất
      let bestX = 0, bestZ = 0, bestD = Infinity;
      for (let x = -110; x <= 105; x += 2.5) {
        for (let z = -120; z <= 105; z += 2.5) {
          const p = this.projectFallbackPoint(x, this.getTerrainHeight(x, z) + 0.3, z, w, h);
          const d = Math.hypot(p.x - mx, p.y - my);
          if (d < bestD) { bestD = d; bestX = x; bestZ = z; }
        }
      }
      const rx = Math.round(bestX * 100) / 100;
      const rz = Math.round(bestZ * 100) / 100;
      if (!this.pinMode && typeof window.__tpOnFallbackIrrClick === 'function') {
        window.__tpOnFallbackIrrClick(rx, rz);
        return;
      }
      this.onPinMapClick({
        x: rx,
        z: rz,
        elevation_m: Math.round(this.terrainConfig.base_elevation_m + this.getTerrainHeight(bestX, bestZ)),
      });
      return;
    }

    // 1) Cây đặc biệt / cây đã ghim (2.5D click trực tiếp)
    const treeOv = this.rawFarmData?.tree_overrides || {};
    for (const sp of (this.specialTrees || [])) {
      const ovInfo = treeOv[`CT:${sp.id}`] || {};
      if (ovInfo.status === 'REMOVED') continue;
      const sx = ovInfo.x != null ? Number(ovInfo.x) : sp.x;
      const sz = ovInfo.z != null ? Number(ovInfo.z) : sp.z;
      const gy = this.getTerrainHeight(sx, sz) + 0.3;
      const pTop = this.projectFallbackPoint(sx, gy + 4.5, sz, w, h);
      const pBase = this.projectFallbackPoint(sx, gy, sz, w, h);
      if (Math.hypot(mx - pTop.x, my - pTop.y) <= 18 || Math.hypot(mx - pBase.x, my - pBase.y) <= 16) {
        this.onTreeAction({
          kind: 'CUSTOM', key: `CT:${sp.id}`, customId: sp.id,
          type: (sp.type || 'OTHER').toUpperCase(), name: sp.name,
          x: sx, z: sz, note: ovInfo.note || sp.note || '',
          status: ovInfo.status || 'ALIVE', isMoved: ovInfo.x != null,
          rawTree: sp,
        });
        return;
      }
    }

    // 2) Trụ tiêu
    const pepperPoles = Array.from(this.plotPepperPoints.values()).flat();
    for (const pp of pepperPoles) {
      const pKey = `PP:${pp.plotId}:${pp.rowNumber}:${pp.slotIndex ?? 0}`;
      const ovInfo = treeOv[pKey] || {};
      if (ovInfo.status === 'REMOVED') continue;
      const gy = this.getTerrainHeight(pp.x, pp.z) + 0.28;
      const pBase = this.projectFallbackPoint(pp.x, gy, pp.z, w, h);
      const pTop = this.projectFallbackPoint(pp.x, gy + 4.4, pp.z, w, h);
      const dx = pTop.x - pBase.x;
      const dy = pTop.y - pBase.y;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((mx - pBase.x) * dx + (my - pBase.y) * dy) / l2));
      const d = Math.hypot(mx - (pBase.x + t * dx), my - (pBase.y + t * dy));
      if (d <= 15) {
        this.onTreeAction({
          kind: 'PEPPER', key: pKey,
          plotId: pp.plotId, plotCode: pp.plotCode, plotName: pp.plotName,
          rowNumber: pp.rowNumber, slotIndex: pp.slotIndex ?? 0,
          type: 'PEPPER', name: `Trụ tiêu Hàng ${pp.rowNumber} (#${(pp.slotIndex ?? 0) + 1})`,
          x: pp.x, z: pp.z, note: ovInfo.note || '',
          status: ovInfo.status || 'ALIVE', isMoved: !!pp.isMoved,
          pepperCount: pp.pepperCount || 1,
        });
        return;
      }
    }

    // 3) Hàng cau
    for (const ar of (this.arecaRenderItems || [])) {
      if (ar.status === 'REMOVED') continue;
      const gy = this.getTerrainHeight(ar.x, ar.z) + 0.3;
      const pTop = this.projectFallbackPoint(ar.x, gy + 6.4, ar.z, w, h);
      const pBase = this.projectFallbackPoint(ar.x, gy, ar.z, w, h);
      if (Math.hypot(mx - pTop.x, my - pTop.y) <= 14 || Math.hypot(mx - pBase.x, my - pBase.y) <= 12) {
        this.onTreeAction(ar);
        return;
      }
    }

    // 4) Từng cây cà phê (chọn cây gần điểm click nhất trong bán kính 13px)
    let bestCf = null, bestCfD = 13;
    for (const cf of (this.coffeeRenderItems || [])) {
      if (cf.status === 'REMOVED') continue;
      const gy = this.getTerrainHeight(cf.x, cf.z) + 0.3;
      const pTop = this.projectFallbackPoint(cf.x, gy + 2.2, cf.z, w, h);
      const d = Math.hypot(mx - pTop.x, my - pTop.y);
      if (d < bestCfD) { bestCfD = d; bestCf = cf; }
    }
    if (bestCf) {
      this.onTreeAction(bestCf);
      return;
    }

    const plots = this.rawFarmData.plots || [];
    for (const plot of plots) {
      const projPoly = (plot.polygon_xz || []).map(([px, pz]) => {
        const p = this.projectFallbackPoint(px, this.getTerrainHeight(px, pz) + 0.5, pz, w, h);
        return [p.x, p.y];
      });
      if (pointInPolygon(mx, my, projPoly)) {
        this.selectPlot(plot.id, true);
        return;
      }
    }
  }

  computeCropPositionsForPlot(plot) {
    const poly = plot.polygon_xz || [];
    if (poly.length < 3) return [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }

    const isOld = plot.crop_type === 'COFFEE_OLD';
    const isYoung = plot.crop_type === 'COFFEE_YOUNG';
    const isMid = plot.crop_type === 'COFFEE_MID';
    const stepX = isOld ? 5.0 : (isYoung ? 5.4 : 4.8);
    const stepZ = isOld ? 4.1 : (isYoung ? 6.8 : 4.8);
    const paths = this.rawFarmData?.internal_paths || [];
    const infra = this.rawFarmData?.infrastructure_3d || {};
    const positions = [];

    const isInsideBox = (px, pz, boxCfg, pad = 2.6) => {
      if (!boxCfg?.center || !boxCfg?.size) return false;
      const dx = px - boxCfg.center.x;
      const dz = pz - boxCfg.center.z;
      const rot = boxCfg.rot_y || 0;
      // Nghịch đảo phép quay Three.js rotation.y (+rot): x'=x*c+z*s, z'=-x*s+z*c
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return Math.abs(lx) <= (boxCfg.size.width * 0.5 + pad) &&
             Math.abs(lz) <= (boxCfg.size.depth * 0.5 + pad);
    };
    const specialTrees = this.rawFarmData?.special_trees || [];

    for (let x = minX + 2.5; x <= maxX - 2.5; x += stepX) {
      for (let z = minZ + 2.5; z <= maxZ - 2.5; z += stepZ) {
        const jx = x + (isMid ? Math.sin(x * 12.98 + z * 78.2) * 0.3 : 0);
        const jz = z + (isMid ? Math.cos(x * 43.12 + z * 19.8) * 0.3 : 0);
        // Rút gọn biên trong vùng ô chữ nhật xanh (nối liền cà già & cà trung) để trồng cà phê kín đẹp
        const inBlueConnector = (jx >= -82 && jx <= -48 && jz >= -76 && jz <= -44);
        const minEdgeDist = inBlueConnector ? 0.6 : 1.9;
        if (!pointInPolygon(jx, jz, poly) || distanceToPolygonEdges(jx, jz, poly) < minEdgeDist) continue;

        // Tránh đặt cây đè lên lối đi nội bộ (vẫn cho phép hàng cà sát mép đường giữa Ao 2 & đường đi)
        let blocked = false;
        for (const path of paths) {
          if (distanceToPolyline(jx, jz, path.points_xz || []) < (path.width * 0.5 + 1.6)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        if (isInsideBox(jx, jz, infra.pond_1, 2.6)) continue;
        if (isInsideBox(jx, jz, infra.pond_2, 2.2)) continue;
        if (isInsideBox(jx, jz, infra.pond_manure, 2.0)) continue;
        if (isInsideBox(jx, jz, infra.yard, 0.7)) continue;
        if (isInsideBox(jx, jz, infra.warehouse, 1.4)) continue;
        if (isInsideBox(jx, jz, infra.chicken_coop, 2.8)) continue;
        if (isInsideBox(jx, jz, infra.house, 3.0)) continue;
        if (isInsideBox(jx, jz, infra.wc, 2.5)) continue;
        if (infra.well && Math.hypot(jx - infra.well.center.x, jz - infra.well.center.z) < 4.5) continue;
        if (infra.main_gate && Math.hypot(jx - infra.main_gate.center.x, jz - infra.main_gate.center.z) < 7.5) continue;
        if (specialTrees.some(sp => Math.hypot(jx - sp.x, jz - sp.z) < 2.8)) continue;

        positions.push([jx, jz]);
      }
    }
    return positions;
  }

  computePepperPositionsForPlot(plot, coffeePts = []) {
    const poly = plot?.polygon_xz || [];
    const rows = (plot?.plot_rows || []).filter(r => Number(r.pepper_count || 0) > 0);
    if (poly.length < 3 || !rows.length) return [];

    const isHorizontal = (plot.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';
    const isOld = plot.crop_type === 'COFFEE_OLD';
    const isYoung = plot.crop_type === 'COFFEE_YOUNG';
    const stepX = isOld ? 5.0 : (isYoung ? 5.4 : 4.8);
    const stepZ = isOld ? 4.1 : (isYoung ? 6.8 : 4.8);
    const rowStep = isHorizontal ? stepZ : stepX;
    const alongStep = isHorizontal ? stepX : stepZ;

    const paths = this.rawFarmData?.internal_paths || [];
    const infra = this.rawFarmData?.infrastructure_3d || {};
    const specialTrees = this.rawFarmData?.special_trees || [];
    const placed = [];

    const isInsideBox = (px, pz, boxCfg, pad = 2.4) => {
      if (!boxCfg?.center || !boxCfg?.size) return false;
      const dx = px - boxCfg.center.x;
      const dz = pz - boxCfg.center.z;
      const rot = boxCfg.rot_y || 0;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return Math.abs(lx) <= (boxCfg.size.width * 0.5 + pad) &&
             Math.abs(lz) <= (boxCfg.size.depth * 0.5 + pad);
    };

    const isClear = (px, pz, minCoffeeDist = 1.5) => {
      if (!pointInPolygon(px, pz, poly)) return false;
      if (distanceToPolygonEdges(px, pz, poly) < 0.9) return false;
      for (const path of paths) {
        if (distanceToPolyline(px, pz, path.points_xz || []) < (path.width * 0.5 + 1.1)) return false;
      }
      if (isInsideBox(px, pz, infra.pond_1, 2.4)) return false;
      if (isInsideBox(px, pz, infra.pond_2, 2.2)) return false;
      if (isInsideBox(px, pz, infra.pond_manure, 1.8)) return false;
      if (isInsideBox(px, pz, infra.yard, 0.7)) return false;
      if (isInsideBox(px, pz, infra.warehouse, 1.4)) return false;
      if (isInsideBox(px, pz, infra.house, 2.8)) return false;
      if (infra.main_gate && Math.hypot(px - infra.main_gate.center.x, pz - infra.main_gate.center.z) < 6.5) return false;
      if (specialTrees.some(sp => Math.hypot(px - sp.x, pz - sp.z) < 2.2)) return false;
      if (placed.some(p => Math.hypot(px - p.x, pz - p.z) < 2.4)) return false;
      if (minCoffeeDist > 0 && coffeePts.some(([cx, cz]) => Math.hypot(px - cx, pz - cz) < minCoffeeDist)) return false;
      return true;
    };

    // 1. Gom các cây cà phê thực tế thành từng hàng để lấy đúng tọa độ lối giữa 2 hàng
    const clusters = [];
    const sortedCoffee = [...coffeePts].sort((a, b) => (isHorizontal ? a[1] - b[1] : a[0] - b[0]));
    for (const [cx, cz] of sortedCoffee) {
      const rCoord = isHorizontal ? cz : cx;
      const aCoord = isHorizontal ? cx : cz;
      const last = clusters[clusters.length - 1];
      if (!last || Math.abs(rCoord - last.avgCoord) > rowStep * 0.45) {
        clusters.push({ sum: rCoord, count: 1, avgCoord: rCoord, alongs: [aCoord] });
      } else {
        last.sum += rCoord;
        last.count += 1;
        last.avgCoord = last.sum / last.count;
        last.alongs.push(aCoord);
      }
    }
    clusters.forEach(cl => cl.alongs.sort((a, b) => a - b));

    // 2. Tạo danh sách vị trí xen canh (quincunx): CHÍNH GIỮA 2 hàng cà phê & GIỮA 2 gốc cà liền kề
    const aisles = [];
    for (let i = 0; i < clusters.length - 1; i++) {
      const cA = clusters[i];
      const cB = clusters[i + 1];
      if (cB.avgCoord - cA.avgCoord > rowStep * 1.45) continue;
      const midRowCoord = (cA.avgCoord + cB.avgCoord) * 0.5;
      const slots = [];
      for (let j = 0; j < cA.alongs.length - 1; j++) {
        const a1 = cA.alongs[j];
        const a2 = cA.alongs[j + 1];
        if (a2 - a1 > alongStep * 1.35) continue;
        const midAlong = (a1 + a2) * 0.5;
        // Bảo đảm hàng cà đối diện cũng có cây bao quanh hai bên (đúng kiểu xen canh giữa 2 hàng)
        const hasOpposite = cB.alongs.some(b => Math.abs(b - midAlong) <= alongStep * 1.05);
        if (!hasOpposite) continue;
        const px = isHorizontal ? midAlong : midRowCoord;
        const pz = isHorizontal ? midRowCoord : midAlong;
        if (isClear(px, pz, 1.5)) {
          slots.push({ x: px, z: pz, along: midAlong });
        }
      }
      if (slots.length) {
        aisles.push({ aisleIndex: i, coord: midRowCoord, slots });
      }
    }

    // 3. Ánh xạ từng hàng có tiêu vào đúng khe giữa 2 hàng cà phê gần nhất (ưu tiên mỗi hàng 1 khe riêng)
    const usedAisles = new Set();
    rows.sort((a, b) => Number(a.row_number || 0) - Number(b.row_number || 0));

    for (const row of rows) {
      const count = Math.max(0, Math.floor(Number(row.pepper_count || 0)));
      const rowNum = Number(row.row_number || 1);
      const seg = this.getRowSegmentInPlot(plot, rowNum);
      if (!seg) continue;

      const targetCoord = isHorizontal ? seg.midXZ[1] : seg.midXZ[0];
      const availableAisles = aisles
        .filter(a => a.slots.some(s => !placed.some(p => Math.hypot(s.x - p.x, s.z - p.z) < 2.2)))
        .sort((a, b) => {
          const aUsed = usedAisles.has(a.aisleIndex) ? 1 : 0;
          const bUsed = usedAisles.has(b.aisleIndex) ? 1 : 0;
          if (aUsed !== bUsed) return aUsed - bUsed;
          return Math.abs(a.coord - targetCoord) - Math.abs(b.coord - targetCoord);
        });

      const chosenAisle = availableAisles[0] || null;
      if (chosenAisle) usedAisles.add(chosenAisle.aisleIndex);

      for (let k = 0; k < count; k++) {
        let chosen = null;
        if (chosenAisle) {
          const freeSlots = chosenAisle.slots.filter(s => !placed.some(p => Math.hypot(s.x - p.x, s.z - p.z) < 2.2));
          if (freeSlots.length) {
            const targetFrac = (k + 1) / (count + 1);
            const idx = Math.min(freeSlots.length - 1, Math.floor(targetFrac * freeSlots.length));
            chosen = [freeSlots[idx].x, freeSlots[idx].z];
          }
        }
        // Nếu khe đầu tiên không đủ chỗ (hiếm), tìm slot xen canh gần nhất ở các khe lân cận
        if (!chosen) {
          for (const al of availableAisles) {
            const freeSlots = al.slots.filter(s => !placed.some(p => Math.hypot(s.x - p.x, s.z - p.z) < 2.2));
            if (freeSlots.length) {
              chosen = [freeSlots[0].x, freeSlots[0].z];
              break;
            }
          }
        }
        // Dự phòng an toàn: vẫn đặt giữa 2 hàng theo bước lưới để tổng trụ tiêu luôn khớp đúng plot_rows
        if (!chosen) {
          const [sx, sz] = seg.startXZ;
          const [ex, ez] = seg.endXZ;
          const f = (k + 1) / (count + 1);
          const off = rowStep * 0.5;
          chosen = isHorizontal
            ? [sx + (ex - sx) * f, sz + (ez - sz) * f + off]
            : [sx + (ex - sx) * f + off, sz + (ez - sz) * f];
        }

        const overrides = this.rawFarmData?.pepper_pole_positions || {};
        const ovKey = `${plot.id}:${rowNum}:${k}`;
        const ovPos = overrides[ovKey];
        const hasOv = !!(ovPos && Number.isFinite(Number(ovPos.x)) && Number.isFinite(Number(ovPos.z)));
        placed.push({
          x: hasOv ? Number(ovPos.x) : chosen[0],
          z: hasOv ? Number(ovPos.z) : chosen[1],
          plotId: plot.id,
          plotCode: plot.code || plot.id,
          plotName: plot.name || plot.code || plot.id,
          rowNumber: rowNum,
          slotIndex: k,
          isMoved: hasOv,
          pepperCount: count,
          intercrop: true,
        });
      }
    }
    return placed;
  }

  computeArecaRowPoints(arecaRow) {
    if (!arecaRow) return [];
    const count = arecaRow.count || 14;
    const [sx, sz] = arecaRow.start_xz || [-14, 23];
    const [ex, ez] = arecaRow.end_xz || [-28.5, -12.5];
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      pts.push([sx + (ex - sx) * t, sz + (ez - sz) * t]);
    }
    return pts;
  }

  buildFarmScene(data) {
    if (!data) return;
    this.rawFarmData = data;
    if (data.terrain_config) {
      this.terrainConfig = { ...this.terrainConfig, ...data.terrain_config };
    }
    this.clearDynamicGroups();

    const plots = data.plots || [];
    const vertices27 = data.boundary_vertices_27 || [];
    const activeBoundary = data.active_boundary_xz || vertices27.map(v => [v.x, v.z]);
    const soldZone = data.excluded_sold_zone || null;
    const infra = data.infrastructure_3d || {};
    const paths = data.internal_paths || [];
    const arecaRow = data.areca_row || null;
    const arecaEast = data.areca_east_strip || null;
    const rawSpecialTrees = data.special_trees || [];
    // Chống trùng kép: ẩn bất kỳ cây seed SP-* nào nếu người dùng đã có cây ghim tay CT-* cùng loại
    const customTypesPresent = new Set(
      rawSpecialTrees
        .filter(s => String(s.id || '').startsWith('CT-'))
        .map(s => String(s.type || '').toUpperCase())
    );
    const specialTrees = rawSpecialTrees.filter(s => {
      const isSeedSp = String(s.id || '').startsWith('SP-');
      if (isSeedSp && customTypesPresent.has(String(s.type || '').toUpperCase())) return false;
      return true;
    });
    const landmarks = data.landmarks || [];

    this.plotsDataMap.clear();
    this.plotCropPoints.clear();
    this.plotPepperPoints.clear();
    this.arecaPoints = [
      ...this.computeArecaRowPoints(arecaRow),
      ...this.computeArecaRowPoints(arecaEast),
    ];
    this.specialTrees = specialTrees;
    let totalTreeInstances = this.arecaPoints.length + specialTrees.length;

    plots.forEach(p => {
      this.plotsDataMap.set(p.id, p);
      // Tính lưới cây cà phê TRƯỚC (giữ nguyên 100% các hàng cà), rồi đặt trụ tiêu xen canh GIỮA 2 hàng cà phê
      const pts = this.computeCropPositionsForPlot(p);
      this.plotCropPoints.set(p.id, pts);
      const pepperPts = this.computePepperPositionsForPlot(p, pts);
      this.plotPepperPoints.set(p.id, pepperPts);
      totalTreeInstances += pts.length + pepperPts.length;
    });

    // Luôn dựng nhãn HTML dùng chung cho WebGL và Fallback 2.5D
    plots.forEach(plot => {
      const c = getPolygonCentroid(plot.polygon_xz || [[0, 0]]);
      // Dời nhãn Vườn cà nhỏ sang phải để không che mái đỏ Nhà ở trong sân sinh hoạt
      if (plot.id === 'LOT-CF-NHO') { c.x += 24; c.z += 2; }
      const h = this.getTerrainHeight(c.x, c.z);
      this.createOrUpdatePlotLabel(plot, c, h);
    });

    if (infra.pond_1) {
      const c = infra.pond_1.center;
      const dim1 = infra.pond_1.area_m2 ? `${infra.pond_1.real_width_m}×${infra.pond_1.real_length_m}m = ${infra.pond_1.area_m2} m²` : `${infra.pond_1.water_level_percent}%`;
      this.createInfraLabel(`💧 Ao 1 (${dim1})`, new THREE.Vector3(c.x - 10.5, this.getTerrainHeight(c.x, c.z) + 3.2, c.z + 2.0));
    }
    if (infra.pond_manure) {
      const c = infra.pond_manure.center;
      this.createInfraLabel('🟤 Ao phân', new THREE.Vector3(c.x - 1.5, this.getTerrainHeight(c.x, c.z) + 3.2, c.z - 2.0));
    }
    if (infra.pond_2) {
      const c = infra.pond_2.center;
      const dim2 = infra.pond_2.area_m2 ? `${infra.pond_2.real_width_m}×${infra.pond_2.real_length_m}m = ${infra.pond_2.area_m2} m²` : `${infra.pond_2.water_level_percent}%`;
      this.createInfraLabel(`💧 Ao 2 (${dim2})`, new THREE.Vector3(c.x + 8.5, this.getTerrainHeight(c.x, c.z) + 4.4, c.z - 3.0));
    }
    if (infra.warehouse) {
      const c = infra.warehouse.center;
      this.createInfraLabel('📦 Nhà kho', new THREE.Vector3(c.x, this.getTerrainHeight(c.x, c.z) + 4.8, c.z - 0.6));
    }
    if (infra.chicken_coop) {
      const c = infra.chicken_coop.center;
      this.createInfraLabel('🐔 Chuồng gà', new THREE.Vector3(c.x - 10.2, this.getTerrainHeight(c.x, c.z) + 4.0, c.z));
    }
    if (infra.house) {
      const c = infra.house.center;
      this.createInfraLabel('🏡 Nhà ở', new THREE.Vector3(c.x + 1.0, this.getTerrainHeight(c.x, c.z) + 7.8, c.z - 2.0));
    }
    if (infra.wc) {
      const c = infra.wc.center;
      this.createInfraLabel('🚻 WC', new THREE.Vector3(c.x + 4.2, this.getTerrainHeight(c.x, c.z) + 4.2, c.z));
    }
    if (infra.well) {
      const c = infra.well.center;
      this.createInfraLabel('⭕ Giếng nước', new THREE.Vector3(c.x - 4.4, this.getTerrainHeight(c.x, c.z) + 2.9, c.z + 2.4));
    }
    if (infra.main_gate) {
      const c = infra.main_gate.center;
      this.createInfraLabel('🚪 Cổng sắt vào vườn', new THREE.Vector3(c.x, this.getTerrainHeight(c.x, c.z) + 4.2, c.z + 1.5), 'gate');
    }
    if (arecaRow && this.arecaPoints.length) {
      const mid = this.computeArecaRowPoints(arecaRow)[6] || this.arecaPoints[0];
      this.createInfraLabel('🌴 Trồng cau', new THREE.Vector3(mid[0] - 4, this.getTerrainHeight(mid[0], mid[1]) + 8.6, mid[1] + 2), 'areca');
    }
    if (arecaEast) {
      const em = arecaEast.start_xz;
      const cfIcon = `<span style="display:inline-flex;align-items:center;justify-content:center;width:21px;height:21px;border-radius:50%;background:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.35);flex-shrink:0;">${getTreePinSvg('COFFEE')}</span>`;
      const cfLabel = `<span style="display:inline-flex;align-items:center;gap:5px;font-weight:700;">${cfIcon}<span>Cây cà phê</span></span>`;
      this.createInfraLabel(cfLabel, new THREE.Vector3(em[0] + 6, this.getTerrainHeight(em[0], em[1]) + 7.2, em[1] - 9), 'areca', true);
    }
    specialTrees.forEach(sp => {
      const tType = (sp.type || 'OTHER').toUpperCase();
      const isCustom = String(sp.id || '').startsWith('CT-');
      const ox = sp.type === 'ORANGE' ? -1.0 : (sp.type === 'DURIAN' ? 0 : (sp.type === 'GUAVA' ? 6.5 : 0));
      const oz = sp.type === 'ORANGE' ? -1.0 : (sp.type === 'DURIAN' ? -2.0 : (sp.type === 'MANGO' ? -2.4 : (isCustom ? -2.2 : -1.5)));
      const oy = sp.type === 'DURIAN' ? 12.6 : (sp.type === 'MANGO' ? 10.0 : (sp.type === 'ARECA' ? 8.6 : 8.8));
      const iconWrap = `<span style="display:inline-flex;align-items:center;justify-content:center;width:21px;height:21px;border-radius:50%;background:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.35);flex-shrink:0;">${getTreePinSvg(tType)}</span>`;
      const labelHtml = `<span style="display:inline-flex;align-items:center;gap:5px;font-weight:700;">${iconWrap}<span>${isCustom ? '' : '* '}${escLabelText(sp.name)}</span></span>`;
      this.createInfraLabel(labelHtml, new THREE.Vector3(sp.x + ox, this.getTerrainHeight(sp.x, sp.z) + oy, sp.z + oz), isCustom ? 'pinned' : 'special', true, () => this.onPinTreeClick(sp));
    });
    if (soldZone && soldZone.polygon_xz?.length) {
      const sc = getPolygonCentroid(soldZone.polygon_xz);
      this.createInfraLabel('⛔ Đất trống đã múc bỏ, đã bán', new THREE.Vector3(sc.x, this.getTerrainHeight(sc.x, sc.z) + 3.2, sc.z), 'sold');
    }
    landmarks.forEach(lm => {
      const el = document.createElement('div');
      el.className = 'label-3d-infra';
      el.style.background = 'rgba(15, 23, 42, 0.88)';
      el.style.borderColor = lm.color || '#10b981';
      el.textContent = `📍 ${lm.name}`;
      this.labelsLayer.appendChild(el);
      this.landmarkLabelEls.push({ el, pos3D: new THREE.Vector3(lm.x, this.getTerrainHeight(lm.x, lm.z) + 4.5, lm.z) });
    });

    this.buildGpsHtmlMarkers(vertices27);

    if (!this.webglReady) {
      const treeOvInit = data.tree_overrides || {};
      this.coffeeRenderItems = [];
      plots.forEach(p => {
        (this.plotCropPoints.get(p.id) || []).forEach(([baseX, baseZ], i) => {
          const cfKey = `CF:${p.id}:${i}`;
          const ovInfo = treeOvInit[cfKey] || {};
          this.coffeeRenderItems.push({
            kind: 'COFFEE', key: cfKey, plotId: p.id, plotCode: p.code || p.id,
            plotName: p.name || p.code || p.id, treeIndex: i,
            type: 'COFFEE', name: `Cây cà phê #${i + 1}`,
            x: ovInfo.x != null ? Number(ovInfo.x) : baseX,
            z: ovInfo.z != null ? Number(ovInfo.z) : baseZ,
            baseX, baseZ, status: ovInfo.status || 'ALIVE',
            isMoved: ovInfo.x != null, note: ovInfo.note || '',
          });
        });
      });
      this.arecaRenderItems = this.arecaPoints.map(([baseX, baseZ], i) => {
        const aKey = `AR:${i}`;
        const ovInfo = treeOvInit[aKey] || {};
        return {
          kind: 'ARECA', key: aKey, arecaIndex: i, type: 'ARECA', name: `Cây cau #${i + 1}`,
          x: ovInfo.x != null ? Number(ovInfo.x) : baseX,
          z: ovInfo.z != null ? Number(ovInfo.z) : baseZ,
          baseX, baseZ, status: ovInfo.status || 'ALIVE',
          isMoved: ovInfo.x != null, note: ovInfo.note || '',
        };
      });
      this.exposeState(totalTreeInstances);
      return;
    }

    // ==================== WEBGL 3D HILLSIDE SCENE ====================
    this.farmRoot = new THREE.Group();
    this.scene.add(this.farmRoot);

    // 1. Nền đồi tự nhiên rộng bao quanh toàn khu vực
    this.buildSurroundingHillTerrain();

    // 2. Đường đồng mức (Contour Lines mỗi 3m)
    this.buildContourLines(activeBoundary);

    // 3. Đường giao thông bao quanh phía Tây & phía Nam (bám sát độ dốc sườn đồi)
    this.buildOuterHillRoad();

    // 4. Vùng đất đỏ Bazan canh tác (viền cam theo bản vẽ tay) & Vùng đất trống đã bán (viền đỏ)
    this.buildBoundaryAndSoldZone(activeBoundary, soldZone);

    // 5. Các tuyến lối đi nội bộ (Cổng chính xanh lá, Lối đi chính xanh dương/đỏ, Lối đi ngang Ao 1, Lối đi Khu cà trung)
    this.buildInternalPaths3D(paths);

    // 6. 3 Phân khu cà phê bám địa hình dốc + Cây cà phê phân biệt rõ tuổi cây (Già / Trung / Nhỏ)
    this.coffeeHitMeshes = [];
    this.arecaHitMeshes = [];
    this.coffeeRenderItems = [];
    this.arecaRenderItems = [];
    this.cropsGroup3D = new THREE.Group();
    this.farmRoot.add(this.cropsGroup3D);
    plots.forEach(plot => this.buildSlopedPlotAndCrops3D(plot));

    // 7. Hàng cau dọc lối đi chính & dải cây cà phê trên Kho + Trụ tiêu theo hàng + Cây đặc biệt (* cam, * ổi, cây ghim)
    this.buildArecaRow3D();
    this.buildPlotPepperTrees3D(plots);
    this.buildSpecialTrees3D(specialTrees);

    // 8. Ao 1 nằm ngang, Ao 2 nằm dọc, Nhà kho, Cổng chính
    this.buildInfrastructure3D(infra);

    // 9. Cọc mốc GPS 1..27 bám sườn đồi
    this.buildGpsSurvey3D(vertices27);

    // 10. Điểm mũi tên đi bộ 5D Street View dọc 4 tuyến đường nội bộ
    this.buildWalkWaypoints3D(paths);

    // 11. Nếu đang chọn 1 hàng cây cụ thể thì vẽ lại dải highlight
    if (this.activeRowInfo) {
      this.highlightTreeRow3D(this.activeRowInfo.plotId, this.activeRowInfo.rowNumber);
    }

    this.exposeState(totalTreeInstances);
  }

  createHillsideTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#2d4a2d';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(x) * 256;
      const py = Math.abs(y) * 256;
      const r = 3 + (i % 9);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(62, 102, 52, 0.28)' : (i % 3 === 1 ? 'rgba(30, 56, 30, 0.32)' : 'rgba(94, 128, 64, 0.16)');
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    this.dynamicTextures.push(tex);
    return tex;
  }

  createBasaltSoilTexture(horizontal = true) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#6c3e26';
    ctx.fillRect(0, 0, 256, 256);
    // Rãnh luống canh tác cà phê đất đỏ Bazan Đắk Nông
    ctx.fillStyle = 'rgba(48, 25, 14, 0.35)';
    for (let k = 0; k < 256; k += 24) {
      if (horizontal) ctx.fillRect(0, k, 256, 7);
      else ctx.fillRect(k, 0, 7, 256);
    }
    for (let i = 0; i < 650; i++) {
      const px = Math.abs(Math.sin(i * 45.23) * 43758.54) % 256;
      const py = Math.abs(Math.cos(i * 19.77) * 43758.54) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 86, 56, 0.26)' : 'rgba(72, 92, 42, 0.18)';
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this.dynamicTextures.push(tex);
    return tex;
  }

  createGravelRoadTexture() {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#8b6344';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(68, 46, 30, 0.32)';
    ctx.fillRect(22, 0, 22, 128);
    ctx.fillRect(84, 0, 22, 128);
    for (let i = 0; i < 240; i++) {
      const px = Math.abs(Math.sin(i * 31.7) * 9999) % 128;
      const py = Math.abs(Math.cos(i * 17.3) * 9999) % 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210, 180, 145, 0.22)' : 'rgba(60, 38, 24, 0.22)';
      ctx.fillRect(px, py, 2.5, 2.5);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this.dynamicTextures.push(tex);
    return tex;
  }

  buildSurroundingHillTerrain() {
    const size = 380;
    const segs = 112;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const colLow = new THREE.Color(this.useGoogleTerrain ? 0x355e3b : 0x0c2419);   // Thung lũng chân dốc phía Nam
    const colMid = new THREE.Color(this.useGoogleTerrain ? 0x4b7444 : 0x143322);   // Sườn đồi trung
    const colHigh = new THREE.Color(this.useGoogleTerrain ? 0x628c52 : 0x1f472e);  // Gần đỉnh đồi Bắc

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Hạ nhẹ -0.36m và chia lưới mịn 112×112 để KHÔNG BAO GIỜ đâm thủng nền lô đất (+0.28), sân cỏ (+0.42) hay vòng gốc tiêu!
      const y = this.getTerrainHeight(x, z) - 0.36;
      pos.setY(i, y);

      const t = Math.max(0, Math.min(1, (y + 3) / 30));
      const c = new THREE.Color();
      if (t < 0.5) c.lerpColors(colLow, colMid, t * 2);
      else c.lerpColors(colMid, colHigh, (t - 0.5) * 2);
      colors.push(c.r, c.g, c.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.useGoogleTerrain ? this.createHillsideTexture() : null,
      roughness: 0.94,
      metalness: 0.02,
      wireframe: false,
    });
    const terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh = terrainMesh;
    this.farmRoot.add(terrainMesh);

    // Lưới cao độ tham chiếu dưới chân đồi để cảm nhận rõ độ nghiêng
    const baseGrid = new THREE.GridHelper(380, 19, 0x164e3a, 0x0b2219);
    baseGrid.position.y = -4.2;
    this.farmRoot.add(baseGrid);
  }

  buildContourLines(activeBoundary) {
    this.contourGroup3D = new THREE.Group();
    const step = this.terrainConfig.contour_step_m || 3.0;
    const cx = -2.0, cz = -48.0;
    const rxBase = 106.0 / Math.sqrt(1.15);
    const rzBase = 128.0 / Math.sqrt(0.96);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xb08968,
      transparent: true,
      opacity: 0.50,
    });

    // Vẽ đường đồng mức hình vòng cung đồng tâm quanh đỉnh đồi (-2, -48)
    for (let level = 2.0; level <= 25.0; level += step) {
      const ratio = (level + 1.5) / 28.0;
      if (ratio <= 0.05 || ratio >= 0.99) continue;
      const rad = Math.sqrt(-Math.log(ratio));
      const rx = rxBase * rad, rz = rzBase * rad;
      let seg = [];
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const x = cx + Math.cos(a) * rx;
        const z = cz + Math.sin(a) * rz;
        if (pointInPolygon(x, z, activeBoundary)) {
          seg.push(new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.56, z));
        } else if (seg.length > 1) {
          this.contourGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(seg), lineMat));
          seg = [];
        } else {
          seg = [];
        }
      }
      if (seg.length > 1) {
        this.contourGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(seg), lineMat));
      }
    }

    this.contourGroup3D.visible = this.showContours;
    this.farmRoot.add(this.contourGroup3D);
  }

  buildSlopedRibbon(pointsXZ, width, colorHex, yOffset = 0.32, borderHex = null) {
    const curvePts3 = pointsXZ.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(curvePts3);
    const sampled = curve.getPoints(Math.max(18, pointsXZ.length * 10));

    const positions = [];
    const indices = [];
    const leftEdge = [];
    const rightEdge = [];

    for (let i = 0; i < sampled.length; i++) {
      const curr = sampled[i];
      const next = sampled[Math.min(i + 1, sampled.length - 1)];
      const prev = sampled[Math.max(i - 1, 0)];
      const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);

      const lx = curr.x + normal.x * width * 0.5;
      const lz = curr.z + normal.z * width * 0.5;
      const rx = curr.x - normal.x * width * 0.5;
      const rz = curr.z - normal.z * width * 0.5;

      const ly = this.getTerrainHeight(lx, lz) + yOffset;
      const ry = this.getTerrainHeight(rx, rz) + yOffset;

      positions.push(lx, ly, lz, rx, ry, rz);
      if (borderHex !== null) {
        leftEdge.push(new THREE.Vector3(lx, ly + 0.14, lz));
        rightEdge.push(new THREE.Vector3(rx, ry + 0.14, rz));
      }

      if (i < sampled.length - 1) {
        const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const roadUvs = [];
    for (let i = 0; i < sampled.length; i++) {
      roadUvs.push(0, i * 0.28, 1, i * 0.28);
    }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const isInternalDirt = colorHex === 0x7c5339;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: isInternalDirt && this.useGoogleTerrain ? 0xffffff : colorHex,
        map: isInternalDirt && this.useGoogleTerrain ? this.createGravelRoadTexture() : null,
        roughness: 0.88,
        side: THREE.DoubleSide,
      })
    );
    this.farmRoot.add(mesh);

    if (borderHex !== null) {
      const bm = new THREE.LineBasicMaterial({ color: borderHex });
      this.farmRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftEdge), bm));
      this.farmRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightEdge), bm));
    }
  }

  buildOuterHillRoad() {
    // Đường nhựa phía Tây
    const outerRoadPoints = [
      [-98, -104], [-96, -40], [-95, 25], [-92, 70], [-88, 118],
    ];
    this.buildSlopedRibbon(outerRoadPoints, 7.2, 0x334155, 0.22, 0xfbbf24);

    // Đường nhựa mặt tiền chạy phía trước trang trại (nối từ đường Tây qua trước Cổng sắt sang Đông)
    const frontRoadPoints = [
      [-104, 119], [-88, 118], [-55, 116], [-26, 114], [10, 113], [52, 113], [108, 118],
    ];
    this.buildSlopedRibbon(frontRoadPoints, 7.4, 0x334155, 0.24, 0xfacc15);
    for (let i = 0; i < frontRoadPoints.length - 1; i++) {
      const [x1, z1] = frontRoadPoints[i], [x2, z2] = frontRoadPoints[i + 1];
      const segs = 5;
      for (let k = 0; k < segs; k++) {
        const t0 = (k + 0.15) / segs, t1 = (k + 0.65) / segs;
        const ax = x1 + (x2 - x1) * t0, az = z1 + (z2 - z1) * t0;
        const bx = x1 + (x2 - x1) * t1, bz = z1 + (z2 - z1) * t1;
        this.farmRoot.add(new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(ax, this.getTerrainHeight(ax, az) + 0.36, az),
            new THREE.Vector3(bx, this.getTerrainHeight(bx, bz) + 0.36, bz),
          ]),
          new THREE.LineBasicMaterial({ color: 0xfde047 })
        ));
      }
    }
    this.buildSlopedRibbon([[-26, 114], [-26, 98]], 5.2, 0x475569, 0.26, 0xe2e8f0);
  }

  buildBoundaryAndSoldZone(activeBoundary, soldZone) {
    // Đường viền cam ranh giới canh tác thực tế (bám sát mặt đồi)
    if (activeBoundary.length >= 3) {
      const pts = [];
      for (let i = 0; i < activeBoundary.length; i++) {
        const [x1, z1] = activeBoundary[i];
        const [x2, z2] = activeBoundary[(i + 1) % activeBoundary.length];
        for (let s = 0; s < 5; s++) {
          const t = s / 5;
          const x = x1 + (x2 - x1) * t;
          const z = z1 + (z2 - z1) * t;
          pts.push(new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.95, z));
        }
      }
      pts.push(pts[0].clone());
      this.farmRoot.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xf97316 })
      ));
    }

    // Khu đất trống đã múc bỏ, đã bán (Tây Nam, viền đỏ)
    if (soldZone && soldZone.polygon_xz?.length >= 3) {
      const soldGeo = buildSlopedPolygonGeometry(soldZone.polygon_xz, (x, z) => this.getTerrainHeight(x, z), 4.0, 0.14);
      const soldMat = new THREE.MeshStandardMaterial({
        color: 0x44403c,
        roughness: 0.96,
        side: THREE.DoubleSide,
      });
      this.farmRoot.add(new THREE.Mesh(soldGeo, soldMat));

      const rPts = [];
      const poly = soldZone.polygon_xz;
      for (let i = 0; i < poly.length; i++) {
        const [x1, z1] = poly[i];
        const [x2, z2] = poly[(i + 1) % poly.length];
        for (let s = 0; s < 4; s++) {
          const t = s / 4;
          const x = x1 + (x2 - x1) * t;
          const z = z1 + (z2 - z1) * t;
          rPts.push(new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.85, z));
        }
      }
      rPts.push(rPts[0].clone());
      this.farmRoot.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(rPts),
        new THREE.LineBasicMaterial({ color: 0xef4444 })
      ));
    }
  }

  buildInternalPaths3D(paths) {
    paths.forEach(p => {
      if (!p.points_xz || p.points_xz.length < 2) return;
      const colorInt = new THREE.Color(p.color || '#3b82f6').getHex();
      const borderInt = p.border_color ? new THREE.Color(p.border_color).getHex() : colorInt;
      // Nâng mặt đường nội bộ cao hơn lưới đa giác lô đất (0.28) để triệt tiêu răng cưa đâm xuyên mặt đường!
      this.buildSlopedRibbon(p.points_xz, p.width || 3.8, 0x7c5339, 0.72, borderInt);

      // Dải màu chỉ hướng mỏng ở giữa giống hình vẽ tay (xanh lá cổng, xanh dương lối đi nội bộ)
      const centerPts = p.points_xz.map(([x, z]) => new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.96, z));
      this.farmRoot.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(centerPts),
        new THREE.LineBasicMaterial({ color: colorInt })
      ));
    });
  }

  buildSlopedPlotAndCrops3D(plot) {
    const poly = plot.polygon_xz || [];
    if (poly.length < 3) return;

    const style = STATUS_STYLE[plot.status] || STATUS_STYLE.HEALTHY;
    const plotGeo = buildSlopedPolygonGeometry(poly, (x, z) => this.getTerrainHeight(x, z), 3.6, 0.28);
    const isHorizontal = (plot.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';
    const soilTex = this.useGoogleTerrain ? this.createBasaltSoilTexture(isHorizontal) : null;
    const plotMat = new THREE.MeshStandardMaterial({
      color: this.useGoogleTerrain ? 0xffffff : style.surface,
      map: soilTex,
      emissive: this.useGoogleTerrain ? 0x1a0e07 : style.emissive,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const plotMesh = new THREE.Mesh(plotGeo, plotMat);
    plotMesh.userData = { type: 'PLOT', plotId: plot.id, plotData: plot };
    this.farmRoot.add(plotMesh);
    this.plotMeshes.set(plot.id, plotMesh);

    // Viền bám sát sườn đồi quanh từng khu cà phê
    const borderPts = [];
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % poly.length];
      for (let s = 0; s < 4; s++) {
        const t = s / 4;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        borderPts.push(new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.65, z));
      }
    }
    borderPts.push(borderPts[0].clone());
    const borderLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      new THREE.LineBasicMaterial({ color: style.border })
    );
    this.farmRoot.add(borderLine);
    this.plotBorders.set(plot.id, borderLine);

    // Dựng cây cà phê phân biệt rõ độ tuổi: GIÀ (lớn, đậm) / TRUNG (vừa) / NHỎ (non, gọn)
    const positions = this.plotCropPoints.get(plot.id) || [];
    if (!positions.length) return;

    const isOld = plot.crop_type === 'COFFEE_OLD';
    const isYoung = plot.crop_type === 'COFFEE_YOUNG';

    const trunkH = isOld ? 1.55 : (isYoung ? 0.8 : 1.2);
    const canopyR = isOld ? 1.62 : (isYoung ? 0.88 : 1.25);
    // Màu xanh tươi sáng rõ ràng cho cả 3 khu (tránh khu cà già bị tối đen dưới bóng đổ 3D!)
    const canopyColor = isOld ? 0x2f8e4a : (isYoung ? 0x4ade80 : 0x22a855);
    const canopyEmissive = isOld ? 0x0d3017 : 0x0a2e16;
    const canopyEmissiveIntensity = isOld ? 0.28 : 0.14;

    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.22, trunkH, 5),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.86 }),
      positions.length
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(canopyR, 1),
      // Dùng color: 0xffffff khi gọi setColorAt() để Three.js KHÔNG nhân bình phương làm tối tán cây!
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: canopyEmissive,
        emissiveIntensity: canopyEmissiveIntensity * 0.65,
        roughness: 0.72,
      }),
      positions.length
    );
    // Tán tầng trên giúp bụi cà phê dày, tự nhiên giống cây thật hơn
    const topCanopyColor = isOld ? 0x57b863 : (isYoung ? 0x86efac : 0x4ade80);
    const topCanopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(canopyR * 0.68, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: canopyEmissive,
        emissiveIntensity: canopyEmissiveIntensity * 0.5,
        roughness: 0.68,
      }),
      positions.length
    );

    let berryInst = null;
    const showBerries = plot.status === 'HARVESTING' || isOld || !isYoung;
    const berriesPerTree = plot.status === 'HARVESTING' ? 3 : (isOld ? 2 : 1);
    if (showBerries) {
      berryInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(isOld ? 0.28 : 0.22, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, roughness: 0.35 }),
        positions.length * berriesPerTree
      );
    }

    const dummy = new THREE.Object3D();
    const treeOv = this.rawFarmData?.tree_overrides || {};
    const deadColor = new THREE.Color(0x7c5332);
    const liveColor = new THREE.Color(canopyColor);
    const liveTopColor = new THREE.Color(topCanopyColor);
    let bIdx = 0;
    const cfItemsForPlot = [];
    positions.forEach(([baseX, baseZ], i) => {
      const cfKey = `CF:${plot.id}:${i}`;
      const ovInfo = treeOv[cfKey] || {};
      const status = ovInfo.status || 'ALIVE';
      const x = ovInfo.x != null ? Number(ovInfo.x) : baseX;
      const z = ovInfo.z != null ? Number(ovInfo.z) : baseZ;
      const item = {
        kind: 'COFFEE', key: cfKey, plotId: plot.id, plotCode: plot.code || plot.id,
        plotName: plot.name || plot.code || plot.id, treeIndex: i,
        type: 'COFFEE', name: `Cây cà phê #${i + 1}`,
        x, z, baseX, baseZ, status, isMoved: ovInfo.x != null, note: ovInfo.note || '',
      };
      cfItemsForPlot.push(item);
      this.coffeeRenderItems.push(item);
      if (status === 'REMOVED') {
        dummy.position.set(0, -500, 0); dummy.scale.set(0.001, 0.001, 0.001); dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        canopyInst.setMatrixAt(i, dummy.matrix);
        topCanopyInst.setMatrixAt(i, dummy.matrix);
        return;
      }
      const groundY = this.getTerrainHeight(x, z) + 0.28;
      const sc = 0.88 + ((i % 4) * 0.06);

      dummy.position.set(x, groundY + trunkH * 0.5, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, groundY + trunkH + canopyR * 0.42, z);
      dummy.rotation.set(0, i * 0.55, 0);
      dummy.scale.set(sc * (status === 'DEAD' ? 0.82 : 1.06), sc * (status === 'DEAD' ? 0.58 : 0.74), sc * (status === 'DEAD' ? 0.82 : 1.06));
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
      canopyInst.setColorAt(i, status === 'DEAD' ? deadColor : liveColor);

      dummy.position.set(x, groundY + trunkH + canopyR * 0.92, z);
      dummy.rotation.set(0.15, i * 0.8, 0);
      dummy.scale.set(sc * (status === 'DEAD' ? 0.65 : 0.92), sc * (status === 'DEAD' ? 0.55 : 0.8), sc * (status === 'DEAD' ? 0.65 : 0.92));
      dummy.updateMatrix();
      topCanopyInst.setMatrixAt(i, dummy.matrix);
      topCanopyInst.setColorAt(i, status === 'DEAD' ? deadColor : liveTopColor);

      if (status === 'DEAD') {
        const dRing = new THREE.Mesh(
          new THREE.RingGeometry(canopyR * 0.85, canopyR * 1.15, 16),
          new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide })
        );
        dRing.rotation.x = -Math.PI / 2;
        dRing.position.set(x, groundY + 0.35, z);
        this.cropsGroup3D.add(dRing);
      }

      if (berryInst && status !== 'DEAD') {
        for (let b = 0; b < berriesPerTree; b++) {
          const ang = (b / berriesPerTree) * Math.PI * 2 + (i % 7) * 0.45;
          const rad = canopyR * sc * 0.78;
          dummy.position.set(
            x + Math.cos(ang) * rad,
            groundY + trunkH + canopyR * (0.4 + (b % 2) * 0.26),
            z + Math.sin(ang) * rad
          );
          dummy.scale.set(1, 0.85, 1);
          dummy.updateMatrix();
          berryInst.setMatrixAt(bIdx++, dummy.matrix);
        }
      }
    });
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    if (topCanopyInst.instanceColor) topCanopyInst.instanceColor.needsUpdate = true;
    if (berryInst) {
      berryInst.count = bIdx;
      berryInst.instanceMatrix.needsUpdate = true;
    }
    canopyInst.userData = { type: 'COFFEE_INST', items: cfItemsForPlot };
    trunkInst.userData = { type: 'COFFEE_INST', items: cfItemsForPlot };
    this.coffeeHitMeshes.push(canopyInst, trunkInst);

    this.cropsGroup3D.add(trunkInst, canopyInst, topCanopyInst);
    if (berryInst) this.cropsGroup3D.add(berryInst);
  }

  buildArecaRow3D() {
    if (!this.arecaPoints.length) return;
    // Cây cau thực tế: thân thẳng mảnh màu xám nhạt + 7 tàu lá cau xòe đều + chùm quả xanh
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.24, 6.4, 7),
      new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 }),
      this.arecaPoints.length
    );
    const frondCount = this.arecaPoints.length * 7;
    const frondInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.42, 2.7, 3),
      // color: 0xffffff khi dùng setColorAt() để tránh nhân màu làm tối tàu lá cau
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.64, side: THREE.DoubleSide }),
      frondCount
    );
    const nutInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.32, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.45 }),
      this.arecaPoints.length
    );

    const dummy = new THREE.Object3D();
    const treeOv = this.rawFarmData?.tree_overrides || {};
    const deadFrond = new THREE.Color(0x854d0e);
    const liveFrond = new THREE.Color(0x22c55e);
    let fi = 0;
    const arItems = [];
    this.arecaPoints.forEach(([baseX, baseZ], i) => {
      const aKey = `AR:${i}`;
      const ovInfo = treeOv[aKey] || {};
      const status = ovInfo.status || 'ALIVE';
      const x = ovInfo.x != null ? Number(ovInfo.x) : baseX;
      const z = ovInfo.z != null ? Number(ovInfo.z) : baseZ;
      const item = {
        kind: 'ARECA', key: aKey, arecaIndex: i, type: 'ARECA', name: `Cây cau #${i + 1}`,
        x, z, baseX, baseZ, status, isMoved: ovInfo.x != null, note: ovInfo.note || '',
      };
      arItems.push(item);
      this.arecaRenderItems.push(item);
      if (status === 'REMOVED') {
        dummy.position.set(0, -500, 0); dummy.scale.set(0.001, 0.001, 0.001); dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        nutInst.setMatrixAt(i, dummy.matrix);
        for (let f = 0; f < 7; f++) frondInst.setMatrixAt(fi++, dummy.matrix);
        return;
      }
      const gy = this.getTerrainHeight(x, z) + 0.25;
      dummy.position.set(x, gy + 3.2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.22, gy + 5.85, z + 0.12);
      dummy.scale.set(status === 'DEAD' ? 0.001 : 1, status === 'DEAD' ? 0.001 : 0.85, status === 'DEAD' ? 0.001 : 1);
      dummy.updateMatrix();
      nutInst.setMatrixAt(i, dummy.matrix);

      for (let f = 0; f < 7; f++) {
        const ang = (f / 7) * Math.PI * 2 + i * 0.35;
        dummy.position.set(x + Math.cos(ang) * 0.95, gy + 6.45, z + Math.sin(ang) * 0.95);
        dummy.rotation.set(Math.sin(ang) * 1.18, 0, -Math.cos(ang) * 1.18);
        dummy.scale.set(1, 1, 0.45);
        dummy.updateMatrix();
        frondInst.setColorAt(fi, status === 'DEAD' ? deadFrond : liveFrond);
        frondInst.setMatrixAt(fi++, dummy.matrix);
      }
    });
    if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
    trunkInst.userData = { type: 'ARECA_INST', items: arItems };
    this.arecaHitMeshes.push(trunkInst);

    this.cropsGroup3D.add(trunkInst, frondInst, nutInst);
  }

  buildPlotPepperTrees3D(plots) {
    this.pepperTreeMeshes = [];
    if (!plots || !plots.length || !this.cropsGroup3D) return;

    // Thu thập toàn bộ trụ tiêu hiển thị -> dựng bằng InstancedMesh (mượt 60FPS kể cả >760 trụ!)
    // Thiết kế chân thực, sáng thoáng (KHÔNG dùng setColorAt() nhân chồng với material.color!):
    //   • Trụ gỗ nâu sáng mảnh (3.7m, #d4a373) + đầu trụ gỗ bo tròn tự nhiên (#e6ccb2)
    //   • Dây leo mảnh nâu nhạt quấn xoắn + 3 cụm lá tiêu xanh tươi thưa thoáng quanh trụ
    //   • Gié/chùm hạt tiêu nhỏ rủ xuống (đỏ chín & vàng/xanh)
    //   • Vòng chân đế màu tím sáng (#a855f7) giúp nhận diện ngay giữa vườn cà phê
    const treeOv = this.rawFarmData?.tree_overrides || {};
    const visiblePoles = [];
    plots.forEach(plot => {
      const pts = this.plotPepperPoints.get(plot.id) || [];
      pts.forEach(pp => {
        const pKey = `PP:${pp.plotId}:${pp.rowNumber}:${pp.slotIndex ?? 0}`;
        const ovInfo = treeOv[pKey] || {};
        if (ovInfo.status === 'REMOVED') return;
        visiblePoles.push({ pp, pKey, ovInfo, isDead: ovInfo.status === 'DEAD' });
      });
    });
    if (!visiblePoles.length) return;

    const count = visiblePoles.length;
    const pillarInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.11, 0.16, 3.7, 7),
      new THREE.MeshStandardMaterial({ color: 0xd4a373, emissive: 0x452d17, emissiveIntensity: 0.22, roughness: 0.78 }),
      count
    );
    const capInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.125, 0.115, 0.14, 7),
      new THREE.MeshStandardMaterial({ color: 0xe6ccb2, emissive: 0x3b2a19, emissiveIntensity: 0.16, roughness: 0.74 }),
      count
    );
    // Vòng xoắn dây tiêu bằng gỗ nâu nhạt (mảnh, sáng)
    const vineWrapInst = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.19, 0.032, 5, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      count * 2
    );
    // 3 cụm lá tiêu nhỏ bám sát trụ (color: 0xffffff để setColorAt() KHÔNG bị nhân tối!)
    const leafTuftInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x0a2e16, emissiveIntensity: 0.16, roughness: 0.68 }),
      count * 3
    );
    // Vòng chân đế tím sáng (color: 0xffffff để setColorAt() hiển thị đúng sắc tím!)
    const collarInst = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.38, 0.56, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
      count
    );
    // Gié tiêu nhỏ rủ xuống (đỏ chín + xanh vàng)
    const redSpikeInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.032, 0.048, 0.34, 5),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x881337, emissiveIntensity: 0.25, roughness: 0.42 }),
      count * 2
    );
    const goldSpikeInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.028, 0.044, 0.30, 5),
      new THREE.MeshStandardMaterial({ color: 0xebb305, emissive: 0x713f12, emissiveIntensity: 0.2, roughness: 0.45 }),
      count * 2
    );

    const hitGeo = new THREE.CylinderGeometry(1.15, 1.15, 4.1, 6);
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false });
    const dummy = new THREE.Object3D();
    const liveVineStemCol = new THREE.Color(0xb07d4b);
    const deadVineStemCol = new THREE.Color(0x8c6849);
    const liveLeafCols = [new THREE.Color(0x46b963), new THREE.Color(0x5fd075), new THREE.Color(0x36a352)];
    const deadLeafCol = new THREE.Color(0x9c7654);
    const liveCollarCol = new THREE.Color(0xa855f7);
    const deadCollarCol = new THREE.Color(0xdc2626);
    let wIdx = 0;
    let lIdx = 0;
    let rIdx = 0;
    let gIdx = 0;

    visiblePoles.forEach(({ pp, pKey, ovInfo, isDead }, i) => {
      const gy = this.getTerrainHeight(pp.x, pp.z) + 0.28;

      dummy.position.set(pp.x, gy + 1.85, pp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pp.x, gy + 3.74, pp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      for (let w = 0; w < 2; w++) {
        dummy.position.set(pp.x, gy + 1.2 + w * 1.15, pp.z);
        dummy.rotation.set(Math.PI * 0.36, i * 0.5 + w * 1.4, 0.28);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        vineWrapInst.setMatrixAt(wIdx, dummy.matrix);
        vineWrapInst.setColorAt(wIdx++, isDead ? deadVineStemCol : liveVineStemCol);
      }

      for (let lv = 0; lv < 3; lv++) {
        const ang = lv * 2.1 + (i % 5) * 0.45;
        const rad = 0.24;
        dummy.position.set(pp.x + Math.cos(ang) * rad, gy + 1.15 + lv * 0.86, pp.z + Math.sin(ang) * rad);
        dummy.rotation.set(0.2, ang, 0.25);
        const sc = 1.0 - lv * 0.08;
        dummy.scale.set(sc * 1.12, sc * 0.72, sc * 0.92);
        dummy.updateMatrix();
        leafTuftInst.setMatrixAt(lIdx, dummy.matrix);
        leafTuftInst.setColorAt(lIdx++, isDead ? deadLeafCol : liveLeafCols[(lv + i) % 3]);
      }

      dummy.position.set(pp.x, gy + 0.16, pp.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      collarInst.setMatrixAt(i, dummy.matrix);
      collarInst.setColorAt(i, isDead ? deadCollarCol : liveCollarCol);

      if (!isDead) {
        for (let b = 0; b < 2; b++) {
          const ang = b * Math.PI + (i % 4) * 0.65;
          dummy.position.set(pp.x + Math.cos(ang) * 0.36, gy + 1.38 + b * 1.05, pp.z + Math.sin(ang) * 0.36);
          dummy.rotation.set(0.18 * Math.sin(ang), 0, -0.18 * Math.cos(ang));
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          redSpikeInst.setMatrixAt(rIdx++, dummy.matrix);
        }
        for (let b = 0; b < 2; b++) {
          const ang = b * Math.PI + 1.45 + (i % 3) * 0.5;
          dummy.position.set(pp.x + Math.cos(ang) * 0.34, gy + 1.78 + b * 0.85, pp.z + Math.sin(ang) * 0.34);
          dummy.rotation.set(0.15 * Math.sin(ang), 0, -0.15 * Math.cos(ang));
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          goldSpikeInst.setMatrixAt(gIdx++, dummy.matrix);
        }
      }

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(pp.x, gy + 2.05, pp.z);
      hitMesh.userData = {
        type: 'PLOT_PEPPER',
        kind: 'PEPPER',
        key: pKey,
        plotId: pp.plotId,
        plotCode: pp.plotCode,
        plotName: pp.plotName,
        rowNumber: pp.rowNumber,
        slotIndex: pp.slotIndex ?? 0,
        name: `Trụ tiêu Hàng ${pp.rowNumber} (#${(pp.slotIndex ?? 0) + 1})`,
        x: pp.x,
        z: pp.z,
        isMoved: !!pp.isMoved,
        status: ovInfo.status || 'ALIVE',
        note: ovInfo.note || '',
        pepperCount: pp.pepperCount || 1,
      };
      this.pepperTreeMeshes.push(hitMesh);
      this.cropsGroup3D.add(hitMesh);
    });

    if (vineWrapInst.instanceColor) vineWrapInst.instanceColor.needsUpdate = true;
    if (leafTuftInst.instanceColor) leafTuftInst.instanceColor.needsUpdate = true;
    if (collarInst.instanceColor) collarInst.instanceColor.needsUpdate = true;
    redSpikeInst.count = rIdx;
    redSpikeInst.instanceMatrix.needsUpdate = true;
    goldSpikeInst.count = gIdx;
    goldSpikeInst.instanceMatrix.needsUpdate = true;

    this.cropsGroup3D.add(pillarInst, capInst, vineWrapInst, leafTuftInst, collarInst, redSpikeInst, goldSpikeInst);
  }

  buildSpecialTrees3D(specialTrees) {
    this.specialTreeMeshes = [];
    this.coopChickens3D = [];
    this.swayingGarden3D = [];
    this.yardDogs3D = [];
    if (!specialTrees || !specialTrees.length) return;
    const treeOvSp = this.rawFarmData?.tree_overrides || {};
    specialTrees.forEach(sp => {
      const ovSp = treeOvSp[`CT:${sp.id}`] || {};
      if (ovSp.status === 'REMOVED') return;
      const isDeadSp = ovSp.status === 'DEAD';
      const tType = (sp.type || 'OTHER').toUpperCase();
      const st = TREE_PIN_STYLES[tType] || TREE_PIN_STYLES.OTHER;
      const isCustom = String(sp.id || '').startsWith('CT-');
      const gy = this.getTerrainHeight(sp.x, sp.z) + 0.28;
      const g = new THREE.Group();
      g.position.set(sp.x, gy, sp.z);

      // Chỉ hiện vòng đỏ khi cây chết; bỏ hẳn vòng tròn vàng dưới gốc cây mới ghim (trụ tiêu, cây ổi, cam...)
      if (isDeadSp) {
        const dRing = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(1.8, st.r * 0.9), Math.max(2.4, st.r * 1.25), 24),
          new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
        );
        dRing.rotation.x = -Math.PI / 2;
        dRing.position.y = 0.28;
        g.add(dRing);
      }

      if (tType === 'ARECA') {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.25, st.trunkH, 7),
          new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 })
        );
        trunk.position.y = st.trunkH * 0.5;
        g.add(trunk);
        const frondMat = new THREE.MeshStandardMaterial({ color: st.crown, roughness: 0.62, side: THREE.DoubleSide });
        for (let f = 0; f < 7; f++) {
          const ang = (f / 7) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 3), frondMat);
          frond.position.set(Math.cos(ang) * 0.9, st.trunkH + 0.25, Math.sin(ang) * 0.9);
          frond.rotation.set(Math.sin(ang) * 1.18, 0, -Math.cos(ang) * 1.18);
          frond.scale.set(1, 1, 0.45);
          g.add(frond);
        }
        const nut = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 6, 6),
          new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.45 })
        );
        nut.position.set(0.24, st.trunkH - 0.35, 0.14);
        g.add(nut);
      } else if (tType === 'PEPPER') {
        // Đồng nhất với trụ tiêu trong buildPlotPepperTrees3D (bỏ vòng tròn dư ở gốc cây mới ghim!)
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.17, 3.7, 7),
          new THREE.MeshStandardMaterial({ color: 0xd4a373, emissive: 0x452d17, emissiveIntensity: 0.22, roughness: 0.78 })
        );
        pillar.position.y = 1.85;
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.135, 0.125, 0.14, 7),
          new THREE.MeshStandardMaterial({ color: 0xe6ccb2, emissive: 0x3b2a19, emissiveIntensity: 0.16, roughness: 0.74 })
        );
        cap.position.y = 3.74;
        g.add(pillar, cap);
        const vineStemMat = new THREE.MeshStandardMaterial({ color: 0xb07d4b, roughness: 0.8 });
        for (let w = 0; w < 2; w++) {
          const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.034, 5, 10), vineStemMat);
          wrap.position.y = 1.2 + w * 1.15;
          wrap.rotation.set(Math.PI * 0.36, w * 1.4, 0.28);
          g.add(wrap);
        }
        const leafCols = [0x46b963, 0x5fd075, 0x36a352];
        for (let lv = 0; lv < 3; lv++) {
          const ang = lv * 2.1;
          const tuft = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.30, 0),
            new THREE.MeshStandardMaterial({ color: leafCols[lv], emissive: 0x0a2e16, emissiveIntensity: 0.16, roughness: 0.68 })
          );
          tuft.position.set(Math.cos(ang) * 0.24, 1.15 + lv * 0.86, Math.sin(ang) * 0.24);
          tuft.rotation.set(0.2, ang, 0.25);
          tuft.scale.set(1.08, 0.70, 0.90);
          g.add(tuft);
        }
        const redSpMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x881337, emissiveIntensity: 0.25, roughness: 0.42 });
        const goldSpMat = new THREE.MeshStandardMaterial({ color: 0xebb305, emissive: 0x713f12, emissiveIntensity: 0.2, roughness: 0.45 });
        for (let b = 0; b < 2; b++) {
          const angR = b * Math.PI;
          const spR = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.05, 0.35, 5), redSpMat);
          spR.position.set(Math.cos(angR) * 0.36, 1.38 + b * 1.05, Math.sin(angR) * 0.36);
          spR.rotation.set(0.18 * Math.sin(angR), 0, -0.18 * Math.cos(angR));
          const angG = b * Math.PI + 1.45;
          const spG = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.30, 5), goldSpMat);
          spG.position.set(Math.cos(angG) * 0.34, 1.78 + b * 0.85, Math.sin(angG) * 0.34);
          spG.rotation.set(0.15 * Math.sin(angG), 0, -0.15 * Math.cos(angG));
          g.add(spR, spG);
        }
      } else if (tType === 'DURIAN') {
        // Sầu riêng: thân cao chắc + cành ngang + tán lá nhiều tầng bầu tròn tự nhiên (không giống cây thông!)
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.58, st.trunkH + 1.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
        );
        trunk.position.y = (st.trunkH + 1.6) * 0.5;
        g.add(trunk);
        [
          [st.r * 1.18, 0.62, st.trunkH * 0.92, 0.0, 0.0, 0x065f46],
          [st.r * 0.85, 0.68, st.trunkH * 0.92 + 1.6, -0.5, 0.35, 0x047857],
          [st.r * 0.78, 0.66, st.trunkH * 0.92 + 1.9, 0.55, -0.25, 0x059669],
          [st.r * 0.62, 0.72, st.trunkH * 0.92 + 3.0, 0.0, 0.0, 0x10b981],
        ].forEach(([r, sy, y, ox, oz, col]) => {
          const lobe = new THREE.Mesh(
            new THREE.DodecahedronGeometry(r, 1),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 })
          );
          lobe.position.set(ox, y, oz); lobe.scale.set(1.08, sy, 1.05);
          g.add(lobe);
        });
      } else {
        // Cam / Ổi / Xoài: thân gỗ + 2 tầng tán riêng theo dáng từng loài
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.34, st.trunkH, 7),
          new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
        );
        trunk.position.y = st.trunkH * 0.5;
        g.add(trunk);

        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(st.r, 1),
          new THREE.MeshStandardMaterial({
            color: st.crown,
            emissive: isCustom ? 0x052e16 : (tType === 'ORANGE' ? 0x052e16 : 0x000000),
            roughness: 0.65,
          })
        );
        crown.position.y = st.trunkH + st.r * 0.42;
        if (tType === 'MANGO') crown.scale.set(1.22, 0.82, 1.18);
        else if (tType === 'GUAVA') crown.scale.set(1.12, 0.72, 1.1);
        g.add(crown);

        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(st.r * 0.66, 0),
          new THREE.MeshStandardMaterial({ color: tType === 'GUAVA' ? 0x86efac : 0x22c55e, roughness: 0.66 })
        );
        puff.position.set(st.r * 0.18, st.trunkH + st.r * 0.92, -st.r * 0.12);
        g.add(puff);
      }

      // Vẽ QUẢ nổi bật BÊN NGOÀI & TRÊN VÒM tán cây để nhìn rõ ngay cả từ góc TOP & ISOMETRIC 3D! (trừ PEPPER đã có gié tiêu riêng)
      if (st.fruitCount > 0 && tType !== 'PEPPER') {
        const outerCount = tType === 'ORANGE' ? 7 : 6;
        const rimR = tType === 'DURIAN' ? st.r * 1.18 : (tType === 'MANGO' ? st.r * 1.16 : st.r * 1.05);
        const topY = tType === 'DURIAN' ? st.trunkH * 1.05 : (st.trunkH + st.r * 0.92);
        const sideY = tType === 'PEPPER' ? st.trunkH * 0.62 : (tType === 'DURIAN' ? st.trunkH * 0.92 : (st.trunkH + st.r * 0.56));
        const fColor = tType === 'DURIAN' ? 0xa3be22 : (tType === 'MANGO' ? 0xfacc15 : (tType === 'ORANGE' ? 0xf97316 : (tType === 'GUAVA' ? 0xbef264 : st.fruit)));
        const fEmissive = tType === 'DURIAN' ? 0x365314 : (tType === 'MANGO' ? 0x854d0e : (tType === 'ORANGE' ? 0x9a3412 : (tType === 'GUAVA' ? 0x3f6212 : st.fruitEmissive)));
        const fSize = tType === 'DURIAN' ? 0.68 : (tType === 'MANGO' ? 0.56 : (tType === 'ORANGE' ? 0.54 : (tType === 'GUAVA' ? 0.48 : Math.max(0.42, st.fruitR * 1.25))));
        const fruitMat = new THREE.MeshStandardMaterial({ color: fColor, emissive: fEmissive, emissiveIntensity: 0.28, roughness: tType === 'DURIAN' ? 0.78 : 0.32 });

        // Quả vòng quanh mép ngoài tán (không bị lá che!)
        for (let k = 0; k < outerCount; k++) {
          const ang = (k / outerCount) * Math.PI * 2;
          const fruit = new THREE.Mesh(
            tType === 'DURIAN' ? new THREE.DodecahedronGeometry(fSize, 0) : new THREE.SphereGeometry(fSize, 10, 10),
            fruitMat
          );
          if (tType === 'MANGO') fruit.scale.set(0.72, 1.32, 0.72);
          else if (tType === 'DURIAN') fruit.scale.set(0.88, 1.22, 0.88);
          else if (tType === 'GUAVA') fruit.scale.set(0.95, 1.05, 0.95);
          fruit.position.set(Math.cos(ang) * rimR, sideY + (k % 2) * 0.45, Math.sin(ang) * rimR);
          g.add(fruit);
          // Điểm hồng nhạt đầu quả ổi / cuống nâu quả sầu riêng để nhìn khác biệt hẳn
          if (tType === 'GUAVA') {
            const blush = new THREE.Mesh(new THREE.SphereGeometry(fSize * 0.36, 6, 6), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 }));
            blush.position.set(Math.cos(ang) * (rimR + fSize * 0.52), sideY + (k % 2) * 0.45 + fSize * 0.2, Math.sin(ang) * (rimR + fSize * 0.52));
            g.add(blush);
          } else if (tType === 'DURIAN') {
            const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 5), new THREE.MeshStandardMaterial({ color: 0x713f12 }));
            stem.position.set(Math.cos(ang) * rimR, sideY + (k % 2) * 0.45 + fSize * 1.15, Math.sin(ang) * rimR);
            g.add(stem);
          }
        }
        // Thêm 2 quả sáng nổi ngay TRÊN ĐỈNH vòm lá để nhìn thẳng từ trên cao vẫn nhận ra ngay!
        for (let t = 0; t < 2; t++) {
          const ang = t * Math.PI + 0.6;
          const topF = new THREE.Mesh(
            tType === 'DURIAN' ? new THREE.DodecahedronGeometry(fSize * 0.95, 0) : new THREE.SphereGeometry(fSize * 0.95, 9, 9),
            fruitMat
          );
          if (tType === 'MANGO') topF.scale.set(0.72, 1.3, 0.72);
          topF.position.set(Math.cos(ang) * st.r * 0.48, topY + (tType === 'DURIAN' ? 1.55 : 0.75), Math.sin(ang) * st.r * 0.48);
          g.add(topF);
        }
      }

      // Hitbox ẩn để bấm trực tiếp vào cây đã ghim trên bản đồ
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(2.0, st.r), Math.max(2.0, st.r), Math.max(4.5, st.trunkH + st.r), 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
      );
      hitMesh.position.y = (st.trunkH + st.r) * 0.5;
      hitMesh.userData = { type: 'SPECIAL_TREE', tree: sp };
      g.add(hitMesh);
      this.specialTreeMeshes.push(hitMesh);

      this.cropsGroup3D.add(g);
    });
  }

  createWaterTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#075985');
    g.addColorStop(0.35, '#0284c7');
    g.addColorStop(0.72, '#0ea5e9');
    g.addColorStop(1, '#0c6b94');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    // Vệt ánh sáng lấp lánh dưới mặt nước
    for (let i = 0; i < 42; i++) {
      const rx = (i * 73) % 256;
      const ry = (i * 41) % 256;
      const rw = 24 + (i % 4) * 14;
      const rh = 3 + (i % 3) * 2;
      c.fillStyle = i % 3 === 0 ? 'rgba(186,230,253,0.28)' : 'rgba(56,189,248,0.18)';
      c.beginPath(); c.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2); c.fill();
    }
    // Các dải sóng gợn ngang dịu tự nhiên
    c.strokeStyle = 'rgba(224,242,254,0.38)';
    c.lineWidth = 2;
    for (let y = 18; y < 256; y += 34) {
      c.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const wy = y + Math.sin((x / 256) * Math.PI * 4 + y * 0.1) * 4.5;
        if (x === 0) c.moveTo(x, wy);
        else c.lineTo(x, wy);
      }
      c.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  buildPond3D(pondCfg) {
    if (!pondCfg) return;
    const c = pondCfg.center;
    const baseY = this.getTerrainHeight(c.x, c.z);
    const group = new THREE.Group();
    group.position.set(c.x, baseY, c.z);
    group.rotation.y = pondCfg.rot_y || 0;

    // Bờ kè bê tông/đá bậc thềm vững chắc ăn sâu xuống dốc đồi (thấp hơn hẳn mặt nước để KHÔNG che nước!)
    const bank = new THREE.Mesh(
      new THREE.BoxGeometry(pondCfg.size.width + 3.0, 3.2, pondCfg.size.depth + 3.0),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 })
    );
    bank.position.y = -1.05;
    group.add(bank);

    // Gờ đá mép ao ẩm sẫm (đỉnh 0.76m < mặt nước 1.24m -> không bao giờ trồi lên biến ao thành màu xám!)
    const innerRim = new THREE.Mesh(
      new THREE.BoxGeometry(pondCfg.size.width + 0.9, 0.28, pondCfg.size.depth + 0.9),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 })
    );
    innerRim.position.y = 0.62;
    group.add(innerRim);

    const waterTex = this.createWaterTexture();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(pondCfg.size.width, pondCfg.size.depth),
      new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0xffffff,
        emissive: 0x0284c7,
        emissiveIntensity: 0.34,
        roughness: 0.16,
        metalness: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 1.24;
    water.renderOrder = 3;
    group.add(water);

    // 3 vòng gợn sóng đồng tâm lan rộng liên tục trên mặt ao
    const ripples = [];
    const rCount = 3;
    for (let i = 0; i < rCount; i++) {
      const rp = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.88, 28),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false })
      );
      rp.rotation.x = -Math.PI / 2;
      const rx = (i - 1) * (pondCfg.size.width * 0.24);
      const rz = ((i % 2 === 0 ? -1 : 1) * pondCfg.size.depth * 0.16);
      rp.position.set(rx, 1.30, rz);
      rp.renderOrder = 4;
      group.add(rp);
      ripples.push({ mesh: rp, phase: i / rCount, maxScale: Math.min(pondCfg.size.width, pondCfg.size.depth) * 0.32 });
    }
    this.waterMeshes.push({ mesh: water, baseY: 1.24, tex: waterTex, ripples });

    this.farmRoot.add(group);
  }

  buildInfrastructure3D(infra) {
    // Cụm Ao: Ao 1 nằm ngang, Ao 2 nằm dọc bên phải, Ao phân ngay trên Ao 1 (bên trái Ao 2)
    this.buildPond3D(infra.pond_1);
    this.buildPond3D(infra.pond_2);
    if (infra.pond_manure) {
      const pm = infra.pond_manure, c = pm.center;
      const g = new THREE.Group(); g.position.set(c.x, this.getTerrainHeight(c.x, c.z), c.z);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(pm.size.width + 2.0, 2.2, pm.size.depth + 2.0), new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 }));
      rim.position.y = -0.3;
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(pm.size.width, pm.size.depth), new THREE.MeshStandardMaterial({ color: 0x5c4a2d, emissive: 0x241d11, roughness: 0.35 }));
      fill.rotation.x = -Math.PI / 2; fill.position.y = 0.88;
      g.add(rim, fill); this.farmRoot.add(g);
    }

    // Sân cỏ xanh khuôn viên nhà ở cao hơn lớp đa giác LOT-CF-NHO (0.28) để KHÔNG bị đất đồi cắt mất góc!
    if (infra.yard) {
      const y = infra.yard;
      const hx = y.size.width * 0.5, hz = y.size.depth * 0.5;
      const cx = y.center.x, cz = y.center.z;
      const yardPoly = [[cx - hx, cz - hz], [cx + hx, cz - hz], [cx + hx, cz + hz], [cx - hx, cz + hz]];
      const lawnGeo = buildSlopedPolygonGeometry(yardPoly, (px, pz) => this.getTerrainHeight(px, pz), 2.0, 0.42);
      const lawn = new THREE.Mesh(
        lawnGeo,
        new THREE.MeshStandardMaterial({ color: 0x6ab04c, roughness: 0.92, side: THREE.DoubleSide })
      );
      const curbPts = [
        [cx - hx, cz - hz], [cx + hx, cz - hz], [cx + hx, cz + hz], [cx - hx, cz + hz], [cx - hx, cz - hz],
      ].map(([px, pz]) => new THREE.Vector3(px, this.getTerrainHeight(px, pz) + 0.46, pz));
      const curbLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curbPts),
        new THREE.LineBasicMaterial({ color: 0x3f6212, linewidth: 2 })
      );
      this.farmRoot.add(lawn, curbLine);
    }

    // Nhà kho nhỏ gọn (phía Bắc sân cỏ, ngay trên Chuồng gà) — có chân móng đá ăn sâu xuống dốc đồi
    if (infra.warehouse) {
      const wh = infra.warehouse;
      const gy = this.getTerrainHeight(wh.center.x, wh.center.z);
      const ww = wh.size.width || 5.0, wd = wh.size.depth || 5.6;
      const whGroup = new THREE.Group();
      whGroup.position.set(wh.center.x, gy, wh.center.z);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.35, 3.0, wd + 0.35), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.92 }));
      skirt.position.y = -1.35;
      const body = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.5, wd), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }));
      body.position.y = 1.35;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.8, 0.25), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
      door.position.set(0, 0.95, wd * 0.5 + 0.05);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(ww, wd) * 0.72, 1.5, 4), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }));
      roof.position.y = 3.35; roof.rotation.y = Math.PI / 4; roof.scale.set(0.96, 1, 1.05);
      whGroup.add(skirt, body, door, roof); this.farmRoot.add(whGroup);
    }

    // Chuồng gà có hàng rào gỗ — TỪNG CỘT RÀO & CHUỒNG BÁM ĐÚNG CAO ĐỘ ĐỒI (0 lơ lửng!)
    if (infra.chicken_coop) {
      const cc = infra.chicken_coop, cx = cc.center.x, cz = cc.center.z;
      const cg = new THREE.Group();
      const fw = cc.size.width, fd = cc.size.depth;
      const postMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.9 });
      const addPost = (px, pz) => {
        const wx = cx + px, wz = cz + pz;
        const wy = this.getTerrainHeight(wx, wz);
        const pm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.22), postMat);
        pm.position.set(wx, wy + 0.62, wz); cg.add(pm);
      };
      for (let px = -fw * 0.5; px <= fw * 0.5 + 0.01; px += 1.6) { addPost(px, -fd * 0.5); addPost(px, fd * 0.5); }
      for (let pz = -fd * 0.5 + 1.2; pz < fd * 0.5; pz += 1.2) { addPost(-fw * 0.5, pz); addPost(fw * 0.5, pz); }
      const coopX = cx - 4.2, coopZ = cz, coopY = this.getTerrainHeight(coopX, coopZ);
      const coopSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.2, 3.3), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.95 }));
      coopSkirt.position.set(coopX, coopY - 0.9, coopZ);
      const coopBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.85, 3.2), new THREE.MeshStandardMaterial({ color: 0x4b7f52, roughness: 0.85 }));
      coopBody.position.set(coopX, coopY + 1.0, coopZ);
      const coopRoof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.35, 3.7), new THREE.MeshStandardMaterial({ color: 0xb93822, roughness: 0.6 }));
      coopRoof.position.set(coopX, coopY + 2.1, coopZ);
      cg.add(coopSkirt, coopBody, coopRoof);
      // 10 chú gà ta (trống, mái, gà con) có đầu/mào đỏ/mỏ cam/đuôi di chuyển tự nhiên trong rào!
      this.coopChickens3D = [];
    this.swayingGarden3D = [];
    this.yardDogs3D = [];
      const minX = cx - 1.5, maxX = cx + fw * 0.5 - 0.9;
      const minZ = cz - fd * 0.5 + 0.7, maxZ = cz + fd * 0.5 - 0.7;
      const chickDefs = [
        [0xffffff, 0xe5e7eb, 0xd97706, 1.05], [0xfbbf24, 0xd97706, 0x92400e, 0.95],
        [0xfffbeb, 0xfde68a, 0xb45309, 1.0],  [0xfef08a, 0xfacc15, 0xca8a04, 0.72],
        [0xd97706, 0x92400e, 0x7c2d12, 1.1],  [0xffffff, 0xd1d5db, 0x6b7280, 0.92],
        [0xfde047, 0xeab308, 0xa16207, 0.68], [0xf5f5f4, 0xd6d3d1, 0xb45309, 0.98],
        [0xf59e0b, 0xb45309, 0x78350f, 1.02], [0xfef3c7, 0xfcd34d, 0xd97706, 0.74],
      ];
      chickDefs.forEach(([bodyCol, wingCol, tailCol, sc], i) => {
        const ch = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.8 }));
        body.scale.set(1.25, 0.85, 0.82); body.position.y = 0.28;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.78 }));
        head.position.set(0.28, 0.48, 0);
        const comb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
        comb.position.set(0.29, 0.62, 0);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 5), new THREE.MeshStandardMaterial({ color: 0xf97316 }));
        beak.rotation.z = -Math.PI / 2; beak.position.set(0.45, 0.47, 0);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 5), new THREE.MeshStandardMaterial({ color: tailCol }));
        tail.rotation.z = 0.7; tail.position.set(-0.34, 0.42, 0);
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: wingCol }));
        wing.scale.set(1.1, 0.6, 1.3); wing.position.set(0, 0.3, 0);
        ch.add(body, wing, head, comb, beak, tail);
        ch.scale.setScalar(sc);
        const homeX = minX + ((i * 1.15) % Math.max(1, maxX - minX));
        const homeZ = minZ + (((i * 1.7) % 3) / 2.2) * (maxZ - minZ);
        ch.position.set(homeX, this.getTerrainHeight(homeX, homeZ) + 0.18, homeZ);
        cg.add(ch);
        this.coopChickens3D.push({
          mesh: ch, homeX, homeZ, minX, maxX, minZ, maxZ,
          phase: i * 1.37, spdX: 0.45 + (i % 4) * 0.14, spdZ: 0.62 + (i % 3) * 0.18,
          ampX: 1.8 + (i % 3) * 0.9, ampZ: 1.0 + (i % 2) * 0.5,
        });
      });
      this.farmRoot.add(cg);
    }

    // Luống vườn rau thật hơn: thành gỗ viền + 4 rãnh đất vồng + bụi rau lá xòe nhiều cánh + lung lay theo gió!
    this.swayingGarden3D = [];
    this.yardDogs3D = [];
    if (infra.vegetable_bed) {
      const vb = infra.vegetable_bed, cx = vb.center.x, cz = vb.center.z;
      const hx = vb.size.width * 0.5, hz = vb.size.depth * 0.5;
      const bedPoly = [[cx - hx, cz - hz], [cx + hx, cz - hz], [cx + hx, cz + hz], [cx - hx, cz + hz]];
      const vg = new THREE.Group();
      // Đặt nền vườn rau ở +0.48 (cao hơn mặt sân cỏ +0.42 & nền lô đất +0.28) để KHÔNG BAO GIỜ mất góc!
      const soilMesh = new THREE.Mesh(
        buildSlopedPolygonGeometry(bedPoly, (px, pz) => this.getTerrainHeight(px, pz), 1.8, 0.48),
        new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.96, side: THREE.DoubleSide })
      );
      vg.add(soilMesh);
      const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x85552d, roughness: 0.95, side: THREE.DoubleSide });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.88, side: THREE.DoubleSide });
      const curbMesh = new THREE.Mesh(
        buildSlopedRectCurbGeometry(cx, cz, hx, hz, (px, pz) => this.getTerrainHeight(px, pz), 0.22, 0.36, 0.66, 10),
        rimMat
      );
      vg.add(curbMesh);
      const leafMats = [
        new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x052e16, emissiveIntensity: 0.12, roughness: 0.74 }),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x052e16, emissiveIntensity: 0.12, roughness: 0.70 }),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x064e3b, emissiveIntensity: 0.10, roughness: 0.66 }),
      ];
      const innerLeafMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x064e3b, emissiveIntensity: 0.10, roughness: 0.62 });
      const heartMat = new THREE.MeshStandardMaterial({ color: 0xbef264, roughness: 0.56 });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.68 });
      const stemGeo = new THREE.CylinderGeometry(0.06, 0.085, 0.18, 6);
      const leafBladeGeo = new THREE.SphereGeometry(0.16, 6, 5);
      const heartGeo = new THREE.SphereGeometry(0.11, 6, 5);
      for (let r = 0; r < 4; r++) {
        const rz = cz - vb.size.depth * 0.34 + r * (vb.size.depth * 0.225);
        const rxA = cx - vb.size.width * 0.47, rxB = cx + vb.size.width * 0.47;
        const rPoly = [[rxA, rz - 0.46], [rxB, rz - 0.46], [rxB, rz + 0.46], [rxA, rz + 0.46]];
        const ridge = new THREE.Mesh(
          buildSlopedPolygonGeometry(rPoly, (px, pz) => this.getTerrainHeight(px, pz), 1.6, 0.56),
          ridgeMat
        );
        vg.add(ridge);
        for (let cl = 0; cl < 10; cl++) {
          const lx = cx - vb.size.width * 0.44 + cl * (vb.size.width * 0.098);
          const lz = rz + ((cl % 2 === 0 ? -1 : 1) * 0.04);
          const plant = new THREE.Group();
          // Đặt thẳng đứng hoàn toàn trên rãnh đất vồng (+0.56)
          plant.position.set(lx, this.getTerrainHeight(lx, lz) + 0.56, lz);
          const stem = new THREE.Mesh(stemGeo, stemMat);
          stem.position.y = 0.09;
          plant.add(stem);
          // Nhóm lá/nõn tách riêng quanh gốc thân (y=0.08): gốc bám chặt đất, chỉ phần lá phía trên lay nhẹ theo đợt gió!
          const crownPivot = new THREE.Group();
          crownPivot.position.y = 0.08;
          // 6 lá ngoài xòe chéo HƯỚNG LÊN (giống bụi cải xanh thật, không bị nằm bẹp/nghiêng!)
          for (let lfIdx = 0; lfIdx < 6; lfIdx++) {
            const ang = (lfIdx / 6) * Math.PI * 2 + (cl + r) * 0.38;
            const pv = new THREE.Group();
            pv.rotation.y = ang;
            const blade = new THREE.Mesh(leafBladeGeo, leafMats[(lfIdx + cl + r) % 3]);
            blade.scale.set(0.76, 1.52, 0.30);
            blade.position.set(0, 0.22, 0.14);
            blade.rotation.x = 0.58; // mở ra ~33° từ trục thẳng đứng -> tán cúp tươi hướng lên!
            pv.add(blade);
            crownPivot.add(pv);
          }
          // 4 lá non bên trong dựng đứng hơn ôm lấy nõn rau vàng chanh
          for (let inIdx = 0; inIdx < 4; inIdx++) {
            const ang = (inIdx / 4) * Math.PI * 2 + 0.42 + (cl % 3) * 0.25;
            const pv = new THREE.Group();
            pv.position.y = 0.03;
            pv.rotation.y = ang;
            const blade = new THREE.Mesh(leafBladeGeo, innerLeafMat);
            blade.scale.set(0.60, 1.24, 0.28);
            blade.position.set(0, 0.20, 0.08);
            blade.rotation.x = 0.28;
            pv.add(blade);
            crownPivot.add(pv);
          }
          const heart = new THREE.Mesh(heartGeo, heartMat);
          heart.scale.set(0.92, 1.05, 0.92);
          heart.position.y = 0.16;
          crownPivot.add(heart);
          plant.add(crownPivot);
          vg.add(plant);
          // Hiệu ứng gió tự nhiên: từng bụi rau lệch pha theo vị trí + nhịp gió đợt (gốc bám chặt mặt luống!)
          const jitter = ((cl * 7 + r * 13) % 11) * 0.07;
          this.swayingGarden3D.push({
            mesh: crownPivot,
            wx: lx,
            wz: lz,
            phase: lx * 0.62 + lz * 0.47 + r * 0.85 + jitter,
            amp: 0.064 + (cl % 3) * 0.011,
            speed: 1.65 + ((cl + r) % 4) * 0.16,
          });
        }
      }
      this.farmRoot.add(vg);
    }

    // Nhà ở XOAY DỌC 90° theo chiều kim đồng hồ (hiên & cửa hướng Tây ra đường đi chính, chuồng gà/rau phía Bắc, hoa phía Nam, WC phía Đông!)
    if (infra.house) {
      const hs = infra.house, gy = this.getTerrainHeight(hs.center.x, hs.center.z);
      const hw = hs.size.depth; // 17.0 (chiều dài dọc Bắc->Nam trong local X)
      const hd = hs.size.width; // 14.2 (chiều ngang Đông->Tây trong local Z)
      // Lấy cao độ cao nhất quanh cả 6 điểm biên nhà + hiên để nền nhà, hiên hồng & cột góc phía vườn rau LUÔN phẳng, không bị cỏ cắt chéo hay chênh vênh!
      const hCornerSamples = [
        [hs.center.x - hd * 0.5 - 3.8, hs.center.z - hw * 0.5],
        [hs.center.x + hd * 0.5,       hs.center.z - hw * 0.5],
        [hs.center.x - hd * 0.5 - 3.8, hs.center.z + hw * 0.5],
        [hs.center.x + hd * 0.5,       hs.center.z + hw * 0.5],
        [hs.center.x - hd * 0.5 - 3.8, hs.center.z],
        [hs.center.x,                  hs.center.z],
      ];
      const hMaxCorner = Math.max(...hCornerSamples.map(([px, pz]) => this.getTerrainHeight(px, pz)));
      const hg = new THREE.Group();
      hg.position.set(hs.center.x, Math.max(gy + 0.48, hMaxCorner + 0.34), hs.center.z);
      hg.rotation.y = -Math.PI / 2; // xoay dọc 90°: local +Z -> West (mặt đường), local +X -> South!

      // Bệ đá nền nhà + bệ hiên & góc rửa ăn sâu xuống dốc đồi (màu đá ấm tự nhiên, KHÔNG hở gầm!)
      const foundationMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.92 });
      const plinthTrimMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.65, 6.8, hd + 0.65), foundationMat);
      skirt.position.set(0, -3.38, 0);
      hg.add(skirt);

      // Nền hiên gạch hồng đào phía trước & góc rửa nước lát gạch xanh bên phải + móng đặc xuống đất
      const porchSkirt = new THREE.Mesh(new THREE.BoxGeometry(hw - 2.9, 6.6, 3.9), foundationMat);
      porchSkirt.position.set(-1.5, -3.30, hd * 0.5 + 1.9);
      const washSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.15, 6.6, 3.9), foundationMat);
      washSkirt.position.set(hw * 0.5 - 1.5, -3.30, hd * 0.5 + 1.9);
      // Len viền sáng chạy quanh mép trên móng hiên giúp hiên liền khối, sắc nét
      const porchTrim = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.12, 0.16, 4.02), plinthTrimMat);
      porchTrim.position.set(0.0, -0.06, hd * 0.5 + 1.94);
      // 2 bậc tam cấp trước hiên dẫn xuống bãi cỏ phía Tây
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 0.42), plinthTrimMat);
      step1.position.set(-3.2, -0.14, hd * 0.5 + 3.98);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 0.42), foundationMat);
      step2.position.set(-3.2, -0.44, hd * 0.5 + 4.36);
      hg.add(porchSkirt, washSkirt, porchTrim, step1, step2);

      // Nền hiên gạch hồng đào phía trước & góc rửa nước lát gạch xanh bên phải
      const porch = new THREE.Mesh(new THREE.BoxGeometry(hw - 3.0, 0.24, 3.8), new THREE.MeshStandardMaterial({ color: 0xf6c9ad, roughness: 0.78 }));
      porch.position.set(-1.5, 0.12, hd * 0.5 + 1.9);
      const washTile = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 3.8), new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.55 }));
      washTile.position.set(hw * 0.5 - 1.5, 0.125, hd * 0.5 + 1.9);
      const basin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.9), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));
      basin.position.set(hw * 0.5 - 1.1, 0.46, hd * 0.5 + 1.5);
      const basinWater = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.64), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2 }));
      basinWater.position.set(hw * 0.5 - 1.1, 0.69, hd * 0.5 + 1.5);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 6), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      faucet.position.set(hw * 0.5 - 1.1, 0.95, hd * 0.5 + 0.9);
      hg.add(porch, washTile, basin, basinWater, faucet);

      // Tường ngoài màu kem nhạt, khuyết hốc cửa hiên bên trái
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xede9e0, roughness: 0.78 });
      const floorTile = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.1, 0.28, hd - 0.1), new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.72 }));
      floorTile.position.y = 0.14; hg.add(floorTile);
      const backW = new THREE.Mesh(new THREE.BoxGeometry(hw, 3.3, 0.35), wallMat); backW.position.set(0, 1.65, -hd * 0.5 + 0.17);
      const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.3, hd), wallMat); rightW.position.set(hw * 0.5 - 0.17, 1.65, 0);
      const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.3, hd - 3.2), wallMat); leftW.position.set(-hw * 0.5 + 0.17, 1.65, -1.6);
      const frontW = new THREE.Mesh(new THREE.BoxGeometry(hw - 3.2, 3.3, 0.35), wallMat); frontW.position.set(1.6, 1.65, hd * 0.5 - 0.17);
      const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 0.18), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }));
      entryDoor.position.set(-hw * 0.5 + 1.6, 1.35, hd * 0.5 - 3.2);
      const entryFloor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 3.4), new THREE.MeshStandardMaterial({ color: 0xe7b697, roughness: 0.8 }));
      entryFloor.position.set(-hw * 0.5 + 1.6, 0.14, hd * 0.5 - 1.6);
      // 2 cửa sổ kính xanh khung nâu mặt trước
      const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21 });
      const winGlassMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x0c4a6e, roughness: 0.2 });
      const w1F = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.22), winFrameMat); w1F.position.set(-2.4, 1.9, hd * 0.5 - 0.05);
      const w1G = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.22, 0.26), winGlassMat); w1G.position.copy(w1F.position);
      const w2F = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 0.22), winFrameMat); w2F.position.set(2.9, 1.9, hd * 0.5 - 0.05);
      const w2G = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.3, 0.26), winGlassMat); w2G.position.copy(w2F.position);
      // Cột góc dày có đế đá ăn xuống nền hiên + dầm & trần kín khít (KHÔNG hở góc phía vườn rau!)
      const cornerPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.64), plinthTrimMat);
      cornerPlinth.position.set(-hw * 0.5 + 0.22, 0.18, hd * 0.5 - 0.22);
      const cornerPillar = new THREE.Mesh(new THREE.BoxGeometry(0.50, 3.65, 0.50), wallMat);
      cornerPillar.position.set(-hw * 0.5 + 0.22, 1.55, hd * 0.5 - 0.22);
      const lintelFront = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.78, 0.40), wallMat);
      lintelFront.position.set(-hw * 0.5 + 1.65, 2.95, hd * 0.5 - 0.20);
      const lintelSide = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.78, 3.45), wallMat);
      lintelSide.position.set(-hw * 0.5 + 0.20, 2.95, hd * 0.5 - 1.65);
      const recessCeil = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.30, 3.5), wallMat);
      recessCeil.position.set(-hw * 0.5 + 1.65, 3.22, hd * 0.5 - 1.65);
      const innerEntryWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.45, 3.35), wallMat);
      innerEntryWall.position.set(-hw * 0.5 + 3.2, 1.65, hd * 0.5 - 1.62);
      hg.add(backW, rightW, leftW, frontW, entryDoor, entryFloor, w1F, w1G, w2F, w2G, cornerPlinth, cornerPillar, lintelFront, lintelSide, recessCeil, innerEntryWall);

      // Đàn chó ta 4 con đặt TRỰC TIẾP trên tọa độ THẾ GIỚI (farmRoot) -> luôn đứng ĐÚNG TRÊN mặt sân cỏ (+0.44), KHÔNG chui xuống đất!
      this.yardDogs3D = [];
      const dogDefs = [
        // [coat, earCol, collarCol, sc, worldHomeX, worldHomeZ, phase, spd, ampX, ampZ]
        [0xd99242, 0x92400e, 0xef4444, 0.96, -18.9, 46.8, 0.0, 0.58, 0.72, 2.8],  // Chó Vàng
        [0x27272a, 0x111827, 0xfacc15, 0.90, -19.2, 51.4, 1.7, 0.52, 0.65, 2.6],  // Chó Mực
        [0xf5f5f4, 0x9a5b32, 0x3b82f6, 0.86, -18.8, 44.2, 3.2, 0.66, 0.62, 2.1],  // Chó Trắng đốm
        [0x9a5b32, 0x5c3a21, 0x10b981, 0.76, -19.3, 55.2, 4.7, 0.72, 0.60, 2.0],  // Chó con Nâu
      ];
      const darkNoseMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35 });
      const pawMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.85 });
      const bellMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.4, roughness: 0.35 });
      dogDefs.forEach(([coat, earCol, collarCol, sc, wx, wz, ph, spd, ampX, ampZ]) => {
        const dg = new THREE.Group();
        const coatMat = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.76 });
        const earMat = new THREE.MeshStandardMaterial({ color: earCol, roughness: 0.82 });
        // Thân bo tròn tự nhiên (thân giữa + vai + hông)
        const torso = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), coatMat);
        torso.scale.set(1.85, 0.92, 0.88);
        torso.position.set(0, 0.52, 0);
        const chest = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), coatMat);
        chest.scale.set(1.05, 1.0, 0.92);
        chest.position.set(0.32, 0.54, 0);
        const rump = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), coatMat);
        rump.scale.set(1.0, 0.95, 0.88);
        rump.position.set(-0.34, 0.52, 0);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.28, 8), coatMat);
        neck.position.set(0.46, 0.70, 0);
        neck.rotation.z = -0.35;
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 7, 12), new THREE.MeshStandardMaterial({ color: collarCol, roughness: 0.5 }));
        collar.position.set(0.47, 0.67, 0);
        collar.rotation.y = Math.PI / 2;
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 7), bellMat);
        bell.position.set(0.60, 0.57, 0);
        // Đầu tròn + mõm thon + mũi đen + 2 mắt đen + tai cụp mềm mại
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 9), coatMat);
        head.scale.set(1.08, 0.96, 0.96);
        head.position.set(0.59, 0.84, 0);
        const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.24, 8), coatMat);
        snout.rotation.z = -Math.PI / 2;
        snout.position.set(0.79, 0.79, 0);
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 7), darkNoseMat);
        nose.position.set(0.91, 0.81, 0);
        const eyeGeo = new THREE.SphereGeometry(0.028, 6, 6);
        const eyeL = new THREE.Mesh(eyeGeo, darkNoseMat); eyeL.position.set(0.75, 0.89, -0.09);
        const eyeR = new THREE.Mesh(eyeGeo, darkNoseMat); eyeR.position.set(0.75, 0.89,  0.09);
        const earGeo = new THREE.SphereGeometry(0.095, 7, 7);
        const earL = new THREE.Mesh(earGeo, earMat);
        earL.scale.set(0.72, 1.45, 0.45);
        earL.position.set(0.51, 0.90, -0.19);
        earL.rotation.set(0.32, 0, 0.22);
        const earR = new THREE.Mesh(earGeo, earMat);
        earR.scale.set(0.72, 1.45, 0.45);
        earR.position.set(0.51, 0.90, 0.19);
        earR.rotation.set(-0.32, 0, 0.22);
        // Đuôi cong vẫy quanh gốc
        const tailPivot = new THREE.Group();
        tailPivot.position.set(-0.52, 0.62, 0);
        const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.056, 0.30, 7), coatMat);
        tailSeg1.position.set(-0.10, 0.12, 0); tailSeg1.rotation.z = 0.68;
        const tailSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.038, 0.22, 7), earMat);
        tailSeg2.position.set(-0.20, 0.29, 0); tailSeg2.rotation.z = 0.25;
        tailPivot.add(tailSeg1, tailSeg2);
        // 4 chân thon bo tròn có bàn chân sẫm
        const legs = [];
        [[0.30, -0.14], [0.30, 0.14], [-0.30, -0.14], [-0.30, 0.14]].forEach(([lx, lz]) => {
          const lg = new THREE.Group();
          lg.position.set(lx, 0.40, lz);
          const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.34, 7), coatMat);
          shin.position.y = -0.17;
          const paw = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 6), pawMat);
          paw.scale.set(1.25, 0.65, 0.95);
          paw.position.set(0.03, -0.35, 0);
          lg.add(shin, paw);
          legs.push(lg);
        });
        dg.add(torso, chest, rump, neck, collar, bell, head, snout, nose, eyeL, eyeR, earL, earR, tailPivot, ...legs);
        dg.scale.setScalar(sc);
        dg.position.set(wx, this.getTerrainHeight(wx, wz) + 0.44, wz);
        this.farmRoot.add(dg);
        this.yardDogs3D.push({
          mesh: dg, tail: tailPivot, legs,
          wx, wz, ph, spd, ampX, ampZ,
          minX: -20.1, maxX: -18.0, minZ: 42.2, maxZ: 58.2,
        });
      });

      // Nội thất chi tiết (hiển thị khi bật "🏠 Nội thất" xem xuyên mái!)
      const ig = new THREE.Group();
      ig.visible = !!this.houseCutaway;
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.8 });
      const dTable = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 2.8), woodMat); dTable.position.set(-5.6, 0.65, -2.0);
      const tvCab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 1.1), new THREE.MeshStandardMaterial({ color: 0x6b3a1e })); tvCab.position.set(-1.5, 0.65, -4.8);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.7, 3.6), new THREE.MeshStandardMaterial({ color: 0x86efac })); bed.position.set(2.1, 0.55, -3.5);
      const pillow1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.8), new THREE.MeshStandardMaterial({ color: 0xffffff })); pillow1.position.set(1.4, 1.0, -4.8);
      const pillow2 = pillow1.clone(); pillow2.position.x = 2.8;
      const kitchen = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 1.0), new THREE.MeshStandardMaterial({ color: 0xb45309 })); kitchen.position.set(-1.2, 0.62, 5.4);
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 1.1), new THREE.MeshStandardMaterial({ color: 0xcbd5e1 })); fridge.position.set(0.3, 1.15, 2.4);
      const bathFloor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.26, hd - 0.6), new THREE.MeshStandardMaterial({ color: 0xbae6fd })); bathFloor.position.set(hw * 0.5 - 1.6, 0.14, 0);
      const innerDiv = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.4, hd - 2.0), wallMat); innerDiv.position.set(4.5, 1.2, 0.5);
      const bedDoor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.18), new THREE.MeshStandardMaterial({ color: 0x2563eb })); bedDoor.position.set(4.1, 1.1, -3.2);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 1.0), new THREE.MeshStandardMaterial({ color: 0xf97316 })); desk.position.set(2.8, 0.62, 5.4);
      ig.add(bathFloor, innerDiv, bedDoor, dTable, tvCab, bed, pillow1, pillow2, kitchen, fridge, desk);
      this.houseInteriorGroup3D = ig;
      hg.add(ig);

      // Mái tôn/ngói đỏ cam có gân dọc + vát đầu hồi bên phải (ẩn khi bật xem nội thất!)
      const rg = new THREE.Group();
      rg.visible = !this.houseCutaway;
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.52 });
      const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.56 });
      const slopeF = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.8, 0.24, hd * 0.62), roofMat);
      slopeF.position.set(0, 4.45, hd * 0.26); slopeF.rotation.x = 0.42;
      const slopeB = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.8, 0.24, hd * 0.62), roofDarkMat);
      slopeB.position.set(0, 4.45, -hd * 0.26); slopeB.rotation.x = -0.42;
      rg.add(slopeF, slopeB);
      // Các đường gân tôn dọc trên mái trước & sau
      for (let rx = -hw * 0.46; rx <= hw * 0.14; rx += 1.05) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, hd * 0.62), roofDarkMat);
        rib.position.set(rx, 4.5, hd * 0.26); rib.rotation.x = 0.42;
        rg.add(rib);
      }
      this.houseRoofGroup3D = rg;
      hg.add(rg);
      this.farmRoot.add(hg);
    }

    // Luống vườn hoa thật hơn: viền gỗ + rãnh đất vồng + thân xanh + 5 cánh hoa xòe + nhụy vàng + lung lay theo gió!
    if (infra.flower_bed) {
      const fb = infra.flower_bed, cx = fb.center.x, cz = fb.center.z;
      const hx = fb.size.width * 0.5, hz = fb.size.depth * 0.5;
      const fPoly = [[cx - hx, cz - hz], [cx + hx, cz - hz], [cx + hx, cz + hz], [cx - hx, cz + hz]];
      const fg = new THREE.Group();
      const soil = new THREE.Mesh(
        buildSlopedPolygonGeometry(fPoly, (px, pz) => this.getTerrainHeight(px, pz), 1.8, 0.48),
        new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.96, side: THREE.DoubleSide })
      );
      fg.add(soil);
      const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x85552d, roughness: 0.95, side: THREE.DoubleSide });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.88, side: THREE.DoubleSide });
      const curbMesh = new THREE.Mesh(
        buildSlopedRectCurbGeometry(cx, cz, hx, hz, (px, pz) => this.getTerrainHeight(px, pz), 0.22, 0.36, 0.66, 10),
        rimMat
      );
      fg.add(curbMesh);
      const fCols = [0xef4444, 0xfacc15, 0xf472b6];
      const petalMats = fCols.map(col => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.14, roughness: 0.55 }));
      const centerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.25, roughness: 0.5 });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
      const baseLeafGeo = new THREE.SphereGeometry(0.18, 5, 4);
      const stemGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.52, 5);
      const petalGeo = new THREE.SphereGeometry(0.14, 6, 4);
      const centerGeo = new THREE.SphereGeometry(0.095, 6, 5);
      for (let r = 0; r < 4; r++) {
        const rz = cz - fb.size.depth * 0.33 + r * (fb.size.depth * 0.22);
        const rxA = cx - fb.size.width * 0.47, rxB = cx + fb.size.width * 0.47;
        const rPoly = [[rxA, rz - 0.42], [rxB, rz - 0.42], [rxB, rz + 0.42], [rxA, rz + 0.42]];
        const ridge = new THREE.Mesh(
          buildSlopedPolygonGeometry(rPoly, (px, pz) => this.getTerrainHeight(px, pz), 1.6, 0.56),
          ridgeMat
        );
        fg.add(ridge);
        for (let cl = 0; cl < 9; cl++) {
          const fx = cx - fb.size.width * 0.42 + cl * (fb.size.width * 0.105);
          const fz = rz + ((cl % 2 === 0 ? 1 : -1) * 0.04);
          const clump = new THREE.Group();
          clump.position.set(fx, this.getTerrainHeight(fx, fz) + 0.56, fz);
          for (let b = 0; b < 3; b++) {
            const ba = (b / 3) * Math.PI * 2 + cl * 0.4;
            const bl = new THREE.Mesh(baseLeafGeo, stemMat);
            bl.scale.set(1.2, 0.36, 0.65);
            bl.position.set(Math.cos(ba) * 0.16, 0.08, Math.sin(ba) * 0.16);
            bl.rotation.y = -ba;
            clump.add(bl);
          }
          const stem = new THREE.Mesh(stemGeo, stemMat);
          stem.position.y = 0.26;
          clump.add(stem);
          const headY = 0.54 + ((cl + r) % 3) * 0.05;
          const pMat = petalMats[(r + cl) % 3];
          for (let p = 0; p < 5; p++) {
            const pa = (p / 5) * Math.PI * 2;
            const petal = new THREE.Mesh(petalGeo, pMat);
            petal.scale.set(1.15, 0.35, 0.72);
            petal.position.set(Math.cos(pa) * 0.16, headY, Math.sin(pa) * 0.16);
            petal.rotation.set(0.2 * Math.sin(pa), -pa, -0.2 * Math.cos(pa));
            clump.add(petal);
          }
          const ctr = new THREE.Mesh(centerGeo, centerMat);
          ctr.position.y = headY + 0.05;
          ctr.scale.set(1, 0.62, 1);
          clump.add(ctr);
          fg.add(clump);
          this.swayingGarden3D.push({ mesh: clump, phase: fx * 0.52 + fz * 0.42 + r * 0.7, amp: 0.068, speed: 2.4 });
        }
      }
      this.farmRoot.add(fg);
    }

    // WC ngoài nhỏ gắn phía sau góc phải Nhà ở (có chân móng sâu!)
    if (infra.wc) {
      const wc = infra.wc, gy = this.getTerrainHeight(wc.center.x, wc.center.z);
      const wg = new THREE.Group(); wg.position.set(wc.center.x, gy + 0.35, wc.center.z);
      const wSk = new THREE.Mesh(new THREE.BoxGeometry(wc.size.width + 0.2, 2.8, wc.size.depth + 0.2), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.94 }));
      wSk.position.y = -1.3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(wc.size.width, 2.5, wc.size.depth), new THREE.MeshStandardMaterial({ color: 0xede9e0, roughness: 0.72 }));
      b.position.y = 1.25;
      const rf = new THREE.Mesh(new THREE.BoxGeometry(wc.size.width + 0.35, 0.32, wc.size.depth + 0.35), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }));
      rf.position.y = 2.65;
      wg.add(wSk, b, rf); this.farmRoot.add(wg);
    }

    // Giữ lại Giếng nước có mái che phía trước góc phải sân nhà!
    if (infra.well) {
      const wl = infra.well, gy = this.getTerrainHeight(wl.center.x, wl.center.z);
      const wlg = new THREE.Group(); wlg.position.set(wl.center.x, gy + 0.35, wl.center.z);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(wl.radius || 2.3, (wl.radius || 2.3) + 0.25, 1.4, 18), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }));
      ring.position.y = 0.7;
      const wat = new THREE.Mesh(new THREE.CircleGeometry((wl.radius || 2.3) * 0.72, 16), new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x082f49, roughness: 0.18 }));
      wat.rotation.x = -Math.PI / 2; wat.position.y = 1.42;
      const postMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.6, 6), postMat);
      pL.position.set(-(wl.radius || 2.3) * 0.78, 2.4, 0);
      const pR = pL.clone(); pR.position.x = (wl.radius || 2.3) * 0.78;
      const bar = new THREE.Mesh(new THREE.BoxGeometry((wl.radius || 2.3) * 1.9, 0.22, 0.22), postMat);
      bar.position.y = 3.65;
      const cap = new THREE.Mesh(new THREE.ConeGeometry((wl.radius || 2.3) * 1.15, 1.15, 4), new THREE.MeshStandardMaterial({ color: 0xb93822, roughness: 0.65 }));
      cap.position.y = 4.35; cap.rotation.y = Math.PI / 4;
      wlg.add(ring, wat, pL, pR, bar, cap); this.farmRoot.add(wlg);
    }

    // Cổng chính thực tế: cổng sắt nhỏ nông trại (2 cọc sắt mảnh + 2 cánh lưới/song sắt mở nhẹ, không trụ đá/biển hiệu)
    if (infra.main_gate) {
      const g = infra.main_gate;
      const gy = this.getTerrainHeight(g.center.x, g.center.z);
      const gateGroup = new THREE.Group();
      gateGroup.position.set(g.center.x, gy, g.center.z);
      gateGroup.rotation.y = g.rot_y || 0;

      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 });
      const greenPaintMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5, metalness: 0.35 });

      // 2 cọc sắt ống tròn mảnh cắm đất (không trụ đá to)
      [-2.9, 2.9].forEach(px => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.35, 8), postMat);
        post.position.set(px, 1.17, 0);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), postMat);
        cap.position.set(px, 2.38, 0);
        gateGroup.add(post, cap);
      });

      // 2 cánh cổng sắt song dọc thấp (rộng vừa đủ xe máy/xe ba gác vào vườn, mở hờ)
      const makeIronLeaf = (side) => {
        const leaf = new THREE.Group();
        leaf.position.set(side * 2.85, 0, 0);
        leaf.rotation.y = side < 0 ? 0.55 : -0.75; // mở chéo tự nhiên
        const dir = side < 0 ? 1 : -1;
        const w = 2.65;
        // Khung ngang trên / giữa / dưới
        [0.42, 1.12, 1.85].forEach(yh => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.08), greenPaintMat);
          bar.position.set(dir * w * 0.5, yh, 0);
          leaf.add(bar);
        });
        // Thanh đứng đầu ngoài & song sắt dọc thưa
        for (let i = 0; i <= 6; i++) {
          const rx = dir * (i / 6) * w;
          const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.06), i === 6 ? greenPaintMat : ironMat);
          rod.position.set(rx, 1.14, 0);
          leaf.add(rod);
        }
        return leaf;
      };
      gateGroup.add(makeIronLeaf(-1), makeIronLeaf(1));

      this.farmRoot.add(gateGroup);
    }
  }

  buildGpsHtmlMarkers(vertices27) {
    vertices27.forEach(v => {
      const el = document.createElement('div');
      el.className = 'label-3d-vertex';
      el.textContent = String(v.id);
      el.title = `Mốc ${v.id} • Cao độ ~${Math.round(this.terrainConfig.base_elevation_m + this.getTerrainHeight(v.x, v.z))}m (${v.note || ''})`;
      this.labelsLayer.appendChild(el);
      this.gpsMarkerEls.push({ el, pos3D: new THREE.Vector3(v.x, this.getTerrainHeight(v.x, v.z) + 3.0, v.z) });
    });
    this.setGpsMarkersVisible(this.showGpsMarkers);
  }

  buildGpsSurvey3D(vertices27) {
    this.gpsGroup3D = new THREE.Group();
    const pinGeo = new THREE.CylinderGeometry(0.32, 0.32, 2.2, 6);
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    vertices27.forEach(v => {
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(v.x, this.getTerrainHeight(v.x, v.z) + 1.1, v.z);
      this.gpsGroup3D.add(pin);
    });
    this.gpsGroup3D.visible = this.showGpsMarkers;
    this.farmRoot.add(this.gpsGroup3D);
  }

  createOrUpdatePlotLabel(plot, centroid, groundY) {
    const el = document.createElement('div');
    el.className = 'label-3d-plot';
    el.dataset.plotId = plot.id;
    const elev = Math.round(plot.elevation_m || (this.terrainConfig.base_elevation_m + groundY));
    const pepperTotal = (plot.plot_rows || []).reduce((s, r) => s + Number(r.pepper_count || 0), 0);
    const pepperBadge = pepperTotal > 0 ? ` • 🌶️ ${pepperTotal} tiêu` : '';
    el.innerHTML = `
      <div class="lbl-top">
        <span class="status-dot ${plot.status}"></span>
        <span>${plot.name}</span>
      </div>
      <div class="lbl-sub">${plot.area_ha} ha • ${plot.tree_count} cây${pepperBadge} • ${elev}m (dốc ${plot.slope_percent || 11}%)</div>
    `;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (window.__tpIrrActiveTool && window.__tpIrrActiveTool !== 'SELECT') return;
      this.selectPlot(plot.id, true);
    });
    this.labelsLayer.appendChild(el);
    this.plotLabelEls.set(plot.id, {
      el,
      pos3D: new THREE.Vector3(centroid.x, groundY + 7.2, centroid.z),
    });
  }

  createInfraLabel(text, pos3D, kind = 'default', isHtml = false, onClick = null) {
    const el = document.createElement('div');
    el.className = 'label-3d-infra';
    if (onClick) {
      el.style.pointerEvents = 'auto';
      el.style.cursor = 'pointer';
      el.title = 'Bấm để sửa, di chuyển hoặc xóa cây này';
      el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    }
    if (kind === 'gate') {
      el.style.background = 'rgba(20, 83, 45, 0.92)';
      el.style.borderColor = '#4ade80';
      el.style.color = '#dcfce7';
    } else if (kind === 'sold') {
      el.style.background = 'rgba(69, 10, 10, 0.9)';
      el.style.borderColor = '#f87171';
      el.style.color = '#fecaca';
    } else if (kind === 'areca') {
      el.style.background = 'rgba(15, 38, 25, 0.9)';
      el.style.borderColor = '#22c55e';
      el.style.color = '#bbf7d0';
    } else if (kind === 'special') {
      el.style.background = 'rgba(66, 32, 6, 0.92)';
      el.style.borderColor = '#f59e0b';
      el.style.color = '#fef3c7';
    } else if (kind === 'pinned') {
      el.style.background = 'rgba(6, 78, 59, 0.94)';
      el.style.borderColor = '#fbbf24';
      el.style.color = '#fef3c7';
      el.style.fontWeight = '700';
    }
    if (isHtml) el.innerHTML = text;
    else el.textContent = text;
    this.labelsLayer.appendChild(el);
    this.infraLabelEls.push({ el, pos3D });
  }

  buildWalkWaypoints3D(paths) {
    this.walkWaypoints = [];
    this.walkWaypointMeshes = [];
    this.walkWaypointsGroup = new THREE.Group();

    // Tuyến dẫn đường liên hoàn khớp bản vẽ mới: Ngoài cổng -> Cổng sắt -> Nhà ở/Kho -> Hàng cau -> Ngã 3 Ao 1 -> Ao 1 & Ao 2 -> Ngã 3 Ao 2 -> Đỉnh đồi
    this.mainTourRoute = [
      { x: -26.0, z: 108.0, name: 'Ngoài cổng sắt vào vườn' },
      { x: -26.0, z: 96.0,  name: 'Cổng sắt chính' },
      { x: -26.0, z: 74.0,  name: 'Đường lên Khu nhà ở' },
      { x: -26.0, z: 50.0,  name: 'Trước mặt tiền Nhà ở' },
      { x: -24.5, z: 24.5,  name: 'Ngang Nhà kho & Hàng cau' },
      { x: -23.0, z: 6.0,   name: 'Dọc hàng cau' },
      { x: -22.0, z: -6.0,  name: 'Ngã 3 Ao 1' },
      { x: -6.0,  z: -6.6,  name: 'Đang đi dưới Ao 1' },
      { x: 10.0,  z: -7.2,  name: 'Đang đi giữa Ao 1 & Ao 2' },
      { x: 24.0,  z: -8.0,  name: 'Ngã 3 Ao 2' },
      { x: 24.0,  z: -26.0, name: 'Cạnh phải Ao 2' },
      { x: 21.0,  z: -50.0, name: 'Đường Đông lên Khu cà trung' },
      { x: 18.0,  z: -74.0, name: 'Đỉnh Đông Khu cà trung' },
    ];
    this.tourIndex = 0;

    const makeArrowGeo = () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.52);
      s.lineTo(-0.42, -0.32);
      s.lineTo(0, -0.10);
      s.lineTo(0.42, -0.32);
      s.closePath();
      const g = new THREE.ShapeGeometry(s);
      g.rotateX(-Math.PI / 2);
      return g;
    };
    const arrowGeo = makeArrowGeo();
    const discGeo = new THREE.RingGeometry(0.54, 0.78, 24);
    discGeo.rotateX(-Math.PI / 2);

    paths.forEach(path => {
      const pts = path.points_xz || [];
      if (pts.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const totalLen = curve.getLength();
      const steps = Math.max(2, Math.floor(totalLen / 16.5));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = curve.getPoint(t);
        if (this.walkWaypoints.some(existing => Math.hypot(existing.x - p.x, existing.z - p.z) < 11.0)) {
          continue;
        }
        const tangent = curve.getTangent(t).normalize();
        const yaw = Math.atan2(-tangent.x, -tangent.z);
        const gy = this.getTerrainHeight(p.x, p.z) + 0.18;

        const wp = { x: p.x, z: p.z, yaw, pathName: path.name || 'Lối đi nội bộ', pathId: path.id };
        this.walkWaypoints.push(wp);

        const g = new THREE.Group();
        g.position.set(p.x, gy, p.z);
        g.rotation.y = yaw;
        g.userData = { wx: p.x, wz: p.z, isJunction: false };

        const disc = new THREE.Mesh(
          discGeo,
          new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthTest: true })
        );
        const arrow = new THREE.Mesh(
          arrowGeo,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthTest: true })
        );
        arrow.position.y = 0.04;
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.4, 0.8, 10),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
        );
        hitMesh.userData = { type: 'WALK_WP', wp };
        this.walkWaypointMeshes.push(hitMesh);

        g.add(disc, arrow, hitMesh);
        this.walkWaypointsGroup.add(g);
      }
    });

    // Vòng chỉ hướng màu vàng gọn gàng tại 2 NGÃ BA chính khớp bản vẽ mới
    this.junctionDefs = [
      {
        key: 'J_AO1',
        name: 'Ngã 3 Ao 1',
        x: -22.0,
        z: -6.0,
        exits: [
          { label: '➡ Qua Ao 1 & Ao 2', x: -4.0, z: -6.5, yaw: Math.atan2(-1, 0.04), name: 'Đường ngang dưới Ao 1 & Ao 2', tourIdx: 7 },
          { label: '⬆ Lên Vườn cà trung', x: -22.0, z: -25.0, yaw: 0, name: 'Trục chính lên Vườn cà trung' },
          { label: '⬇ Về Nhà kho / Cổng sắt', x: -24.0, z: 14.0, yaw: Math.PI, name: 'Quay về Nhà kho & Cổng sắt', tourIdx: 4 },
        ],
      },
      {
        key: 'J_AO2',
        name: 'Ngã 3 Ao 2',
        x: 24.0,
        z: -8.0,
        exits: [
          { label: '⬆ Lên cạnh phải Ao 2', x: 24.0, z: -26.0, yaw: 0, name: 'Đường Đông cạnh phải Ao 2', tourIdx: 10 },
          { label: '➡ Đi tiếp phía Đông', x: 43.0, z: -9.0, yaw: Math.atan2(-1, 0.05), name: 'Nhánh Đông Khu cà nhỏ' },
          { label: '⬅ Quay lại Ao 1', x: 5.0, z: -7.0, yaw: Math.atan2(1, -0.05), name: 'Quay lại ngang Ao 1', tourIdx: 8 },
        ],
      },
    ];

    this.junctionDefs.forEach(j => {
      const gy = this.getTerrainHeight(j.x, j.z) + 0.22;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.32, 28),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthTest: true })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(j.x, gy, j.z);
      ring.userData = { wx: j.x, wz: j.z, isJunction: true };
      this.walkWaypointsGroup.add(ring);

      j.exits.forEach(ex => {
        const dx = ex.x - j.x;
        const dz = ex.z - j.z;
        const len = Math.hypot(dx, dz) || 1;
        const ax = j.x + (dx / len) * 3.2;
        const az = j.z + (dz / len) * 3.2;
        const ay = this.getTerrainHeight(ax, az) + 0.24;
        const ag = new THREE.Group();
        ag.position.set(ax, ay, az);
        ag.rotation.y = ex.yaw;
        ag.userData = { wx: ax, wz: az, isJunction: true };

        const aDisc = new THREE.Mesh(
          discGeo,
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: true })
        );
        const aTip = new THREE.Mesh(
          arrowGeo,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, side: THREE.DoubleSide, depthTest: true })
        );
        aTip.position.y = 0.05;
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.5, 1.0, 10),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
        );
        hitMesh.userData = { type: 'WALK_WP', wp: { x: ex.x, z: ex.z, yaw: ex.yaw, pathName: ex.name, tourIdx: ex.tourIdx } };
        this.walkWaypointMeshes.push(hitMesh);

        ag.add(aDisc, aTip, hitMesh);
        this.walkWaypointsGroup.add(ag);
      });
    });

    this.walkWaypointsGroup.visible = this.walkMode;
    this.farmRoot.add(this.walkWaypointsGroup);
  }

  stepAlongTour(delta = 1) {
    if (!this.mainTourRoute?.length) return;
    if (!this.walkMode) {
      this.walkMode = true;
      this.viewMode = 'WALK';
      if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = true;
      if (this.controls) this.controls.enabled = false;
      this.onModeChange('WALK', this.activeRowInfo);
    }
    const maxIdx = this.mainTourRoute.length - 1;
    const nextIdx = Math.max(0, Math.min(maxIdx, (this.tourIndex || 0) + delta));
    this.tourIndex = nextIdx;
    const curr = this.mainTourRoute[nextIdx];
    const lookTarget = this.mainTourRoute[Math.min(maxIdx, nextIdx + (delta >= 0 ? 1 : 0))];
    const yaw = (curr.x === lookTarget.x && curr.z === lookTarget.z)
      ? this.walkYaw
      : Math.atan2(-(lookTarget.x - curr.x), -(lookTarget.z - curr.z));
    this.moveWalkCameraSmooth(curr.x, curr.z, yaw, -0.02, `${curr.name} (${nextIdx + 1}/${maxIdx + 1})`);
  }

  getRowSegmentInPlot(plot, rowNumber) {
    const poly = plot?.polygon_xz || [];
    if (poly.length < 3) return null;
    const totalRows = Math.max(1, Number(plot.row_count || (plot.plot_rows || []).length || 1));
    const clampedRow = Math.max(1, Math.min(totalRows, Number(rowNumber || 1)));
    const isHorizontal = (plot.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }

    const t = totalRows === 1 ? 0.5 : (clampedRow - 0.5) / totalRows;
    const targetVal = isHorizontal
      ? minZ + (maxZ - minZ) * (0.06 + t * 0.88)
      : minX + (maxX - minX) * (0.06 + t * 0.88);

    // Tìm 2 giao điểm biên đa giác để đặt dải hành lang hàng cây đúng sát bên trong lô
    const cuts = [];
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % poly.length];
      if (isHorizontal) {
        if ((z1 <= targetVal && z2 > targetVal) || (z2 <= targetVal && z1 > targetVal)) {
          const frac = (targetVal - z1) / ((z2 - z1) || 1e-9);
          cuts.push(x1 + frac * (x2 - x1));
        }
      } else {
        if ((x1 <= targetVal && x2 > targetVal) || (x2 <= targetVal && x1 > targetVal)) {
          const frac = (targetVal - x1) / ((x2 - x1) || 1e-9);
          cuts.push(z1 + frac * (z2 - z1));
        }
      }
    }
    cuts.sort((a, b) => a - b);
    let a = cuts.length >= 2 ? cuts[0] : (isHorizontal ? minX + 4 : minZ + 4);
    let b = cuts.length >= 2 ? cuts[cuts.length - 1] : (isHorizontal ? maxX - 4 : maxZ - 4);
    if (b - a > 8) { a += 2.5; b -= 2.5; }

    const startXZ = isHorizontal ? [a, targetVal] : [targetVal, a];
    const endXZ = isHorizontal ? [b, targetVal] : [targetVal, b];
    const midXZ = [(startXZ[0] + endXZ[0]) * 0.5, (startXZ[1] + endXZ[1]) * 0.5];
    return { startXZ, endXZ, midXZ, isHorizontal, rowNumber: clampedRow, totalRows };
  }

  highlightTreeRow3D(plotId, rowNumber) {
    if (this.rowHighlightGroup && this.farmRoot) {
      this.rowHighlightGroup.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      this.farmRoot.remove(this.rowHighlightGroup);
      this.rowHighlightGroup = null;
    }
    if (this.rowLabelEl) {
      this.rowLabelEl.remove();
      this.rowLabelEl = null;
    }

    const plot = this.plotsDataMap.get(plotId);
    if (!plot || !this.farmRoot) return null;
    const seg = this.getRowSegmentInPlot(plot, rowNumber);
    if (!seg) return null;

    this.rowHighlightGroup = new THREE.Group();
    const samples = 18;
    const linePts = [];
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const x = seg.startXZ[0] + (seg.endXZ[0] - seg.startXZ[0]) * f;
      const z = seg.startXZ[1] + (seg.endXZ[1] - seg.startXZ[1]) * f;
      linePts.push(new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.95, z));
    }

    // Dải ánh sáng xanh ngọc chạy dọc hàng cây đang xem
    const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(linePts), 24, 0.55, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72 });
    this.rowHighlightGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.3, 4.2, 10),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.85 })
    );
    const midY = this.getTerrainHeight(seg.midXZ[0], seg.midXZ[1]);
    beacon.position.set(seg.midXZ[0], midY + 2.4, seg.midXZ[1]);
    this.rowHighlightGroup.add(beacon);

    this.farmRoot.add(this.rowHighlightGroup);

    const rowData = (plot.plot_rows || []).find(r => Number(r.row_number) === seg.rowNumber) || {};
    const parts = [];
    if (rowData.coffee_count) parts.push(`☕ ${rowData.coffee_count} cà phê`);
    if (rowData.pepper_count) parts.push(`🌶️ ${rowData.pepper_count} tiêu`);
    if (rowData.durian_count) parts.push(`🌳 ${rowData.durian_count} SR`);
    if (rowData.areca_count) parts.push(`🌴 ${rowData.areca_count} cau`);
    if (rowData.other_fruit_count) parts.push(`🍊 ${rowData.other_fruit_count} khác`);

    if (this.labelsLayer) {
      const el = document.createElement('div');
      el.className = 'label-3d-row-active';
      el.textContent = `🌿 ${plot.code} • Hàng ${seg.rowNumber}/${seg.totalRows}${parts.length ? ' — ' + parts.join(' • ') : ''}`;
      this.labelsLayer.appendChild(el);
      this.rowLabelEl = el;
      this.rowLabelPos3D = new THREE.Vector3(seg.midXZ[0], midY + 6.8, seg.midXZ[1]);
    }
    return seg;
  }

  goToTreeRow(plotId, rowNumber) {
    const plot = this.plotsDataMap.get(plotId);
    if (!plot) return;
    this.activeRowInfo = { plotId, rowNumber: Number(rowNumber || 1) };
    const seg = this.highlightTreeRow3D(plotId, rowNumber);
    if (!seg) return;

    this.walkMode = false;
    this.viewMode = 'ROW';
    if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = false;
    if (this.controls) this.controls.enabled = true;
    this.onModeChange('ROW', this.activeRowInfo);

    const [sx, sz] = seg.startXZ;
    const [ex, ez] = seg.endXZ;
    const [mx, mz] = seg.midXZ;
    const dirX = ex - sx;
    const dirZ = ez - sz;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;

    // Đặt camera thấp ngay đầu lối vào hàng cây nhìn dọc hết chiều dài hàng
    const camX = sx - nx * 12;
    const camZ = sz - nz * 12;
    const camY = this.getTerrainHeight(camX, camZ) + 12.5;
    const tgtY = this.getTerrainHeight(mx, mz) + 2.2;

    if (this.webglReady) {
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
      this.tweenCamera(new THREE.Vector3(camX, camY, camZ), new THREE.Vector3(mx, tgtY, mz));
    } else {
      this.fbCamera.targetPanX = mx * 0.65;
      this.fbCamera.targetPanZ = mz * 0.65;
      this.fbCamera.targetZoom = 1.65;
      this.fbCamera.targetPitch = 0.52;
    }

    const elev = Math.round(this.terrainConfig.base_elevation_m + this.getTerrainHeight(mx, mz));
    this.onWalkMeta(`Đang xem ${plot.name} • Hàng ${seg.rowNumber}/${seg.totalRows} • Cao độ ${elev}m • Dùng ◀/▶ đổi hàng`);
    this.exposeState();
  }

  startWalkMode() {
    this.walkMode = true;
    this.viewMode = 'WALK';
    this.cameraAnim = null;
    this.walkAnim = null;
    this.walkKeys = {};
    if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = false;
    if (this.controls) this.controls.enabled = false;
    this.onModeChange('WALK', this.activeRowInfo);
    this.exposeState();
  }

  stopWalkMode(resetCamera = true) {
    this.walkMode = false;
    this.walkAnim = null;
    this.walkKeys = {};
    this.activeRowInfo = null;
    if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = false;
    if (this.rowHighlightGroup && this.farmRoot) {
      this.rowHighlightGroup.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      this.farmRoot.remove(this.rowHighlightGroup);
      this.rowHighlightGroup = null;
    }
    if (this.rowLabelEl) {
      this.rowLabelEl.remove();
      this.rowLabelEl = null;
    }
    if (this.controls) this.controls.enabled = true;
    if (this.camera && this.webglReady) {
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
    }
    this.onModeChange('ORBIT', null);
    if (resetCamera) this.setViewMode('DEFAULT');
    this.exposeState();
  }

  jumpToWalkSpot(spotKey = 'GATE') {
    const spots = {
      GATE:  { x: 6.5,   z: 78.0,  yaw: 0.36,  pitch: 0.02, name: 'Cổng chính dẫn lên Nhà kho' },
      ARECA: { x: -14.5, z: 11.0,  yaw: 0.36,  pitch: 0.02, name: 'Lối đi chính dọc hàng cau (hướng lên Ngã 3 Ao 1)' },
      PONDS: { x: -24.5, z: -14.5, yaw: Math.atan2(-(13.5 - (-24.5)), -(-23.5 - (-14.5))), pitch: -0.02, name: 'Ngã 3 Ao 1 (đã rẽ phải hướng qua Ao 1 & Ao 2)' },
      TRUNG: { x: 13.5,  z: -23.5, yaw: Math.atan2(-(4.0 - 13.5), -(-43.0 - (-23.5))),     pitch: 0.04,  name: 'Ngã 3 rẽ lên Khu cà trung (<10 năm)' },
      NHO:   { x: 24.0,  z: -25.6, yaw: -2.4,  pitch: -0.04, name: 'Lối ngang nhìn sang Khu cà nhỏ (19 hàng)' },
    };
    const sp = spots[spotKey] || spots.GATE;
    if (!this.walkMode) {
      this.walkMode = true;
      this.viewMode = 'WALK';
      if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = true;
      if (this.controls) this.controls.enabled = false;
      this.onModeChange('WALK', this.activeRowInfo);
    }
    this.moveWalkCameraSmooth(sp.x, sp.z, sp.yaw, sp.pitch, sp.name);
  }

  checkNearbyJunction(x, z) {
    if (!this.walkMode || !this.junctionDefs?.length) {
      if (this._lastJunctionKey) {
        this._lastJunctionKey = '';
        this.onJunctionChange(null);
      }
      return;
    }
    if (typeof this.tourIndex === 'number' && this.mainTourRoute?.length) {
      let best = this.tourIndex;
      let bestD = Infinity;
      this.mainTourRoute.forEach((pt, idx) => {
        const d = Math.hypot(x - pt.x, z - pt.z);
        if (d < bestD) { bestD = d; best = idx; }
      });
      this.tourIndex = best;
    }
    let nearest = null;
    let bestD = 12.0;
    for (const j of this.junctionDefs) {
      const d = Math.hypot(x - j.x, z - j.z);
      if (d < bestD) {
        bestD = d;
        nearest = j;
      }
    }
    const key = nearest ? nearest.key : '';
    if (key !== this._lastJunctionKey) {
      this._lastJunctionKey = key;
      this.onJunctionChange(nearest);
    }
  }

  shortestAngleDelta(from, to) {
    let diff = (to - from) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  moveWalkCameraSmooth(x, z, yaw = null, pitch = null, label = '') {
    const gy = this.getTerrainHeight(x, z);
    const targetPos = new THREE.Vector3(x, gy + 2.6, z);
    const targetYaw = yaw !== null ? this.walkYaw + this.shortestAngleDelta(this.walkYaw, yaw) : this.walkYaw;
    const targetPitch = pitch !== null ? pitch : this.walkPitch;
    this.walkAnim = {
      startPos: this.walkPos.clone(),
      endPos: targetPos,
      startYaw: this.walkYaw,
      endYaw: targetYaw,
      startPitch: this.walkPitch,
      endPitch: targetPitch,
      progress: 0,
      label,
    };
    this.updateWalkMetaDisplay(x, z, label);
    this.checkNearbyJunction(x, z);
  }

  stepWalk(dir = 'forward', distance = 6.5) {
    if (!this.walkMode) this.startWalkMode('GATE');
    const fwdX = -Math.sin(this.walkYaw);
    const fwdZ = -Math.cos(this.walkYaw);
    const rightX = Math.cos(this.walkYaw);
    const rightZ = -Math.sin(this.walkYaw);
    let nx = this.walkPos.x;
    let nz = this.walkPos.z;
    if (dir === 'forward') { nx += fwdX * distance; nz += fwdZ * distance; }
    else if (dir === 'back') { nx -= fwdX * distance; nz -= fwdZ * distance; }
    else if (dir === 'left') { nx -= rightX * distance; nz -= rightZ * distance; }
    else if (dir === 'right') { nx += rightX * distance; nz += rightZ * distance; }
    nx = Math.max(-135, Math.min(125, nx));
    nz = Math.max(-135, Math.min(125, nz));
    this.walkAnim = null;
    this.walkPos.set(nx, this.getTerrainHeight(nx, nz) + 1.85, nz);
    this.updateWalkMetaDisplay(nx, nz, 'Đang di chuyển trên sườn đồi');
    this.checkNearbyJunction(nx, nz);
  }

  updateWalkMetaDisplay(x, z, label = '') {
    const elev = Math.round(this.terrainConfig.base_elevation_m + this.getTerrainHeight(x, z));
    const slope = Math.round((this.terrainConfig.north_slope_factor || 0.118) * 1000) / 10;
    const prefix = label ? `📍 ${label} • ` : '';
    this.onWalkMeta(`${prefix}Cao độ ${elev}m • Dốc ~${slope}% • Kéo chuột nhìn 360° hoặc bấm phím W/A/S/D`);
  }

  setPinMode(enabled) {
    this.pinMode = Boolean(enabled);
    if (this.pinMode && this.walkMode) {
      this.stopWalkMode(false);
    }
    if (this.webglReady && this.renderer?.domElement) {
      this.renderer.domElement.style.cursor = this.pinMode ? 'crosshair' : 'grab';
    } else if (this.fallbackCanvas) {
      this.fallbackCanvas.style.cursor = this.pinMode ? 'crosshair' : 'grab';
    }
    this.exposeState();
  }

  focusPoint3D(x, z) {
    if (this.walkMode) this.stopWalkMode(false);
    const gy = this.getTerrainHeight(x, z);
    if (this.webglReady) {
      this.tweenCamera(new THREE.Vector3(x + 28, gy + 38, z + 42), new THREE.Vector3(x, gy + 2.5, z));
    } else {
      this.fbCamera.targetPanX = x * 0.7;
      this.fbCamera.targetPanZ = z * 0.7;
      this.fbCamera.targetZoom = 1.6;
    }
  }

  setGoogleTerrainMode(enabled) {
    this.useGoogleTerrain = Boolean(enabled);
    if (this.rawFarmData) {
      this.buildFarmScene(this.rawFarmData);
    }
  }

  clearDynamicGroups() {
    if (this.farmRoot) {
      this.farmRoot.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
          else { if (obj.material.map) obj.material.map.dispose(); obj.material.dispose(); }
        }
      });
      this.scene.remove(this.farmRoot);
      this.farmRoot = null;
    }
    if (this.dynamicTextures?.length) {
      this.dynamicTextures.forEach(t => { try { t.dispose(); } catch {} });
      this.dynamicTextures = [];
    }
    if (this.rowLabelEl) {
      this.rowLabelEl.remove();
      this.rowLabelEl = null;
    }
    this.rowHighlightGroup = null;
    this.walkWaypointsGroup = null;
    this.walkWaypointMeshes = [];
    this.terrainMesh = null;
    this.specialTreeMeshes = [];
    this.coopChickens3D = [];
    this.swayingGarden3D = [];
    this.yardDogs3D = [];
    this.pepperTreeMeshes = [];
    this.plotMeshes.clear();
    this.plotBorders.clear();
    this.plotLabelEls.clear();
    this.infraLabelEls = [];
    this.compassLabelEls = [];
    this.gpsMarkerEls = [];
    this.landmarkLabelEls = [];
    this.waterMeshes = [];
    if (this.labelsLayer) {
      this.labelsLayer.innerHTML = '';
    }
  }

  selectPlot(plotId, flyTo = false) {
    this.selectedPlotId = plotId;

    this.plotMeshes.forEach((mesh, id) => {
      const plot = mesh.userData.plotData;
      const st = STATUS_STYLE[plot.status] || STATUS_STYLE.HEALTHY;
      if (id === plotId) {
        mesh.material.emissive.setHex(0x1f6f50);
      } else {
        mesh.material.emissive.setHex(st.emissive);
      }
    });

    this.plotLabelEls.forEach(({ el }, id) => {
      el.classList.toggle('selected', id === plotId);
    });

    if (plotId && this.plotsDataMap.has(plotId)) {
      const plotData = this.plotsDataMap.get(plotId);
      if (flyTo) {
        const c = getPolygonCentroid(plotData.polygon_xz);
        const gy = this.getTerrainHeight(c.x, c.z);
        if (this.webglReady) {
          this.tweenCamera(
            new THREE.Vector3(c.x + 65, gy + 85, c.z + 100),
            new THREE.Vector3(c.x, gy + 2, c.z)
          );
        } else {
          this.fbCamera.targetPanX = c.x * 0.45;
          this.fbCamera.targetPanZ = c.z * 0.45;
          this.fbCamera.targetZoom = 1.24;
        }
      }
      this.onSelectPlot(plotData);
    } else {
      this.onSelectPlot(null);
    }

    this.exposeState();
  }

  setViewMode(mode) {
    if (mode !== 'WALK' && this.walkMode) {
      this.walkMode = false;
      this.walkAnim = null;
      this.walkKeys = {};
      if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = false;
      if (this.controls) this.controls.enabled = true;
      if (this.camera && this.webglReady) {
        this.camera.fov = 44;
        this.camera.updateProjectionMatrix();
      }
      this.onModeChange('ORBIT', null);
    }
    this.viewMode = mode;
    if (mode === 'TOP') {
      if (this.webglReady) {
        this.tweenCamera(new THREE.Vector3(-4, 310, -14), new THREE.Vector3(-4, 8, -18));
      } else {
        this.fbCamera.targetYaw = 0;
        this.fbCamera.targetPitch = 1.56;
        this.fbCamera.targetZoom = 0.94;
        this.fbCamera.targetPanX = -4;
        this.fbCamera.targetPanZ = -18;
      }
    } else if (mode === 'SLOPE') {
      // Mặt cắt ngang thấp từ phía Đông nhìn qua đỉnh vòm (-2, -34) để thấy rõ ngọn đồi hình cung cong xuống mép Bắc!
      if (this.webglReady) {
        this.tweenCamera(new THREE.Vector3(204, 24, 14), new THREE.Vector3(-4, 13, -12));
      } else {
        this.fbCamera.targetYaw = 1.48;
        this.fbCamera.targetPitch = 0.11;
        this.fbCamera.targetZoom = 1.03;
        this.fbCamera.targetPanX = -4;
        this.fbCamera.targetPanZ = -10;
      }
    } else {
      // Góc nghiêng 3D mặc định giữ đúng góc nhìn gốc (phóng lớn rõ hơn ~18%)
      if (this.webglReady) {
        this.tweenCamera(new THREE.Vector3(122, 114, 168), new THREE.Vector3(-10, 12, -8));
      } else {
        this.fbCamera.targetYaw = 0.22;
        this.fbCamera.targetPitch = 0.68;
        this.fbCamera.targetZoom = 1.08;
        this.fbCamera.targetPanX = -4;
        this.fbCamera.targetPanZ = -10;
      }
    }
  }

  resetDefaultView() {
    this.setViewMode('DEFAULT');
  }

  setGpsMarkersVisible(visible) {
    this.showGpsMarkers = visible;
    if (this.gpsGroup3D) this.gpsGroup3D.visible = visible;
    this.gpsMarkerEls.forEach(({ el }) => {
      el.style.display = visible ? '' : 'none';
    });
  }

  setContoursVisible(visible) {
    this.showContours = visible;
    if (this.contourGroup3D) this.contourGroup3D.visible = visible;
  }

  setHouseCutaway(on) {
    this.houseCutaway = !!on;
    if (this.houseRoofGroup3D) this.houseRoofGroup3D.visible = !this.houseCutaway;
    if (this.houseInteriorGroup3D) this.houseInteriorGroup3D.visible = this.houseCutaway;
  }

  setPlotLabelsVisible(visible) {
    this.showPlotLabels = visible;
    this.plotLabelEls.forEach(({ el }) => {
      el.style.display = visible ? '' : 'none';
    });
    this.infraLabelEls.forEach(({ el }) => {
      el.style.display = visible ? '' : 'none';
    });
    this.landmarkLabelEls.forEach(({ el }) => {
      el.style.display = visible ? '' : 'none';
    });
  }

  setTheme(mode) {
    const isLight = mode === 'light';
    if (this.scene) {
      const bgHex = isLight ? (this.useGoogleTerrain ? 0xdbeafe : 0xdff0e6) : 0x06140f;
      this.scene.background = new THREE.Color(bgHex);
      if (this.scene.fog) {
        this.scene.fog.color.setHex(bgHex);
        this.scene.fog.density = isLight ? 0.0014 : 0.0012;
      }
    }
  }

  tweenCamera(targetPos, targetLookAt) {
    if (!this.camera || !this.controls) return;
    this.cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: targetPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: targetLookAt.clone(),
      progress: 0,
    };
  }

  bindWebglEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.walkMode) {
        this.walkLooking = true;
        this.walkLastPtr = { x: e.clientX, y: e.clientY };
        dom.style.cursor = 'grabbing';
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.walkMode || !this.walkLooking) return;
      const dx = e.clientX - this.walkLastPtr.x;
      const dy = e.clientY - this.walkLastPtr.y;
      this.walkLastPtr = { x: e.clientX, y: e.clientY };
      this.walkAnim = null;
      this.walkYaw -= dx * 0.0045;
      this.walkPitch = Math.max(-0.48, Math.min(0.42, this.walkPitch - dy * 0.0038));
    });

    window.addEventListener('pointerup', () => {
      if (this.walkLooking) {
        this.walkLooking = false;
        dom.style.cursor = 'grab';
      }
    });

    dom.addEventListener('wheel', (e) => {
      if (!this.walkMode || !this.camera) return;
      e.preventDefault();
      this.camera.fov = Math.max(28, Math.min(72, this.camera.fov + (e.deltaY > 0 ? 2.5 : -2.5)));
      this.camera.updateProjectionMatrix();
    }, { passive: false });

    dom.addEventListener('pointermove', (e) => {
      if (this.walkLooking) return;
      if (this.pinMode) {
        dom.style.cursor = 'crosshair';
        return;
      }
      const rect = dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      if (this.walkMode && this.walkWaypointMeshes.length) {
        const wpHits = this.raycaster.intersectObjects(this.walkWaypointMeshes, false);
        if (wpHits.length > 0) {
          dom.style.cursor = 'pointer';
          return;
        }
      }
      if (!this.walkMode && this.specialTreeMeshes.length) {
        const stHits = this.raycaster.intersectObjects(this.specialTreeMeshes, false);
        if (stHits.length > 0) {
          dom.style.cursor = 'pointer';
          return;
        }
      }
      if (!this.walkMode && this.pepperTreeMeshes.length) {
        const ppHits = this.raycaster.intersectObjects(this.pepperTreeMeshes, false);
        if (ppHits.length > 0) {
          dom.style.cursor = 'pointer';
          return;
        }
      }
      const meshes = Array.from(this.plotMeshes.values());
      const hits = this.raycaster.intersectObjects(meshes, false);
      dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      this.hoveredPlotId = hits.length > 0 ? hits[0].object.userData.plotId : null;
    });

    dom.addEventListener('pointerup', (e) => {
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved > 5) return;

      const rect = dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      if (this.pinMode) {
        const targets = [this.terrainMesh, ...Array.from(this.plotMeshes.values())].filter(Boolean);
        const pinHits = this.raycaster.intersectObjects(targets, false);
        if (pinHits.length > 0) {
          const p = pinHits[0].point;
          this.onPinMapClick({
            x: Math.round(p.x * 100) / 100,
            z: Math.round(p.z * 100) / 100,
            elevation_m: Math.round(this.terrainConfig.base_elevation_m + this.getTerrainHeight(p.x, p.z)),
          });
        }
        return;
      }
      if (window.__tpIrrActiveTool && window.__tpIrrActiveTool !== 'SELECT') {
        return;
      }
      if (this.walkMode) {
        if (this.walkWaypointMeshes.length) {
          const wpHits = this.raycaster.intersectObjects(this.walkWaypointMeshes, false);
          if (wpHits.length > 0) {
            const wp = wpHits[0].object.userData.wp;
            if (typeof wp.tourIdx === 'number') this.tourIndex = wp.tourIdx;
            this.moveWalkCameraSmooth(wp.x, wp.z, wp.yaw, this.walkPitch, wp.pathName);
            return;
          }
        }
        // Kiểu Google Street View: bấm thẳng lên bất kỳ vị trí đường/đồi 3D nào để bước mượt tới đó!
        const walkTargets = [this.terrainMesh, ...Array.from(this.plotMeshes.values())].filter(Boolean);
        const gHits = this.raycaster.intersectObjects(walkTargets, false);
        if (gHits.length > 0) {
          const p = gHits[0].point;
          const nx = Math.max(-105, Math.min(100, p.x));
          const nz = Math.max(-114, Math.min(114, p.z));
          const dist = Math.hypot(nx - this.walkPos.x, nz - this.walkPos.z);
          if (dist >= 1.2) {
            this.moveWalkCameraSmooth(nx, nz, null, this.walkPitch, `Đi tới (${Math.round(nx)}, ${Math.round(nz)})`);
            return;
          }
        }
        return;
      }
      if (!this.walkMode && this.specialTreeMeshes.length) {
        const stHits = this.raycaster.intersectObjects(this.specialTreeMeshes, false);
        if (stHits.length > 0) {
          const sp = stHits[0].object.userData.tree;
          const ovInfo = (this.rawFarmData?.tree_overrides || {})[`CT:${sp.id}`] || {};
          this.onTreeAction({
            kind: 'CUSTOM', key: `CT:${sp.id}`, customId: sp.id,
            type: (sp.type || 'OTHER').toUpperCase(), name: sp.name,
            x: sp.x, z: sp.z, note: ovInfo.note || sp.note || '',
            status: ovInfo.status || 'ALIVE', isMoved: false, rawTree: sp,
          });
          return;
        }
      }
      if (!this.walkMode && this.pepperTreeMeshes.length) {
        const ppHits = this.raycaster.intersectObjects(this.pepperTreeMeshes, false);
        if (ppHits.length > 0) {
          this.onTreeAction(ppHits[0].object.userData);
          return;
        }
      }
      if (!this.walkMode && this.arecaHitMeshes.length) {
        const arHits = this.raycaster.intersectObjects(this.arecaHitMeshes, false);
        if (arHits.length > 0 && arHits[0].instanceId != null) {
          const it = arHits[0].object.userData?.items?.[arHits[0].instanceId];
          if (it && it.status !== 'REMOVED') {
            this.onTreeAction(it);
            return;
          }
        }
      }
      if (!this.walkMode && this.coffeeHitMeshes.length) {
        const cfHits = this.raycaster.intersectObjects(this.coffeeHitMeshes, false);
        if (cfHits.length > 0 && cfHits[0].instanceId != null) {
          const it = cfHits[0].object.userData?.items?.[cfHits[0].instanceId];
          if (it && it.status !== 'REMOVED') {
            this.onTreeAction(it);
            return;
          }
        }
      }
      const meshes = Array.from(this.plotMeshes.values());
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length > 0 && !this.walkMode) {
        this.selectPlot(hits[0].object.userData.plotId, true);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.walkMode) return;
      const tag = (e.target?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.walkKeys[k] = true;
      }
    });
    window.addEventListener('keyup', (e) => {
      delete this.walkKeys[e.key.toLowerCase()];
    });
  }

  handleResize() {
    if (!this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 120 || h < 120) return;

    if (this.webglReady && this.renderer && this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    } else if (this.fallbackCanvas) {
      this.fallbackCanvas.width = w;
      this.fallbackCanvas.height = h;
    }
  }

  renderFallback25DFrame(elapsed) {
    if (!this.fallbackCtx || !this.fallbackCanvas) return;
    const ctx = this.fallbackCtx;
    const w = this.fallbackCanvas.width;
    const h = this.fallbackCanvas.height;

    const c = this.fbCamera;
    c.yaw += (c.targetYaw - c.yaw) * 0.12;
    c.pitch += (c.targetPitch - c.pitch) * 0.12;
    c.zoom += (c.targetZoom - c.zoom) * 0.12;
    c.panX += (c.targetPanX - c.panX) * 0.12;
    c.panZ += (c.targetPanZ - c.panZ) * 0.12;

    ctx.clearRect(0, 0, w, h);

    // 0. Nền sườn đồi xanh có hoa văn + bầu trời sáng giống bản WebGL gốc (tạo 1 lần để mượt)
    if (!this._fbHillPat && this.useGoogleTerrain) {
      const hc = document.createElement('canvas'); hc.width = 160; hc.height = 160;
      const hctx = hc.getContext('2d');
      hctx.fillStyle = '#365834'; hctx.fillRect(0, 0, 160, 160);
      for (let i = 0; i < 420; i++) {
        const px = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 * 160;
        const py = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1 * 160;
        hctx.fillStyle = i % 3 === 0 ? 'rgba(72,112,58,0.28)' : (i % 3 === 1 ? 'rgba(34,62,34,0.3)' : 'rgba(104,138,70,0.18)');
        hctx.beginPath(); hctx.arc(px, py, 3 + (i % 8), 0, Math.PI * 2); hctx.fill();
      }
      this._fbHillPat = ctx.createPattern(hc, 'repeat');
    }
    if (!this._fbSoilHPat) {
      const mkSoil = (horiz) => {
        const sc = document.createElement('canvas'); sc.width = 96; sc.height = 96;
        const sctx = sc.getContext('2d');
        sctx.fillStyle = '#8b7355'; sctx.fillRect(0, 0, 96, 96);
        sctx.fillStyle = 'rgba(58,38,24,0.26)';
        for (let k = 0; k < 96; k += 12) {
          if (horiz) sctx.fillRect(0, k, 96, 3);
          else sctx.fillRect(k, 0, 3, 96);
        }
        return ctx.createPattern(sc, 'repeat');
      };
      this._fbSoilHPat = mkSoil(true);
      this._fbSoilVPat = mkSoil(false);
    }
    if (this.useGoogleTerrain) {
      ctx.fillStyle = this._fbHillPat || '#365834';
      ctx.fillRect(0, 0, w, h);
    } else {
      const hillGrad = ctx.createLinearGradient(0, 0, 0, h);
      hillGrad.addColorStop(0, '#143322');
      hillGrad.addColorStop(1, '#081b12');
      ctx.fillStyle = hillGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 1. Lưới chân đồi đáy (cao độ 0m -> dễ nhận ra sườn đồi dốc lên cao)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let g = -130; g <= 130; g += 26) {
      const a = this.projectFallbackPoint(g, -2, -130, w, h);
      const b = this.projectFallbackPoint(g, -2, 130, w, h);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c1 = this.projectFallbackPoint(-130, -2, g, w, h);
      const d1 = this.projectFallbackPoint(130, -2, g, w, h);
      ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(d1.x, d1.y); ctx.stroke();
    }

    if (!this.rawFarmData) return;
    const plots = this.rawFarmData.plots || [];
    const activeBoundary = this.rawFarmData.active_boundary_xz || [];
    const soldZone = this.rawFarmData.excluded_sold_zone || null;
    const paths = this.rawFarmData.internal_paths || [];
    const infra = this.rawFarmData.infrastructure_3d || {};

    // 2. Đường nhựa ngoài chạy dọc cạnh Tây + Đường nhựa mặt tiền phía trước trang trại
    const roadPts = [[-98, -104], [-96, -40], [-95, 25], [-92, 70], [-88, 118]];
    const drawAsphalt = (pts, widthScale = 1.0) => {
      ctx.beginPath();
      pts.forEach(([rx, rz], idx) => {
        const p = this.projectFallbackPoint(rx, this.getTerrainHeight(rx, rz), rz, w, h);
        if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 14.2 * widthScale * c.zoom;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 12 * widthScale * c.zoom;
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([7 * c.zoom, 7 * c.zoom]);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1.2, 1.4 * c.zoom);
      ctx.stroke();
      ctx.restore();
    };
    drawAsphalt(roadPts, 1.0);
    drawAsphalt([[-104, 119], [-88, 118], [-55, 116], [-26, 114], [10, 113], [52, 113], [108, 118]], 1.08);
    drawAsphalt([[-26, 114], [-26, 98]], 0.72);

    // 3. Vẽ vách sườn đồi dưới ranh cam để thấy rõ khối đồi nghiêng 3D
    if (activeBoundary.length >= 3) {
      ctx.beginPath();
      activeBoundary.forEach(([bx, bz], i) => {
        const p = this.projectFallbackPoint(bx, -2.5, bz, w, h);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(42, 24, 16, 0.72)';
      ctx.fill();
    }

    // 4. Vùng đất trống đã múc bỏ, đã bán (Tây Nam)
    if (soldZone?.polygon_xz?.length >= 3) {
      ctx.beginPath();
      soldZone.polygon_xz.forEach(([sx, sz], i) => {
        const p = this.projectFallbackPoint(sx, this.getTerrainHeight(sx, sz), sz, w, h);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(68, 64, 60, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 5. Vẽ 3 phân khu cà phê bám địa hình dốc (sort theo độ sâu để khu gần che khu xa)
    const sortedPlots = [...plots].sort((a, b) => {
      const ca = getPolygonCentroid(a.polygon_xz);
      const cb = getPolygonCentroid(b.polygon_xz);
      return this.projectFallbackPoint(ca.x, 0, ca.z, w, h).depth - this.projectFallbackPoint(cb.x, 0, cb.z, w, h).depth;
    });

    sortedPlots.forEach(plot => {
      const poly = plot.polygon_xz || [];
      if (poly.length < 3) return;
      const st = STATUS_STYLE[plot.status] || STATUS_STYLE.HEALTHY;
      const isSelected = plot.id === this.selectedPlotId;

      ctx.beginPath();
      poly.forEach(([px, pz], i) => {
        const p = this.projectFallbackPoint(px, this.getTerrainHeight(px, pz) + 0.3, pz, w, h);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      // Khi bật Địa hình Google: dùng đúng nền đất đỏ Bazan có rãnh luống giống hệt bản WebGL gốc
      if (isSelected) {
        ctx.fillStyle = '#4d7c4f';
      } else if (this.useGoogleTerrain) {
        const isH = (plot.row_orientation || 'HORIZONTAL') === 'HORIZONTAL';
        ctx.fillStyle = (isH ? this._fbSoilHPat : this._fbSoilVPat) || '#8b7355';
      } else {
        ctx.fillStyle = st.hexFill;
      }
      ctx.fill();
      if (!isSelected && this.useGoogleTerrain) {
        ctx.fillStyle = plot.crop_type === 'COFFEE_OLD'
          ? 'rgba(62,48,34,0.22)'
          : (plot.crop_type === 'COFFEE_YOUNG' ? 'rgba(180,152,114,0.22)' : 'rgba(92,74,52,0.12)');
        ctx.fill();
      }
      ctx.strokeStyle = isSelected ? '#ffffff' : st.hexStroke;
      ctx.lineWidth = isSelected ? 2.6 : 1.6;
      ctx.stroke();
    });

    // 6. Đường đồng mức hình vòng cung đồng tâm quanh đỉnh đồi (-2, -48)
    if (this.showContours && activeBoundary.length >= 3) {
      ctx.strokeStyle = 'rgba(176, 137, 104, 0.55)';
      ctx.lineWidth = 1.3;
      const cx = -2.0, cz = -48.0;
      const rxB = 106.0 / Math.sqrt(1.15), rzB = 128.0 / Math.sqrt(0.96);
      for (let level = 2.0; level <= 25.0; level += 3.0) {
        const ratio = (level + 1.5) / 28.0;
        if (ratio <= 0.05 || ratio >= 0.99) continue;
        const rad = Math.sqrt(-Math.log(ratio));
        ctx.beginPath();
        let started = false;
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          const x = cx + Math.cos(a) * rxB * rad;
          const z = cz + Math.sin(a) * rzB * rad;
          if (pointInPolygon(x, z, activeBoundary)) {
            const p = this.projectFallbackPoint(x, this.getTerrainHeight(x, z) + 0.55, z, w, h);
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }
    }

    // 7. Các tuyến lối đi nội bộ đúng màu bản vẽ tay
    paths.forEach(path => {
      ctx.beginPath();
      (path.points_xz || []).forEach(([px, pz], i) => {
        const p = this.projectFallbackPoint(px, this.getTerrainHeight(px, pz) + 0.6, pz, w, h);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = path.color || '#3b82f6';
      ctx.lineWidth = 4.2 * c.zoom;
      ctx.lineCap = 'round';
      ctx.stroke();
    });

    // 8. Cây cà phê sinh động (bóng đổ mềm + bụi lá nhiều tầng + quả đỏ chín mọng)
    sortedPlots.forEach(plot => {
      const isOld = plot.crop_type === 'COFFEE_OLD';
      const isYoung = plot.crop_type === 'COFFEE_YOUNG';
      const treeH = isOld ? 3.2 : (isYoung ? 1.5 : 2.3);
      const r = isOld ? 3.6 : (isYoung ? 2.0 : 2.8);
      // Màu xanh tươi sáng hài hòa (Cà già không còn tối đen!)
      const fillDark = isOld ? '#2b7a44' : (isYoung ? '#3ec668' : '#27934d');
      const fillTop = isOld ? '#52ad63' : (isYoung ? '#86efac' : '#55c975');

      const treeOvFb = this.rawFarmData?.tree_overrides || {};
      (this.plotCropPoints.get(plot.id) || []).forEach(([baseX, baseZ], idx) => {
        const ovInfo = treeOvFb[`CF:${plot.id}:${idx}`] || {};
        if (ovInfo.status === 'REMOVED') return;
        const isDead = ovInfo.status === 'DEAD';
        const tx = ovInfo.x != null ? Number(ovInfo.x) : baseX;
        const tz = ovInfo.z != null ? Number(ovInfo.z) : baseZ;
        const gy = this.getTerrainHeight(tx, tz) + 0.3;
        const base = this.projectFallbackPoint(tx, gy, tz, w, h);
        const top = this.projectFallbackPoint(tx, gy + treeH, tz, w, h);
        const rr = r * c.zoom * (isDead ? 0.85 : 1);
        // Bóng đổ mềm
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.ellipse(base.x + 1.8 * c.zoom, base.y + 1.2 * c.zoom, rr * 0.95, rr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        // Thân cây nhỏ
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y);
        ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = Math.max(1.2, 1.5 * c.zoom); ctx.stroke();
        // Tán dưới đậm + tán trên sáng (cây chết -> nâu khô + viền đỏ)
        ctx.fillStyle = isDead ? '#7c5332' : fillDark;
        ctx.beginPath(); ctx.arc(top.x, top.y, rr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = isDead ? '#a16207' : fillTop;
        ctx.beginPath(); ctx.arc(top.x - rr * 0.22, top.y - rr * 0.24, rr * 0.68, 0, Math.PI * 2); ctx.fill();
        if (isDead) {
          ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(top.x, top.y, rr + 2, 0, Math.PI * 2); ctx.stroke();
        }
        // Quả cà phê chín đỏ nhỏ tự nhiên (không to tròn như 2 con mắt!)
        if (!isDead && !isYoung && (idx % 2 === 0 || isOld)) {
          const br = Math.max(0.85, rr * 0.14);
          ctx.fillStyle = '#dc2626';
          ctx.beginPath(); ctx.arc(top.x + rr * 0.36, top.y + rr * 0.12, br, 0, Math.PI * 2); ctx.fill();
          if (isOld) {
            ctx.fillStyle = '#b91c1c';
            ctx.beginPath(); ctx.arc(top.x + rr * 0.24, top.y + rr * 0.3, br * 0.9, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ef4444';
            ctx.beginPath(); ctx.arc(top.x - rr * 0.34, top.y + rr * 0.22, br * 0.85, 0, Math.PI * 2); ctx.fill();
          }
        }
      });

      // 8b. Trụ hồ tiêu chân thực, sáng thoáng: trụ gỗ nâu sáng mảnh + dây leo + cụm lá tim xanh tươi + gié tiêu rủ + chân tím gọn!
      const treeOvPep = this.rawFarmData?.tree_overrides || {};
      (this.plotPepperPoints.get(plot.id) || []).forEach(pp => {
        const ovP = treeOvPep[`PP:${pp.plotId}:${pp.rowNumber}:${pp.slotIndex ?? 0}`] || {};
        if (ovP.status === 'REMOVED') return;
        const isDead = ovP.status === 'DEAD';
        const gy = this.getTerrainHeight(pp.x, pp.z) + 0.3;
        const base = this.projectFallbackPoint(pp.x, gy, pp.z, w, h);
        const top = this.projectFallbackPoint(pp.x, gy + 5.2, pp.z, w, h);
        const z = c.zoom;
        const pw = Math.max(1.8, 2.0 * z);
        // Vòng chân đế tím sáng gọn nhận diện ngay trụ tiêu
        ctx.strokeStyle = isDead ? '#dc2626' : '#a855f7';
        ctx.lineWidth = Math.max(1.15, 1.2 * z);
        ctx.beginPath(); ctx.ellipse(base.x, base.y, Math.max(2.4, 2.7 * z), Math.max(1.3, 1.45 * z), 0, 0, Math.PI * 2); ctx.stroke();
        // Trụ gỗ nâu sáng vươn lên + đầu trụ bo tròn tự nhiên (bỏ hộp vàng thô!)
        ctx.strokeStyle = '#9c6f44'; ctx.lineWidth = pw + 0.9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        ctx.strokeStyle = '#e0b88a'; ctx.lineWidth = pw;
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        // Dây leo quấn nhẹ + lá tim xanh bóng nhỏ bám dọc trụ
        for (let lv = 0; lv < 3; lv++) {
          const f = 0.28 + lv * 0.24;
          const side = lv % 2 === 0 ? 1 : -1;
          const lx = base.x + (top.x - base.x) * f + side * pw * 0.55;
          const ly = base.y + (top.y - base.y) * f;
          const lr = Math.max(1.5, 1.65 * z);
          ctx.fillStyle = isDead ? '#9c7654' : (lv === 1 ? '#22c55e' : '#16a34a');
          ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.95, lr * 0.6, side * 0.45, 0, Math.PI * 2); ctx.fill();
          if (!isDead) {
            // Gié tiêu rủ mảnh (đỏ chín / vàng)
            ctx.strokeStyle = lv === 1 ? '#eab308' : '#e11d48';
            ctx.lineWidth = Math.max(0.85, 0.85 * z);
            ctx.beginPath(); ctx.moveTo(lx + side * lr * 0.45, ly + lr * 0.15); ctx.lineTo(lx + side * lr * 0.45, ly + lr * 1.15); ctx.stroke();
          }
        }
      });
    });

    // 9. Hàng cau sinh động với 6 tàu lá xòe hình ngôi sao
    const treeOvAreca = this.rawFarmData?.tree_overrides || {};
    this.arecaPoints.forEach(([baseX, baseZ], idx) => {
      const ovInfo = treeOvAreca[`AR:${idx}`] || {};
      if (ovInfo.status === 'REMOVED') return;
      const isDead = ovInfo.status === 'DEAD';
      const ax = ovInfo.x != null ? Number(ovInfo.x) : baseX;
      const az = ovInfo.z != null ? Number(ovInfo.z) : baseZ;
      const gy = this.getTerrainHeight(ax, az) + 0.3;
      const base = this.projectFallbackPoint(ax, gy, az, w, h);
      const top = this.projectFallbackPoint(ax, gy + 6.8, az, w, h);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y);
      ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = Math.max(1.8, 2.2 * c.zoom); ctx.stroke();
      const fr = Math.max(4.5, 5.2 * c.zoom);
      ctx.strokeStyle = isDead ? '#a16207' : '#22c55e'; ctx.lineWidth = Math.max(1.6, 1.9 * c.zoom);
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + Math.cos(ang) * fr, top.y + Math.sin(ang) * fr * 0.78);
        ctx.stroke();
      }
      ctx.fillStyle = isDead ? '#dc2626' : '#15803d'; ctx.beginPath(); ctx.arc(top.x, top.y, 1.8 * c.zoom, 0, Math.PI * 2); ctx.fill();
    });

    // 9b. Cây đặc biệt giống hình thật theo từng loài (Sầu riêng tán vòm rộng + trái xanh gai, Xoài quả giọt vàng rủ, Cam/Ổi tán cụm lá hữu cơ!)
    const drawCloudCrown = (cx0, cy0, rad, darkCol, midCol, lightCol, lobes = 7) => {
      ctx.fillStyle = darkCol;
      for (let i = 0; i < lobes; i++) {
        const a = (i / lobes) * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(cx0 + Math.cos(a) * rad * 0.48, cy0 + Math.sin(a) * rad * 0.32, rad * 0.56, rad * 0.44, a * 0.25, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = midCol;
      for (let i = 0; i < Math.max(4, lobes - 2); i++) {
        const a = (i / (lobes - 2)) * Math.PI * 2 + 0.35;
        ctx.beginPath(); ctx.ellipse(cx0 + Math.cos(a) * rad * 0.32, cy0 + Math.sin(a) * rad * 0.18 - rad * 0.16, rad * 0.48, rad * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lightCol;
      ctx.beginPath(); ctx.ellipse(cx0 - rad * 0.18, cy0 - rad * 0.32, rad * 0.38, rad * 0.22, -0.2, 0, Math.PI * 2); ctx.fill();
    };
    (this.specialTrees || []).forEach(sp => {
      const tType = (sp.type || 'OTHER').toUpperCase();
      const gy = this.getTerrainHeight(sp.x, sp.z) + 0.3;
      const base = this.projectFallbackPoint(sp.x, gy, sp.z, w, h);
      const top = this.projectFallbackPoint(sp.x, gy + (tType === 'DURIAN' ? 6.4 : (tType === 'MANGO' ? 4.2 : 3.4)), sp.z, w, h);
      const rr = (tType === 'DURIAN' ? 9.0 : (tType === 'MANGO' ? 7.8 : 6.4)) * c.zoom;
      // Bóng đổ mềm dưới gốc
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(base.x + 2.5 * c.zoom, base.y + 1.5 * c.zoom, rr * 1.12, rr * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      // Thân cây gỗ chắc + chạc cành chính (cho sầu riêng / xoài)
      ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = Math.max(2.6, (tType === 'DURIAN' ? 3.8 : 3.0) * c.zoom); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y + rr * 0.2); ctx.stroke();

      if (tType === 'DURIAN') {
        // 2 cành ngang đỡ trái sầu riêng đặc trưng
        ctx.lineWidth = Math.max(1.5, 1.8 * c.zoom);
        ctx.beginPath();
        ctx.moveTo(top.x, top.y + rr * 0.45); ctx.lineTo(top.x - rr * 0.68, top.y + rr * 0.22);
        ctx.moveTo(top.x, top.y + rr * 0.42); ctx.lineTo(top.x + rr * 0.68, top.y + rr * 0.2);
        ctx.stroke();
        // Tán sầu riêng rộng nhiều tầng bầu tròn tự nhiên (bỏ hình tam giác cây thông!)
        drawCloudCrown(top.x - rr * 0.28, top.y + rr * 0.08, rr * 0.72, '#064e3b', '#047857', '#10b981', 7);
        drawCloudCrown(top.x + rr * 0.3, top.y + rr * 0.04, rr * 0.68, '#064e3b', '#047857', '#10b981', 7);
        drawCloudCrown(top.x, top.y - rr * 0.46, rr * 0.62, '#065f46', '#059669', '#34d399', 6);
        // 4 trái sầu riêng xanh ô-liu bầu dục gai treo lủng lẳng dưới tán!
        [[-0.56, 0.36], [-0.22, 0.44], [0.24, 0.42], [0.58, 0.34]].forEach(([fx, fy]) => {
          const px = top.x + fx * rr, py = top.y + fy * rr;
          ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(px, py - rr * 0.22); ctx.lineTo(px, py); ctx.stroke();
          ctx.fillStyle = '#85a21d'; ctx.strokeStyle = '#3f5209'; ctx.lineWidth = 1.0;
          ctx.beginPath(); ctx.ellipse(px, py + rr * 0.06, Math.max(1.8, rr * 0.14), Math.max(2.3, rr * 0.19), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          // Chấm gai nhỏ đặc trưng trái sầu riêng
          ctx.fillStyle = '#bef264';
          ctx.beginPath(); ctx.arc(px - rr * 0.04, py + rr * 0.02, Math.max(0.6, rr * 0.04), 0, Math.PI * 2); ctx.fill();
        });
      } else if (tType === 'MANGO') {
        // Xoài: tán rộng xanh đậm lá rủ + trái xoài bầu dục/giọt vàng cam rủ xuống có cuống!
        drawCloudCrown(top.x, top.y, rr * 1.0, '#14532d', '#15803d', '#4ade80', 8);
        [[-0.45, 0.16, 0.25], [-0.14, 0.36, -0.1], [0.22, 0.28, -0.2], [0.48, 0.06, 0.18], [0.05, -0.14, 0.15]].forEach(([fx, fy, rot]) => {
          const px = top.x + fx * rr, py = top.y + fy * rr;
          ctx.strokeStyle = '#4e321d'; ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.moveTo(px, py - rr * 0.16); ctx.lineTo(px, py - rr * 0.04); ctx.stroke();
          ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 0.85;
          ctx.beginPath(); ctx.ellipse(px, py + rr * 0.05, Math.max(1.5, rr * 0.11), Math.max(2.2, rr * 0.17), rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          // Má xoài chín ánh cam nhẹ
          ctx.fillStyle = '#f97316';
          ctx.beginPath(); ctx.arc(px + rr * 0.03, py + rr * 0.09, Math.max(0.7, rr * 0.045), 0, Math.PI * 2); ctx.fill();
        });
      } else if (tType === 'ORANGE') {
        // Cam / Cây ăn trái: tán tròn cụm lá xanh + quả cam nhỏ sáng có điểm bóng trắng
        drawCloudCrown(top.x, top.y, rr * 0.96, '#14532d', '#16a34a', '#4ade80', 7);
        [[-0.42, 0.12], [-0.08, 0.28], [0.28, 0.18], [0.44, -0.1], [-0.18, -0.22]].forEach(([fx, fy]) => {
          const px = top.x + fx * rr, py = top.y + fy * rr;
          ctx.fillStyle = '#f97316'; ctx.strokeStyle = '#c2410c'; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, rr * 0.13), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fed7aa';
          ctx.beginPath(); ctx.arc(px - rr * 0.04, py - rr * 0.04, Math.max(0.6, rr * 0.04), 0, Math.PI * 2); ctx.fill();
        });
      } else if (tType === 'GUAVA') {
        // Ổi: tán lá xanh vàng nhạt thoáng + trái ổi xanh non bầu dục có núm dưới
        drawCloudCrown(top.x, top.y, rr * 0.92, '#3f6212', '#65a30d', '#bef264', 7);
        [[-0.36, 0.14], [0.05, 0.26], [0.36, 0.08], [-0.12, -0.18]].forEach(([fx, fy]) => {
          const px = top.x + fx * rr, py = top.y + fy * rr;
          ctx.fillStyle = '#d9f99d'; ctx.strokeStyle = '#4d7c0f'; ctx.lineWidth = 0.85;
          ctx.beginPath(); ctx.ellipse(px, py, Math.max(1.4, rr * 0.12), Math.max(1.8, rr * 0.14), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#4d7c0f';
          ctx.beginPath(); ctx.arc(px, py + rr * 0.12, Math.max(0.55, rr * 0.03), 0, Math.PI * 2); ctx.fill();
        });
      } else {
        drawCloudCrown(top.x, top.y, rr * 0.92, '#14532d', '#16a34a', '#4ade80', 7);
      }

      // Vòng vàng mỏng nhận diện cây đặc biệt được khoanh trên bản vẽ tay
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.88)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(top.x, top.y - (tType === 'DURIAN' ? rr * 0.12 : 0), rr * 1.05, 0, Math.PI * 2); ctx.stroke();
    });

    // 10. Cụm ao sinh động (bờ kè xi măng + nước xanh chuyển sắc + sóng gợn chuyển động)
    const drawPond = (pond) => {
      if (!pond) return;
      const cx = pond.center.x, cz = pond.center.z;
      const pw = pond.size.width * 0.5, pd = pond.size.depth * 0.5;
      const rot = pond.rot_y || 0;
      const cosR = Math.cos(rot), sinR = Math.sin(rot);
      const gy = this.getTerrainHeight(cx, cz) + 0.8;
      const rimC = [[-pw - 1.1, -pd - 1.1], [pw + 1.1, -pd - 1.1], [pw + 1.1, pd + 1.1], [-pw - 1.1, pd + 1.1]].map(([dx, dz]) => this.projectFallbackPoint(cx + dx * cosR + dz * sinR, gy - 0.1, cz - dx * sinR + dz * cosR, w, h));
      ctx.beginPath(); rimC.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = '#94a3b8'; ctx.fill(); ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4; ctx.stroke();
      const corners = [[-pw, -pd], [pw, -pd], [pw, pd], [-pw, pd]].map(([dx, dz]) => this.projectFallbackPoint(cx + dx * cosR + dz * sinR, gy, cz - dx * sinR + dz * cosR, w, h));
      const pTop = corners[0], pBot = corners[2];
      const wg = ctx.createLinearGradient(pTop.x, pTop.y, pBot.x, pBot.y);
      wg.addColorStop(0, '#0369a1'); wg.addColorStop(0.5, '#0284c7'); wg.addColorStop(1, '#38bdf8');
      ctx.beginPath(); corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = wg; ctx.fill(); ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.5; ctx.stroke();
      // Sóng nước gợn nhẹ + vòng gợn đồng tâm lan rộng (2.5D Fallback)
      ctx.strokeStyle = 'rgba(255,255,255,0.48)'; ctx.lineWidth = 1.25;
      for (let r = 0; r < 4; r++) {
        const f = 0.2 + r * 0.2;
        const shift = Math.sin(elapsed * 2.1 + r * 1.4) * 3.0;
        const sx = corners[0].x + (corners[3].x - corners[0].x) * f + 6 + shift;
        const sy = corners[0].y + (corners[3].y - corners[0].y) * f;
        const ex = corners[1].x + (corners[2].x - corners[1].x) * f - 6 + shift;
        const ey = corners[1].y + (corners[2].y - corners[1].y) * f;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      }
      const midX = (corners[0].x + corners[2].x) * 0.5;
      const midY = (corners[0].y + corners[2].y) * 0.5;
      const pondRad = Math.max(8, Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y) * 0.18);
      for (let rp = 0; rp < 2; rp++) {
        const cyc = (elapsed * 0.45 + rp * 0.5) % 1;
        ctx.strokeStyle = `rgba(224,242,254,${((1 - cyc) * 0.55).toFixed(2)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(midX + (rp === 0 ? -pondRad * 0.55 : pondRad * 0.55), midY, pondRad * (0.28 + cyc * 0.85), pondRad * (0.14 + cyc * 0.42), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    };
    drawPond(infra.pond_1);
    drawPond(infra.pond_2);
    if (infra.pond_manure) {
      const pm = infra.pond_manure, cx = pm.center.x, cz = pm.center.z;
      const pw = pm.size.width * 0.5, pd = pm.size.depth * 0.5;
      const gy = this.getTerrainHeight(cx, cz) + 0.75;
      const rim = [[-pw - 0.8, -pd - 0.8], [pw + 0.8, -pd - 0.8], [pw + 0.8, pd + 0.8], [-pw - 0.8, pd + 0.8]].map(([dx, dz]) => this.projectFallbackPoint(cx + dx, gy - 0.08, cz + dz, w, h));
      ctx.beginPath(); rim.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = '#a8a29e'; ctx.fill();
      const corners = [[-pw, -pd], [pw, -pd], [pw, pd], [-pw, pd]].map(([dx, dz]) => this.projectFallbackPoint(cx + dx, gy, cz + dz, w, h));
      ctx.beginPath(); corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = '#65512d'; ctx.fill(); ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 1.4; ctx.stroke();
      // Vòng bọt hữu cơ nhẹ
      const ctr = this.projectFallbackPoint(cx, gy, cz, w, h);
      ctx.strokeStyle = 'rgba(217,199,154,0.5)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(ctr.x, ctr.y, 4 + Math.sin(elapsed * 1.8) * 1.2, 2.5, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // 11. Khu vực nhà ở thiết kế lại 2.5D theo bản vẽ (sân cỏ, rào gỗ chuồng gà, vườn rau, nhà ở hiên hồng + bồn rửa + nội thất xuyên mái, vườn hoa, WC sau & giữ Giếng nước!)
    const drawExtruded = (cfg, wallCol, roofCol, roofHi, opts = {}) => {
      if (!cfg?.center || !cfg?.size) return;
      const cx = cfg.center.x, cz = cfg.center.z, hw = cfg.size.width * 0.5, hd = cfg.size.depth * 0.5;
      const gy = this.getTerrainHeight(cx, cz) + 0.55;
      const base = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dz]) => this.projectFallbackPoint(cx + dx, gy, cz + dz, w, h));
      const hOff = opts.h || 2.8;
      const top = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dz]) => this.projectFallbackPoint(cx + dx, gy + hOff, cz + dz, w, h));
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); base.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + 4, p.y + 3) : ctx.lineTo(p.x + 4, p.y + 3))); ctx.closePath(); ctx.fill();
      ctx.fillStyle = wallCol;
      ctx.beginPath(); ctx.moveTo(base[3].x, base[3].y); ctx.lineTo(base[2].x, base[2].y); ctx.lineTo(top[2].x, top[2].y); ctx.lineTo(top[3].x, top[3].y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(15,23,42,0.12)';
      ctx.beginPath(); ctx.moveTo(base[1].x, base[1].y); ctx.lineTo(base[2].x, base[2].y); ctx.lineTo(top[2].x, top[2].y); ctx.lineTo(top[1].x, top[1].y); ctx.closePath(); ctx.fill();
      if (opts.door) {
        const mx = (base[3].x + base[2].x) * 0.5, my = (base[3].y + base[2].y) * 0.5;
        ctx.fillStyle = opts.doorColor || '#7c2d12';
        ctx.fillRect(mx - 3.5, my - 7.5, 7, 7.5);
      }
      const peak = this.projectFallbackPoint(cx, gy + hOff + (opts.roofH || 2.8), cz, w, h);
      const shades = [roofCol, roofHi, roofCol, roofHi];
      [[0, 1], [1, 2], [2, 3], [3, 0]].forEach(([a, b], idx) => {
        ctx.fillStyle = shades[idx];
        ctx.beginPath(); ctx.moveTo(top[a].x, top[a].y); ctx.lineTo(top[b].x, top[b].y); ctx.lineTo(peak.x, peak.y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.48)'; ctx.lineWidth = 0.9; ctx.stroke();
      });
    };
    const drawQuad = (x1, z1, x2, z2, y, fill, stroke = null, lw = 1) => {
      const pts = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([px, pz]) => this.projectFallbackPoint(px, y, pz, w, h));
      ctx.beginPath(); pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
      return pts;
    };
    if (infra.yard) {
      const y = infra.yard, hw = y.size.width * 0.5, hd = y.size.depth * 0.5;
      const gy = this.getTerrainHeight(y.center.x, y.center.z) + 0.45;
      const yp = drawQuad(y.center.x - hw, y.center.z - hd, y.center.x + hw, y.center.z + hd, gy, '#86b96d', '#4d7c3f', 1.8);
      // Họa tiết cỏ nhẹ giống bản thiết kế
      ctx.fillStyle = 'rgba(74, 124, 62, 0.25)';
      for (let gx = -hw + 1.5; gx < hw - 1; gx += 3.2) {
        for (let gz = -hd + 1.5; gz < hd - 1; gz += 3.2) {
          const gp = this.projectFallbackPoint(y.center.x + gx, gy + 0.02, y.center.z + gz, w, h);
          ctx.fillRect(gp.x - 1.5, gp.y - 1.2, 3, 2.4);
        }
      }
      void yp;
    }
    // Nhà kho phía Bắc nhỏ gọn
    drawExtruded(infra.warehouse, '#f1f5f9', '#1d4ed8', '#3b82f6', { h: 2.1, roofH: 1.4, door: true, doorColor: '#334155' });

    // Chuồng gà có rào gỗ nằm ngang phía Bắc sân (ngay dưới Nhà kho)
    if (infra.chicken_coop) {
      const cc = infra.chicken_coop, hw = cc.size.width * 0.5, hd = cc.size.depth * 0.5;
      const gy = this.getTerrainHeight(cc.center.x, cc.center.z) + 0.55;
      const x1 = cc.center.x - hw, x2 = cc.center.x + hw, z1 = cc.center.z - hd, z2 = cc.center.z + hd;
      drawQuad(x1, z1, x2, z2, gy, '#95c475', '#6b4423', 1.0);
      const drawPost = (px, pz) => {
        const b = this.projectFallbackPoint(px, gy, pz, w, h);
        const t = this.projectFallbackPoint(px, gy + 1.5, pz, w, h);
        ctx.strokeStyle = '#6b4423'; ctx.lineWidth = Math.max(1.5, 1.8 * c.zoom);
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
      };
      for (let px = x1; px <= x2 + 0.1; px += 1.6) { drawPost(px, z1); drawPost(px, z2); }
      for (let pz = z1 + 1.2; pz < z2; pz += 1.2) { drawPost(x1, pz); drawPost(x2, pz); }
      drawExtruded({ center: { x: cc.center.x - 4.2, z: cc.center.z }, size: { width: 4.0, depth: 3.4 } }, '#4b7f52', '#9a3412', '#c2410c', { h: 1.9, roofH: 0.7 });
      const chColors = ['#ffffff', '#fbbf24', '#fffbeb', '#fde047', '#d97706', '#f5f5f4', '#fef08a', '#f59e0b', '#ffffff', '#fef3c7'];
      for (let g = 0; g < 10; g++) {
        const minX = cc.center.x - 1.5, maxX = cc.center.x + hw - 0.9;
        const t = elapsed * (0.45 + (g % 4) * 0.14) + g * 1.37;
        const px = Math.max(minX, Math.min(maxX, cc.center.x + 3.2 + Math.sin(t) * (2.2 + (g % 3) * 0.8)));
        const pz = cc.center.z + Math.cos(t * 1.25 + g) * (hd - 0.8);
        const hop = Math.abs(Math.sin(t * 4.5)) * 0.18;
        const p = this.projectFallbackPoint(px, gy + 0.3 + hop, pz, w, h);
        const rad = (g % 3 === 0 ? 1.7 : 2.15) * Math.max(0.85, Math.min(1.4, c.zoom));
        ctx.fillStyle = chColors[g];
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.arc(p.x + (Math.cos(t) >= 0 ? rad * 0.5 : -rad * 0.5), p.y - rad * 0.75, rad * 0.42, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Luống vườn rau với rãnh đất vồng + bụi rau lá xòe lung lay theo gió!
    if (infra.vegetable_bed) {
      const vb = infra.vegetable_bed, hw = vb.size.width * 0.5, hd = vb.size.depth * 0.5;
      const gy = this.getTerrainHeight(vb.center.x, vb.center.z) + 0.62;
      drawQuad(vb.center.x - hw, vb.center.z - hd, vb.center.x + hw, vb.center.z + hd, gy, '#6b4423', '#8c5d34', 1.5);
      for (let r = 0; r < 4; r++) {
        const rz = vb.center.z - hd * 0.68 + r * (vb.size.depth * 0.225);
        drawQuad(vb.center.x - hw * 0.94, rz - 0.55, vb.center.x + hw * 0.94, rz + 0.55, gy + 0.04, '#85552d', null, 0);
        for (let cl = 0; cl < 10; cl++) {
          const px = vb.center.x - hw * 0.88 + cl * (vb.size.width * 0.098);
          const pz = rz;
          const p = this.projectFallbackPoint(px, gy + 0.25, pz, w, h);
          const s = Math.max(2.0, 2.0 * c.zoom);
          const gust = 0.62 + 0.38 * Math.sin(elapsed * 0.58 - px * 0.18 - pz * 0.12);
          const sway = Math.sin(elapsed * 1.85 + px * 0.62 + pz * 0.47 + r * 0.8) * s * 0.26 * gust;
          // Gốc rau bám cố định tại (p.x, p.y), chỉ tán lá & nõn trên lay nhẹ theo đợt gió (0 cấp phát thêm)
          ctx.fillStyle = '#14532d';
          ctx.beginPath(); ctx.arc(p.x, p.y + s * 0.04, s * 0.16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#16a34a';
          for (let lf = 0; lf < 4; lf++) {
            const a = (lf / 4) * Math.PI * 2 + (cl + r) * 0.4;
            ctx.beginPath(); ctx.ellipse(p.x + sway * 0.85 + Math.cos(a) * s * 0.36, p.y + Math.sin(a) * s * 0.24, s * 0.42, s * 0.28, a, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#86efac';
          ctx.beginPath(); ctx.arc(p.x + sway * 1.15, p.y - s * 0.08, s * 0.26, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Nhà ở XOAY DỌC 90° (chiều dài dọc Bắc->Nam, hiên gạch hồng + góc rửa bồn đỏ + cửa chính hướng Tây ra đường đi!)
    if (infra.house) {
      const hs = infra.house;
      const hcx = hs.center.x, hcz = hs.center.z;
      const lxH = hs.size.depth * 0.5; // 8.5 (Bắc->Nam)
      const lzH = hs.size.width * 0.5; // 7.1 (Tây->Đông)
      const gy = this.getTerrainHeight(hcx, hcz) + 0.58;
      // Phép quay 90° chiều kim đồng hồ: local (lx, lz) -> world (hcx - lz, hcz + lx)
      const toW = (lx, lz, y = gy) => this.projectFallbackPoint(hcx - lz, y, hcz + lx, w, h);
      const drawLocalQuad = (a1, b1, a2, b2, y, fill, stroke = null, lw = 1) => {
        const pts = [[a1, b1], [a2, b1], [a2, b2], [a1, b2]].map(([la, lb]) => toW(la, lb, y));
        ctx.beginPath(); pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
        return pts;
      };

      // Hiên lát gạch hồng đào phía Tây (mặt đường chính) & góc rửa lát gạch xanh bồn đỏ ở góc Tây Nam
      drawLocalQuad(-lxH, lzH, lxH - 3.4, lzH + 3.8, gy, '#f6c9ad', '#d6a485', 1.0);
      for (let tl = -lxH + 1.8; tl < lxH - 3.4; tl += 1.8) {
        const a = toW(tl, lzH, gy + 0.02), b = toW(tl, lzH + 3.8, gy + 0.02);
        ctx.strokeStyle = 'rgba(180,120,90,0.35)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      drawLocalQuad(lxH - 3.4, lzH, lxH, lzH + 3.8, gy + 0.02, '#bae6fd', '#38bdf8', 1.0);
      // Bồn nước đỏ góc rửa Tây Nam
      drawLocalQuad(lxH - 2.2, lzH + 1.1, lxH - 0.8, lzH + 2.3, gy + 0.38, '#dc2626', '#7f1d1d', 0.9);
      drawLocalQuad(lxH - 1.95, lzH + 1.32, lxH - 1.05, lzH + 2.08, gy + 0.44, '#0ea5e9', null, 0);

      if (this.houseCutaway) {
        // Mặt bằng nội thất xuyên mái đã xoay dọc 90°!
        drawLocalQuad(-lxH, -lzH, lxH, lzH, gy + 0.08, '#e6dac6', '#ede9e0', 2.4);
        drawLocalQuad(-lxH + 0.2, lzH - 3.3, -lxH + 3.6, lzH, gy + 0.1, '#e7b697', null, 0); // hốc cửa Bắc-Tây
        drawLocalQuad(lxH - 3.1, -lzH + 0.2, lxH - 0.2, lzH - 0.2, gy + 0.1, '#bae6fd', null, 0); // hành lang WC lát xanh phía Nam
        drawLocalQuad(-lxH + 1.4, -lzH + 1.6, -lxH + 4.4, -lzH + 3.4, gy + 0.45, '#854d27', '#451a03', 0.9); // bàn ăn
        drawLocalQuad(-lxH + 5.2, -lzH + 0.6, -lxH + 9.2, -lzH + 1.8, gy + 0.45, '#6b3a1e', null, 0); // tủ TV
        drawLocalQuad(lxH - 7.0, -lzH + 1.1, lxH - 3.5, -lzH + 5.2, gy + 0.45, '#86efac', '#7c4a21', 0.9); // giường nệm xanh
        drawLocalQuad(lxH - 6.8, -lzH + 1.3, lxH - 5.5, -lzH + 2.1, gy + 0.52, '#ffffff', null, 0); // gối 1
        drawLocalQuad(lxH - 5.1, -lzH + 1.3, lxH - 3.8, -lzH + 2.1, gy + 0.52, '#ffffff', null, 0); // gối 2
        drawLocalQuad(-lxH + 4.8, lzH - 1.4, -lxH + 8.9, lzH - 0.3, gy + 0.45, '#b45309', null, 0); // bếp
        drawLocalQuad(lxH - 7.2, lzH - 1.4, lxH - 5.2, lzH - 0.3, gy + 0.45, '#f97316', null, 0); // bàn học cam
        ctx.strokeStyle = '#f5f2eb'; ctx.lineWidth = Math.max(2.2, 2.2 * c.zoom);
        const wpts = [[-lxH, -lzH], [lxH, -lzH], [lxH, lzH], [-lxH + 3.4, lzH]].map(([la, lb]) => toW(la, lb, gy + 1.5));
        ctx.beginPath(); wpts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.stroke();
        const wa = toW(-lxH, -lzH, gy + 1.5), wb = toW(-lxH, lzH - 3.3, gy + 1.5);
        ctx.beginPath(); ctx.moveTo(wa.x, wa.y); ctx.lineTo(wb.x, wb.y); ctx.stroke();
      } else {
        // Mặt ngoài tường kem: mặt Tây (hiên & cửa hướng ra đường) + mặt Nam (quay về phía người nhìn)
        const wallH = 3.2;
        const bSW = toW(lxH, lzH, gy), bNW = toW(-lxH, lzH, gy), bSE = toW(lxH, -lzH, gy), bNE = toW(-lxH, -lzH, gy);
        const tSW = toW(lxH, lzH, gy + wallH), tNW = toW(-lxH, lzH, gy + wallH), tSE = toW(lxH, -lzH, gy + wallH), tNE = toW(-lxH, -lzH, gy + wallH);
        // Bóng đổ mềm
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); [bNW, bNE, bSE, bSW].forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + 4, p.y + 3) : ctx.lineTo(p.x + 4, p.y + 3))); ctx.closePath(); ctx.fill();
        // Tường mặt Tây (chính diện ra đường)
        ctx.fillStyle = '#f2efe7'; ctx.strokeStyle = 'rgba(15,23,42,0.32)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(bNW.x, bNW.y); ctx.lineTo(bSW.x, bSW.y); ctx.lineTo(tSW.x, tSW.y); ctx.lineTo(tNW.x, tNW.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        // Tường mặt Nam (đầu hồi phía dưới)
        ctx.fillStyle = '#dedad0';
        ctx.beginPath(); ctx.moveTo(bSW.x, bSW.y); ctx.lineTo(bSE.x, bSE.y); ctx.lineTo(tSE.x, tSE.y); ctx.lineTo(tSW.x, tSW.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        // Hốc cửa đôi xanh dương (góc Bắc-Tây)
        const e1 = toW(-lxH + 0.5, lzH, gy), e2 = toW(-lxH + 3.2, lzH, gy);
        const e3 = toW(-lxH + 3.2, lzH, gy + 2.5), e4 = toW(-lxH + 0.5, lzH, gy + 2.5);
        ctx.fillStyle = '#334155'; ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.lineTo(e3.x, e3.y); ctx.lineTo(e4.x, e4.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        // 2 cửa sổ kính xanh khung nâu trên mặt Tây
        [[-lxH + 5.2, -lxH + 7.1], [lxH - 6.8, lxH - 3.9]].forEach(([wa, wb]) => {
          const p1 = toW(wa, lzH, gy + 1.0), p2 = toW(wb, lzH, gy + 1.0), p3 = toW(wb, lzH, gy + 2.4), p4 = toW(wa, lzH, gy + 2.4);
          ctx.fillStyle = '#60a5fa'; ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        });
        // Mái tôn đỏ cam gợn sóng dọc (nóc chạy dọc Bắc->Nam, phần vát đầu hồi ở phía Nam!)
        const rkN = toW(-lxH - 0.3, 0, gy + wallH + 3.1);
        const rkM = toW(lxH - 4.8, 0, gy + wallH + 3.1);
        const rNW = toW(-lxH - 0.4, lzH + 0.4, gy + wallH);
        const rMW = toW(lxH - 4.8, lzH + 0.4, gy + wallH);
        const rSW = toW(lxH + 0.4, lzH + 0.4, gy + wallH);
        const rSE = toW(lxH + 0.4, -lzH - 0.4, gy + wallH);
        const rNE = toW(-lxH - 0.4, -lzH - 0.4, gy + wallH);
        const rME = toW(lxH - 4.8, -lzH - 0.4, gy + wallH);
        // Mái phía Đông (bên phải, hơi sẫm hơn)
        ctx.fillStyle = '#9a3412'; ctx.beginPath(); ctx.moveTo(rNE.x, rNE.y); ctx.lineTo(rME.x, rME.y); ctx.lineTo(rkM.x, rkM.y); ctx.lineTo(rkN.x, rkN.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(rME.x, rME.y); ctx.lineTo(rSE.x, rSE.y); ctx.lineTo(rkM.x, rkM.y); ctx.closePath(); ctx.fill();
        // Mái vát phía Nam (đầu hồi phía dưới)
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(rSW.x, rSW.y); ctx.lineTo(rSE.x, rSE.y); ctx.lineTo(rkM.x, rkM.y); ctx.closePath(); ctx.fill();
        // Mái tôn phía Tây (mặt đường, sáng rõ + đường gân tôn chạy ngang từ nóc xuống mép!)
        ctx.fillStyle = '#c2410c'; ctx.beginPath(); ctx.moveTo(rNW.x, rNW.y); ctx.lineTo(rMW.x, rMW.y); ctx.lineTo(rkM.x, rkM.y); ctx.lineTo(rkN.x, rkN.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.moveTo(rMW.x, rMW.y); ctx.lineTo(rSW.x, rSW.y); ctx.lineTo(rkM.x, rkM.y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 0.9;
        for (let rl = -lxH + 0.6; rl < lxH - 4.8; rl += 1.05) {
          const ra = toW(rl, lzH + 0.4, gy + wallH), rb = toW(rl, 0, gy + wallH + 3.1);
          const rc = toW(rl, -lzH - 0.4, gy + wallH);
          ctx.beginPath(); ctx.moveTo(ra.x, ra.y); ctx.lineTo(rb.x, rb.y); ctx.lineTo(rc.x, rc.y); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(rkN.x, rkN.y); ctx.lineTo(rkM.x, rkM.y); ctx.lineTo(rSW.x, rSW.y); ctx.stroke();
      }
      // 4 chú chó ta đi lại & vẫy đuôi trước hiên nhà trên sân cỏ phía Tây (2.5D Fallback — tọa độ thế giới, không đè hiên)
      const dogDefs2D = [
        ['#d99242', '#92400e', 1.0,  -18.9, 46.8, 0.0, 0.58, 0.72, 2.8],
        ['#27272a', '#111827', 0.92, -19.2, 51.4, 1.7, 0.52, 0.65, 2.6],
        ['#f5f5f4', '#9a5b32', 0.86, -18.8, 44.2, 3.2, 0.66, 0.62, 2.1],
        ['#9a5b32', '#5c3a21', 0.76, -19.3, 55.2, 4.7, 0.72, 0.60, 2.0],
      ];
      dogDefs2D.forEach(([coat, dark, sc, hx, hz, ph, spd, ampX, ampZ]) => {
        const wx = Math.max(-20.1, Math.min(-18.0, hx + Math.sin(elapsed * spd + ph) * ampX));
        const wz = Math.max(42.2, Math.min(58.2, hz + Math.cos(elapsed * spd * 0.78 + ph * 1.2) * ampZ));
        const dp = this.projectFallbackPoint(wx, this.getTerrainHeight(wx, wz) + 0.48, wz, w, h);
        const facing = Math.cos(elapsed * spd * 0.78 + ph * 1.2) >= 0 ? 1 : -1;
        const s = Math.max(2.2, 2.3 * c.zoom * sc);
        const wag = Math.sin(elapsed * 9.5 + ph) * s * 0.35;
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(dp.x, dp.y + s * 0.18, s * 0.92, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = coat; ctx.lineWidth = Math.max(1.2, s * 0.34); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(dp.x - facing * s * 0.56, dp.y - s * 0.3); ctx.quadraticCurveTo(dp.x - facing * s * 0.95, dp.y - s * 0.7, dp.x - facing * s * 1.05, dp.y - s * 0.98 + wag * 0.4); ctx.stroke();
        ctx.fillStyle = coat; ctx.strokeStyle = dark; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.ellipse(dp.x, dp.y - s * 0.34, s * 0.74, s * 0.40, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(dp.x + facing * s * 0.60, dp.y - s * 0.58, s * 0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = dark;
        ctx.beginPath(); ctx.ellipse(dp.x + facing * s * 0.90, dp.y - s * 0.52, s * 0.20, s * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      });
    }

    // Luống vườn hoa với rãnh đất + hoa 5 cánh nhụy vàng lung lay theo gió!
    if (infra.flower_bed) {
      const fb = infra.flower_bed, hw = fb.size.width * 0.5, hd = fb.size.depth * 0.5;
      const gy = this.getTerrainHeight(fb.center.x, fb.center.z) + 0.62;
      drawQuad(fb.center.x - hw, fb.center.z - hd, fb.center.x + hw, fb.center.z + hd, gy, '#6b4423', '#8c5d34', 1.5);
      const fCols = ['#ef4444', '#facc15', '#f472b6'];
      for (let r = 0; r < 4; r++) {
        const rz = fb.center.z - hd * 0.66 + r * (fb.size.depth * 0.22);
        drawQuad(fb.center.x - hw * 0.94, rz - 0.5, fb.center.x + hw * 0.94, rz + 0.5, gy + 0.04, '#85552d', null, 0);
        for (let cl = 0; cl < 9; cl++) {
          const px = fb.center.x - hw * 0.84 + cl * (fb.size.width * 0.105);
          const pz = rz;
          const p = this.projectFallbackPoint(px, gy + 0.26, pz, w, h);
          const s = Math.max(2.1, 2.1 * c.zoom);
          const sway = Math.sin(elapsed * 2.85 + px * 0.52 + pz * 0.42) * s * 0.38;
          ctx.fillStyle = '#15803d';
          ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 0.12, s * 0.68, s * 0.32, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = fCols[(r + cl) % 3];
          for (let pt = 0; pt < 5; pt++) {
            const a = (pt / 5) * Math.PI * 2 + sway * 0.1;
            ctx.beginPath(); ctx.arc(p.x + sway + Math.cos(a) * s * 0.34, p.y - s * 0.2 + Math.sin(a) * s * 0.28, s * 0.24, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath(); ctx.arc(p.x + sway, p.y - s * 0.2, s * 0.16, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // WC ngoài nhỏ phía sau góc phải nhà ở
    drawExtruded(infra.wc, '#ede9e0', '#334155', '#64748b', { h: 2.3, roofH: 0.7, door: true, doorColor: '#0f172a' });

    // Giữ lại Giếng nước có mái che tròn phía trước góc phải sân nhà!
    if (infra.well?.center) {
      const wl = infra.well, gy = this.getTerrainHeight(wl.center.x, wl.center.z) + 0.9;
      const p = this.projectFallbackPoint(wl.center.x, gy, wl.center.z, w, h);
      const r = Math.max(5.5, (wl.radius || 2.3) * c.zoom * 1.55);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(p.x + 2, p.y + 2, r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0284c7'; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.36 + Math.sin(elapsed * 2.5) * 0.8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#b93822'; ctx.beginPath(); ctx.moveTo(p.x, p.y - r * 1.9); ctx.lineTo(p.x - r * 0.95, p.y - r * 0.9); ctx.lineTo(p.x + r * 0.95, p.y - r * 0.9); ctx.closePath(); ctx.fill();
    }

    // 12. Cổng chính thực tế: cổng sắt nhỏ nông trại (2 cọc sắt mảnh + 2 cánh song sắt xanh đậm mở hờ)
    if (infra.main_gate) {
      const g = infra.main_gate;
      const gy = this.getTerrainHeight(g.center.x, g.center.z) + 0.5;
      const pL = this.projectFallbackPoint(g.center.x - 3.2, gy, g.center.z, w, h);
      const pR = this.projectFallbackPoint(g.center.x + 3.2, gy, g.center.z, w, h);
      const z = c.zoom;
      const hBar = 13 * z;

      // Bóng đổ mảnh của 2 cánh cổng sắt
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pL.x, pL.y + 1.5); ctx.lineTo(pR.x, pR.y + 1.5); ctx.stroke();

      // 2 cánh cổng sắt sơn xanh rêu có song dọc (mở hờ chéo tự nhiên)
      const drawLeaf = (px, py, dir, tilt) => {
        const lw = 11.5 * z;
        const ex = px + dir * lw, ey = py - tilt * z;
        ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(px, py - hBar * 0.15); ctx.lineTo(ex, ey - hBar * 0.15);
        ctx.moveTo(px, py - hBar * 0.55); ctx.lineTo(ex, ey - hBar * 0.55);
        ctx.moveTo(px, py - hBar * 0.95); ctx.lineTo(ex, ey - hBar * 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.2;
        for (let i = 1; i <= 4; i++) {
          const t = i / 4;
          const bx = px + (ex - px) * t, by = py + (ey - py) * t;
          ctx.beginPath(); ctx.moveTo(bx, by - hBar * 0.12); ctx.lineTo(bx, by - hBar * 0.98); ctx.stroke();
        }
      };
      drawLeaf(pL.x, pL.y, 1, 5.5);
      drawLeaf(pR.x, pR.y, -1, 7.2);

      // 2 cọc sắt ống mảnh 2 bên (KHÔNG trụ đá, KHÔNG biển hiệu)
      [pL, pR].forEach(pt => {
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x, pt.y - hBar * 1.1); ctx.stroke();
        ctx.fillStyle = '#475569';
        ctx.beginPath(); ctx.arc(pt.x, pt.y - hBar * 1.14, 1.8 * z, 0, Math.PI * 2); ctx.fill();
      });
    }

    // 13. Viền cam ranh giới chính
    if (activeBoundary.length >= 3) {
      ctx.beginPath();
      activeBoundary.forEach(([bx, bz], i) => {
        const p = this.projectFallbackPoint(bx, this.getTerrainHeight(bx, bz) + 0.85, bz, w, h);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    if (typeof this.onFallbackAfterDraw === 'function') {
      this.onFallbackAfterDraw(ctx, w, h);
    }
  }

  updateProjectedLabels() {
    if (!this.container) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width < 50 || height < 50) return;

    const projectToScreen = (pos3D, el, collect = null) => {
      let x, y;
      if (this.webglReady && this.camera) {
        const v = pos3D.clone().project(this.camera);
        if (v.z > 1) {
          el.style.opacity = '0';
          return;
        }
        x = (v.x * 0.5 + 0.5) * width;
        y = (-v.y * 0.5 + 0.5) * height;
      } else {
        const p = this.projectFallbackPoint(pos3D.x, pos3D.y, pos3D.z, width, height);
        x = p.x;
        y = p.y;
      }
      el.style.opacity = '1';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      if (collect) collect.push({ el, x, y });
    };

    if (this.showPlotLabels) {
      const placedItems = [];
      if (this.walkMode && this.webglReady && this.walkPos) {
        // Trong chế độ Đi dạo 5D WebGL: ẩn nhãn khu & mốc xa để tầm nhìn đường sạch thoáng như Street View thật!
        this.plotLabelEls.forEach(({ el }) => { el.style.opacity = '0'; });
        this.landmarkLabelEls.forEach(({ el }) => { el.style.opacity = '0'; });
        this.infraLabelEls.forEach(({ el, pos3D }) => {
          const d = Math.hypot(pos3D.x - this.walkPos.x, pos3D.z - this.walkPos.z);
          if (d <= 52) projectToScreen(pos3D, el, placedItems);
          else el.style.opacity = '0';
        });
      } else {
        // Ưu tiên xếp nhãn: Khu cà -> Hạ tầng & Cây ghim -> Mốc địa danh
        this.plotLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el, placedItems));
        this.infraLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el, placedItems));
        this.landmarkLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el, placedItems));
      }

      // Tránh chồng đè nhẹ & kẹp trong khung nhìn (không tốn GPU, chạy mượt cả 3D & 2.5D)
      const isNarrow = width < 520;
      const topSafe = isNarrow ? 50 : 48;
      const padX = 6;
      const acceptedBoxes = [];

      for (const item of placedItems) {
        const w = item.el.offsetWidth || 88;
        const h = item.el.offsetHeight || 22;
        const halfW = w * 0.5;
        let cx = Math.max(halfW + padX, Math.min(width - halfW - padX, item.x));
        let topY = item.y - h;

        const collides = (xCenter, yTop) => {
          const l1 = xCenter - halfW - 2;
          const r1 = xCenter + halfW + 2;
          const t1 = yTop - 2;
          const b1 = yTop + h + 2;
          for (const b of acceptedBoxes) {
            if (l1 < b.r && r1 > b.l && t1 < b.b && b1 > b.t) return true;
          }
          return false;
        };

        let hiddenByOverlap = false;
        if (collides(cx, topY)) {
          let resolved = false;
          const stepY = Math.max(18, Math.min(28, h + 4));
          const xOffsets = isNarrow ? [0] : [0, -(halfW + 18), (halfW + 18)];
          outer: for (let tries = 1; tries <= 6; tries++) {
            for (const dx of xOffsets) {
              const tryX = Math.max(halfW + padX, Math.min(width - halfW - padX, cx + dx));
              const upY = topY - stepY * tries;
              if (upY >= topSafe && !collides(tryX, upY)) {
                cx = tryX;
                topY = upY;
                resolved = true;
                break outer;
              }
              const downY = topY + stepY * tries;
              if (downY + h <= height - 8 && !collides(tryX, downY)) {
                cx = tryX;
                topY = downY;
                resolved = true;
                break outer;
              }
            }
          }
          if (!resolved && isNarrow && item.el.classList.contains('label-3d-infra') && !item.el.textContent.includes('CỔNG')) {
            hiddenByOverlap = true;
          }
        }

        if (hiddenByOverlap) {
          item.el.style.opacity = '0';
        } else {
          const clampedTop = Math.max(topSafe, Math.min(height - h - 6, topY));
          item.el.style.left = `${cx}px`;
          item.el.style.top = `${clampedTop + h}px`;
          acceptedBoxes.push({ l: cx - halfW, r: cx + halfW, t: clampedTop, b: clampedTop + h });
        }
      }
    }
    if (this.showGpsMarkers) {
      this.gpsMarkerEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));
    }
    if (this.rowLabelEl && this.rowLabelPos3D) {
      projectToScreen(this.rowLabelPos3D, this.rowLabelEl);
    }

    // Xoay đồng bộ duy nhất 1 La bàn HUD góc dưới trái theo hướng nhìn thực của camera (mọi chế độ 3D / 5D Street View / Row!)
    if (!this.compassDialEl) this.compassDialEl = document.getElementById('compass-dial');
    if (!this.compassHeadingEl) this.compassHeadingEl = document.getElementById('compass-heading-text');
    let headingDeg = 0;
    if (this.webglReady && this.camera) {
      this.camera.getWorldDirection(this._dirVec);
      if (Math.hypot(this._dirVec.x, this._dirVec.z) > 0.02) {
        headingDeg = ((Math.atan2(this._dirVec.x, -this._dirVec.z) * 180) / Math.PI + 360) % 360;
      } else {
        const az = this.controls ? this.controls.getAzimuthalAngle() : 0;
        headingDeg = ((-az * 180) / Math.PI + 360) % 360;
      }
    } else {
      // Trong projectFallbackPoint: x1 = rx*cosY - rz*sinY, z1 = rx*sinY + rz*cosY
      // nên yaw > 0 đưa phía Tây (-X) lên đỉnh màn hình (heading = -yaw).
      headingDeg = ((-this.fbCamera.yaw * 180) / Math.PI + 360) % 360;
    }
    if (this.compassDialEl) {
      this.compassDialEl.style.transform = `rotate(${(-headingDeg).toFixed(1)}deg)`;
    }
    if (this.compassHeadingEl) {
      const dirs8 = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
      const dirName = dirs8[Math.round(headingDeg / 45) % 8];
      this.compassHeadingEl.textContent = `Nhìn: ${dirName}`;
    }
  }

  exposeState(treeCount) {
    if (typeof treeCount === 'number') this._lastTreeCount = treeCount;
    const pepperByPlot = {};
    let totalPepper = 0;
    this.plotPepperPoints.forEach((arr, pid) => {
      pepperByPlot[pid] = arr.length;
      totalPepper += arr.length;
    });
    window.__FARM3D_STATE__ = {
      mapVersion: 'v6.11.2_pepper_intercrop',
      webglReady: this.webglReady,
      renderEngine: this.webglReady ? 'THREE_WEBGL_5D_TERRAIN' : 'CANVAS_25D_HILLSIDE',
      renderedPlotsCount: this.plotsDataMap.size,
      treeInstancesCount: this._lastTreeCount || 0,
      pepperInstancesCount: totalPepper,
      pepperLayoutMode: 'INTERCROP_BETWEEN_ROWS',
      pepperByPlot,
      arecaCount: this.arecaPoints.length,
      showContours: this.showContours,
      useGoogleTerrain: this.useGoogleTerrain,
      walkMode: this.walkMode,
      pinMode: this.pinMode,
      pinnedTreesCount: (this.specialTrees || []).length,
      activeRowInfo: this.activeRowInfo,
      selectedPlotId: this.selectedPlotId,
      viewMode: this.viewMode,
    };
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const elapsed = this.clock.getElapsedTime();

    if (this.webglReady) {
      if (this.walkMode) {
        // Chế độ Đi dạo 5D được điều khiển DUY NHẤT bởi FarmStreetView (streetview_2d.js)
        // Không chạy camera/phím/vòng chỉ đường WebGL cũ đè lên!
        if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = false;
      } else {
        if (this.cameraAnim) {
          this.cameraAnim.progress = Math.min(1, this.cameraAnim.progress + 0.045);
          const t = 1 - Math.pow(1 - this.cameraAnim.progress, 3);
          this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, t);
          this.controls.target.lerpVectors(this.cameraAnim.startTarget, this.cameraAnim.endTarget, t);
          if (this.cameraAnim.progress >= 1) this.cameraAnim = null;
        }
        this.controls.update();
      }

      this.plotMeshes.forEach((mesh, id) => {
        const plot = mesh.userData.plotData;
        if (plot.status === 'PEST_ALERT' && id !== this.selectedPlotId) {
          const pulse = (Math.sin(elapsed * 4.2) + 1) * 0.5;
          mesh.material.emissive.setRGB(0.22 + pulse * 0.35, 0.02, 0.04);
        }
      });

      this.waterMeshes.forEach((w, idx) => {
        w.mesh.position.y = w.baseY + Math.sin(elapsed * 1.9 + idx) * 0.03;
        if (w.tex) {
          w.tex.offset.x = (elapsed * 0.035 + idx * 0.2) % 1;
          w.tex.offset.y = Math.sin(elapsed * 0.55 + idx) * 0.06;
        }
        if (w.ripples?.length) {
          w.ripples.forEach((r) => {
            const cyc = (elapsed * 0.36 + r.phase + idx * 0.27) % 1;
            const sc = 0.3 + cyc * r.maxScale;
            r.mesh.scale.set(sc, sc, 1);
            r.mesh.material.opacity = (1 - cyc) * 0.52;
          });
        }
      });

      // Cập nhật 10 chú gà di chuyển tự nhiên trong chuồng gà (WebGL 3D)
      if (this.coopChickens3D?.length) {
        this.coopChickens3D.forEach((ch) => {
          const t = elapsed * ch.spdX + ch.phase;
          const tz = elapsed * ch.spdZ + ch.phase * 1.3;
          const nx = Math.max(ch.minX, Math.min(ch.maxX, ch.homeX + Math.sin(t) * ch.ampX));
          const nz = Math.max(ch.minZ, Math.min(ch.maxZ, ch.homeZ + Math.cos(tz) * ch.ampZ));
          const vx = Math.cos(t) * ch.ampX * ch.spdX;
          const vz = -Math.sin(tz) * ch.ampZ * ch.spdZ;
          const hop = Math.abs(Math.sin(elapsed * 5.2 + ch.phase)) * 0.09;
          ch.mesh.position.set(nx, this.getTerrainHeight(nx, nz) + 0.18 + hop, nz);
          if (Math.hypot(vx, vz) > 0.01) ch.mesh.rotation.y = Math.atan2(-vz, vx);
        });
      }

      // Cập nhật đàn chó ta đi lại & vẫy đuôi trên tọa độ THẾ GIỚI (luôn bám mặt sân cỏ +0.44, KHÔNG chui xuống đất!)
      if (this.yardDogs3D?.length) {
        this.yardDogs3D.forEach((dg) => {
          const t = elapsed * dg.spd + dg.ph;
          const tz = elapsed * dg.spd * 0.78 + dg.ph * 1.2;
          const nx = Math.max(dg.minX, Math.min(dg.maxX, dg.wx + Math.sin(t) * dg.ampX));
          const nz = Math.max(dg.minZ, Math.min(dg.maxZ, dg.wz + Math.cos(tz) * dg.ampZ));
          const vx = Math.cos(t) * dg.ampX * dg.spd;
          const vz = -Math.sin(tz) * dg.ampZ * dg.spd * 0.78;
          const hop = Math.abs(Math.sin(elapsed * 6.5 + dg.ph)) * 0.04;
          dg.mesh.position.set(nx, this.getTerrainHeight(nx, nz) + 0.44 + hop, nz);
          if (Math.hypot(vx, vz) > 0.01) dg.mesh.rotation.y = Math.atan2(-vz, vx);
          dg.tail.rotation.x = Math.sin(elapsed * 10.5 + dg.ph) * 0.52;
          const legSwing = Math.sin(elapsed * 8.0 + dg.ph) * 0.42;
          dg.legs[0].rotation.z = legSwing;
          dg.legs[1].rotation.z = -legSwing;
          dg.legs[2].rotation.z = -legSwing;
          dg.legs[3].rotation.z = legSwing;
        });
      }

      // Hiệu ứng gió thổi lung lay nhẹ lệch pha theo đợt gió (chỉ xoay pivot có sẵn, 0 cấp phát mỗi khung hình!)
      if (this.swayingGarden3D?.length) {
        for (let gi = 0; gi < this.swayingGarden3D.length; gi++) {
          const item = this.swayingGarden3D[gi];
          const wx = item.wx || 0;
          const wz = item.wz || 0;
          const gust = 0.62 + 0.38 * Math.sin(elapsed * 0.58 - wx * 0.16 - wz * 0.11);
          const w1 = Math.sin(elapsed * item.speed + item.phase);
          const w2 = Math.sin(elapsed * item.speed * 1.72 + item.phase * 1.35) * 0.32;
          item.mesh.rotation.z = (w1 + w2) * item.amp * gust;
          item.mesh.rotation.x = Math.cos(elapsed * item.speed * 0.78 + item.phase) * item.amp * 0.52 * gust;
        }
      }

      if (typeof this.onBeforeRenderTick === 'function') {
        this.onBeforeRenderTick(elapsed);
      }
      this.renderer.render(this.scene, this.camera);
    } else {
      this.renderFallback25DFrame(elapsed);
    }

    if (!this.walkMode) {
      this.updateProjectedLabels();
    }
  }
}
