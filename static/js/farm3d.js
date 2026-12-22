// ============================================================================
// FARM 3D DIGITAL TWIN ENGINE (Three.js WebGL + Interactive 2.5D Canvas Fallback)
// Tái hiện chính xác 27 mốc GPS, góc khuyết chữ V (Mốc 2-1-27), 5 Lô canh tác,
// Hồ chứa nước tưới trung tâm, Nhà kho & Sân phơi, Đường giao thông và Cây trồng.
// ============================================================================

import * as THREE from 'three';
import { OrbitControls } from '/static/vendor/OrbitControls.js';

const STATUS_STYLE = {
  HEALTHY:    { surface: 0x166534, border: 0x34d399, emissive: 0x052e16, hexFill: '#166534', hexSide: '#0f4423', hexStroke: '#34d399', label: 'Đang phát triển tốt' },
  NEEDS_CARE: { surface: 0x92400e, border: 0xfbbf24, emissive: 0x3b1803, hexFill: '#92400e', hexSide: '#5c2808', hexStroke: '#fbbf24', label: 'Cần tưới / Bón phân' },
  HARVESTING: { surface: 0x1e40af, border: 0x60a5fa, emissive: 0x0d1f5c, hexFill: '#1e40af', hexSide: '#152c7a', hexStroke: '#60a5fa', label: 'Đang thu hoạch' },
  PEST_ALERT: { surface: 0x991b1b, border: 0xf87171, emissive: 0x4c0519, hexFill: '#991b1b', hexSide: '#631010', hexStroke: '#f87171', label: 'Cảnh báo sâu bệnh' },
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
    const px = x1 + t * dx;
    const pz = z1 + t * dz;
    const d = Math.hypot(x - px, z - pz);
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

export class Farm3DEngine {
  constructor(containerEl, labelsLayerEl, callbacks = {}) {
    this.container = containerEl;
    this.labelsLayer = labelsLayerEl;
    this.onSelectPlot = callbacks.onSelectPlot || (() => {});
    this.onSelectInfra = callbacks.onSelectInfra || (() => {});

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;

    this.plotsDataMap = new Map();     // plotId -> plotData (Luôn sẵn sàng kể cả khi fallback 2.5D)
    this.rawFarmData = null;
    this.plotCropPoints = new Map();   // plotId -> [[x, z], ...]

    this.plotMeshes = new Map();
    this.plotBorders = new Map();
    this.plotLabelEls = new Map();
    this.infraLabelEls = [];
    this.gpsMarkerEls = [];
    this.gpsGroup3D = null;
    this.cropsGroup3D = null;
    this.waterMesh = null;

    this.selectedPlotId = null;
    this.hoveredPlotId = null;
    this.showGpsMarkers = true;
    this.showPlotLabels = true;
    this.viewMode = 'DEFAULT';

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    this.cameraAnim = null;
    this.clock = new THREE.Clock();
    this.webglReady = false;

    // Trạng thái camera cho chế độ 2.5D Canvas Fallback (khi trình duyệt khóa WebGL)
    this.fallbackCanvas = null;
    this.fallbackCtx = null;
    this.fbCamera = {
      yaw: 0.08,
      pitch: 0.74,       // 0.74 = Góc nghiêng 3D Isometric, 1.56 = Nhìn thẳng từ trên cao
      targetYaw: 0.08,
      targetPitch: 0.74,
      zoom: 1.0,
      targetZoom: 1.0,
      panX: 4,
      panZ: 6,
      targetPanX: 4,
      targetPanZ: 6,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };

    this.initEngine();
  }

  initEngine() {
    const width = Math.max(this.container.clientWidth || 960, 360);
    const height = Math.max(this.container.clientHeight || 520, 280);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071510);
    this.scene.fog = new THREE.FogExp2(0x071510, 0.0014);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 1, 1200);
    this.camera.position.set(-18, 185, 205);

    try {
      // Cấu hình WebGL tiết kiệm VRAM, tương thích cả GPU rời và SwiftShader/Headless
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
      this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
      this.controls.minDistance = 45;
      this.controls.maxDistance = 460;
      this.controls.target.set(-5, 0, -6);

      const hemiLight = new THREE.HemisphereLight(0xd1fae5, 0x1f2937, 1.05);
      hemiLight.position.set(0, 200, 0);
      this.scene.add(hemiLight);

      const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
      dirLight.position.set(110, 190, 95);
      this.scene.add(dirLight);

      const fillLight = new THREE.DirectionalLight(0x34d399, 0.35);
      fillLight.position.set(-120, 90, -100);
      this.scene.add(fillLight);

      this.buildEnvironmentBase();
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
      this.fbCamera.targetPitch = Math.max(0.42, Math.min(1.56, this.fbCamera.targetPitch + dy * 0.006));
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

    const scale = Math.min(width, height) / 245 * cam.zoom;
    const sinP = Math.sin(cam.pitch);
    const cosP = Math.cos(cam.pitch);

    const sx = width * 0.5 + x1 * scale;
    const sy = height * 0.52 + (z1 * sinP - y * cosP) * scale;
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
        const p = this.projectFallbackPoint(px, 2.5, pz, w, h);
        return [p.x, p.y];
      });
      if (pointInPolygon(mx, my, projPoly)) {
        this.selectPlot(plot.id, true);
        return;
      }
    }
  }

  buildEnvironmentBase() {
    const envGeo = new THREE.PlaneGeometry(680, 680);
    const envMat = new THREE.MeshStandardMaterial({
      color: 0x091c14,
      roughness: 0.95,
      metalness: 0.02,
    });
    const envMesh = new THREE.Mesh(envGeo, envMat);
    envMesh.rotation.x = -Math.PI / 2;
    envMesh.position.y = -0.3;
    this.scene.add(envMesh);

    const grid = new THREE.GridHelper(360, 36, 0x1f513d, 0x102b20);
    grid.position.y = -0.22;
    this.scene.add(grid);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 8);
    arrowShape.lineTo(-4.5, -5);
    arrowShape.lineTo(0, -2);
    arrowShape.lineTo(4.5, -5);
    arrowShape.closePath();
    const arrowMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    arrowMesh.rotation.x = -Math.PI / 2;
    arrowMesh.position.set(112, 0.2, -118);
    this.scene.add(arrowMesh);
  }

  createShapeFromXZ(pointsXZ) {
    const shape = new THREE.Shape();
    pointsXZ.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    return shape;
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

    const step = plot.crop_type === 'PEPPER' ? 3.8 : 4.4;
    const positions = [];
    for (let x = minX + 2.2; x <= maxX - 2.2; x += step) {
      for (let z = minZ + 2.2; z <= maxZ - 2.2; z += step) {
        const jx = x + (Math.sin(x * 12.9898 + z * 78.233) * 0.35);
        const jz = z + (Math.cos(x * 43.123 + z * 19.871) * 0.35);
        if (pointInPolygon(jx, jz, poly) && distanceToPolygonEdges(jx, jz, poly) >= 2.1) {
          positions.push([jx, jz]);
        }
      }
    }
    return positions;
  }

  buildFarmScene(data) {
    if (!data) return;
    this.rawFarmData = data;
    this.clearDynamicGroups();

    const vertices27 = data.boundary_vertices_27 || [];
    const plots = data.plots || [];
    const infra = data.infrastructure_3d || {};

    this.plotsDataMap.clear();
    this.plotCropPoints.clear();
    let totalTreeInstances = 0;

    plots.forEach(p => {
      this.plotsDataMap.set(p.id, p);
      const pts = this.computeCropPositionsForPlot(p);
      this.plotCropPoints.set(p.id, pts);
      totalTreeInstances += pts.length;
    });

    // Luôn tạo nhãn nổi HTML cho 5 lô đất, hạ tầng & 27 mốc GPS (dùng chung cho cả WebGL & 2.5D Fallback)
    plots.forEach(plot => {
      const centroid = getPolygonCentroid(plot.polygon_xz || [[0, 0]]);
      this.createOrUpdatePlotLabel(plot, centroid);
    });

    const pond = infra.pond || { center: { x: -19, z: -14 }, size: { width: 22, depth: 18 }, water_level_percent: 82 };
    const wh = infra.warehouse || { center: { x: -6, z: 26 }, size: { width: 16, depth: 18 } };
    this.createInfraLabel(`💧 Hồ chứa nước (${pond.water_level_percent || 82}%)`, new THREE.Vector3(pond.center.x, 5.8, pond.center.z));
    this.createInfraLabel('🏠 Nhà kho & Sân phơi', new THREE.Vector3(wh.center.x, 8.8, wh.center.z));
    this.buildGpsHtmlMarkers(vertices27);

    if (!this.webglReady) {
      this.exposeState(totalTreeInstances);
      return;
    }

    // Dựng cảnh 3D WebGL
    this.farmRoot = new THREE.Group();
    this.scene.add(this.farmRoot);

    if (vertices27.length >= 3) {
      const boundaryXZ = vertices27.map(v => [v.x, v.z]);
      const farmShape = this.createShapeFromXZ(boundaryXZ);
      const baseGeo = new THREE.ExtrudeGeometry(farmShape, {
        depth: 1.5,
        bevelEnabled: true,
        bevelThickness: 0.35,
        bevelSize: 0.35,
        bevelSegments: 2,
      });
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x5c3121,
        roughness: 0.9,
        metalness: 0.05,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.rotation.x = -Math.PI / 2;
      this.farmRoot.add(baseMesh);

      const borderPts = vertices27.map(v => new THREE.Vector3(v.x, 1.92, v.z));
      borderPts.push(borderPts[0].clone());
      const borderLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(borderPts),
        new THREE.LineBasicMaterial({ color: 0xf87171 })
      );
      this.farmRoot.add(borderLine);

      const notchShape = this.createShapeFromXZ([
        [-54.0, 102.0],
        [-16.5, 55.0],
        [17.5, 97.44],
        [-18.0, 107.0],
      ]);
      const notchMesh = new THREE.Mesh(
        new THREE.ShapeGeometry(notchShape),
        new THREE.MeshStandardMaterial({ color: 0x16291f, roughness: 0.95 })
      );
      notchMesh.rotation.x = -Math.PI / 2;
      notchMesh.position.y = 0.05;
      this.farmRoot.add(notchMesh);
    }

    this.buildRoadSystem();
    this.buildInfrastructure3D(infra);

    this.cropsGroup3D = new THREE.Group();
    this.farmRoot.add(this.cropsGroup3D);
    plots.forEach(plot => this.buildPlotMeshAndCrops3D(plot));

    this.buildGpsSurvey3D(vertices27);
    this.exposeState(totalTreeInstances);
  }

  buildRoadSystem() {
    const outerRoadPoints = [
      new THREE.Vector3(-99, 0.15, -95),
      new THREE.Vector3(-97, 0.15, -45),
      new THREE.Vector3(-103, 0.15, 10),
      new THREE.Vector3(-107, 0.15, 31),
      new THREE.Vector3(-82, 0.15, 72),
      new THREE.Vector3(-59, 0.15, 106),
      new THREE.Vector3(-34, 0.15, 118),
      new THREE.Vector3(-4, 0.15, 114),
      new THREE.Vector3(18, 0.15, 104),
      new THREE.Vector3(63, 0.15, 97),
      new THREE.Vector3(106, 0.15, 90),
    ];

    const roadCurve = new THREE.CatmullRomCurve3(outerRoadPoints);
    const roadRibbonPts = roadCurve.getPoints(90);
    const roadWidth = 7.2;

    const positions = [];
    const indices = [];
    for (let i = 0; i < roadRibbonPts.length; i++) {
      const curr = roadRibbonPts[i];
      const next = roadRibbonPts[Math.min(i + 1, roadRibbonPts.length - 1)];
      const prev = roadRibbonPts[Math.max(i - 1, 0)];
      const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);

      const left = new THREE.Vector3().copy(curr).addScaledVector(normal, roadWidth * 0.5);
      const right = new THREE.Vector3().copy(curr).addScaledVector(normal, -roadWidth * 0.5);
      positions.push(left.x, 0.12, left.z, right.x, 0.12, right.z);

      if (i < roadRibbonPts.length - 1) {
        const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85, side: THREE.DoubleSide })
    );
    this.farmRoot.add(roadMesh);

    const centerLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(roadRibbonPts.map(p => new THREE.Vector3(p.x, 0.2, p.z))),
      new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 3, gapSize: 2.5 })
    );
    centerLine.computeLineDistances();
    this.farmRoot.add(centerLine);
  }

  buildInfrastructure3D(infra) {
    const pond = infra.pond || { center: { x: -19, z: -14 }, size: { width: 22, depth: 18 }, water_level_percent: 82 };
    const pondGroup = new THREE.Group();
    pondGroup.position.set(pond.center.x, 1.88, pond.center.z);
    pondGroup.rotation.y = -0.22;

    const bankMesh = new THREE.Mesh(
      new THREE.BoxGeometry(pond.size.width + 2.6, 0.9, pond.size.depth + 2.6),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 })
    );
    bankMesh.position.y = 0.25;
    pondGroup.add(bankMesh);

    this.waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pond.size.width, pond.size.depth),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x082f49, roughness: 0.18, metalness: 0.35 })
    );
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = 0.74;
    pondGroup.add(this.waterMesh);

    const pumpHouse = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 2.8, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 })
    );
    pumpHouse.position.set(pond.size.width * 0.5 - 1.2, 1.8, pond.size.depth * 0.5 - 1.0);
    pondGroup.add(pumpHouse);
    this.farmRoot.add(pondGroup);

    const wh = infra.warehouse || { center: { x: -6, z: 26 }, size: { width: 16, depth: 18 } };
    const whGroup = new THREE.Group();
    whGroup.position.set(wh.center.x, 1.88, wh.center.z);

    const yardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(wh.size.width + 4, 0.35, wh.size.depth + 4),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
    );
    yardMesh.position.y = 0.15;
    whGroup.add(yardMesh);

    const bodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 4.6, 7.6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
    );
    bodyMesh.position.set(-1.5, 2.5, -2.5);
    whGroup.add(bodyMesh);

    const roofMesh = new THREE.Mesh(
      new THREE.ConeGeometry(7.8, 2.8, 4),
      new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.5 })
    );
    roofMesh.position.set(-1.5, 6.2, -2.5);
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.scale.set(1.15, 1, 0.88);
    whGroup.add(roofMesh);

    const tarp1 = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.18, 6.5),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    tarp1.position.set(3.2, 0.4, 4.2);
    whGroup.add(tarp1);

    const tarp2 = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.18, 6.5),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 })
    );
    tarp2.position.set(-3.5, 0.4, 4.2);
    whGroup.add(tarp2);

    this.farmRoot.add(whGroup);
  }

  buildPlotMeshAndCrops3D(plot) {
    const poly = plot.polygon_xz || [];
    if (poly.length < 3) return;

    const style = STATUS_STYLE[plot.status] || STATUS_STYLE.HEALTHY;
    const shape = this.createShapeFromXZ(poly);

    const plotGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.15,
      bevelSize: 0.15,
      bevelSegments: 1,
    });

    const plotMat = new THREE.MeshStandardMaterial({
      color: style.surface,
      emissive: style.emissive,
      roughness: 0.82,
      metalness: 0.06,
    });

    const plotMesh = new THREE.Mesh(plotGeo, plotMat);
    plotMesh.rotation.x = -Math.PI / 2;
    plotMesh.position.y = 1.85;
    plotMesh.userData = { type: 'PLOT', plotId: plot.id, plotData: plot };

    this.farmRoot.add(plotMesh);
    this.plotMeshes.set(plot.id, plotMesh);

    const borderPts = poly.map(([x, z]) => new THREE.Vector3(x, 2.66, z));
    borderPts.push(borderPts[0].clone());
    const borderLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      new THREE.LineBasicMaterial({ color: style.border })
    );
    this.farmRoot.add(borderLine);
    this.plotBorders.set(plot.id, borderLine);

    const positions = this.plotCropPoints.get(plot.id) || [];
    if (!positions.length) return;

    const baseY = 2.55;
    const dummy = new THREE.Object3D();

    if (plot.crop_type === 'COFFEE') {
      this.addCoffeeInstances(positions, baseY, plot.status === 'HARVESTING', dummy);
    } else if (plot.crop_type === 'PEPPER') {
      this.addPepperInstances(positions, baseY, plot.status === 'PEST_ALERT', dummy);
    } else {
      const isPepperIntercrop = (plot.intercrop_variety || '').toLowerCase().includes('tiêu');
      const coffeePos = [];
      const secondPos = [];
      positions.forEach((pt, idx) => {
        if (isPepperIntercrop ? idx % 3 === 0 : idx % 6 === 0) secondPos.push(pt);
        else coffeePos.push(pt);
      });
      this.addCoffeeInstances(coffeePos, baseY, plot.status === 'HARVESTING', dummy);
      if (isPepperIntercrop) this.addPepperInstances(secondPos, baseY, false, dummy);
      else this.addShadeFruitTreeInstances(secondPos, baseY, dummy);
    }
  }

  addCoffeeInstances(positions, baseY, isHarvesting, dummy) {
    if (!positions.length) return;
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.24, 1.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }),
      positions.length
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.35, 1),
      new THREE.MeshStandardMaterial({ color: isHarvesting ? 0x15803d : 0x16a34a, roughness: 0.75 }),
      positions.length
    );
    let berryInst = null;
    if (isHarvesting) {
      berryInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.42, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
        positions.length
      );
    }

    positions.forEach(([x, z], i) => {
      const scale = 0.88 + ((i % 5) * 0.05);
      dummy.position.set(x, baseY + 0.6, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, baseY + 1.65, z);
      dummy.scale.set(scale, scale * 0.82, scale);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);

      if (berryInst) {
        dummy.position.set(x + 0.45, baseY + 1.85, z + 0.35);
        dummy.scale.set(1, 0.7, 1);
        dummy.updateMatrix();
        berryInst.setMatrixAt(i, dummy.matrix);
      }
    });

    this.cropsGroup3D.add(trunkInst, canopyInst);
    if (berryInst) this.cropsGroup3D.add(berryInst);
  }

  addPepperInstances(positions, baseY, hasPestAlert, dummy) {
    if (!positions.length) return;
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.15, 0.18, 4.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }),
      positions.length
    );
    const vineInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.68, 0.82, 3.4, 8),
      new THREE.MeshStandardMaterial({ color: hasPestAlert ? 0x4d7c0f : 0x065f46, roughness: 0.8 }),
      positions.length
    );

    positions.forEach(([x, z], i) => {
      dummy.position.set(x, baseY + 2.05, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, baseY + 2.1, z);
      dummy.scale.set(1, 0.95 + (i % 3) * 0.05, 1);
      dummy.updateMatrix();
      vineInst.setMatrixAt(i, dummy.matrix);
    });

    this.cropsGroup3D.add(poleInst, vineInst);
  }

  addShadeFruitTreeInstances(positions, baseY, dummy) {
    if (!positions.length) return;
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.48, 3.4, 7),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 }),
      positions.length
    );
    const crownInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.6, 4.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.72 }),
      positions.length
    );

    positions.forEach(([x, z], i) => {
      dummy.position.set(x, baseY + 1.7, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, baseY + 4.9, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    });

    this.cropsGroup3D.add(trunkInst, crownInst);
  }

  buildGpsHtmlMarkers(vertices27) {
    const highlightedEdges = new Set([1, 5, 9, 12, 18, 21, 22, 24, 25, 27]);
    vertices27.forEach((v, idx) => {
      const el = document.createElement('div');
      el.className = 'label-3d-vertex';
      el.textContent = String(v.id);
      el.title = `Mốc ${v.id}: Cạnh tiếp theo ${v.edge_m}m (${v.note || ''})`;
      this.labelsLayer.appendChild(el);
      this.gpsMarkerEls.push({ el, pos3D: new THREE.Vector3(v.x, 4.1, v.z) });

      if (highlightedEdges.has(v.id)) {
        const nextV = vertices27[(idx + 1) % vertices27.length];
        const edgeEl = document.createElement('div');
        edgeEl.className = 'label-3d-edge';
        edgeEl.textContent = `${String(v.edge_m).replace('.', ',')} m`;
        this.labelsLayer.appendChild(edgeEl);
        this.gpsMarkerEls.push({ el: edgeEl, pos3D: new THREE.Vector3((v.x + nextV.x) * 0.5, 3.2, (v.z + nextV.z) * 0.5) });
      }
    });

    const v1 = vertices27.find(v => v.id === 1);
    const v27 = vertices27.find(v => v.id === 27);
    if (v1 && v27) {
      const ref1El = document.createElement('div');
      ref1El.className = 'label-3d-edge';
      ref1El.style.background = 'rgba(16, 185, 129, 0.88)';
      ref1El.style.color = '#fff';
      ref1El.textContent = '57,44 m';
      this.labelsLayer.appendChild(ref1El);
      this.gpsMarkerEls.push({ el: ref1El, pos3D: new THREE.Vector3(v1.x * 0.5, 3.5, v1.z * 0.5) });

      const ref27El = document.createElement('div');
      ref27El.className = 'label-3d-edge';
      ref27El.style.background = 'rgba(16, 185, 129, 0.88)';
      ref27El.style.color = '#fff';
      ref27El.textContent = '99,00 m';
      this.labelsLayer.appendChild(ref27El);
      this.gpsMarkerEls.push({ el: ref27El, pos3D: new THREE.Vector3(v27.x * 0.55, 3.5, v27.z * 0.55) });
    }
    this.setGpsMarkersVisible(this.showGpsMarkers);
  }

  buildGpsSurvey3D(vertices27) {
    this.gpsGroup3D = new THREE.Group();
    this.farmRoot.add(this.gpsGroup3D);

    const pinGeo = new THREE.CylinderGeometry(0.35, 0.35, 2.2, 8);
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    vertices27.forEach(v => {
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(v.x, 2.8, v.z);
      this.gpsGroup3D.add(pin);
    });

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(0, 2.75, 0);
    this.gpsGroup3D.add(ringMesh);

    const v1 = vertices27.find(v => v.id === 1);
    const v27 = vertices27.find(v => v.id === 27);
    if (v1 && v27) {
      const dashMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 2.2, gapSize: 1.8 });
      const l1 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.8, 0), new THREE.Vector3(v1.x, 2.8, v1.z)]), dashMat);
      l1.computeLineDistances();
      const l27 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.8, 0), new THREE.Vector3(v27.x, 2.8, v27.z)]), dashMat);
      l27.computeLineDistances();
      this.gpsGroup3D.add(l1, l27);
    }
    this.gpsGroup3D.visible = this.showGpsMarkers;
  }

  createOrUpdatePlotLabel(plot, centroid) {
    const el = document.createElement('div');
    el.className = 'label-3d-plot';
    el.dataset.plotId = plot.id;
    el.innerHTML = `
      <div class="lbl-top">
        <span class="status-dot ${plot.status}"></span>
        <span>${plot.code} • ${plot.name}</span>
      </div>
      <div class="lbl-sub">${plot.area_ha} ha • ${plot.tree_count + (plot.intercrop_count || 0)} cây • Ẩm ${plot.moisture_percent}%</div>
    `;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectPlot(plot.id, true);
    });
    this.labelsLayer.appendChild(el);
    this.plotLabelEls.set(plot.id, {
      el,
      pos3D: new THREE.Vector3(centroid.x, 7.6, centroid.z),
    });
  }

  createInfraLabel(text, pos3D) {
    const el = document.createElement('div');
    el.className = 'label-3d-infra';
    el.textContent = text;
    this.labelsLayer.appendChild(el);
    this.infraLabelEls.push({ el, pos3D });
  }

  clearDynamicGroups() {
    if (this.farmRoot) {
      this.farmRoot.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      });
      this.scene.remove(this.farmRoot);
      this.farmRoot = null;
    }
    this.plotMeshes.clear();
    this.plotBorders.clear();
    this.plotLabelEls.clear();
    this.infraLabelEls = [];
    this.gpsMarkerEls = [];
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
        mesh.position.y = 2.45;
        mesh.material.emissive.setHex(0x1f6f50);
      } else {
        mesh.position.y = 1.85;
        mesh.material.emissive.setHex(st.emissive);
      }
    });

    this.plotLabelEls.forEach(({ el }, id) => {
      el.classList.toggle('selected', id === plotId);
    });

    // Mở Drawer chi tiết ngay từ dữ liệu plotsDataMap (độc lập hoàn toàn với WebGL)
    if (plotId && this.plotsDataMap.has(plotId)) {
      const plotData = this.plotsDataMap.get(plotId);
      if (flyTo) {
        const c = getPolygonCentroid(plotData.polygon_xz);
        if (this.webglReady) {
          this.tweenCamera(
            new THREE.Vector3(c.x - 14, 95, c.z + 92),
            new THREE.Vector3(c.x, 2, c.z)
          );
        } else {
          this.fbCamera.targetPanX = c.x * 0.45;
          this.fbCamera.targetPanZ = c.z * 0.45;
          this.fbCamera.targetZoom = 1.28;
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
        this.tweenCamera(new THREE.Vector3(-4, 285, 0.2), new THREE.Vector3(-4, 0, -6));
      } else {
        this.fbCamera.targetYaw = 0;
        this.fbCamera.targetPitch = 1.56;
        this.fbCamera.targetZoom = 1.02;
        this.fbCamera.targetPanX = -4;
        this.fbCamera.targetPanZ = -4;
      }
    } else {
      if (this.webglReady) {
        this.tweenCamera(new THREE.Vector3(-18, 185, 205), new THREE.Vector3(-5, 0, -6));
      } else {
        this.fbCamera.targetYaw = 0.08;
        this.fbCamera.targetPitch = 0.74;
        this.fbCamera.targetZoom = 1.0;
        this.fbCamera.targetPanX = -4;
        this.fbCamera.targetPanZ = -4;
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

  setPlotLabelsVisible(visible) {
    this.showPlotLabels = visible;
    this.plotLabelEls.forEach(({ el }) => {
      el.style.display = visible ? '' : 'none';
    });
    this.infraLabelEls.forEach(({ el }) => {
      el.style.display = visible ? '' : 'none';
    });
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
    if (w < 120 || h < 120) return; // Tránh cấp phát framebuffer 0x0 gây mất ngữ cảnh WebGL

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

    // Nội suy camera mượt
    const c = this.fbCamera;
    c.yaw += (c.targetYaw - c.yaw) * 0.12;
    c.pitch += (c.targetPitch - c.pitch) * 0.12;
    c.zoom += (c.targetZoom - c.zoom) * 0.12;
    c.panX += (c.targetPanX - c.panX) * 0.12;
    c.panZ += (c.targetPanZ - c.panZ) * 0.12;

    ctx.clearRect(0, 0, w, h);

    // Lưới tỷ lệ 2.5D
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.lineWidth = 1;
    for (let g = -140; g <= 140; g += 20) {
      const a = this.projectFallbackPoint(g, 0, -140, w, h);
      const b = this.projectFallbackPoint(g, 0, 140, w, h);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c1 = this.projectFallbackPoint(-140, 0, g, w, h);
      const d1 = this.projectFallbackPoint(140, 0, g, w, h);
      ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(d1.x, d1.y); ctx.stroke();
    }

    if (!this.rawFarmData) return;
    const v27 = this.rawFarmData.boundary_vertices_27 || [];
    const plots = this.rawFarmData.plots || [];
    const infra = this.rawFarmData.infrastructure_3d || {};

    // 1. Đường giao thông bao quanh Tây & Nam
    const roadPts = [[-99, -95], [-97, -45], [-103, 10], [-107, 31], [-82, 72], [-59, 106], [-34, 118], [-4, 114], [18, 104], [63, 97], [106, 90]];
    ctx.beginPath();
    roadPts.forEach(([rx, rz], idx) => {
      const p = this.projectFallbackPoint(rx, 0.1, rz, w, h);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14 * c.zoom;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 2. Nền đất đỏ Bazan 27 mốc GPS
    if (v27.length >= 3) {
      ctx.beginPath();
      v27.forEach((v, idx) => {
        const p = this.projectFallbackPoint(v.x, 1.5, v.z, w, h);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = '#522b1d';
      ctx.fill();
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 3. Vẽ 5 Lô đất nổi khối 2.5D + Cây trồng
    plots.forEach(plot => {
      const poly = plot.polygon_xz || [];
      if (poly.length < 3) return;
      const st = STATUS_STYLE[plot.status] || STATUS_STYLE.HEALTHY;
      const isSelected = plot.id === this.selectedPlotId;
      const elev = isSelected ? 4.2 : 2.6;

      // Đế khối 3D
      ctx.beginPath();
      poly.forEach(([px, pz], idx) => {
        const p = this.projectFallbackPoint(px, 1.2, pz, w, h);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = st.hexSide;
      ctx.fill();

      // Mặt lô đất
      ctx.beginPath();
      poly.forEach(([px, pz], idx) => {
        const p = this.projectFallbackPoint(px, elev, pz, w, h);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();

      if (plot.status === 'PEST_ALERT' && !isSelected) {
        const pulse = 0.72 + Math.sin(elapsed * 4.5) * 0.22;
        ctx.fillStyle = `rgba(185, 28, 28, ${pulse})`;
      } else {
        ctx.fillStyle = isSelected ? '#15803d' : st.hexFill;
      }
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#ffffff' : st.hexStroke;
      ctx.lineWidth = isSelected ? 2.8 : 1.6;
      ctx.stroke();

      // Cây trồng 2.5D trên lô
      const treePts = this.plotCropPoints.get(plot.id) || [];
      treePts.forEach(([tx, tz], idx) => {
        const base = this.projectFallbackPoint(tx, elev, tz, w, h);
        const top = this.projectFallbackPoint(tx, elev + (plot.crop_type === 'PEPPER' ? 3.8 : 2.4), tz, w, h);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(top.x, top.y);
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 1.6 * c.zoom;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(top.x, top.y, (plot.crop_type === 'PEPPER' ? 2.3 : 3.2) * c.zoom, 0, Math.PI * 2);
        ctx.fillStyle = plot.crop_type === 'PEPPER' ? '#065f46' : (idx % 6 === 0 && plot.crop_type === 'INTERCROP' ? '#047857' : '#22c55e');
        ctx.fill();
      });
    });

    // 4. Hồ chứa nước trung tâm & Nhà kho
    const pond = infra.pond || { center: { x: -19, z: -14 }, size: { width: 22, depth: 18 } };
    const pw = pond.size.width * 0.5, pd = pond.size.depth * 0.5;
    const pondCorners = [
      [pond.center.x - pw, pond.center.z - pd],
      [pond.center.x + pw, pond.center.z - pd],
      [pond.center.x + pw, pond.center.z + pd],
      [pond.center.x - pw, pond.center.z + pd],
    ];
    ctx.beginPath();
    pondCorners.forEach(([px, pz], i) => {
      const p = this.projectFallbackPoint(px, 2.3, pz, w, h);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.stroke();

    const wh = infra.warehouse || { center: { x: -6, z: 26 }, size: { width: 16, depth: 18 } };
    const ww = wh.size.width * 0.5, wd = wh.size.depth * 0.5;
    const whCorners = [
      [wh.center.x - ww, wh.center.z - wd],
      [wh.center.x + ww, wh.center.z - wd],
      [wh.center.x + ww, wh.center.z + wd],
      [wh.center.x - ww, wh.center.z + wd],
    ];
    ctx.beginPath();
    whCorners.forEach(([px, pz], i) => {
      const p = this.projectFallbackPoint(px, 3.8, pz, w, h);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5. Đường gióng tâm ngắm GPS (57,44m & 99,00m)
    if (this.showGpsMarkers && v27.length >= 27) {
      const centerP = this.projectFallbackPoint(0, 3.0, 0, w, h);
      const p1 = this.projectFallbackPoint(v27[0].x, 3.0, v27[0].z, w, h);
      const p27 = this.projectFallbackPoint(v27[26].x, 3.0, v27[26].z, w, h);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(centerP.x, centerP.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(centerP.x, centerP.y); ctx.lineTo(p27.x, p27.y); ctx.stroke();
      ctx.restore();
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
    }

    if (this.showGpsMarkers) {
      this.gpsMarkerEls.forEach(({ el, pos3D }) => projectToScreen(pos3D, el));
    }
  }

  exposeState(treeCount) {
    if (typeof treeCount === 'number') {
      this._lastTreeCount = treeCount;
    }
    window.__FARM3D_STATE__ = {
      webglReady: this.webglReady,
      renderEngine: this.webglReady ? 'THREE_WEBGL' : 'CANVAS_25D_FALLBACK',
      renderedPlotsCount: this.plotsDataMap.size,
      treeInstancesCount: this._lastTreeCount || 0,
      selectedPlotId: this.selectedPlotId,
      viewMode: this.viewMode,
      showGpsMarkers: this.showGpsMarkers,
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

      if (this.waterMesh) {
        this.waterMesh.position.y = 0.73 + Math.sin(elapsed * 2.0) * 0.03;
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    } else {
      this.renderFallback25DFrame(elapsed);
    }

    this.updateProjectedLabels();
  }
}
