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
  JACKFRUIT: { icon: '🌿', crown: 0x14532d, fruit: 0xa3e635, fruitEmissive: 0x365314, r: 2.65, trunkH: 3.2, fruitCount: 4, fruitR: 0.48, hex: '#a3e635' },
  DURIAN:    { icon: '🌳', crown: 0x065f46, fruit: 0xca8a04, fruitEmissive: 0x422006, r: 3.0,  trunkH: 3.8, fruitCount: 4, fruitR: 0.44, hex: '#ca8a04' },
  GUAVA:     { icon: '🍈', crown: 0x4ade80, fruit: 0xd9f99d, fruitEmissive: 0x365314, r: 1.95, trunkH: 2.2, fruitCount: 4, fruitR: 0.36, hex: '#bef264' },
  COFFEE:    { icon: '☕', crown: 0x15803d, fruit: 0xdc2626, fruitEmissive: 0x7f1d1d, r: 1.45, trunkH: 1.35, fruitCount: 5, fruitR: 0.28, hex: '#dc2626' },
  PEPPER:    { icon: '🌶️', crown: 0x16a34a, fruit: 0xef4444, fruitEmissive: 0x7f1d1d, r: 1.0,  trunkH: 3.6, fruitCount: 4, fruitR: 0.26, hex: '#ef4444' },
  ARECA:     { icon: '🌴', crown: 0x22c55e, fruit: 0x84cc16, fruitEmissive: 0x000000, r: 1.55, trunkH: 6.0, fruitCount: 0, fruitR: 0.0,  hex: '#22c55e' },
  OTHER:     { icon: '🌱', crown: 0x10b981, fruit: 0xf472b6, fruitEmissive: 0x831843, r: 1.9,  trunkH: 2.2, fruitCount: 4, fruitR: 0.34, hex: '#f472b6' },
};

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
    this.pinMode = false;
    this.terrainMesh = null;
    this.specialTreeMeshes = [];
    this.pepperTreeMeshes = [];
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
      yaw: 0.22,
      pitch: 0.68,
      targetYaw: 0.22,
      targetPitch: 0.68,
      zoom: 0.86,
      targetZoom: 0.86,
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

  // Hàm tính cao độ địa hình đồi dốc thực tế (0m tại chân dốc Nam -> ~27m đỉnh đồi Bắc)
  // Có san phẳng bậc thang nhẹ tại Ao 1, Ao 2 và Nhà kho
  rawHillHeight(x, z) {
    const cfg = this.terrainConfig;
    const northComponent = (102.0 - z) * cfg.north_slope_factor;
    const westComponent = (25.0 - x) * cfg.west_slope_factor;
    const wave =
      Math.sin((x + 20) * 0.025) * Math.cos((z - 10) * 0.02) * cfg.undulation_amp +
      Math.sin((x - z) * 0.015) * (cfg.undulation_amp * 0.45);
    let h = northComponent + westComponent + wave;
    // Giữ độ dốc mượt ở vùng ngoài ranh
    return Math.max(-4.5, Math.min(31.0, h));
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

    // San sân phẳng cho Nhà kho & sân phơi
    if (infra.warehouse) {
      const c = infra.warehouse.center;
      const d = Math.hypot(x - c.x, z - c.z);
      const blend = 1 - smoothstep(9.0, 16.5, d);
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
    this.camera.position.set(145, 138, 195);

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

      const hemiLight = new THREE.HemisphereLight(0xdcfce7, 0x2a1810, 1.15);
      hemiLight.position.set(0, 260, 0);
      this.scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
      sunLight.position.set(140, 220, 95);
      this.scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x34d399, 0.42);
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

    // Cường điệu nhẹ cao độ đồi (1.28x) để nhìn rõ sườn dốc trong 2.5D
    const elevBoost = y * 1.28;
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

    if (this.pinMode) {
      // Dò gần đúng tọa độ thế giới (x, z) trên mặt đồi 2.5D gần điểm click nhất
      let bestX = 0, bestZ = 0, bestD = Infinity;
      for (let x = -110; x <= 105; x += 2.5) {
        for (let z = -120; z <= 105; z += 2.5) {
          const p = this.projectFallbackPoint(x, this.getTerrainHeight(x, z) + 0.3, z, w, h);
          const d = Math.hypot(p.x - mx, p.y - my);
          if (d < bestD) { bestD = d; bestX = x; bestZ = z; }
        }
      }
      this.onPinMapClick({
        x: Math.round(bestX * 100) / 100,
        z: Math.round(bestZ * 100) / 100,
        elevation_m: Math.round(this.terrainConfig.base_elevation_m + this.getTerrainHeight(bestX, bestZ)),
      });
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
        if (isInsideBox(jx, jz, infra.pond_2, 2.6)) continue;
        if (isInsideBox(jx, jz, infra.warehouse, 4.2)) continue;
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
      if (isInsideBox(px, pz, infra.pond_2, 2.4)) return false;
      if (isInsideBox(px, pz, infra.warehouse, 3.2)) return false;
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

        placed.push({
          x: chosen[0],
          z: chosen[1],
          plotId: plot.id,
          plotCode: plot.code || plot.id,
          plotName: plot.name || plot.code || plot.id,
          rowNumber: rowNum,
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
    const specialTrees = data.special_trees || [];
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
      const h = this.getTerrainHeight(c.x, c.z);
      this.createOrUpdatePlotLabel(plot, c, h);
    });

    if (infra.pond_1) {
      const c = infra.pond_1.center;
      const dim1 = infra.pond_1.area_m2 ? `${infra.pond_1.real_width_m}×${infra.pond_1.real_length_m}m = ${infra.pond_1.area_m2} m²` : `${infra.pond_1.water_level_percent}%`;
      this.createInfraLabel(`💧 Ao 1 (${dim1})`, new THREE.Vector3(c.x - 10.5, this.getTerrainHeight(c.x, c.z) + 3.2, c.z + 2.0));
    }
    if (infra.pond_2) {
      const c = infra.pond_2.center;
      const dim2 = infra.pond_2.area_m2 ? `${infra.pond_2.real_width_m}×${infra.pond_2.real_length_m}m = ${infra.pond_2.area_m2} m²` : `${infra.pond_2.water_level_percent}%`;
      this.createInfraLabel(`💧 Ao 2 (${dim2})`, new THREE.Vector3(c.x - 1.5, this.getTerrainHeight(c.x, c.z) + 5.6, c.z - 11.2));
    }
    if (infra.warehouse) {
      const c = infra.warehouse.center;
      this.createInfraLabel('🏠 Nhà kho', new THREE.Vector3(c.x, this.getTerrainHeight(c.x, c.z) + 8.5, c.z));
    }
    if (infra.main_gate) {
      const c = infra.main_gate.center;
      this.createInfraLabel('🚪 CỔNG', new THREE.Vector3(c.x, this.getTerrainHeight(c.x, c.z) + 5.5, c.z), 'gate');
    }
    if (arecaRow && this.arecaPoints.length) {
      const mid = this.computeArecaRowPoints(arecaRow)[6] || this.arecaPoints[0];
      this.createInfraLabel('🌴 Trồng cau', new THREE.Vector3(mid[0] - 4, this.getTerrainHeight(mid[0], mid[1]) + 8.6, mid[1] + 2), 'areca');
    }
    if (arecaEast) {
      const em = arecaEast.start_xz;
      this.createInfraLabel('🌴 Cau cà phê', new THREE.Vector3(em[0] + 6, this.getTerrainHeight(em[0], em[1]) + 7.2, em[1] - 9), 'areca');
    }
    specialTrees.forEach(sp => {
      const st = TREE_PIN_STYLES[(sp.type || 'OTHER').toUpperCase()] || TREE_PIN_STYLES.OTHER;
      const isCustom = String(sp.id || '').startsWith('CT-');
      const ox = sp.type === 'ORANGE' ? -1.0 : (sp.type === 'DURIAN' ? -8 : (sp.type === 'GUAVA' ? 8.5 : 0));
      const oz = sp.type === 'ORANGE' ? 3.5 : (sp.type === 'DURIAN' ? 10 : (isCustom ? -2.2 : 0));
      const labelPrefix = isCustom ? `${st.icon} ${sp.name}` : `${st.icon} * ${sp.name}`;
      this.createInfraLabel(labelPrefix, new THREE.Vector3(sp.x + ox, this.getTerrainHeight(sp.x, sp.z) + (sp.type === 'ARECA' ? 7.8 : 5.8), sp.z + oz), isCustom ? 'pinned' : 'special');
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
    this.cropsGroup3D = new THREE.Group();
    this.farmRoot.add(this.cropsGroup3D);
    plots.forEach(plot => this.buildSlopedPlotAndCrops3D(plot));

    // 7. Hàng cau dọc lối đi chính & dải cau cà phê trên Kho + Trụ tiêu theo hàng + Cây đặc biệt (* cam, * ổi, cây ghim)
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
    const segs = 56;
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
      const y = this.getTerrainHeight(x, z) - 0.15;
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
    const minH = -2;
    const maxH = 29;
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.32,
    });

    // Dựng đường đồng mức bám dọc theo mặt cắt sườn đồi qua giải thuật tìm giao điểm theo cột X
    for (let level = minH; level <= maxH; level += step) {
      const pts = [];
      for (let x = -115; x <= 105; x += 5) {
        // Tìm z sao cho rawHillHeight(x, z) ≈ level (dùng tìm kiếm nhị phân 6 bước)
        let lo = -125, hi = 115;
        for (let iter = 0; iter < 8; iter++) {
          const mid = (lo + hi) * 0.5;
          if (this.rawHillHeight(x, mid) > level) lo = mid;
          else hi = mid;
        }
        const z = (lo + hi) * 0.5;
        if (z >= -122 && z <= 112 && pointInPolygon(x, z, activeBoundary)) {
          pts.push(new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.52, z));
        } else if (pts.length > 1) {
          this.contourGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
          pts.length = 0;
        } else {
          pts.length = 0;
        }
      }
      if (pts.length > 1) {
        this.contourGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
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
    const outerRoadPoints = [
      [-99, -95],
      [-97, -45],
      [-103, 10],
      [-107, 31],
      [-82, 72],
      [-59, 106],
      [-34, 118],
      [-4, 114],
      [18, 104],
      [63, 97],
      [106, 90],
    ];
    this.buildSlopedRibbon(outerRoadPoints, 7.2, 0x334155, 0.22, 0xfbbf24);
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
    const canopyColor = isOld ? 0x14532d : (isYoung ? 0x4ade80 : 0x16a34a);

    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.22, trunkH, 5),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }),
      positions.length
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(canopyR, 1),
      new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.78 }),
      positions.length
    );

    let berryInst = null;
    if (plot.status === 'HARVESTING') {
      berryInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.38, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
        positions.length
      );
    }

    const dummy = new THREE.Object3D();
    positions.forEach(([x, z], i) => {
      const groundY = this.getTerrainHeight(x, z) + 0.28;
      const sc = 0.88 + ((i % 4) * 0.06);

      dummy.position.set(x, groundY + trunkH * 0.5, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, groundY + trunkH + canopyR * 0.48, z);
      dummy.scale.set(sc, sc * 0.78, sc);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);

      if (berryInst) {
        dummy.position.set(x + 0.48, groundY + trunkH + canopyR * 0.55, z + 0.3);
        dummy.scale.set(1, 0.75, 1);
        dummy.updateMatrix();
        berryInst.setMatrixAt(i, dummy.matrix);
      }
    });

    this.cropsGroup3D.add(trunkInst, canopyInst);
    if (berryInst) this.cropsGroup3D.add(berryInst);
  }

  buildArecaRow3D() {
    if (!this.arecaPoints.length) return;
    // Cây cau thân cao mảnh + tán lá xanh tươi dọc bên trái lối đi chính
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.24, 6.2, 7),
      new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 }),
      this.arecaPoints.length
    );
    const crownInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.55, 2.5, 7),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 }),
      this.arecaPoints.length
    );

    const dummy = new THREE.Object3D();
    this.arecaPoints.forEach(([x, z], i) => {
      const gy = this.getTerrainHeight(x, z) + 0.25;
      dummy.position.set(x, gy + 3.1, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, gy + 6.6, z);
      dummy.rotation.set(Math.PI, i * 0.4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    });

    this.cropsGroup3D.add(trunkInst, crownInst);
  }

  buildPlotPepperTrees3D(plots) {
    this.pepperTreeMeshes = [];
    if (!plots || !plots.length || !this.cropsGroup3D) return;

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x052e16, roughness: 0.65 });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, roughness: 0.32 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false });

    const pillarGeo = new THREE.CylinderGeometry(0.22, 0.27, 4.3, 7);
    const vineGeo = new THREE.CylinderGeometry(0.76, 0.92, 3.5, 8);
    const crownGeo = new THREE.SphereGeometry(0.78, 8, 6);
    const berryGeo = new THREE.SphereGeometry(0.28, 7, 7);
    const ringGeo = new THREE.RingGeometry(0.92, 1.32, 20);
    const hitGeo = new THREE.CylinderGeometry(1.9, 1.9, 5.2, 8);

    plots.forEach(plot => {
      const pts = this.plotPepperPoints.get(plot.id) || [];
      pts.forEach(pp => {
        const gy = this.getTerrainHeight(pp.x, pp.z) + 0.28;
        const g = new THREE.Group();
        g.position.set(pp.x, gy, pp.z);

        const baseRing = new THREE.Mesh(ringGeo, ringMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.22;
        g.add(baseRing);

        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.y = 2.15;
        g.add(pillar);

        const vine = new THREE.Mesh(vineGeo, vineMat);
        vine.position.y = 2.25;
        g.add(vine);

        const top = new THREE.Mesh(crownGeo, vineMat);
        top.position.y = 4.05;
        top.scale.set(1.0, 0.72, 1.0);
        g.add(top);

        // Chùm quả tiêu đỏ nổi bật dễ nhận ra cả từ góc nhìn toàn cảnh lẫn Street View 5D
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2;
          const rad = b % 2 === 0 ? 1.02 : 0.88;
          const by = 1.6 + (b % 3) * 0.95;
          const berry = new THREE.Mesh(berryGeo, berryMat);
          berry.position.set(Math.cos(ang) * rad, by, Math.sin(ang) * rad);
          g.add(berry);
        }

        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.y = 2.6;
        hitMesh.userData = { type: 'PLOT_PEPPER', plotId: pp.plotId, rowNumber: pp.rowNumber };
        g.add(hitMesh);
        this.pepperTreeMeshes.push(hitMesh);

        this.cropsGroup3D.add(g);
      });
    });
  }

  buildSpecialTrees3D(specialTrees) {
    this.specialTreeMeshes = [];
    if (!specialTrees || !specialTrees.length) return;
    specialTrees.forEach(sp => {
      const tType = (sp.type || 'OTHER').toUpperCase();
      const st = TREE_PIN_STYLES[tType] || TREE_PIN_STYLES.OTHER;
      const isCustom = String(sp.id || '').startsWith('CT-');
      const gy = this.getTerrainHeight(sp.x, sp.z) + 0.28;
      const g = new THREE.Group();
      g.position.set(sp.x, gy, sp.z);

      // Vòng ghim nổi bật dưới gốc đối với cây người dùng tự ghim thêm
      if (isCustom) {
        const pinRing = new THREE.Mesh(
          new THREE.RingGeometry(1.45, 2.05, 24),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        pinRing.rotation.x = -Math.PI / 2;
        pinRing.position.y = 0.25;
        g.add(pinRing);
      }

      if (tType === 'ARECA') {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.26, st.trunkH, 7),
          new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 })
        );
        trunk.position.y = st.trunkH * 0.5;
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(st.r, 2.6, 7),
          new THREE.MeshStandardMaterial({ color: st.crown, roughness: 0.65 })
        );
        crown.position.y = st.trunkH + 0.5;
        crown.rotation.x = Math.PI;
        g.add(trunk, crown);
      } else if (tType === 'PEPPER') {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.36, st.trunkH, 7),
          new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 })
        );
        pillar.position.y = st.trunkH * 0.5;
        const vine = new THREE.Mesh(
          new THREE.CylinderGeometry(0.88, 1.05, st.trunkH - 0.5, 8),
          new THREE.MeshStandardMaterial({ color: st.crown, roughness: 0.72 })
        );
        vine.position.y = st.trunkH * 0.5 + 0.2;
        g.add(pillar, vine);
      } else {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(tType === 'DURIAN' ? 0.35 : 0.22, tType === 'DURIAN' ? 0.5 : 0.3, st.trunkH, 7),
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
        g.add(crown);
      }

      if (st.fruitCount > 0) {
        const distR = st.r * 0.56;
        const fy = tType === 'PEPPER' ? st.trunkH * 0.58 : (st.trunkH + st.r * 0.52);
        for (let k = 0; k < st.fruitCount; k++) {
          const ang = (k / st.fruitCount) * Math.PI * 2;
          const fruit = new THREE.Mesh(
            new THREE.SphereGeometry(st.fruitR, 8, 8),
            new THREE.MeshStandardMaterial({ color: st.fruit, emissive: st.fruitEmissive, roughness: 0.35 })
          );
          fruit.position.set(Math.cos(ang) * distR, fy + (k % 2) * 0.28, Math.sin(ang) * distR);
          g.add(fruit);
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

  buildPond3D(pondCfg) {
    if (!pondCfg) return;
    const c = pondCfg.center;
    const baseY = this.getTerrainHeight(c.x, c.z);
    const group = new THREE.Group();
    group.position.set(c.x, baseY, c.z);
    group.rotation.y = pondCfg.rot_y || 0;

    // Bờ kè đất / bê tông vững chắc phía sườn dốc thấp
    const bank = new THREE.Mesh(
      new THREE.BoxGeometry(pondCfg.size.width + 2.8, 2.8, pondCfg.size.depth + 2.8),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 })
    );
    bank.position.y = -0.35;
    group.add(bank);

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(pondCfg.size.width, pondCfg.size.depth),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x082f49,
        roughness: 0.16,
        metalness: 0.4,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 1.12;
    group.add(water);
    this.waterMeshes.push({ mesh: water, baseY: 1.12 });

    this.farmRoot.add(group);
  }

  buildInfrastructure3D(infra) {
    // Ao 1 nằm ngang & Ao 2 nằm dọc (bậc thang sườn đồi)
    this.buildPond3D(infra.pond_1);
    this.buildPond3D(infra.pond_2);

    // Nhà kho & sân phơi
    if (infra.warehouse) {
      const wh = infra.warehouse;
      const gy = this.getTerrainHeight(wh.center.x, wh.center.z);
      const whGroup = new THREE.Group();
      whGroup.position.set(wh.center.x, gy, wh.center.z);

      const yard = new THREE.Mesh(
        new THREE.BoxGeometry(wh.size.width + 3.5, 1.4, wh.size.depth + 3.5),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 })
      );
      yard.position.y = -0.25;
      whGroup.add(yard);

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 4.4, 7.2),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
      );
      body.position.set(0, 2.5, -1.5);
      whGroup.add(body);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(7.2, 2.8, 4),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 })
      );
      roof.position.set(0, 6.0, -1.5);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.12, 1, 0.88);
      whGroup.add(roof);

      this.farmRoot.add(whGroup);
    }

    // Cổng chính phía Nam (màu xanh lá nổi bật đúng hình vẽ tay)
    if (infra.main_gate) {
      const g = infra.main_gate;
      const gy = this.getTerrainHeight(g.center.x, g.center.z);
      const gateGroup = new THREE.Group();
      gateGroup.position.set(g.center.x, gy, g.center.z);
      gateGroup.rotation.y = g.rot_y || 0.42;

      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 });
      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), pillarMat);
      leftPillar.position.set(-4.0, 2.2, 0);
      const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), pillarMat);
      rightPillar.position.set(4.0, 2.2, 0);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.9, 0.7),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 })
      );
      bar.position.set(0, 4.3, 0);
      gateGroup.add(leftPillar, rightPillar, bar);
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
      this.selectPlot(plot.id, true);
    });
    this.labelsLayer.appendChild(el);
    this.plotLabelEls.set(plot.id, {
      el,
      pos3D: new THREE.Vector3(centroid.x, groundY + 7.2, centroid.z),
    });
  }

  createInfraLabel(text, pos3D, kind = 'default') {
    const el = document.createElement('div');
    el.className = 'label-3d-infra';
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
    el.textContent = text;
    this.labelsLayer.appendChild(el);
    this.infraLabelEls.push({ el, pos3D });
  }

  buildWalkWaypoints3D(paths) {
    this.walkWaypoints = [];
    this.walkWaypointMeshes = [];
    this.walkWaypointsGroup = new THREE.Group();

    // Tuyến dẫn đường liên hoàn chuẩn từ Cổng chính -> Hàng cau -> Ngã 3 Ao 1 -> Rẽ phải qua Ao 1 & Ao 2 -> Ngã 3 Khu cà trung -> Đỉnh đồi
    this.mainTourRoute = [
      { x: 6.5,   z: 78.0,  name: 'Cổng chính dẫn lên Nhà kho' },
      { x: -1.0,  z: 62.0,  name: 'Cổng chính' },
      { x: -8.5,  z: 31.0,  name: 'Đầu lối đi chính (cạnh Nhà kho)' },
      { x: -14.5, z: 11.0,  name: 'Dọc hàng cau' },
      { x: -19.5, z: -2.5,  name: 'Gần Ngã 3 Ao 1' },
      { x: -24.5, z: -14.5, name: 'Ngã 3 Ao 1 (chuẩn bị rẽ phải)' },
      { x: -14.0, z: -17.0, name: 'Đã rẽ phải qua Ao 1' },
      { x: -3.5,  z: -19.5, name: 'Đang đi giữa Ao 1 & Ao 2 (cạnh * Cây cam)' },
      { x: 5.5,   z: -21.6, name: 'Sắp tới Ngã 3 Khu cà trung' },
      { x: 13.5,  z: -23.5, name: 'Ngã 3 Khu cà trung' },
      { x: 6.5,   z: -38.0, name: 'Đường lên Khu cà trung (cạnh * Cây ổi)' },
      { x: -10.0, z: -62.0, name: 'Giữa Khu cà trung (<10 năm)' },
      { x: -30.0, z: -88.0, name: 'Gần đỉnh đồi Bắc' },
      { x: -48.0, z: -109.0, name: 'Đỉnh Khu cà trung (711m)' },
    ];
    this.tourIndex = 0;

    const makeArrowGeo = () => {
      const s = new THREE.Shape();
      s.moveTo(0, 1.35);
      s.lineTo(-1.05, -0.75);
      s.lineTo(0, -0.2);
      s.lineTo(1.05, -0.75);
      s.closePath();
      const g = new THREE.ShapeGeometry(s);
      g.rotateX(-Math.PI / 2);
      return g;
    };
    const arrowGeo = makeArrowGeo();
    const discGeo = new THREE.RingGeometry(1.5, 2.05, 24);
    discGeo.rotateX(-Math.PI / 2);

    paths.forEach(path => {
      const pts = path.points_xz || [];
      if (pts.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const totalLen = curve.getLength();
      const steps = Math.max(3, Math.floor(totalLen / 9.5));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = curve.getPoint(t);
        if (this.walkWaypoints.some(existing => Math.hypot(existing.x - p.x, existing.z - p.z) < 4.5)) {
          continue;
        }
        const tangent = curve.getTangent(t).normalize();
        const yaw = Math.atan2(-tangent.x, -tangent.z);
        const gy = this.getTerrainHeight(p.x, p.z) + 1.45;

        const wp = { x: p.x, z: p.z, yaw, pathName: path.name || 'Lối đi nội bộ', pathId: path.id };
        this.walkWaypoints.push(wp);

        const g = new THREE.Group();
        g.position.set(p.x, gy, p.z);
        g.rotation.y = yaw;

        const disc = new THREE.Mesh(
          discGeo,
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthTest: false })
        );
        disc.scale.set(1.3, 1, 1.3);
        disc.renderOrder = 20;
        const arrow = new THREE.Mesh(
          arrowGeo,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, side: THREE.DoubleSide, depthTest: false })
        );
        arrow.scale.set(1.3, 1, 1.3);
        arrow.position.y = 0.14;
        arrow.renderOrder = 21;
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(2.8, 2.8, 2.2, 12),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
        );
        hitMesh.userData = { type: 'WALK_WP', wp };
        this.walkWaypointMeshes.push(hitMesh);

        g.add(disc, arrow, hitMesh);
        this.walkWaypointsGroup.add(g);
      }
    });

    // Vòng chỉ hướng màu vàng nổi bật tại 2 NGÃ BA chính (điểm đích đưa thẳng RA HẲN khỏi ngã 3 để thấy đường mới ngay!)
    this.junctionDefs = [
      {
        key: 'J_AO1',
        name: 'Ngã 3 Ao 1 & Hàng cau',
        x: -24.5,
        z: -14.5,
        exits: [
          { label: '↪ Rẽ phải qua Ao 1 & Ao 2', x: -3.5, z: -19.5, yaw: Math.atan2(-(13.5 - (-3.5)), -(-23.5 - (-19.5))), name: 'Đang đi thẳng ngang qua Ao 1 & Ao 2', tourIdx: 7 },
          { label: '↖️ Lên ranh Tây Bắc (đường mới)', x: -41.8, z: -32.2, yaw: Math.atan2(-(-56.5 - (-41.8)), -(-51.5 - (-32.2))), name: 'Lối đi ranh Tây Bắc (giữa cà già & cà trung)' },
          { label: '↩ Quay về Hàng cau / Kho', x: -14.5, z: 11.0, yaw: Math.atan2(-(-8.5 - (-14.5)), -(31.0 - 11.0)), name: 'Quay về lối đi chính dọc hàng cau', tourIdx: 3 },
        ],
      },
      {
        key: 'J_TRUNG',
        name: 'Ngã 3 Khu cà trung',
        x: 13.5,
        z: -23.5,
        exits: [
          { label: '⬆️ Rẽ trái lên Khu cà trung', x: 6.5, z: -38.0, yaw: Math.atan2(-(-10.0 - 6.5), -(-62.0 - (-38.0))), name: 'Đường đi dọc Khu cà trung (cạnh * Cây ổi)', tourIdx: 10 },
          { label: '➡️ Đi thẳng nhánh Đông', x: 28.0, z: -26.5, yaw: Math.atan2(-(42.5 - 28.0), -(-29.0 - (-26.5))), name: 'Lối ngang phía Đông Khu cà nhỏ', tourIdx: 9 },
          { label: '⬅️ Quay lại Ao 1 & Ao 2', x: -3.5, z: -19.5, yaw: Math.atan2(-(-24.5 - (-3.5)), -(-14.5 - (-19.5))), name: 'Quay lại ngang Ao 1 & Ao 2', tourIdx: 7 },
        ],
      },
    ];

    this.junctionDefs.forEach(j => {
      const gy = this.getTerrainHeight(j.x, j.z) + 1.5;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.3, 3.1, 28),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.98, side: THREE.DoubleSide, depthTest: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(j.x, gy, j.z);
      ring.renderOrder = 22;
      this.walkWaypointsGroup.add(ring);

      j.exits.forEach(ex => {
        const dx = ex.x - j.x;
        const dz = ex.z - j.z;
        const len = Math.hypot(dx, dz) || 1;
        const ax = j.x + (dx / len) * 5.6;
        const az = j.z + (dz / len) * 5.6;
        const ay = this.getTerrainHeight(ax, az) + 1.55;
        const ag = new THREE.Group();
        ag.position.set(ax, ay, az);
        ag.rotation.y = ex.yaw;

        const aDisc = new THREE.Mesh(
          discGeo,
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.98, side: THREE.DoubleSide, depthTest: false })
        );
        aDisc.scale.set(1.35, 1, 1.35);
        aDisc.renderOrder = 22;
        const aTip = new THREE.Mesh(
          arrowGeo,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, side: THREE.DoubleSide, depthTest: false })
        );
        aTip.scale.set(1.4, 1, 1.4);
        aTip.position.y = 0.16;
        aTip.renderOrder = 23;
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(3.2, 3.2, 2.4, 12),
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

  startWalkMode(spotKey = 'GATE') {
    this.walkMode = true;
    this.viewMode = 'WALK';
    this.cameraAnim = null;
    if (this.walkWaypointsGroup) this.walkWaypointsGroup.visible = true;
    if (this.controls) this.controls.enabled = false;
    this.onModeChange('WALK', this.activeRowInfo);
    this.jumpToWalkSpot(spotKey);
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
    const targetPos = new THREE.Vector3(x, gy + 4.8, z);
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
    this.walkPos.set(nx, this.getTerrainHeight(nx, nz) + 4.8, nz);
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
        this.tweenCamera(new THREE.Vector3(-4, 415, -20), new THREE.Vector3(-4, 8, -26));
      } else {
        this.fbCamera.targetYaw = 0;
        this.fbCamera.targetPitch = 1.56;
        this.fbCamera.targetZoom = 0.68;
        this.fbCamera.targetPanX = -4;
        this.fbCamera.targetPanZ = -20;
      }
    } else if (mode === 'SLOPE') {
      // Mặt cắt ngang sườn đồi từ phía Đông nhìn thẳng sang Tây để thấy rõ độ dốc từ đỉnh Bắc xuống Cổng Nam
      if (this.webglReady) {
        this.tweenCamera(new THREE.Vector3(265, 58, 12), new THREE.Vector3(-10, 12, -8));
      } else {
        this.fbCamera.targetYaw = 1.38;
        this.fbCamera.targetPitch = 0.24;
        this.fbCamera.targetZoom = 0.80;
        this.fbCamera.targetPanX = -6;
        this.fbCamera.targetPanZ = -8;
      }
    } else {
      // Góc nghiêng 3D mặc định thấy rõ cả mặt bằng lẫn độ dốc đồi
      if (this.webglReady) {
        this.tweenCamera(new THREE.Vector3(155, 148, 215), new THREE.Vector3(-10, 12, -8));
      } else {
        this.fbCamera.targetYaw = 0.22;
        this.fbCamera.targetPitch = 0.68;
        this.fbCamera.targetZoom = 0.86;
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
      this.walkYaw += dx * 0.0045;
      this.walkPitch = Math.max(-0.55, Math.min(0.65, this.walkPitch - dy * 0.004));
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
      if (this.walkMode && this.walkWaypointMeshes.length) {
        const wpHits = this.raycaster.intersectObjects(this.walkWaypointMeshes, false);
        if (wpHits.length > 0) {
          const wp = wpHits[0].object.userData.wp;
          if (typeof wp.tourIdx === 'number') this.tourIndex = wp.tourIdx;
          // Tự động xoay mượt theo hướng nhánh đường mới khi bấm mũi tên (không bị kẹt nhìn vào bờ ao/cây!)
          this.moveWalkCameraSmooth(wp.x, wp.z, wp.yaw, this.walkPitch, wp.pathName);
          return;
        }
      }
      if (!this.walkMode && this.specialTreeMeshes.length) {
        const stHits = this.raycaster.intersectObjects(this.specialTreeMeshes, false);
        if (stHits.length > 0) {
          this.onPinTreeClick(stHits[0].object.userData.tree);
          return;
        }
      }
      if (!this.walkMode && this.pepperTreeMeshes.length) {
        const ppHits = this.raycaster.intersectObjects(this.pepperTreeMeshes, false);
        if (ppHits.length > 0) {
          this.selectPlot(ppHits[0].object.userData.plotId, true);
          return;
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

    // 1. Lưới chân đồi đáy (cao độ 0m -> dễ nhận ra sườn đồi dốc lên cao)
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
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

    // 2. Đường giao thông ngoài (Tây & Nam)
    const roadPts = [[-99, -95], [-97, -45], [-103, 10], [-107, 31], [-82, 72], [-59, 106], [-34, 118], [-4, 114], [18, 104], [63, 97], [106, 90]];
    ctx.beginPath();
    roadPts.forEach(([rx, rz], idx) => {
      const p = this.projectFallbackPoint(rx, this.getTerrainHeight(rx, rz), rz, w, h);
      if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 12 * c.zoom;
    ctx.lineCap = 'round';
    ctx.stroke();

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
      ctx.fillStyle = isSelected ? '#15803d' : st.hexFill;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#ffffff' : st.hexStroke;
      ctx.lineWidth = isSelected ? 2.6 : 1.6;
      ctx.stroke();
    });

    // 6. Đường đồng mức (Contour Lines)
    if (this.showContours && activeBoundary.length >= 3) {
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.42)';
      ctx.lineWidth = 1.2;
      for (let level = 0; level <= 27; level += 3) {
        ctx.beginPath();
        let started = false;
        for (let x = -105; x <= 98; x += 6) {
          let lo = -120, hi = 108;
          for (let iter = 0; iter < 7; iter++) {
            const mid = (lo + hi) * 0.5;
            if (this.rawHillHeight(x, mid) > level) lo = mid;
            else hi = mid;
          }
          const z = (lo + hi) * 0.5;
          if (pointInPolygon(x, z, activeBoundary)) {
            const p = this.projectFallbackPoint(x, this.getTerrainHeight(x, z) + 0.5, z, w, h);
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

    // 8. Cây cà phê phân biệt rõ độ tuổi
    sortedPlots.forEach(plot => {
      const isOld = plot.crop_type === 'COFFEE_OLD';
      const isYoung = plot.crop_type === 'COFFEE_YOUNG';
      const treeH = isOld ? 3.2 : (isYoung ? 1.5 : 2.3);
      const r = isOld ? 3.3 : (isYoung ? 1.8 : 2.6);
      const fill = isOld ? '#14532d' : (isYoung ? '#4ade80' : '#16a34a');

      (this.plotCropPoints.get(plot.id) || []).forEach(([tx, tz]) => {
        const gy = this.getTerrainHeight(tx, tz) + 0.3;
        const base = this.projectFallbackPoint(tx, gy, tz, w, h);
        const top = this.projectFallbackPoint(tx, gy + treeH, tz, w, h);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y);
        ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.4 * c.zoom; ctx.stroke();
        ctx.beginPath(); ctx.arc(top.x, top.y, r * c.zoom, 0, Math.PI * 2);
        ctx.fillStyle = fill; ctx.fill();
      });

      // 8b. Trụ tiêu xen canh giữa 2 hàng cà phê theo đúng số liệu plot_rows
      (this.plotPepperPoints.get(plot.id) || []).forEach(pp => {
        const gy = this.getTerrainHeight(pp.x, pp.z) + 0.3;
        const base = this.projectFallbackPoint(pp.x, gy, pp.z, w, h);
        const top = this.projectFallbackPoint(pp.x, gy + 4.4, pp.z, w, h);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y);
        ctx.strokeStyle = '#15803d'; ctx.lineWidth = Math.max(2.0, 2.8 * c.zoom); ctx.stroke();
        ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2.7, 2.8 * c.zoom), 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444'; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.0; ctx.stroke();
      });
    });

    // 9. Hàng cau dọc bên trái lối đi chính & dải cau cà phê
    this.arecaPoints.forEach(([ax, az]) => {
      const gy = this.getTerrainHeight(ax, az) + 0.3;
      const base = this.projectFallbackPoint(ax, gy, az, w, h);
      const top = this.projectFallbackPoint(ax, gy + 6.8, az, w, h);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y);
      ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 2 * c.zoom; ctx.stroke();
      ctx.beginPath(); ctx.arc(top.x, top.y, 3.2 * c.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#22c55e'; ctx.fill();
    });

    // 9b. Các cây đặc biệt (*) & cây ghim thêm (Cam, Xoài, Bơ, Mít, Sầu riêng, Ổi...)
    (this.specialTrees || []).forEach(sp => {
      const st = TREE_PIN_STYLES[(sp.type || 'OTHER').toUpperCase()] || TREE_PIN_STYLES.OTHER;
      const gy = this.getTerrainHeight(sp.x, sp.z) + 0.3;
      const top = this.projectFallbackPoint(sp.x, gy + (sp.type === 'DURIAN' ? 5.2 : 3.2), sp.z, w, h);
      ctx.beginPath();
      ctx.arc(top.x, top.y, (sp.type === 'DURIAN' ? 6.5 : 4.8) * c.zoom, 0, Math.PI * 2);
      ctx.fillStyle = st.hex;
      ctx.fill();
      ctx.strokeStyle = String(sp.id || '').startsWith('CT-') ? '#fbbf24' : '#fff';
      ctx.lineWidth = String(sp.id || '').startsWith('CT-') ? 2.2 : 1.5;
      ctx.stroke();
    });

    // 10. Ao 1 nằm ngang & Ao 2 nằm dọc
    const drawPond = (pond) => {
      if (!pond) return;
      const cx = pond.center.x, cz = pond.center.z;
      const pw = pond.size.width * 0.5, pd = pond.size.depth * 0.5;
      const rot = pond.rot_y || 0;
      const cosR = Math.cos(rot), sinR = Math.sin(rot);
      const gy = this.getTerrainHeight(cx, cz) + 0.8 + Math.sin(elapsed * 2) * 0.04;
      const corners = [[-pw, -pd], [pw, -pd], [pw, pd], [-pw, pd]].map(([dx, dz]) => {
        // Khớp đúng chiều quay Three.js rotation.y (+rot)
        const wx = cx + dx * cosR + dz * sinR;
        const wz = cz - dx * sinR + dz * cosR;
        return this.projectFallbackPoint(wx, gy, wz, w, h);
      });
      ctx.beginPath();
      corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = '#0284c7'; ctx.fill();
      ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2; ctx.stroke();
    };
    drawPond(infra.pond_1);
    drawPond(infra.pond_2);

    // 11. Nhà kho
    if (infra.warehouse) {
      const wh = infra.warehouse;
      const gy = this.getTerrainHeight(wh.center.x, wh.center.z) + 1.5;
      const p = this.projectFallbackPoint(wh.center.x, gy, wh.center.z, w, h);
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(p.x - 10 * c.zoom, p.y - 8 * c.zoom, 20 * c.zoom, 14 * c.zoom);
      ctx.fill(); ctx.stroke();
    }

    // 12. Cổng chính
    if (infra.main_gate) {
      const g = infra.main_gate;
      const p = this.projectFallbackPoint(g.center.x, this.getTerrainHeight(g.center.x, g.center.z) + 1.8, g.center.z, w, h);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(p.x - 9 * c.zoom, p.y); ctx.lineTo(p.x + 9 * c.zoom, p.y); ctx.stroke();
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
      // Ưu tiên xếp nhãn: Khu cà -> Hạ tầng & Cây ghim -> Mốc địa danh
      this.plotLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el, placedItems));
      this.infraLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el, placedItems));
      this.landmarkLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el, placedItems));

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
      headingDeg = ((this.fbCamera.yaw * 180) / Math.PI + 360) % 360;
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
        if (this.walkAnim) {
          this.walkAnim.progress = Math.min(1, this.walkAnim.progress + 0.045);
          const t = 1 - Math.pow(1 - this.walkAnim.progress, 3);
          this.walkPos.lerpVectors(this.walkAnim.startPos, this.walkAnim.endPos, t);
          this.walkYaw = this.walkAnim.startYaw + (this.walkAnim.endYaw - this.walkAnim.startYaw) * t;
          this.walkPitch = this.walkAnim.startPitch + (this.walkAnim.endPitch - this.walkAnim.startPitch) * t;
          if (this.walkAnim.progress >= 1) this.walkAnim = null;
        }
        // Phím W/A/S/D hoặc mũi tên để bước đi dọc địa hình đồi
        const moveSpd = 0.52;
        const fwdX = -Math.sin(this.walkYaw);
        const fwdZ = -Math.cos(this.walkYaw);
        const rightX = Math.cos(this.walkYaw);
        const rightZ = -Math.sin(this.walkYaw);
        let moved = false;
        if (this.walkKeys.w || this.walkKeys.arrowup) { this.walkPos.x += fwdX * moveSpd; this.walkPos.z += fwdZ * moveSpd; moved = true; }
        if (this.walkKeys.s || this.walkKeys.arrowdown) { this.walkPos.x -= fwdX * moveSpd; this.walkPos.z -= fwdZ * moveSpd; moved = true; }
        if (this.walkKeys.a || this.walkKeys.arrowleft) { this.walkPos.x -= rightX * moveSpd; this.walkPos.z -= rightZ * moveSpd; moved = true; }
        if (this.walkKeys.d || this.walkKeys.arrowright) { this.walkPos.x += rightX * moveSpd; this.walkPos.z += rightZ * moveSpd; moved = true; }
        if (this.walkKeys.q) { this.walkAnim = null; this.walkYaw += 0.035; }
        if (this.walkKeys.e) { this.walkAnim = null; this.walkYaw -= 0.035; }
        if (moved) {
          this.walkAnim = null;
          this.walkPos.x = Math.max(-135, Math.min(125, this.walkPos.x));
          this.walkPos.z = Math.max(-135, Math.min(125, this.walkPos.z));
          this.walkPos.y = this.getTerrainHeight(this.walkPos.x, this.walkPos.z) + 4.8;
          this.checkNearbyJunction(this.walkPos.x, this.walkPos.z);
          if (Math.floor(elapsed * 8) !== this._lastMetaTick) {
            this._lastMetaTick = Math.floor(elapsed * 8);
            this.updateWalkMetaDisplay(this.walkPos.x, this.walkPos.z, '');
          }
        }
        this.camera.position.copy(this.walkPos);
        const lookDist = 18;
        const lx = this.walkPos.x - Math.sin(this.walkYaw) * Math.cos(this.walkPitch) * lookDist;
        const ly = this.walkPos.y + Math.sin(this.walkPitch) * lookDist;
        const lz = this.walkPos.z - Math.cos(this.walkYaw) * Math.cos(this.walkPitch) * lookDist;
        this.camera.lookAt(lx, ly, lz);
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

      if (this.walkWaypointsGroup && this.walkWaypointsGroup.visible) {
        const pulseScale = 1 + Math.sin(elapsed * 3.6) * 0.08;
        this.walkWaypointsGroup.children.forEach(ch => ch.scale.set(pulseScale, 1, pulseScale));
      }

      this.plotMeshes.forEach((mesh, id) => {
        const plot = mesh.userData.plotData;
        if (plot.status === 'PEST_ALERT' && id !== this.selectedPlotId) {
          const pulse = (Math.sin(elapsed * 4.2) + 1) * 0.5;
          mesh.material.emissive.setRGB(0.22 + pulse * 0.35, 0.02, 0.04);
        }
      });

      this.waterMeshes.forEach((w, idx) => {
        w.mesh.position.y = w.baseY + Math.sin(elapsed * 2.0 + idx) * 0.03;
      });

      this.renderer.render(this.scene, this.camera);
    } else {
      this.renderFallback25DFrame(elapsed);
    }

    this.updateProjectedLabels();
  }
}
