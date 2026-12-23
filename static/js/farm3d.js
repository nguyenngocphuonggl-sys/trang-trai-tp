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
  const pushTri = (ax, az, bx, bz, cx, cz) => {
    positions.push(
      ax, heightFn(ax, az) + yOffset, az,
      bx, heightFn(bx, bz) + yOffset, bz,
      cx, heightFn(cx, cz) + yOffset, cz
    );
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
    this.viewMode = 'DEFAULT';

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
        if (!pointInPolygon(jx, jz, poly) || distanceToPolygonEdges(jx, jz, poly) < 2.2) continue;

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
    this.arecaPoints = [
      ...this.computeArecaRowPoints(arecaRow),
      ...this.computeArecaRowPoints(arecaEast),
    ];
    this.specialTrees = specialTrees;
    let totalTreeInstances = this.arecaPoints.length + specialTrees.length;

    plots.forEach(p => {
      this.plotsDataMap.set(p.id, p);
      const pts = this.computeCropPositionsForPlot(p);
      this.plotCropPoints.set(p.id, pts);
      totalTreeInstances += pts.length;
    });

    // Luôn dựng nhãn HTML dùng chung cho WebGL và Fallback 2.5D
    plots.forEach(plot => {
      const c = getPolygonCentroid(plot.polygon_xz || [[0, 0]]);
      const h = this.getTerrainHeight(c.x, c.z);
      this.createOrUpdatePlotLabel(plot, c, h);
    });

    if (infra.pond_1) {
      const c = infra.pond_1.center;
      this.createInfraLabel(`💧 Ao 1 (ngang) • ${infra.pond_1.water_level_percent}%`, new THREE.Vector3(c.x - 10.5, this.getTerrainHeight(c.x, c.z) + 3.2, c.z + 2.0));
    }
    if (infra.pond_2) {
      const c = infra.pond_2.center;
      this.createInfraLabel(`💧 Ao 2 (dọc) • ${infra.pond_2.water_level_percent}%`, new THREE.Vector3(c.x - 1.5, this.getTerrainHeight(c.x, c.z) + 5.6, c.z - 11.2));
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
      const icon = sp.type === 'DURIAN' ? '🌳' : (sp.type === 'ORANGE' ? '🍊' : '🍈');
      const ox = sp.type === 'ORANGE' ? -1.0 : (sp.type === 'DURIAN' ? -8 : 8.5);
      const oz = sp.type === 'ORANGE' ? 3.5 : (sp.type === 'DURIAN' ? 10 : 0);
      this.createInfraLabel(`${icon} * ${sp.name}`, new THREE.Vector3(sp.x + ox, this.getTerrainHeight(sp.x, sp.z) + 5.6, sp.z + oz), 'special');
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
    this.buildCompassHtmlLabels();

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

    // 7. Hàng cau dọc lối đi chính & dải cau cà phê trên Kho + Cây đặc biệt (* sầu riêng, * cam, * ổi)
    this.buildArecaRow3D();
    this.buildSpecialTrees3D(specialTrees);

    // 8. Ao 1 nằm ngang, Ao 2 nằm dọc, Nhà kho, Cổng chính
    this.buildInfrastructure3D(infra);

    // 9. Cọc mốc GPS 1..27 bám sườn đồi
    this.buildGpsSurvey3D(vertices27);

    this.exposeState(totalTreeInstances);
  }

  buildSurroundingHillTerrain() {
    const size = 380;
    const segs = 56;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const colLow = new THREE.Color(0x0c2419);   // Thung lũng chân dốc phía Nam
    const colMid = new THREE.Color(0x143322);   // Sườn đồi trung
    const colHigh = new THREE.Color(0x1f472e);  // Gần đỉnh đồi Bắc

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
      roughness: 0.94,
      metalness: 0.02,
      wireframe: false,
    });
    const terrainMesh = new THREE.Mesh(geo, mat);
    this.farmRoot.add(terrainMesh);

    // Lưới cao độ tham chiếu dưới chân đồi để cảm nhận rõ độ nghiêng
    const baseGrid = new THREE.GridHelper(380, 19, 0x164e3a, 0x0b2219);
    baseGrid.position.y = -4.2;
    this.farmRoot.add(baseGrid);

    // Hoa gió la bàn 3D (Bắc - Nam - Đông - Tây) ngay trên sườn đồi góc Đông Bắc
    const roseGroup = new THREE.Group();
    const rx = 112, rz = -98;
    const ry = this.getTerrainHeight(rx, rz) + 1.6;
    roseGroup.position.set(rx, ry, rz);

    const ringGeo = new THREE.RingGeometry(10.5, 11.8, 32);
    ringGeo.rotateX(-Math.PI / 2);
    roseGroup.add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55, side: THREE.DoubleSide })));

    // Mũi tên hướng Bắc (-Z) màu đỏ nổi bật
    const northShape = new THREE.Shape();
    northShape.moveTo(0, 12.5);
    northShape.lineTo(-3.4, 0);
    northShape.lineTo(3.4, 0);
    northShape.closePath();
    const northArrow = new THREE.Mesh(
      new THREE.ShapeGeometry(northShape),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    northArrow.rotation.x = -Math.PI / 2;
    roseGroup.add(northArrow);

    // Mũi tên hướng Nam (+Z) màu xám sáng
    const southShape = new THREE.Shape();
    southShape.moveTo(0, -10.5);
    southShape.lineTo(-2.6, 0);
    southShape.lineTo(2.6, 0);
    southShape.closePath();
    const southArrow = new THREE.Mesh(
      new THREE.ShapeGeometry(southShape),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8, side: THREE.DoubleSide })
    );
    southArrow.rotation.x = -Math.PI / 2;
    roseGroup.add(southArrow);

    // Trục Đông (+X) - Tây (-X)
    const ewPts = [new THREE.Vector3(-10.5, 0.05, 0), new THREE.Vector3(10.5, 0.05, 0)];
    roseGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ewPts), new THREE.LineBasicMaterial({ color: 0x34d399 })));

    // Nhãn chữ BẮC - NAM - ĐÔNG - TÂY gắn trực tiếp quanh hoa gió 3D (luôn nằm trong scene WebGL)
    const makeCompassSprite = (label, color, bg) => {
      const cv = document.createElement('canvas');
      cv.width = 160;
      cv.height = 64;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = bg;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(6, 6, 148, 52, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 80, 33);
      const tex = new THREE.CanvasTexture(cv);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.scale.set(16, 6.4, 1);
      return sp;
    };
    const spN = makeCompassSprite('BẮC', '#ef4444', 'rgba(127, 29, 29, 0.92)');
    spN.position.set(0, 3.5, -18.5);
    const spS = makeCompassSprite('NAM', '#94a3b8', 'rgba(30, 41, 59, 0.9)');
    spS.position.set(0, 3.5, 17.5);
    const spE = makeCompassSprite('ĐÔNG', '#34d399', 'rgba(6, 78, 59, 0.92)');
    spE.position.set(19.5, 3.5, 0);
    const spW = makeCompassSprite('TÂY', '#34d399', 'rgba(6, 78, 59, 0.92)');
    spW.position.set(-19.5, 3.5, 0);
    roseGroup.add(spN, spS, spE, spW);

    this.farmRoot.add(roseGroup);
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
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85, side: THREE.DoubleSide })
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
      this.buildSlopedRibbon(p.points_xz, p.width || 3.8, 0x7c5339, 0.44, borderInt);

      // Dải màu chỉ hướng mỏng ở giữa giống hình vẽ tay (xanh lá cổng, xanh dương lối đi nội bộ)
      const centerPts = p.points_xz.map(([x, z]) => new THREE.Vector3(x, this.getTerrainHeight(x, z) + 0.72, z));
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
    const plotMat = new THREE.MeshStandardMaterial({
      color: style.surface,
      emissive: style.emissive,
      roughness: 0.84,
      metalness: 0.04,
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

  buildSpecialTrees3D(specialTrees) {
    if (!specialTrees || !specialTrees.length) return;
    specialTrees.forEach(sp => {
      const gy = this.getTerrainHeight(sp.x, sp.z) + 0.25;
      const g = new THREE.Group();
      g.position.set(sp.x, gy, sp.z);

      const isDurian = sp.type === 'DURIAN';
      const isOrange = sp.type === 'ORANGE';
      const isGuava = sp.type === 'GUAVA';

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(isDurian ? 0.35 : 0.22, isDurian ? 0.5 : 0.3, isDurian ? 3.8 : 2.3, 7),
        new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
      );
      trunk.position.y = isDurian ? 1.9 : 1.15;
      g.add(trunk);

      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(isDurian ? 3.0 : (isOrange ? 2.0 : 1.95), 1),
        new THREE.MeshStandardMaterial({
          color: isDurian ? 0x065f46 : (isOrange ? 0x22c55e : 0x4ade80),
          emissive: isOrange ? 0x052e16 : 0x000000,
          roughness: 0.65,
        })
      );
      crown.position.y = isDurian ? 4.8 : 3.0;
      g.add(crown);

      if (isOrange || isDurian || isGuava) {
        const fruitColor = isOrange ? 0xf97316 : (isDurian ? 0xca8a04 : 0xd9f99d);
        const fruitCount = isOrange ? 5 : 4;
        const fruitR = isDurian ? 0.42 : (isOrange ? 0.44 : 0.36);
        const distR = isDurian ? 1.5 : 0.95;
        const fy = isDurian ? 3.8 : 4.25;
        for (let k = 0; k < fruitCount; k++) {
          const ang = (k / fruitCount) * Math.PI * 2;
          const fruit = new THREE.Mesh(
            new THREE.SphereGeometry(fruitR, 8, 8),
            new THREE.MeshStandardMaterial({ color: fruitColor, emissive: isOrange ? 0x7c2d12 : 0x000000, roughness: 0.35 })
          );
          fruit.position.set(Math.cos(ang) * distR, fy, Math.sin(ang) * distR);
          g.add(fruit);
        }
      }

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
    el.innerHTML = `
      <div class="lbl-top">
        <span class="status-dot ${plot.status}"></span>
        <span>${plot.name}</span>
      </div>
      <div class="lbl-sub">${plot.area_ha} ha • ${plot.tree_count} cây • ${elev}m (dốc ${plot.slope_percent || 11}%)</div>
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
    }
    el.textContent = text;
    this.labelsLayer.appendChild(el);
    this.infraLabelEls.push({ el, pos3D });
  }

  buildCompassHtmlLabels() {
    const dirs = [
      { text: '▲ BẮC', x: -34, z: -138, cls: 'compass-north' },
      { text: '▼ NAM', x: 2, z: 120, cls: '' },
      { text: '► ĐÔNG', x: 118, z: -4, cls: '' },
      { text: '◄ TÂY', x: -136, z: 0, cls: '' },
    ];
    dirs.forEach(d => {
      const el = document.createElement('div');
      el.className = `label-3d-compass ${d.cls}`.trim();
      el.textContent = d.text;
      this.labelsLayer.appendChild(el);
      this.compassLabelEls.push({
        el,
        pos3D: new THREE.Vector3(d.x, this.getTerrainHeight(d.x, d.z) + 5.2, d.z),
      });
    });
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
      const bgHex = isLight ? 0xdff0e6 : 0x06140f;
      this.scene.background = new THREE.Color(bgHex);
      if (this.scene.fog) {
        this.scene.fog.color.setHex(bgHex);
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
    });

    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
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
      const meshes = Array.from(this.plotMeshes.values());
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        this.selectPlot(hits[0].object.userData.plotId, true);
      }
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

    // 9b. Các cây đặc biệt (*) theo phác thảo giấy (Sầu riêng, Cam, Ổi)
    (this.specialTrees || []).forEach(sp => {
      const gy = this.getTerrainHeight(sp.x, sp.z) + 0.3;
      const top = this.projectFallbackPoint(sp.x, gy + (sp.type === 'DURIAN' ? 5.2 : 3.2), sp.z, w, h);
      ctx.beginPath();
      ctx.arc(top.x, top.y, (sp.type === 'DURIAN' ? 6.5 : 4.5) * c.zoom, 0, Math.PI * 2);
      ctx.fillStyle = sp.type === 'ORANGE' ? '#f97316' : (sp.type === 'DURIAN' ? '#eab308' : '#84cc16');
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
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

    const projectToScreen = (pos3D, el) => {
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
    };

    if (this.showPlotLabels) {
      this.plotLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));
      this.infraLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));
      this.landmarkLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));
    }
    if (this.showGpsMarkers) {
      this.gpsMarkerEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));
    }
    // Nhãn hướng Đông - Tây - Nam - Bắc luôn hiển thị để định hướng mô hình 3D
    this.compassLabelEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));

    // Xoay đồng bộ La bàn HUD góc dưới trái theo góc xoay camera hiện tại
    if (!this.compassDialEl) this.compassDialEl = document.getElementById('compass-dial');
    if (!this.compassHeadingEl) this.compassHeadingEl = document.getElementById('compass-heading-text');
    let deg = 0;
    if (this.webglReady && this.controls) {
      deg = (this.controls.getAzimuthalAngle() * 180) / Math.PI;
    } else {
      deg = -(this.fbCamera.yaw * 180) / Math.PI;
    }
    if (this.compassDialEl) {
      this.compassDialEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }
    if (this.compassHeadingEl) {
      const heading = ((-deg % 360) + 360) % 360;
      const dirs8 = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
      const dirName = dirs8[Math.round(heading / 45) % 8];
      this.compassHeadingEl.textContent = `Nhìn: ${dirName}`;
    }
  }

  exposeState(treeCount) {
    if (typeof treeCount === 'number') this._lastTreeCount = treeCount;
    window.__FARM3D_STATE__ = {
      mapVersion: 'v2.0_hillside',
      webglReady: this.webglReady,
      renderEngine: this.webglReady ? 'THREE_WEBGL_HILLSIDE' : 'CANVAS_25D_HILLSIDE',
      renderedPlotsCount: this.plotsDataMap.size,
      treeInstancesCount: this._lastTreeCount || 0,
      arecaCount: this.arecaPoints.length,
      showContours: this.showContours,
      selectedPlotId: this.selectedPlotId,
      viewMode: this.viewMode,
    };
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const elapsed = this.clock.getElapsedTime();

    if (this.webglReady) {
      if (this.cameraAnim) {
        this.cameraAnim.progress = Math.min(1, this.cameraAnim.progress + 0.045);
        const t = 1 - Math.pow(1 - this.cameraAnim.progress, 3);
        this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, t);
        this.controls.target.lerpVectors(this.cameraAnim.startTarget, this.cameraAnim.endTarget, t);
        if (this.cameraAnim.progress >= 1) this.cameraAnim = null;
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

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    } else {
      this.renderFallback25DFrame(elapsed);
    }

    this.updateProjectedLabels();
  }
}
