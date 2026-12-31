// =========================================================================
// TRUE FIRST-PERSON STREET VIEW ENGINE (Pure HTML5 2D Canvas 3D-Projection)
// v32:
//  - Cắt mặt phẳng gần (near-plane clipping z>=0.75) -> đường/sân/ao liền mạch sát chân!
//  - Bỏ hoàn toàn ô caro sáng tối -> đất đỏ bazan & cỏ đồi tự nhiên mịn + sỏi nhỏ
//  - Hiện rõ vùng "Đất trống đã bán" (xám sẫm + cọc ranh đỏ) khi nhìn sang trái
//  - Cụm ao bám sát độ cao địa hình (4x4), không đâm xuyên lên hàng cà trung phía sau
//  - Cây cà phê lộ rõ gốc, thân gỗ nâu, cành ngang 3 tầng & tán thoáng không lùm xum
//  - Khu nhà ở dựng 3D thật (chuồng gà rào gỗ nhìn xuyên được, vườn rau, vườn hoa,
//    nhà ở tường kem mái tôn đỏ cam + hiên hồng + cửa xanh + góc rửa bồn đỏ + giếng nước)
//  - Cổng sắt nhỏ rõ nét phía trước lối vào từ ngoài cổng đi vào
// =========================================================================

export class FarmStreetView {
  constructor(containerEl, opts = {}) {
    this.container = containerEl;
    this.getEngine = opts.getEngine;
    this.getData = opts.getData;
    this.getRoute = opts.getRoute;
    this.getBranchInfo = opts.getBranchInfo || (() => null);
    this.getVisited = opts.getVisited;
    this.getMood = opts.getMood || (() => 'NOON');
    this.getRowMode = opts.getRowMode || (() => null);
    this.onStepArrow = opts.onStepArrow || (() => {});
    this.onWalkTo = opts.onWalkTo || (() => {});
    this.onLookChange = opts.onLookChange || (() => {});
    this.hoverWorld = null;
    this.lastCam = null;

    this.active = false;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'ov-sv-canvas';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:34;display:none;cursor:grab;touch-action:none;';
    this.ctx = this.canvas.getContext('2d');

    this.miniCanvas = document.createElement('canvas');
    this.miniCanvas.id = 'ov-sv-minimap';
    this.miniCanvas.width = 172;
    this.miniCanvas.height = 172;
    this.miniCanvas.style.cssText = 'position:absolute;top:56px;right:12px;width:154px;height:154px;border-radius:12px;border:2px solid #ffb000;background:rgba(15,26,20,0.92);box-shadow:0 8px 22px rgba(0,0,0,0.38);z-index:40;display:none;';
    this.mctx = this.miniCanvas.getContext('2d');

    this.hintEl = document.createElement('div');
    this.hintEl.id = 'ov-sv-hint';
    this.hintEl.style.cssText = 'position:absolute;top:92px;left:12px;z-index:39;background:rgba(15,26,20,0.78);color:#e2e8f0;border-radius:999px;padding:3px 11px;font-size:11.5px;font-weight:700;display:none;pointer-events:none;';
    this.hintEl.textContent = 'Kéo nhìn 360° • Bấm mũi tên trắng để Tiến/Lùi/Rẽ nhánh • A/D quay trái phải';

    containerEl.append(this.canvas, this.miniCanvas, this.hintEl);

    this.arrowHitboxes = [];
    this.dragging = false;
    this.downPos = { x: 0, y: 0 };
    this.lastPos = { x: 0, y: 0 };
    this.bindEvents();
  }

  setVisible(on) {
    this.active = !!on;
    this.canvas.style.display = on ? 'block' : 'none';
    this.miniCanvas.style.display = on ? 'block' : 'none';
    this.hintEl.style.display = on ? 'block' : 'none';
    document.body.classList.toggle('ov-sv-visible', !!on);
    if (on) this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 500;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
  }

  bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.downPos = { x: e.clientX, y: e.clientY };
      this.lastPos = { x: e.clientX, y: e.clientY };
      this.canvas.style.cursor = 'grabbing';
    });
    this.canvas.addEventListener('pointerleave', () => {
      if (this.hoverWorld) { this.hoverWorld = null; this.render(); }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      const f3d = this.getEngine(); if (!f3d) return;
      if (this.dragging) {
        const dx = e.clientX - this.lastPos.x;
        const dy = e.clientY - this.lastPos.y;
        this.lastPos = { x: e.clientX, y: e.clientY };
        f3d.walkYaw = (f3d.walkYaw || 0) - dx * 0.006;
        f3d.walkPitch = Math.max(-0.32, Math.min(0.32, (f3d.walkPitch || 0) - dy * 0.004));
        this.hoverWorld = null;
        this.onLookChange(f3d.walkYaw, f3d.walkPitch);
      } else if (e.target === this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        const hit = this.screenToGround(e.clientX - rect.left, e.clientY - rect.top);
        this.hoverWorld = hit;
        this.canvas.style.cursor = hit ? 'pointer' : 'grab';
        this.render();
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (!this.active || !this.dragging) return;
      this.dragging = false;
      this.canvas.style.cursor = 'grab';
      if (Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) <= 7) {
        const rect = this.canvas.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        for (const hb of this.arrowHitboxes) {
          if (Math.hypot(lx - hb.x, ly - hb.y) <= hb.r + 14) {
            this.onStepArrow(hb.action);
            return;
          }
        }
        // Bấm trực tiếp vào bất kỳ điểm nào trên đường/đất -> di chuyển ngay đến đó như Google Street View!
        const hit = this.screenToGround(lx, ly);
        if (hit) {
          this.hoverWorld = null;
          this.onWalkTo(hit.x, hit.z);
        }
      }
    });
    window.addEventListener('resize', () => { if (this.active) this.resize(); });
  }

  screenToGround(lx, ly) {
    const c = this.lastCam;
    if (!c) return null;
    const dx = (lx - c.cx) / c.fLen;
    const dy = (c.cy - ly) / c.fLen;
    const ry = dy * c.cosP + c.sinP;
    const rz = -dy * c.sinP + c.cosP;
    if (ry >= -0.025) return null; // trên đường chân trời
    const t = (c.groundY - c.camY) / ry;
    if (t <= 1.2 || t > 75) return null;
    const cxR = dx * t, czR = rz * t;
    const wx = c.camX + cxR * c.cosY - czR * c.sinY;
    const wz = c.camZ - cxR * c.sinY - czR * c.cosY;
    if (wx < -104 || wx > 98 || wz < -114 || wz > 122) return null;
    return { x: wx, z: wz, dist: Math.hypot(wx - c.camX, wz - c.camZ) };
  }

  toCam(wx, wy, wz, camX, camY, camZ, cosY, sinY, cosP, sinP) {
    const rx = wx - camX, ry = wy - camY, rz = wz - camZ;
    const x1 = rx * cosY - rz * sinY;
    const z1 = -rx * sinY - rz * cosY;
    return { x: x1, y: ry * cosP - z1 * sinP, z: ry * sinP + z1 * cosP };
  }

  project(wx, wy, wz, camX, camY, camZ, cosY, sinY, cosP, sinP, fLen, cx, cy) {
    const c = this.toCam(wx, wy, wz, camX, camY, camZ, cosY, sinY, cosP, sinP);
    if (c.z <= 0.7 || c.z > 240) return null;
    const sc = fLen / c.z;
    return { x: cx + c.x * sc, y: cy - c.y * sc, z: c.z, s: sc };
  }

  render() {
    if (!this.active) return;
    const f3d = this.getEngine();
    const data = this.getData();
    if (!f3d || !data) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    if (w < 60 || h < 60) return;

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const camX = f3d.walkPos?.x ?? -26;
    const camZ = f3d.walkPos?.z ?? 108;
    const rowMode = this.getRowMode();
    // Camera cao ngang mắt người đúng 1,6 m so với mặt đất ngay dưới chân, bám sát độ dốc (không bay, không chui đất)
    const svElev = (wx, wz) => f3d.getTerrainHeight(wx, wz) * 0.22;
    const camY = svElev(camX, camZ) + 1.6;
    const yaw = f3d.walkYaw || 0;
    const pitch = Math.max(-0.32, Math.min(0.32, f3d.walkPitch ?? (rowMode ? -0.02 : -0.015)));
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const fLen = Math.min(w, h) * 0.85;
    const cx = w * 0.5;
    const cy = h * 0.45;
    this.lastCam = { camX, camY, camZ, groundY: svElev(camX, camZ), cosY, sinY, cosP, sinP, fLen, cx, cy };
    const mood = this.getMood();
    const branchInfo = this.getBranchInfo();
    const infra = data.infrastructure_3d || {};
    const plotsAll = data.plots || [];
    const soldPoly = data.excluded_sold_zone?.polygon_xz || [];

    const toC = (wx, wy, wz) => this.toCam(wx, wy, wz, camX, camY, camZ, cosY, sinY, cosP, sinP);
    const proj = (wx, wy, wz) => this.project(wx, wy, wz, camX, camY, camZ, cosY, sinY, cosP, sinP, fLen, cx, cy);
    const inPoly = (px, pz, poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
        if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi)) inside = !inside;
      }
      return inside;
    };
    const inRect = (px, pz, box, pad = 0) => {
      if (!box?.center || !box?.size) return false;
      return Math.abs(px - box.center.x) <= box.size.width * 0.5 + pad &&
             Math.abs(pz - box.center.z) <= box.size.depth * 0.5 + pad;
    };

    // Near-plane clipping polygon (z >= 0.75) -> KHÔNG BAO GIỜ bị mất đoạn đường / sân / ao sát chân!
    const drawPoly3D = (pts3D, fill, stroke = null, lw = 1) => {
      const nearZ = 0.75;
      const camPts = pts3D.map(([x, y, z]) => toC(x, y, z));
      const out = [];
      for (let i = 0; i < camPts.length; i++) {
        const cur = camPts[i];
        const prev = camPts[(i + camPts.length - 1) % camPts.length];
        const curIn = cur.z >= nearZ;
        const prevIn = prev.z >= nearZ;
        if (curIn !== prevIn) {
          const t = (nearZ - prev.z) / (cur.z - prev.z || 1e-6);
          out.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t, z: nearZ });
        }
        if (curIn) out.push(cur);
      }
      if (out.length < 3) return;
      ctx.beginPath();
      out.forEach((p, i) => {
        const sc = fLen / p.z;
        const sx = cx + p.x * sc, sy = cy - p.y * sc;
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };

    const drawQuadWorld = (x1, z1, x2, z2, y, fill, stroke = null, lw = 1) => {
      drawPoly3D([[x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2]], fill, stroke, lw);
    };

    // 1. Bầu trời & đường chân trời khớp đúng pitch camera
    const horizonY = Math.max(32, Math.min(h * 0.78, cy + Math.tan(pitch) * fLen));
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY + 120));
    if (mood === 'MORNING') {
      sky.addColorStop(0, '#38bdf8'); sky.addColorStop(0.65, '#bae6fd'); sky.addColorStop(1, '#fef3c7');
    } else if (mood === 'SUNSET') {
      sky.addColorStop(0, '#312e81'); sky.addColorStop(0.55, '#c2410c'); sky.addColorStop(1, '#fdba74');
    } else {
      sky.addColorStop(0, '#0284c7'); sky.addColorStop(0.65, '#7dd3fc'); sky.addColorStop(1, '#e0f2fe');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = mood === 'SUNSET' ? 'rgba(254,215,170,0.45)' : 'rgba(255,255,255,0.58)';
    for (let i = 0; i < 6; i++) {
      const mx = ((i * 230 - yaw * 260) % (w + 260) + (w + 260)) % (w + 260) - 130;
      const my = 44 + (i % 3) * 28;
      ctx.beginPath(); ctx.ellipse(mx, my, 64, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(mx + 30, my - 7, 38, 12, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Dãy núi/đồi xa mềm mại phía chân trời
    ctx.fillStyle = mood === 'SUNSET' ? '#3f3f46' : '#326341';
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const ang = yaw + (x - cx) / fLen;
      const ridge = Math.sin(ang * 3.1) * 12 + Math.cos(ang * 6.4) * 6 + 15;
      ctx.lineTo(x, horizonY - ridge);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();

    // 2. NỀN ĐẤT ĐỒI 3D LIỀN MẠCH (KHÔNG kẻ ô caro sáng tối!)
    const rings = [175, 140, 110, 86, 66, 50, 38, 28, 20, 14, 9, 5.5, 2.8, 1.0];
    const angSteps = 22;
    const halfFov = Math.atan((w * 0.65) / fLen) + 0.22;
    for (let ri = 0; ri < rings.length - 1; ri++) {
      const rFar = rings[ri], rNear = rings[ri + 1];
      const haze = ri < 3 ? 0.08 * (3 - ri) : 0; // hơi sáng mờ nhẹ ở đường chân trời xa
      for (let ai = 0; ai < angSteps; ai++) {
        const a0 = yaw - halfFov + (ai / angSteps) * (halfFov * 2);
        const a1 = yaw - halfFov + ((ai + 1) / angSteps) * (halfFov * 2);
        const f0x = camX - Math.sin(a0) * rFar, f0z = camZ - Math.cos(a0) * rFar;
        const f1x = camX - Math.sin(a1) * rFar, f1z = camZ - Math.cos(a1) * rFar;
        const n1x = camX - Math.sin(a1) * rNear, n1z = camZ - Math.cos(a1) * rNear;
        const n0x = camX - Math.sin(a0) * rNear, n0z = camZ - Math.cos(a0) * rNear;
        const mx = (f0x + f1x + n0x + n1x) * 0.25;
        const mz = (f0z + f1z + n0z + n1z) * 0.25;
        let fill;
        if (soldPoly.length >= 3 && inPoly(mx, mz, soldPoly)) {
          fill = mood === 'SUNSET' ? '#464147' : '#555250'; // Đất trống đã múc bỏ, đã bán
        } else if (inRect(mx, mz, infra.yard, 0)) {
          fill = mood === 'SUNSET' ? '#587842' : '#74a95d'; // Sân cỏ khu nhà ở
        } else if (plotsAll.some(pl => pl.polygon_xz?.length >= 3 && inPoly(mx, mz, pl.polygon_xz))) {
          fill = mood === 'SUNSET' ? '#583f2c' : (haze > 0 ? '#795c40' : '#735438'); // Đất đỏ bazan vườn cà
        } else {
          fill = mood === 'SUNSET' ? '#3d502d' : (haze > 0 ? '#447240' : '#3f6b3a'); // Cỏ sườn đồi
        }
        // Dùng stroke trùng màu fill (lw=1.1) để xóa sạch kẽ hở sáng giữa các mảnh địa hình!
        drawPoly3D([
          [f0x, svElev(f0x, f0z), f0z],
          [f1x, svElev(f1x, f1z), f1z],
          [n1x, svElev(n1x, n1z), n1z],
          [n0x, svElev(n0x, n0z), n0z],
        ], fill, fill, 1.1);
      }
    }

    // Các hạt sỏi/đất nhỏ tự nhiên quanh mặt đất gần (giúp cảm nhận đất thật, KHÔNG phải ô bàn cờ)
    for (let i = 0; i < 65; i++) {
      const ang = yaw + (((Math.sin(i * 19.3) * 43758) % 1) - 0.5) * 1.4;
      const dist = 2.5 + ((Math.abs(Math.sin(i * 47.7) * 9123) % 1) * 26);
      const sx = camX - Math.sin(ang) * dist;
      const sz = camZ - Math.cos(ang) * dist;
      const p = proj(sx, svElev(sx, sz) + 0.04, sz);
      if (!p) continue;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(62,38,22,0.34)' : (i % 3 === 1 ? 'rgba(138,104,70,0.28)' : 'rgba(54,90,42,0.32)');
      ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(1.2, 0.14 * p.s), Math.max(0.7, 0.06 * p.s), 0, 0, Math.PI * 2); ctx.fill();
    }

    // Đường biên đỏ của "Đất trống đã múc bỏ, đã bán" khi đứng gần phía Nam/Cổng/Nhà
    if (soldPoly.length >= 3) {
      for (let i = 0; i < soldPoly.length; i++) {
        const [x1, z1] = soldPoly[i], [x2, z2] = soldPoly[(i + 1) % soldPoly.length];
        drawPoly3D([
          [x1, svElev(x1, z1) + 0.06, z1],
          [x2, svElev(x2, z2) + 0.06, z2],
          [x2 + 0.25, svElev(x2, z2) + 0.06, z2 + 0.25],
          [x1 + 0.25, svElev(x1, z1) + 0.06, z1 + 0.25],
        ], 'rgba(220,38,38,0.68)', null, 0);
      }
    }

    // Vẽ đường đi đất đỏ nâu LIỀN MẠCH (không kẻ sọc ngang, không hụt đoạn gần!)
    const drawRoadRibbon = (ptsXZ, halfW, fill, withRuts = false) => {
      for (let i = 0; i < ptsXZ.length - 1; i++) {
        const [x1, z1] = ptsXZ[i], [x2, z2] = ptsXZ[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1) || 1;
        const steps = Math.max(3, Math.ceil(len / 5.0));
        const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps, t1 = (s + 1) / steps;
          const ax = x1 + (x2 - x1) * t0, az = z1 + (z2 - z1) * t0;
          const bx = x1 + (x2 - x1) * t1, bz = z1 + (z2 - z1) * t1;
          const yA = svElev(ax, az) + 0.07, yB = svElev(bx, bz) + 0.07;
          // Lề cỏ mềm 2 bên đường
          drawPoly3D([
            [ax + nx * (halfW + 0.7), yA - 0.02, az + nz * (halfW + 0.7)],
            [ax - nx * (halfW + 0.7), yA - 0.02, az - nz * (halfW + 0.7)],
            [bx - nx * (halfW + 0.7), yB - 0.02, bz - nz * (halfW + 0.7)],
            [bx + nx * (halfW + 0.7), yB - 0.02, bz + nz * (halfW + 0.7)],
          ], '#4b6e37', '#4b6e37', 0.8);
          // Mặt đường đất đỏ nâu mịn liền mạch
          drawPoly3D([
            [ax + nx * halfW, yA, az + nz * halfW],
            [ax - nx * halfW, yA, az - nz * halfW],
            [bx - nx * halfW, yB, bz - nz * halfW],
            [bx + nx * halfW, yB, bz + nz * halfW],
          ], fill, fill, 0.9);
          // 2 vệt bánh xe nhẹ chạy dọc đường đất
          if (withRuts) {
            [-0.4, 0.4].forEach(off => {
              const rA = halfW * off, rw = halfW * 0.14;
              drawPoly3D([
                [ax + nx * (rA + rw), yA + 0.01, az + nz * (rA + rw)],
                [ax + nx * (rA - rw), yA + 0.01, az + nz * (rA - rw)],
                [bx + nx * (rA - rw), yB + 0.01, bz + nz * (rA - rw)],
                [bx + nx * (rA + rw), yB + 0.01, bz + nz * (rA + rw)],
              ], 'rgba(78,46,24,0.28)', null, 0);
            });
          }
        }
      }
    };

    // Đường nhựa mặt tiền phía trước trang trại (ngay ngoài Cổng sắt) + đoạn nối vào cổng
    const drawAsphaltSV = (pts, halfW = 3.6) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
        const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len, nz = dx / len;
        const segs = Math.max(2, Math.ceil(len / 5));
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs, t1 = (s + 1) / segs;
          const ax = x1 + dx * t0, az = z1 + dz * t0;
          const bx = x1 + dx * t1, bz = z1 + dz * t1;
          const yA = svElev(ax, az) + 0.055, yB = svElev(bx, bz) + 0.055;
          drawPoly3D([
            [ax + nx * halfW, yA, az + nz * halfW],
            [ax - nx * halfW, yA, az - nz * halfW],
            [bx - nx * halfW, yB, bz - nz * halfW],
            [bx + nx * halfW, yB, bz + nz * halfW],
          ], '#334155', '#475569', 0.6);
          if (s % 2 === 0) {
            drawPoly3D([
              [ax + nx * 0.14, yA + 0.015, az + nz * 0.14],
              [ax - nx * 0.14, yA + 0.015, az - nz * 0.14],
              [bx - nx * 0.14, yB + 0.015, bz - nz * 0.14],
              [bx + nx * 0.14, yB + 0.015, bz + nz * 0.14],
            ], '#fde047', null, 0);
          }
        }
      }
    };
    drawAsphaltSV([[-104, 119], [-88, 118], [-55, 116], [-26, 114], [10, 113], [52, 113], [108, 118]], 3.7);
    drawRoadRibbon([[-26, 114], [-26, 108]], 2.6, '#475569', false);
    (data.internal_paths || []).forEach(pa => {
      drawRoadRibbon(pa.points_xz || [], 2.45, '#8a5835', true);
    });
    if (rowMode?.aisleStart && rowMode?.aisleEnd) {
      drawRoadRibbon([rowMode.aisleStart, rowMode.aisleEnd], 1.5, '#875734', false);
    }

    // Vẽ đường ống nước nằm sát mặt đất (béc/van/bơm vẽ sau khi khai báo pushIfVisible)
    const irrPlan = typeof window.__tpGetIrrPlan === 'function' ? window.__tpGetIrrPlan() : null;
    if (irrPlan) {
      (irrPlan.pipes || []).forEach(pp => {
        const pts = pp.pts || [];
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
          const pA = proj(ax, svElev(ax, az) + 0.18, az);
          const pB = proj(bx, svElev(bx, bz) + 0.18, bz);
          if (pA && pB) {
            ctx.strokeStyle = pp.kind === 'MAIN' ? '#0284c7' : '#38bdf8';
            ctx.lineWidth = pp.kind === 'MAIN' ? 3.5 : 2.2;
            ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
          }
        }
      });
    }

    // Vòng đất giao lộ vàng nhẹ tại 2 Ngã 3
    (branchInfo?.junctions || []).forEach(jc => {
      const gy = svElev(jc.x, jc.z) + 0.1;
      const ringPts = [];
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const px = jc.x + Math.cos(a) * 3.8, pz = jc.z + Math.sin(a) * 3.8;
        ringPts.push([px, svElev(px, pz) + 0.1, pz]);
      }
      drawPoly3D(ringPts, 'rgba(255, 196, 54, 0.24)', 'rgba(255, 176, 0, 0.72)', 1.5);
    });

    // Sân cỏ khu nhà ở bám sát mặt đất (+0.015m) + đá bước dạo nối từ đường chính vào hiên nhà!
    if (infra.yard) {
      const y = infra.yard, hw = y.size.width * 0.5, hd = y.size.depth * 0.5;
      const x1 = y.center.x - hw, z1 = y.center.z - hd;
      const nx = 4, nz = 6;
      const grassCol = mood === 'SUNSET' ? '#5e7e46' : '#7eb061';
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          const ax = x1 + (ix / nx) * y.size.width, bx = x1 + ((ix + 1) / nx) * y.size.width;
          const az = z1 + (iz / nz) * y.size.depth, bz = z1 + ((iz + 1) / nz) * y.size.depth;
          drawPoly3D([
            [ax, svElev(ax, az) + 0.015, az],
            [bx, svElev(bx, az) + 0.015, az],
            [bx, svElev(bx, bz) + 0.015, bz],
            [ax, svElev(ax, bz) + 0.015, bz],
          ], grassCol, grassCol, 0.9);
        }
      }
      // Viền cỏ đậm gọn sát đất quanh sân nhà
      drawPoly3D([
        [x1, svElev(x1, z1) + 0.02, z1],
        [x1 + y.size.width, svElev(x1 + y.size.width, z1) + 0.02, z1],
        [x1 + y.size.width, svElev(x1 + y.size.width, z1 + 0.32) + 0.02, z1 + 0.32],
        [x1, svElev(x1, z1 + 0.32) + 0.02, z1 + 0.32],
      ], '#4d7c3f', null, 0);
      drawPoly3D([
        [x1, svElev(x1, z1 + y.size.depth - 0.32) + 0.02, z1 + y.size.depth - 0.32],
        [x1 + y.size.width, svElev(x1 + y.size.width, z1 + y.size.depth - 0.32) + 0.02, z1 + y.size.depth - 0.32],
        [x1 + y.size.width, svElev(x1 + y.size.width, z1 + y.size.depth) + 0.02, z1 + y.size.depth],
        [x1, svElev(x1, z1 + y.size.depth) + 0.02, z1 + y.size.depth],
      ], '#4d7c3f', null, 0);
      // Lối đá bước dạo nối từ đường chính (-22) vào hiên gạch hồng của Nhà ở!
      [-21.2, -19.5, -17.8].forEach(sx => {
        const sz = 46.2;
        const sy = svElev(sx, sz) + 0.03;
        drawQuadWorld(sx - 0.55, sz - 0.9, sx + 0.55, sz + 0.9, sy, '#cbd5e1', '#94a3b8', 0.8);
      });
    }

    // Nền sân nhà ở (vườn rau có rãnh đất vồng, vườn hoa viền gỗ, hiên gạch hồng có lưới gạch, góc rửa xanh bồn đỏ + vòi nước)
    if (infra.vegetable_bed) {
      const vb = infra.vegetable_bed, hw = vb.size.width * 0.5, hd = vb.size.depth * 0.5;
      const y = svElev(vb.center.x, vb.center.z) + 0.1;
      drawQuadWorld(vb.center.x - hw, vb.center.z - hd, vb.center.x + hw, vb.center.z + hd, y, '#5c3a21', '#8c5d34', 1.4);
      for (let r = 0; r < 3; r++) {
        const rz = vb.center.z - hd * 0.62 + r * (vb.size.depth * 0.31);
        drawQuadWorld(vb.center.x - hw * 0.94, rz - 0.65, vb.center.x + hw * 0.94, rz + 0.65, y + 0.03, '#7c4f2b', '#4e321d', 0.6);
      }
    }
    if (infra.flower_bed) {
      const fb = infra.flower_bed, hw = fb.size.width * 0.5, hd = fb.size.depth * 0.5;
      const y = svElev(fb.center.x, fb.center.z) + 0.1;
      drawQuadWorld(fb.center.x - hw, fb.center.z - hd, fb.center.x + hw, fb.center.z + hd, y, '#5c3a21', '#8c5d34', 1.4);
      for (let r = 0; r < 3; r++) {
        const rz = fb.center.z - hd * 0.6 + r * (fb.size.depth * 0.3);
        drawQuadWorld(fb.center.x - hw * 0.94, rz - 0.45, fb.center.x + hw * 0.94, rz + 0.45, y + 0.03, '#7c4f2b', '#4e321d', 0.6);
      }
    }
    if (infra.house) {
      const hs = infra.house;
      const hcx = hs.center.x, hcz = hs.center.z;
      const lxH = hs.size.depth * 0.5, lzH = hs.size.width * 0.5;
      const hy = svElev(hcx, hcz) + 0.1;
      const wP = (lx, lz, oy = hy) => [hcx - lz, oy, hcz + lx];
      // Hiên gạch hồng đào lát từng ô lưới giống bản thiết kế!
      const pCols = 6, pRows = 2;
      for (let ic = 0; ic < pCols; ic++) {
        for (let ir = 0; ir < pRows; ir++) {
          const a0 = -lxH + (ic / pCols) * (lxH * 2 - 3.4);
          const a1 = -lxH + ((ic + 1) / pCols) * (lxH * 2 - 3.4);
          const b0 = lzH + (ir / pRows) * 3.8;
          const b1 = lzH + ((ir + 1) / pRows) * 3.8;
          drawPoly3D([wP(a0, b0), wP(a1, b0), wP(a1, b1), wP(a0, b1)], '#f6c9ad', 'rgba(180,120,90,0.45)', 0.7);
        }
      }
      drawPoly3D([wP(lxH - 3.4, lzH), wP(lxH, lzH), wP(lxH, lzH + 3.8), wP(lxH - 3.4, lzH + 3.8)], '#bae6fd', '#38bdf8', 0.9);
      // Bồn nước đỏ có mặt nước xanh & vòi nước đen
      drawPoly3D([wP(lxH - 2.2, lzH + 1.1, hy + 0.35), wP(lxH - 0.8, lzH + 1.1, hy + 0.35), wP(lxH - 0.8, lzH + 2.3, hy + 0.35), wP(lxH - 2.2, lzH + 2.3, hy + 0.35)], '#dc2626', '#7f1d1d', 1.0);
      drawPoly3D([wP(lxH - 2.0, lzH + 1.28, hy + 0.42), wP(lxH - 1.0, lzH + 1.28, hy + 0.42), wP(lxH - 1.0, lzH + 2.12, hy + 0.42), wP(lxH - 2.0, lzH + 2.12, hy + 0.42)], '#0ea5e9', null, 0);
    }

    // Cụm Ao 1, Ao 2, Ao phân chia lưới 4×4 + bờ kè xi măng/cỏ RỘNG 1.6m tách hẳn mặt nước khỏi gốc hàng cà trung!
    const drawPondClamped = (pd, waterCol, rimCol, isManure = false) => {
      if (!pd?.center || !pd?.size) return;
      const cx0 = pd.center.x, cz0 = pd.center.z, hw = pd.size.width * 0.5, hd = pd.size.depth * 0.5;
      const nx = 4, nz = 4;
      const bank = 1.6;
      // Bờ kè xi măng + thảm cỏ rộng bao quanh 4 cạnh, bám chặt cao độ địa hình
      const sides = [
        [cx0 - hw - bank, cz0 - hd - bank, cx0 + hw + bank, cz0 - hd],
        [cx0 - hw - bank, cz0 + hd, cx0 + hw + bank, cz0 + hd + bank],
        [cx0 - hw - bank, cz0 - hd, cx0 - hw, cz0 + hd],
        [cx0 + hw, cz0 - hd, cx0 + hw + bank, cz0 + hd],
      ];
      sides.forEach(([x0, z0, x1, z1]) => {
        drawPoly3D([
          [x0, svElev(x0, z0) + 0.1, z0],
          [x1, svElev(x1, z0) + 0.1, z0],
          [x1, svElev(x1, z1) + 0.1, z1],
          [x0, svElev(x0, z1) + 0.1, z1],
        ], rimCol, '#57534e', 0.9);
      });
      // Mặt nước nằm thấp nhẹ bên trong lòng bờ kè (0.01m), chia 4×4 bám địa hình + gợn sóng
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          const x0 = cx0 - hw + (ix / nx) * (hw * 2), x1 = cx0 - hw + ((ix + 1) / nx) * (hw * 2);
          const z0 = cz0 - hd + (iz / nz) * (hd * 2), z1 = cz0 - hd + ((iz + 1) / nz) * (hd * 2);
          drawPoly3D([
            [x0, svElev(x0, z0) + 0.01, z0],
            [x1, svElev(x1, z0) + 0.01, z0],
            [x1, svElev(x1, z1) + 0.01, z1],
            [x0, svElev(x0, z1) + 0.01, z1],
          ], waterCol, isManure ? 'rgba(214,199,158,0.12)' : 'rgba(186,230,253,0.2)', 0.6);
        }
      }
    };
    drawPondClamped(infra.pond_1, '#0284c7', '#8c887d', false);
    drawPondClamped(infra.pond_2, '#0369a1', '#8c887d', false);
    drawPondClamped(infra.pond_manure, '#5c4a2d', '#7a756b', true);

    // 3. Gom toàn bộ cây + công trình + cổng sắt + cọc rào gỗ + biển chỉ đường để sort XA -> GẦN
    const drawList = [];
    const pushIfVisible = (x, z, baseH, drawFn) => {
      const d = Math.hypot(x - camX, z - camZ);
      if (d > 155 || d < 0.9) return;
      const gy = svElev(x, z);
      const p = proj(x, gy + baseH, z);
      if (!p || p.x < -240 || p.x > w + 240) return;
      drawList.push({ z: p.z, p, gy, d, drawFn });
    };

    // Béc tưới, van khóa & máy bơm đã ghim (hiện ngay trong chế độ Đi dạo 5D!)
    if (irrPlan) {
      (irrPlan.emitters || []).forEach(em => {
        pushIfVisible(em.x, em.z, 0, (g) => {
          const s = Math.max(2.5, Math.min(14, 0.35 * g.p.s));
          const top = proj(em.x, g.gy + 0.72, em.z);
          if (!top) return;
          ctx.strokeStyle = '#0369a1'; ctx.lineWidth = Math.max(1.5, s * 0.18);
          ctx.beginPath(); ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(top.x, top.y); ctx.stroke();
          ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2.0, s * 0.25), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(56,189,248,0.65)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(top.x, top.y, s * 1.4, s * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
        });
      });
      (irrPlan.valves || []).forEach(v => pushIfVisible(v.x, v.z, 0, (g) => {
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(g.p.x, g.p.y - 4, 4.5, 0, Math.PI * 2); ctx.fill();
      }));
      (irrPlan.pumps || []).forEach(pm => pushIfVisible(pm.x, pm.z, 0, (g) => {
        ctx.fillStyle = '#2563eb'; ctx.fillRect(g.p.x - 5, g.p.y - 9, 10, 9);
      }));
    }

    // Biển báo "Đất trống đã bán" trên nền đất xám bên trái Cổng sắt
    if (soldPoly.length >= 3) {
      pushIfVisible(-42, 74, 0, (g) => {
        const tp = proj(-42, g.gy + 2.2, 74); if (!tp || g.d > 90) return;
        ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = Math.max(1.5, 0.16 * g.p.s);
        ctx.beginPath(); ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        const txt = '⛔ Đất trống đã bán';
        const tw = ctx.measureText(txt).width + 12;
        ctx.fillStyle = 'rgba(127,29,29,0.9)'; ctx.fillRect(tp.x - tw * 0.5, tp.y - 16, tw, 16);
        ctx.fillStyle = '#fef2f2'; ctx.textAlign = 'center'; ctx.fillText(txt, tp.x, tp.y - 4.5);
      });
    }

    // Biển chỉ dẫn Ngã 3 đặt gọn trên lề góc giao lộ (cao 2.3m vừa tầm mắt, không che đường!)
    (branchInfo?.junctions || []).forEach(jc => {
      const sx = jc.x + (jc.id === 'J1' ? 4.8 : 4.2);
      const sz = jc.z - 3.8;
      pushIfVisible(sx, sz, 0, (g) => {
        const bp = g.p, tp = proj(sx, g.gy + 2.3, sz); if (!tp) return;
        ctx.strokeStyle = '#5c4033'; ctx.lineWidth = Math.max(2, 0.16 * bp.s);
        ctx.beginPath(); ctx.moveTo(bp.x, bp.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
        if (g.d < 62) {
          const text = jc.signText || jc.name;
          ctx.font = 'bold 10px "Segoe UI", sans-serif';
          const tw = ctx.measureText(text).width + 12;
          ctx.fillStyle = '#065f46'; ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 1.4;
          ctx.fillRect(tp.x - tw * 0.5, tp.y - 16, tw, 16);
          ctx.strokeRect(tp.x - tw * 0.5, tp.y - 16, tw, 16);
          ctx.fillStyle = '#fef3c7'; ctx.textAlign = 'center';
          ctx.fillText(text, tp.x, tp.y - 4.5);
        }
      });
    });

    // Helper vẽ cụm lá thoáng (không quá dày đặc như cục tròn!)
    const drawLeafSpray = (x0, y0, rw, rh, darkCol, midCol, lightCol, lobes = 5) => {
      ctx.fillStyle = darkCol;
      for (let k = 0; k < lobes; k++) {
        const a = (k / lobes) * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(x0 + Math.cos(a) * rw * 0.45, y0 + Math.sin(a) * rh * 0.35, rw * 0.52, rh * 0.48, a * 0.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = midCol;
      for (let k = 0; k < Math.max(3, lobes - 2); k++) {
        const a = (k / (lobes - 2)) * Math.PI * 2 + 0.5;
        ctx.beginPath(); ctx.ellipse(x0 + Math.cos(a) * rw * 0.28, y0 - rh * 0.12 + Math.sin(a) * rh * 0.18, rw * 0.42, rh * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lightCol;
      ctx.beginPath(); ctx.ellipse(x0 - rw * 0.18, y0 - rh * 0.28, rw * 0.34, rh * 0.2, -0.2, 0, Math.PI * 2); ctx.fill();
    };

    // Cây cà phê THẬT: lộ rõ gốc & thân gỗ nâu + 3 tầng cành ngang + tán lá thoáng vừa phải + quả đỏ li ti!
    plotsAll.forEach(plot => {
      const isOld = plot.crop_type === 'COFFEE_OLD';
      const isYoung = plot.crop_type === 'COFFEE_YOUNG';
      const tH = isOld ? 2.55 : (isYoung ? 1.5 : 2.1);
      const crownR = isOld ? 1.38 : (isYoung ? 0.78 : 1.12); // gọn gàng để thấy thân, gốc & khe sáng giữa các cây!
      (f3d.plotCropPoints.get(plot.id) || []).forEach(([tx, tz], i) => {
        const d = Math.hypot(tx - camX, tz - camZ);
        if (d < 1.8 || (d > 86 && i % 2 === 1)) return;
        // Chặn tuyệt đối không cho cây cà trung vẽ chồng lên mặt nước Ao 1 / Ao 2 / Ao phân!
        if (inRect(tx, tz, infra.pond_1, 3.6) || inRect(tx, tz, infra.pond_2, 3.6) || inRect(tx, tz, infra.pond_manure, 3.0)) return;
        pushIfVisible(tx, tz, 0, (g) => {
          const bp = g.p, tp = proj(tx, g.gy + tH, tz); if (!tp) return;
          const r = Math.max(2.5, crownR * bp.s);
          const stemH = bp.y - tp.y;
          // Bóng đổ nhỏ dưới gốc
          ctx.fillStyle = 'rgba(28,16,8,0.28)';
          ctx.beginPath(); ctx.ellipse(bp.x, bp.y + 0.8, r * 0.82, Math.max(1.2, r * 0.2), 0, 0, Math.PI * 2); ctx.fill();
          // Gốc & thân gỗ nâu thẳng rõ ràng (từ 0% -> 100% chiều cao, chừa trống 38% gốc phía dưới!)
          const tkW = Math.max(1.6, (isOld ? 0.24 : 0.18) * bp.s);
          ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = tkW; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(bp.x, bp.y); ctx.lineTo(tp.x, tp.y + stemH * 0.08); ctx.stroke();
          // Nổi rễ / gốc hơi nở sát mặt đất
          ctx.strokeStyle = '#472c18'; ctx.lineWidth = Math.max(1.1, tkW * 0.65);
          ctx.beginPath();
          ctx.moveTo(bp.x - tkW * 1.1, bp.y); ctx.lineTo(bp.x, bp.y - stemH * 0.08);
          ctx.moveTo(bp.x + tkW * 1.1, bp.y); ctx.lineTo(bp.x, bp.y - stemH * 0.08);
          ctx.stroke();

          // 3 tầng cành ngang xòe trái/phải rõ ràng (tươi sáng, không bị tối ở khu cà già!)
          const dCol = isOld ? '#26733f' : (isYoung ? '#258547' : '#1f7a3f');
          const mCol = isOld ? '#389a53' : (isYoung ? '#3fcf6c' : '#2eaa56');
          const lCol = isOld ? '#67c97e' : (isYoung ? '#86efac' : '#58d47d');
          const tiers = isYoung ? [[0.48, 0.72], [0.22, 0.56]] : [[0.58, 1.0], [0.34, 0.82], [0.12, 0.58]];
          tiers.forEach(([fracFromTop, sc]) => {
            const by = tp.y + stemH * fracFromTop;
            ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = Math.max(1.0, tkW * 0.42);
            ctx.beginPath(); ctx.moveTo(tp.x - r * sc * 0.85, by + r * 0.08); ctx.lineTo(tp.x + r * sc * 0.85, by + r * 0.08); ctx.stroke();
            if (d < 52) {
              drawLeafSpray(tp.x - r * sc * 0.46, by - r * 0.04, r * sc * 0.62, r * sc * 0.28, dCol, mCol, lCol, 4);
              drawLeafSpray(tp.x + r * sc * 0.46, by - r * 0.04, r * sc * 0.62, r * sc * 0.28, dCol, mCol, lCol, 4);
            } else {
              drawLeafSpray(tp.x, by, r * sc * 0.9, r * sc * 0.36, dCol, mCol, lCol, 4);
            }
          });
          // Chùm quả cà phê đỏ li ti bám dọc cành (nhỏ tự nhiên!)
          if (!isYoung && d < 42) {
            const br = Math.max(0.9, r * 0.068);
            const cy1 = tp.y + stemH * 0.58;
            [[-0.45, 0.04], [-0.32, 0.09], [0.34, 0.03], [0.46, 0.09], [-0.18, -stemH * 0.22 / Math.max(1, r)], [0.22, -stemH * 0.24 / Math.max(1, r)]].forEach(([bx, by], bi) => {
              ctx.fillStyle = bi % 2 === 0 ? '#dc2626' : '#b91c1c';
              ctx.beginPath(); ctx.arc(tp.x + bx * r, cy1 + by * r, br, 0, Math.PI * 2); ctx.fill();
            });
          }
        });
      });
    });

    // Trụ hồ tiêu chân thực trong Đi dạo 5D: trụ gỗ nâu sáng thon có vân gỗ + dây leo xoắn chữ S + lá tim xanh bóng + gié tiêu rủ + chân đế tím!
    const treeOvSv = data.tree_overrides || f3d.rawFarmData?.tree_overrides || {};
    plotsAll.forEach(plot => {
      (f3d.plotPepperPoints?.get(plot.id) || []).forEach((pp, idx) => {
        const ovP = treeOvSv[`PP:${pp.plotId}:${pp.rowNumber}:${pp.slotIndex ?? 0}`] || {};
        if (ovP.status === 'REMOVED') return;
        const isDead = ovP.status === 'DEAD';
        const d = Math.hypot(pp.x - camX, pp.z - camZ);
        if (d < 1.4 || (d > 78 && idx % 2 === 1)) return;
        pushIfVisible(pp.x, pp.z, 0, (g) => {
          const bp = g.p, tp = proj(pp.x, g.gy + 3.5, pp.z); if (!tp) return;
          const stemH = Math.max(12, bp.y - tp.y);
          const postW = Math.max(2.4, 0.24 * bp.s);
          // Bóng đổ mềm + vòng chân đế tím sáng phân biệt ngay với cây cà phê
          ctx.fillStyle = 'rgba(28,16,8,0.24)';
          ctx.beginPath(); ctx.ellipse(bp.x + 1.5, bp.y + 0.6, postW * 1.45, Math.max(1.4, postW * 0.42), 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = isDead ? '#dc2626' : '#a855f7'; ctx.lineWidth = Math.max(1.4, 0.1 * bp.s);
          ctx.beginPath(); ctx.ellipse(bp.x, bp.y + 0.5, postW * 2.05, Math.max(1.8, postW * 0.56), 0, 0, Math.PI * 2); ctx.stroke();

          // Thân trụ gỗ nâu sáng thon dần lên đỉnh (bo tròn tự nhiên, bỏ hẳn khối vuông vàng!)
          const bHW = postW * 0.58, tHW = postW * 0.42;
          ctx.fillStyle = '#d4a373';
          ctx.strokeStyle = '#9c6f44';
          ctx.lineWidth = Math.max(0.8, postW * 0.1);
          ctx.beginPath();
          ctx.moveTo(bp.x - bHW, bp.y);
          ctx.lineTo(tp.x - tHW, tp.y);
          ctx.quadraticCurveTo(tp.x, tp.y - tHW * 0.7, tp.x + tHW, tp.y);
          ctx.lineTo(bp.x + bHW, bp.y);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          // Nửa bóng nắng & vân gỗ mảnh dọc trụ
          ctx.fillStyle = 'rgba(255,245,230,0.32)';
          ctx.beginPath();
          ctx.moveTo(bp.x - bHW * 0.85, bp.y); ctx.lineTo(tp.x - tHW * 0.85, tp.y);
          ctx.lineTo(tp.x - tHW * 0.05, tp.y); ctx.lineTo(bp.x - bHW * 0.05, bp.y);
          ctx.closePath(); ctx.fill();
          if (d < 34) {
            ctx.strokeStyle = 'rgba(138,94,52,0.4)'; ctx.lineWidth = Math.max(0.6, postW * 0.05);
            ctx.beginPath();
            ctx.moveTo(bp.x + bHW * 0.18, bp.y - stemH * 0.06); ctx.lineTo(tp.x + tHW * 0.18, tp.y + stemH * 0.08);
            ctx.moveTo(bp.x - bHW * 0.28, bp.y - stemH * 0.22); ctx.lineTo(tp.x - tHW * 0.28, tp.y + stemH * 0.34);
            ctx.stroke();
          }

          // Dây tiêu nâu gỗ mảnh quấn xoắn chữ S sát theo thân trụ
          ctx.strokeStyle = isDead ? '#7c5c3e' : '#8b5a2b';
          ctx.lineWidth = Math.max(1.2, postW * 0.18);
          ctx.lineCap = 'round';
          ctx.beginPath();
          const steps = 16;
          for (let s = 0; s <= steps; s++) {
            const f = 0.08 + (s / steps) * 0.78;
            const cx = bp.x + (tp.x - bp.x) * f;
            const cy = bp.y - stemH * f;
            const xo = Math.sin(f * Math.PI * 4.5 + idx) * (postW * 0.56);
            if (s === 0) ctx.moveTo(cx + xo, cy);
            else ctx.lineTo(cx + xo, cy);
          }
          ctx.stroke();

          // Từng cặp lá tiêu hình tim xanh bóng + gié tiêu nhỏ rủ xuống (thưa thoáng chân thực!)
          const leafNodes = [0.22, 0.36, 0.50, 0.64, 0.77];
          const leafBase = Math.max(2.6, postW * 0.72);
          leafNodes.forEach((f, li) => {
            const nx = bp.x + (tp.x - bp.x) * f;
            const ny = bp.y - stemH * f;
            const side = li % 2 === 0 ? 1 : -1;
            const sway = Math.sin(performance.now() * 0.0022 + pp.x * 0.4 + li) * leafBase * 0.08;
            // Vẽ 2 lá hình tim đối xứng bám quanh trụ
            [-1, 1].forEach((dir) => {
              const lx = nx + dir * (postW * 0.68 + leafBase * 0.35) + sway;
              const ly = ny + (dir === side ? -leafBase * 0.1 : leafBase * 0.18);
              const lSz = leafBase * (dir === side ? 1.05 : 0.85);
              ctx.save();
              ctx.translate(lx, ly);
              ctx.rotate(dir * 0.52);
              ctx.fillStyle = isDead ? '#9c7654' : (dir === side ? '#22c55e' : '#16a34a');
              ctx.beginPath();
              ctx.moveTo(0, -lSz * 0.55);
              ctx.quadraticCurveTo(lSz * 0.78, -lSz * 0.15, 0, lSz * 0.72);
              ctx.quadraticCurveTo(-lSz * 0.78, -lSz * 0.15, 0, -lSz * 0.55);
              ctx.fill();
              if (!isDead && d < 40) {
                ctx.strokeStyle = '#86efac'; ctx.lineWidth = Math.max(0.6, lSz * 0.08);
                ctx.beginPath(); ctx.moveTo(0, -lSz * 0.4); ctx.lineTo(0, lSz * 0.52); ctx.stroke();
              }
              ctx.restore();
            });
            // Gié tiêu rủ thẳng xuống (chuỗi 4 hạt nhỏ xanh / vàng / đỏ chín)
            if (!isDead && d < 48 && li < 4) {
              const sx = nx + side * (postW * 0.58 + leafBase * 0.25) + sway * 1.1;
              const sy = ny + leafBase * 0.38;
              const spLen = leafBase * 1.18;
              ctx.strokeStyle = '#65a30d'; ctx.lineWidth = Math.max(0.8, leafBase * 0.1);
              ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + spLen); ctx.stroke();
              const beadCol = li === 1 ? '#facc15' : (li === 3 ? '#84cc16' : '#dc2626');
              const beadR = Math.max(0.9, leafBase * 0.16);
              ctx.fillStyle = beadCol;
              for (let bd = 0; bd < 4; bd++) {
                ctx.beginPath();
                ctx.arc(sx + (bd % 2 === 0 ? -beadR * 0.35 : beadR * 0.35), sy + spLen * (0.2 + bd * 0.22), beadR, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          });
        });
      });
    });

    // Hàng cau thực tế
    (f3d.arecaPoints || []).forEach(([ax, az], idx) => {
      pushIfVisible(ax, az, 0, (g) => {
        const bp = g.p, tp = proj(ax, g.gy + 6.4, az); if (!tp) return;
        const sway = Math.sin(idx * 1.4) * 0.22 * bp.s;
        const tw = Math.max(2.0, 0.24 * bp.s);
        ctx.strokeStyle = '#8b8378'; ctx.lineWidth = tw; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bp.x, bp.y); ctx.quadraticCurveTo(bp.x + sway, (bp.y + tp.y) * 0.5, tp.x, tp.y); ctx.stroke();
        if (g.d < 42) {
          ctx.strokeStyle = '#5c5349'; ctx.lineWidth = Math.max(0.8, tw * 0.24);
          for (let rk = 1; rk < 9; rk++) {
            const f = rk / 9;
            const rx = bp.x + (tp.x - bp.x) * f + Math.sin(f * Math.PI) * sway * 0.5;
            const ry = bp.y + (tp.y - bp.y) * f;
            ctx.beginPath(); ctx.moveTo(rx - tw * 0.52, ry); ctx.lineTo(rx + tw * 0.52, ry); ctx.stroke();
          }
        }
        ctx.fillStyle = '#65a30d';
        ctx.beginPath(); ctx.arc(tp.x + tw * 0.7, tp.y + 0.4 * tp.s, Math.max(1.5, 0.3 * tp.s), 0, Math.PI * 2); ctx.fill();
        const fr = Math.max(6, 2.35 * tp.s);
        for (let k = 0; k < 7; k++) {
          const ang = (k / 7) * Math.PI * 2 + (idx % 3) * 0.22;
          const mx = tp.x + Math.cos(ang) * fr * 0.55, my = tp.y - fr * 0.26;
          const ex = tp.x + Math.cos(ang) * fr, ey = tp.y + Math.sin(ang) * fr * 0.38 + fr * 0.32;
          ctx.strokeStyle = k % 2 === 0 ? '#15803d' : '#16a34a';
          ctx.lineWidth = Math.max(1.5, 0.16 * tp.s);
          ctx.beginPath(); ctx.moveTo(tp.x, tp.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        }
      });
    });

    // Cây ăn trái đặc biệt (Sầu riêng, Xoài, Cam, Ổi)
    (f3d.specialTrees || []).forEach((sp) => {
      pushIfVisible(sp.x, sp.z, 0, (g) => {
        const tp = proj(sp.x, g.gy + (sp.type === 'DURIAN' ? 5.8 : 3.6), sp.z); if (!tp) return;
        const r = Math.max(6, (sp.type === 'DURIAN' ? 3.2 : 2.5) * tp.s);
        ctx.fillStyle = 'rgba(28,16,8,0.28)';
        ctx.beginPath(); ctx.ellipse(g.p.x, g.p.y + 1, r * 1.0, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4e321d'; ctx.lineWidth = Math.max(2.6, 0.45 * g.p.s);
        ctx.beginPath(); ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(tp.x, tp.y + r * 0.3); ctx.stroke();
        if (sp.type === 'DURIAN') {
          drawLeafSpray(tp.x - r * 0.3, tp.y + r * 0.15, r * 0.8, r * 0.52, '#064e3b', '#047857', '#10b981', 5);
          drawLeafSpray(tp.x + r * 0.3, tp.y + r * 0.1, r * 0.78, r * 0.5, '#064e3b', '#047857', '#10b981', 5);
          drawLeafSpray(tp.x, tp.y - r * 0.35, r * 0.65, r * 0.45, '#065f46', '#059669', '#34d399', 5);
        } else {
          const dc = sp.type === 'GUAVA' ? '#3f6212' : '#14532d';
          const mc = sp.type === 'GUAVA' ? '#65a30d' : '#15803d';
          const lc = sp.type === 'GUAVA' ? '#a3e635' : '#22c55e';
          drawLeafSpray(tp.x, tp.y, r * 1.0, r * 0.65, dc, mc, lc, 6);
        }
        ctx.fillStyle = { ORANGE: '#f97316', MANGO: '#facc15', GUAVA: '#d9f99d', DURIAN: '#85a21d' }[sp.type] || '#facc15';
        for (let q = 0; q < 4; q++) {
          const a = q * 1.5 + 0.4;
          ctx.beginPath(); ctx.ellipse(tp.x + Math.cos(a) * r * 0.46, tp.y + Math.sin(a) * r * 0.32 + r * 0.12, Math.max(1.4, r * 0.1), Math.max(1.8, r * 0.14), 0, 0, Math.PI * 2); ctx.fill();
        }
        if (g.d < 68) {
          ctx.fillStyle = 'rgba(15,26,20,0.82)'; ctx.font = 'bold 11px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(sp.name || '', tp.x, tp.y - r * 0.9 - 6);
        }
      });
    });

    // Helper vẽ khối công trình 3D thật (xoay đúng theo thế giới, KHÔNG còn hộp phẳng che mất nhà!)
    const pushBox3D = (cx0, cz0, wX, dZ, hWall, hRoof, wallF, wallS, roofCol, label = '', opts = {}) => {
      pushIfVisible(cx0, cz0, 0, (g) => {
        const y0 = g.gy, y1 = g.gy + hWall, yR = g.gy + hWall + hRoof;
        const hw = wX * 0.5, hd = dZ * 0.5;
        const faces = [
          { pts: [[cx0 - hw, y0, cz0 - hd], [cx0 + hw, y0, cz0 - hd], [cx0 + hw, y1, cz0 - hd], [cx0 - hw, y1, cz0 - hd]], col: wallS, side: 'N' },
          { pts: [[cx0 - hw, y0, cz0 + hd], [cx0 + hw, y0, cz0 + hd], [cx0 + hw, y1, cz0 + hd], [cx0 - hw, y1, cz0 + hd]], col: wallF, side: 'S' },
          { pts: [[cx0 - hw, y0, cz0 - hd], [cx0 - hw, y0, cz0 + hd], [cx0 - hw, y1, cz0 + hd], [cx0 - hw, y1, cz0 - hd]], col: wallF, side: 'W' },
          { pts: [[cx0 + hw, y0, cz0 - hd], [cx0 + hw, y0, cz0 + hd], [cx0 + hw, y1, cz0 + hd], [cx0 + hw, y1, cz0 - hd]], col: wallS, side: 'E' },
        ];
        faces.sort((a, b) => {
          const ca = a.pts.reduce((s, p) => s + Math.hypot(p[0] - camX, p[2] - camZ), 0);
          const cb = b.pts.reduce((s, p) => s + Math.hypot(p[0] - camX, p[2] - camZ), 0);
          return cb - ca;
        });
        faces.forEach(fc => drawPoly3D(fc.pts, fc.col, 'rgba(15,23,42,0.3)', 1));

        // Cửa hốc hiên có cột trụ + cửa đôi xanh + 2 cửa sổ kính xanh khung gỗ chia ô giống bản thiết kế!
        if (opts.houseWestFront) {
          const wx = cx0 - hw - 0.05;
          // Hốc cửa tối + cột trụ hiên mảnh góc Bắc-Tây + cửa đôi xanh bên trong
          drawPoly3D([[wx, y0, cz0 - 7.9], [wx, y0, cz0 - 4.9], [wx, y0 + 2.6, cz0 - 4.9], [wx, y0 + 2.6, cz0 - 7.9]], '#e2e8f0', '#94a3b8', 0.9);
          drawPoly3D([[wx - 0.02, y0, cz0 - 7.5], [wx - 0.02, y0, cz0 - 5.3], [wx - 0.02, y0 + 2.4, cz0 - 5.3], [wx - 0.02, y0 + 2.4, cz0 - 7.5]], '#2563eb', '#1e3a8a', 1.0);
          drawPoly3D([[wx - 0.04, y0, cz0 - 6.8], [wx - 0.04, y0, cz0 - 5.9], [wx - 0.04, y0 + 2.3, cz0 - 5.9], [wx - 0.04, y0 + 2.3, cz0 - 6.8]], '#dbeafe', '#1e3a8a', 0.7);
          // 2 cửa sổ kính xanh khung gỗ có song giữa
          [[-3.2, -1.2], [1.6, 4.4]].forEach(([za, zb]) => {
            const zm = (za + zb) * 0.5;
            drawPoly3D([[wx, y0 + 1.0, cz0 + za], [wx, y0 + 1.0, cz0 + zb], [wx, y0 + 2.35, cz0 + zb], [wx, y0 + 2.35, cz0 + za]], '#60a5fa', '#7c4a21', 1.6);
            drawPoly3D([[wx - 0.02, y0 + 1.0, cz0 + zm - 0.06], [wx - 0.02, y0 + 1.0, cz0 + zm + 0.06], [wx - 0.02, y0 + 2.35, cz0 + zm + 0.06], [wx - 0.02, y0 + 2.35, cz0 + zm - 0.06]], '#7c4a21', null, 0);
            drawPoly3D([[wx - 0.02, y0 + 1.62, cz0 + za], [wx - 0.02, y0 + 1.62, cz0 + zb], [wx - 0.02, y0 + 1.72, cz0 + zb], [wx - 0.02, y0 + 1.72, cz0 + za]], '#7c4a21', null, 0);
          });
          // Gờ trắng tinh + mái vòm tôn gợn sóng đỏ cam
          drawPoly3D([[wx - 0.35, y0, cz0 - 8.2], [wx - 0.15, y0, cz0 - 8.2], [wx - 0.15, y1, cz0 - 8.2], [wx - 0.35, y1, cz0 - 8.2]], '#f8fafc', '#cbd5e1', 0.6);
        }
        // Mái tôn đỏ cam / xanh + sọc gân tôn dọc giống thật!
        if (hRoof > 0) {
          const rW = hw + 0.45, rD = hd + 0.45;
          const r1 = [cx0 - rW, y1, cz0 - rD], r2 = [cx0 + rW, y1, cz0 - rD], r3 = [cx0 + rW, y1, cz0 + rD], r4 = [cx0 - rW, y1, cz0 + rD];
          const pkN = opts.ridgeNS ? [cx0, yR, cz0 - hd * 0.85] : [cx0, yR, cz0];
          const pkS = opts.ridgeNS ? [cx0, yR, cz0 + hd * 0.42] : [cx0, yR, cz0];
          drawPoly3D([r1, r2, pkN], roofCol, 'rgba(255,255,255,0.28)', 0.8);
          drawPoly3D([r3, r4, pkS], opts.roofHi || roofCol, 'rgba(255,255,255,0.28)', 0.8);
          drawPoly3D([r4, r1, pkN, pkS], opts.roofHi || roofCol, 'rgba(255,255,255,0.32)', 0.8);
          drawPoly3D([r2, r3, pkS, pkN], roofCol, 'rgba(255,255,255,0.25)', 0.8);
          if (opts.ridgeNS) {
            for (let zRib = cz0 - hd * 0.78; zRib <= cz0 + hd * 0.36; zRib += 1.05) {
              const pTop = proj(cx0, yR, zRib), pBot = proj(cx0 - rW, y1, zRib);
              if (pTop && pBot) {
                ctx.strokeStyle = 'rgba(124,45,18,0.48)'; ctx.lineWidth = 1.0;
                ctx.beginPath(); ctx.moveTo(pTop.x, pTop.y); ctx.lineTo(pBot.x, pBot.y); ctx.stroke();
              }
            }
          }
        }
        if (label && g.d < 105) {
          const pk = proj(cx0, yR + 0.8, cz0);
          if (pk) {
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            const tw = ctx.measureText(label).width + 12;
            ctx.fillStyle = 'rgba(15,26,20,0.86)'; ctx.fillRect(pk.x - tw * 0.5, pk.y - 17, tw, 16);
            ctx.fillStyle = '#fef3c7'; ctx.textAlign = 'center'; ctx.fillText(label, pk.x, pk.y - 5.5);
          }
        }
      });
    };

    // Nhà kho nhỏ gọn (5×5.6m mái xanh)
    if (infra.warehouse) {
      const wh = infra.warehouse;
      pushBox3D(wh.center.x, wh.center.z, wh.size.width, wh.size.depth, 2.5, 1.5, '#f1f5f9', '#cbd5e1', '#1d4ed8', '📦 Nhà kho', { roofHi: '#2563eb' });
    }
    // Chuồng gà: chuồng nhỏ có cửa tối + thanh gỗ ngang bám đúng địa hình + GÀ TA THẬT (mào đỏ, mỏ cam, đuôi cong, 2 chân cam)!
    if (infra.chicken_coop) {
      const cc = infra.chicken_coop;
      pushBox3D(cc.center.x - 4.2, cc.center.z, 3.8, 3.2, 1.9, 0.7, '#4b7f52', '#3a6640', '#9a3412', '🐔 Chuồng gà', { roofHi: '#c2410c' });
      // Cửa chuồng gà nhỏ mở tối + bậc gỗ
      pushIfVisible(cc.center.x - 4.2, cc.center.z + 1.66, 0, (g) => {
        drawPoly3D([
          [cc.center.x - 4.8, g.gy + 0.05, cc.center.z + 1.64],
          [cc.center.x - 3.6, g.gy + 0.05, cc.center.z + 1.64],
          [cc.center.x - 3.6, g.gy + 1.05, cc.center.z + 1.64],
          [cc.center.x - 4.8, g.gy + 1.05, cc.center.z + 1.64],
        ], '#1f2937', '#7c4a21', 1.2);
      });
      const hw = cc.size.width * 0.5, hd = cc.size.depth * 0.5;
      const x1 = cc.center.x - hw, x2 = cc.center.x + hw, z1 = cc.center.z - hd, z2 = cc.center.z + hd;
      const addPost = (px, pz) => pushIfVisible(px, pz, 0, (g) => {
        const tp = proj(px, g.gy + 1.15, pz); if (!tp) return;
        ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = Math.max(1.5, 0.14 * g.p.s);
        ctx.beginPath(); ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      });
      for (let px = x1; px <= x2 + 0.1; px += 2.2) { addPost(px, z1); addPost(px, z2); }
      for (let pz = z1 + 1.8; pz < z2; pz += 1.8) { addPost(x1, pz); addPost(x2, pz); }
      // 2 thanh ngang rào gỗ bám ĐÚNG cao độ từng đầu cọc (không bao giờ lơ lửng!)
      [0.42, 0.88].forEach((fh) => {
        [[x1, z1, x2, z1], [x1, z2, x2, z2], [x1, z1, x1, z2], [x2, z1, x2, z2]].forEach(([ax, az, bx, bz]) => {
          const pA = proj(ax, svElev(ax, az) + fh, az), pB = proj(bx, svElev(bx, bz) + fh, bz);
          if (pA && pB) {
            ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
          }
        });
      });
      // Vẽ gà ta sinh động thật (mào đỏ, mỏ cam, cánh, đuôi cong, 2 chân cam — BỎ cục tròn trắng như bóng bàn!)
      const drawChicken = (g, bodyCol, wingCol, tailCol, facingRight = true) => {
        const s = Math.max(3.6, Math.min(18, 0.34 * g.p.s));
        const x = g.p.x, y = g.p.y;
        const dir = facingRight ? 1 : -1;
        // Bóng nhỏ dưới chân gà
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.ellipse(x, y + 1, s * 1.1, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        // 2 chân cam mảnh
        ctx.strokeStyle = '#ea580c'; ctx.lineWidth = Math.max(1.2, s * 0.14);
        ctx.beginPath();
        ctx.moveTo(x - s * 0.25, y - s * 0.65); ctx.lineTo(x - s * 0.3, y);
        ctx.moveTo(x + s * 0.25, y - s * 0.65); ctx.lineTo(x + s * 0.25, y);
        ctx.stroke();
        // Đuôi cong vểnh lên
        ctx.fillStyle = tailCol;
        ctx.beginPath();
        ctx.moveTo(x - dir * s * 0.72, y - s * 1.05);
        ctx.quadraticCurveTo(x - dir * s * 1.45, y - s * 1.95, x - dir * s * 0.95, y - s * 2.1);
        ctx.quadraticCurveTo(x - dir * s * 0.7, y - s * 1.55, x - dir * s * 0.55, y - s * 1.15);
        ctx.closePath(); ctx.fill();
        // Thân bầu dục tròn mập + cánh
        ctx.fillStyle = bodyCol; ctx.strokeStyle = 'rgba(15,23,42,0.25)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(x, y - s * 1.05, s * 0.95, s * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = wingCol;
        ctx.beginPath(); ctx.ellipse(x - dir * s * 0.08, y - s * 1.02, s * 0.5, s * 0.3, dir * 0.15, 0, Math.PI * 2); ctx.fill();
        // Đầu tròn
        const hx = x + dir * s * 0.72, hy = y - s * 1.62;
        ctx.fillStyle = bodyCol; ctx.beginPath(); ctx.arc(hx, hy, s * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Mào gà đỏ tươi trên đỉnh đầu
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(hx - dir * s * 0.12, hy - s * 0.42, s * 0.16, 0, Math.PI * 2);
        ctx.arc(hx + dir * s * 0.06, hy - s * 0.46, s * 0.17, 0, Math.PI * 2);
        ctx.fill();
        // Mỏ cam tam giác
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(hx + dir * s * 0.36, hy - s * 0.08);
        ctx.lineTo(hx + dir * s * 0.72, hy + s * 0.04);
        ctx.lineTo(hx + dir * s * 0.36, hy + s * 0.14);
        ctx.closePath(); ctx.fill();
        // Mắt đen nhỏ xíu
        ctx.fillStyle = '#111827';
        ctx.beginPath(); ctx.arc(hx + dir * s * 0.15, hy - s * 0.08, Math.max(0.9, s * 0.09), 0, Math.PI * 2); ctx.fill();
      };
      const svNow = performance.now() * 0.001;
      const chickDefsSV = [
        [1.4, -0.8, '#fefce8', '#e5e7eb', '#d97706', 0.45, 0.0],
        [4.0,  0.9, '#fbbf24', '#d97706', '#92400e', 0.55, 1.3],
        [6.2, -0.3, '#ffffff', '#e2e8f0', '#b45309', 0.48, 2.5],
        [2.6,  1.2, '#fef08a', '#facc15', '#ca8a04', 0.65, 3.7],
        [5.1, -1.4, '#d97706', '#92400e', '#7c2d12', 0.42, 4.8],
        [0.4,  0.6, '#fffbeb', '#fde68a', '#b45309', 0.58, 5.4],
        [7.0,  1.1, '#f5f5f4', '#d6d3d1', '#b45309', 0.50, 1.9],
        [3.3, -1.5, '#fde047', '#eab308', '#a16207', 0.68, 2.9],
        [5.8,  0.4, '#f59e0b', '#b45309', '#78350f', 0.46, 0.7],
        [1.9,  0.2, '#fef3c7', '#fcd34d', '#d97706', 0.62, 4.1],
      ];
      const minX = cc.center.x - 1.4, maxX = cc.center.x + cc.size.width * 0.5 - 0.9;
      const minZ = cc.center.z - cc.size.depth * 0.5 + 0.7, maxZ = cc.center.z + cc.size.depth * 0.5 - 0.7;
      chickDefsSV.forEach(([ox, oz, bc, wc, tc, spd, ph]) => {
        const t = svNow * spd + ph;
        const gx = Math.max(minX, Math.min(maxX, cc.center.x + ox + Math.sin(t) * 1.9));
        const gz = Math.max(minZ, Math.min(maxZ, cc.center.z + oz + Math.cos(t * 1.2) * 0.9));
        const facingRight = Math.cos(t) >= 0;
        const hop = Math.abs(Math.sin(svNow * 4.8 + ph)) * 0.08;
        pushIfVisible(gx, gz, hop, (g) => drawChicken(g, bc, wc, tc, facingRight));
      });
    }
    // Luống vườn rau chân thực: từng bụi cải/xà lách 5 lá xòe có gân + lung lay nhẹ khi gió thổi!
    const windNow = performance.now() * 0.0024;
    if (infra.vegetable_bed) {
      const vb = infra.vegetable_bed, hw = vb.size.width * 0.5, hd = vb.size.depth * 0.5;
      for (let cl = 0; cl < 9; cl++) {
        for (let r = 0; r < 3; r++) {
          const vx = vb.center.x - hw * 0.84 + cl * (vb.size.width * 0.105);
          const vz = vb.center.z - hd * 0.62 + r * (vb.size.depth * 0.31);
          pushIfVisible(vx, vz, 0.16, (g) => {
            const s = Math.max(3.2, 0.46 * g.p.s);
            const sway = (Math.sin(windNow + vx * 0.5 + vz * 0.35) + 0.3 * Math.sin(windNow * 1.9 + vx)) * s * 0.18;
            // Bóng nhỏ dưới gốc rau
            ctx.fillStyle = 'rgba(28,16,8,0.22)';
            ctx.beginPath(); ctx.ellipse(g.p.x, g.p.y + s * 0.08, s * 0.9, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
            // 5 lá cải/xà lách xòe nghiêng tự nhiên
            const leaves = [
              [-0.78, -0.22, -0.58, '#15803d', '#4ade80'],
              [0.78, -0.20, 0.58, '#15803d', '#4ade80'],
              [-0.45, -0.62, -0.28, '#16a34a', '#86efac'],
              [0.45, -0.58, 0.28, '#16a34a', '#86efac'],
              [0.0, -0.76, 0.0, '#22c55e', '#bbf7d0'],
            ];
            leaves.forEach(([ox, oy, rot, col, veinCol]) => {
              const lx = g.p.x + ox * s + sway * (Math.abs(oy) + 0.3);
              const ly = g.p.y + oy * s;
              ctx.save();
              ctx.translate(lx, ly);
              ctx.rotate(rot + sway * 0.045);
              ctx.fillStyle = col;
              ctx.beginPath(); ctx.ellipse(0, 0, s * 0.46, s * 0.66, 0, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = veinCol; ctx.lineWidth = Math.max(0.8, s * 0.06);
              ctx.beginPath(); ctx.moveTo(0, s * 0.48); ctx.lineTo(0, -s * 0.42); ctx.stroke();
              ctx.restore();
            });
          });
        }
      }
    }
    // Luống vườn hoa chân thực: khóm lá xanh + thân uốn theo gió + 5 cánh hoa rực rỡ & nhụy vàng!
    if (infra.flower_bed) {
      const fb = infra.flower_bed, hw = fb.size.width * 0.5, hd = fb.size.depth * 0.5;
      const cols = ['#ef4444', '#facc15', '#f472b6'];
      const darks = ['#b91c1c', '#ca8a04', '#be185d'];
      for (let cl = 0; cl < 8; cl++) {
        for (let r = 0; r < 3; r++) {
          const fx = fb.center.x - hw * 0.82 + cl * (fb.size.width * 0.115);
          const fz = fb.center.z - hd * 0.6 + r * (fb.size.depth * 0.3);
          const cIdx = (cl + r) % 3;
          pushIfVisible(fx, fz, 0.14, (g) => {
            const s = Math.max(3.2, 0.44 * g.p.s);
            const sway = (Math.sin(windNow * 1.15 + fx * 0.55 + fz * 0.4) + 0.35 * Math.sin(windNow * 2.1 + fx)) * s * 0.32;
            const stemTopX = g.p.x + sway;
            const stemTopY = g.p.y - s * 1.55;
            // Bóng nhỏ + khóm lá nền dưới gốc hoa
            ctx.fillStyle = 'rgba(28,16,8,0.2)';
            ctx.beginPath(); ctx.ellipse(g.p.x, g.p.y + s * 0.08, s * 0.78, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#15803d';
            ctx.beginPath(); ctx.ellipse(g.p.x - s * 0.36, g.p.y - s * 0.18, s * 0.48, s * 0.22, -0.45, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(g.p.x + s * 0.36, g.p.y - s * 0.18, s * 0.48, s * 0.22, 0.45, 0, Math.PI * 2); ctx.fill();
            // Thân xanh mảnh uốn cong mềm theo gió
            ctx.strokeStyle = '#16a34a'; ctx.lineWidth = Math.max(1.4, s * 0.12); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(g.p.x, g.p.y); ctx.quadraticCurveTo(g.p.x + sway * 0.35, g.p.y - s * 0.8, stemTopX, stemTopY); ctx.stroke();
            // Nụ hoa phụ nhỏ bên cạnh
            const bx = g.p.x - s * 0.34 + sway * 0.65, by = g.p.y - s * 1.05;
            ctx.beginPath(); ctx.moveTo(g.p.x - s * 0.05, g.p.y - s * 0.35); ctx.lineTo(bx, by); ctx.stroke();
            ctx.fillStyle = cols[cIdx];
            ctx.beginPath(); ctx.arc(bx, by, s * 0.22, 0, Math.PI * 2); ctx.fill();
            // Bông hoa chính 5 cánh + nhụy vàng ấm
            for (let p = 0; p < 5; p++) {
              const pa = (p / 5) * Math.PI * 2 + sway * 0.05;
              ctx.fillStyle = p % 2 === 0 ? cols[cIdx] : darks[cIdx];
              ctx.beginPath();
              ctx.ellipse(stemTopX + Math.cos(pa) * s * 0.34, stemTopY + Math.sin(pa) * s * 0.3, s * 0.28, s * 0.22, pa, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = Math.max(0.6, s * 0.04);
            ctx.beginPath(); ctx.arc(stemTopX, stemTopY, s * 0.19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          });
        }
      }
    }
    // 4 chú chó ta (Vàng, Đen/Mực, Trắng đốm, Nâu) đi lại & vẫy đuôi trước hiên nhà (5D Street View)
    if (infra.house) {
      const hs = infra.house;
      const dNow = performance.now() * 0.001;
      const dogList = [
        ['#d99242', '#92400e', '#ef4444', 1.0,  -4.5, 0.0, 0.58, 2.8],
        ['#1f2937', '#111827', '#facc15', 0.94, -0.5, 1.8, 0.50, 2.5],
        ['#f5f5f4', '#92400e', '#3b82f6', 0.88,  3.2, 3.3, 0.66, 2.3],
        ['#9a5b32', '#5c3a21', '#10b981', 0.78,  5.5, 4.9, 0.74, 2.0],
      ];
      dogList.forEach(([coat, dark, collarCol, sc, offZ, ph, spd, ampZ]) => {
        const dx = Math.max(-20.1, Math.min(-18.0, -19.0 + Math.cos(dNow * spd * 0.7 + ph) * 0.75));
        const dz = Math.max(42.2, Math.min(58.2, hs.center.z + offZ + Math.sin(dNow * spd + ph) * ampZ));
        const dir = Math.cos(dNow * spd + ph) >= 0 ? 1 : -1;
        pushIfVisible(dx, dz, 0.44, (g) => {
          const s = Math.max(4.0, 0.34 * g.p.s * sc);
          const x = g.p.x, y = g.p.y;
          const step = Math.sin(dNow * 7.5 + ph) * s * 0.25;
          const wag = Math.sin(dNow * 10.5 + ph) * s * 0.35;
          ctx.fillStyle = 'rgba(28,16,8,0.24)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.06, s * 1.2, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
          // 4 chân bước nhịp nhàng
          ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.4, s * 0.22); ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x - dir * s * 0.55, y - s * 0.7); ctx.lineTo(x - dir * s * 0.55 + step, y);
          ctx.moveTo(x + dir * s * 0.55, y - s * 0.7); ctx.lineTo(x + dir * s * 0.55 - step, y);
          ctx.stroke();
          // Đuôi cong vẫy liên tục
          ctx.strokeStyle = coat; ctx.lineWidth = Math.max(1.4, s * 0.2);
          ctx.beginPath(); ctx.moveTo(x - dir * s * 0.85, y - s * 0.95); ctx.quadraticCurveTo(x - dir * s * 1.35, y - s * 1.55, x - dir * s * 1.15, y - s * 1.8 + wag * 0.35); ctx.stroke();
          // Thân + vòng cổ + đầu + tai + mõm
          ctx.fillStyle = coat; ctx.strokeStyle = dark; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.ellipse(x, y - s * 0.95, s * 1.0, s * 0.48, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          const hx = x + dir * s * 0.82, hy = y - s * 1.4;
          ctx.strokeStyle = collarCol; ctx.lineWidth = Math.max(1.2, s * 0.16);
          ctx.beginPath(); ctx.moveTo(x + dir * s * 0.55, y - s * 1.22); ctx.lineTo(x + dir * s * 0.82, y - s * 1.08); ctx.stroke();
          ctx.fillStyle = coat; ctx.strokeStyle = dark; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(hx, hy, s * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = dark;
          ctx.beginPath(); ctx.ellipse(hx + dir * s * 0.38, hy + s * 0.08, s * 0.24, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(hx - dir * s * 0.14, hy - s * 0.3); ctx.lineTo(hx - dir * s * 0.02, hy - s * 0.68); ctx.lineTo(hx + dir * s * 0.14, hy - s * 0.3); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(hx + dir * s * 0.18, hy - s * 0.08, Math.max(0.9, s * 0.09), 0, Math.PI * 2); ctx.fill();
        });
      });
    }
    // 2 cây xanh bóng mát phía sau cạnh nhà (như bản thiết kế media_1798527113472_fd20a620.jpg!)
    if (infra.house) {
      [[infra.house.center.x + 8.6, infra.house.center.z - 6.0], [infra.house.center.x + 8.6, infra.house.center.z + 1.0]].forEach(([tx, tz]) => {
        pushIfVisible(tx, tz, 0, (g) => {
          const tp = proj(tx, g.gy + 3.4, tz); if (!tp) return;
          const r = Math.max(4, 1.8 * tp.s);
          ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = Math.max(2, 0.28 * g.p.s);
          ctx.beginPath(); ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(tp.x, tp.y + r * 0.3); ctx.stroke();
          drawLeafSpray(tp.x, tp.y, r, r * 0.85, '#15803d', '#22c55e', '#86efac', 5);
        });
      });
    }
    // Nhà ở 3D thật (tường kem + bóng mái + cửa & 2 cửa sổ + chậu cây cảnh trang trí trước hiên!)
    if (infra.house) {
      const hs = infra.house;
      pushBox3D(hs.center.x, hs.center.z, hs.size.width, hs.size.depth, 3.3, 2.9, '#f2efe7', '#dedad0', '#9a3412', '🏡 Nhà ở', {
        roofHi: '#c2410c', ridgeNS: true, houseWestFront: true,
      });
      // 2 chậu cây cảnh đất nung đặt trước hiên gạch hồng cho sinh động!
      [[-4.2], [0.8]].forEach(([oz]) => {
        const px = hs.center.x - hs.size.width * 0.5 - 1.2, pz = hs.center.z + oz;
        pushIfVisible(px, pz, 0.14, (g) => {
          const s = Math.max(3.5, 0.45 * g.p.s);
          ctx.fillStyle = '#c2410c'; ctx.fillRect(g.p.x - s * 0.6, g.p.y - s * 1.0, s * 1.2, s * 1.0);
          ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(g.p.x, g.p.y - s * 1.55, s * 0.88, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(g.p.x - s * 0.3, g.p.y - s * 1.75, s * 0.22, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ec4899'; ctx.beginPath(); ctx.arc(g.p.x + s * 0.3, g.p.y - s * 1.45, s * 0.22, 0, Math.PI * 2); ctx.fill();
        });
      });
    }
    // WC nhỏ phía Đông sau lưng nhà
    if (infra.wc) {
      const wc = infra.wc;
      pushBox3D(wc.center.x, wc.center.z, wc.size.width, wc.size.depth, 2.4, 0.7, '#ede9e0', '#d6d3d1', '#475569', 'WC', { roofHi: '#64748b' });
    }
    // Giếng nước có mái che (giữ nguyên)
    if (infra.well?.center) {
      pushIfVisible(infra.well.center.x, infra.well.center.z, 0, (g) => {
        const bp = g.p, tp = proj(infra.well.center.x, g.gy + 2.7, infra.well.center.z); if (!tp) return;
        const r = Math.max(5, 2.2 * bp.s);
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(bp.x - r, bp.y - r * 0.6, r * 2, r * 0.65);
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = Math.max(1.6, 0.16 * bp.s);
        ctx.beginPath(); ctx.moveTo(bp.x - r * 0.75, bp.y - r * 0.55); ctx.lineTo(tp.x - r * 0.75, tp.y); ctx.moveTo(bp.x + r * 0.75, bp.y - r * 0.55); ctx.lineTo(tp.x + r * 0.75, tp.y); ctx.stroke();
        ctx.fillStyle = '#b93822'; ctx.beginPath(); ctx.moveTo(tp.x - r * 1.15, tp.y); ctx.lineTo(tp.x, tp.y - r * 0.8); ctx.lineTo(tp.x + r * 1.15, tp.y); ctx.closePath(); ctx.fill();
        if (g.d < 72) {
          ctx.fillStyle = 'rgba(15,26,20,0.85)'; ctx.font = 'bold 10.5px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⭕ Giếng nước', tp.x, tp.y - r * 0.85 - 5);
        }
      });
    }
    // Cổng sắt nhỏ rõ nét (2 cọc sắt mảnh + 2 cánh khung xanh có song sắt mở nhẹ!)
    if (infra.main_gate?.center) {
      const gc = infra.main_gate.center;
      pushIfVisible(gc.x, gc.z, 0, (g) => {
        const y0 = g.gy, y1 = g.gy + 2.3;
        const pL = proj(gc.x - 3.0, y0, gc.z), pR = proj(gc.x + 3.0, y0, gc.z);
        const pLT = proj(gc.x - 3.0, y1, gc.z), pRT = proj(gc.x + 3.0, y1, gc.z);
        if (!pL || !pR || !pLT || !pRT) return;
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = Math.max(2.6, 0.28 * pL.s);
        ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pLT.x, pLT.y); ctx.moveTo(pR.x, pR.y); ctx.lineTo(pRT.x, pRT.y); ctx.stroke();
        // 2 cánh cổng sắt xanh mở hờ + các thanh song sắt dọc
        const drawGateLeaf = (xA, xB, zEnd) => {
          const b1 = proj(xA, y0 + 0.2, gc.z), t1 = proj(xA, y1 - 0.15, gc.z);
          const b2 = proj(xB, y0 + 0.2, zEnd), t2 = proj(xB, y1 - 0.15, zEnd);
          if (!b1 || !t1 || !b2 || !t2) return;
          ctx.strokeStyle = '#15803d'; ctx.lineWidth = Math.max(2.2, 0.16 * b1.s);
          ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(t2.x, t2.y); ctx.lineTo(t1.x, t1.y); ctx.closePath(); ctx.stroke();
          ctx.lineWidth = Math.max(1.2, 0.08 * b1.s);
          for (let k = 1; k <= 4; k++) {
            const f = k / 5;
            ctx.beginPath(); ctx.moveTo(b1.x + (b2.x - b1.x) * f, b1.y + (b2.y - b1.y) * f);
            ctx.lineTo(t1.x + (t2.x - t1.x) * f, t1.y + (t2.y - t1.y) * f); ctx.stroke();
          }
        };
        drawGateLeaf(gc.x - 3.0, gc.x - 0.6, gc.z - 1.4);
        drawGateLeaf(gc.x + 3.0, gc.x + 0.6, gc.z - 1.4);
        if (g.d < 60) {
          const mx = (pLT.x + pRT.x) * 0.5, my = Math.min(pLT.y, pRT.y) - 8;
          ctx.font = 'bold 11px "Segoe UI", sans-serif';
          const tw = ctx.measureText('🚪 Cổng sắt vào vườn').width + 12;
          ctx.fillStyle = 'rgba(6,95,70,0.9)'; ctx.fillRect(mx - tw * 0.5, my - 15, tw, 16);
          ctx.fillStyle = '#ecfdf5'; ctx.textAlign = 'center'; ctx.fillText('🚪 Cổng sắt vào vườn', mx, my - 3.5);
        }
      });
    }

    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) item.drawFn(item);

    // Vòng mục tiêu trắng/vàng dưới con trỏ chuột (bấm đâu đi đến đó giống Google Street View!)
    if (this.hoverWorld) {
      const hw = this.hoverWorld;
      const hp = proj(hw.x, svElev(hw.x, hw.z) + 0.1, hw.z);
      if (hp) {
        const hr = Math.max(10, Math.min(28, 1.2 * hp.s));
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.strokeStyle = 'rgba(255,176,0,0.95)';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(hp.x, hp.y, hr * 1.25, hr * 0.56, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = 'bold 10px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
        const lx = Math.max(76, Math.min(w - 76, hp.x));
        ctx.fillText(`Đi tới · ${Math.round(hw.dist)}m`, lx, hp.y - hr * 0.7 - 4);
        ctx.restore();
      }
    }

    // 4. MŨI TÊN TRẮNG STREET VIEW: Tiến / Lùi + Rẽ nhánh Trái / Phải + 2 nút quay tròn hai bên
    this.arrowHitboxes = [];
    const drawChevron = (ax, ay, r, glyph, label, action, accent = false) => {
      ctx.save();
      ctx.translate(ax, ay);
      ctx.fillStyle = accent ? 'rgba(255, 248, 214, 0.96)' : 'rgba(255,255,255,0.9)';
      ctx.strokeStyle = accent ? '#d97706' : 'rgba(15,23,42,0.55)';
      ctx.lineWidth = accent ? 2.8 : 2;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.18, r * 0.78, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = accent ? '#92400e' : '#0f172a';
      ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (glyph === 'UP') { ctx.moveTo(-r * 0.42, r * 0.18); ctx.lineTo(0, -r * 0.28); ctx.lineTo(r * 0.42, r * 0.18); }
      else if (glyph === 'DOWN') { ctx.moveTo(-r * 0.42, -r * 0.18); ctx.lineTo(0, r * 0.28); ctx.lineTo(r * 0.42, -r * 0.18); }
      else if (glyph === 'LEFT') { ctx.moveTo(r * 0.22, -r * 0.36); ctx.lineTo(-r * 0.3, 0); ctx.lineTo(r * 0.22, r * 0.36); }
      else if (glyph === 'RIGHT') { ctx.moveTo(-r * 0.22, -r * 0.36); ctx.lineTo(r * 0.3, 0); ctx.lineTo(-r * 0.22, r * 0.36); }
      ctx.stroke();
      ctx.restore();

      ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
      const tw = ctx.measureText(label).width + 14;
      const ty = ay + r * 0.8 + 3;
      ctx.fillStyle = accent ? '#fef3c7' : 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = accent ? '#d97706' : 'rgba(15,23,42,0.18)';
      ctx.lineWidth = 1;
      ctx.fillRect(ax - tw * 0.5, ty, tw, 16);
      ctx.strokeRect(ax - tw * 0.5, ty, tw, 16);
      ctx.fillStyle = accent ? '#78350f' : '#0f172a'; ctx.textAlign = 'center';
      ctx.fillText(label, ax, ty + 11.5);
      this.arrowHitboxes.push({ x: ax, y: ay, r: r * 1.25, action });
    };

    // Đo chính xác mép trên của #ov-hike-dock để nút Lùi/Tiến KHÔNG BAO GIỜ bị cắt khuất!
    const dockEl = document.getElementById('ov-hike-dock');
    let dockTop = h - 188;
    if (dockEl && dockEl.offsetHeight > 40) {
      const dRect = dockEl.getBoundingClientRect();
      const cRect = this.canvas.getBoundingClientRect();
      if (dRect.top > cRect.top + 100) dockTop = dRect.top - cRect.top;
    }
    const safeBottom = Math.max(168, Math.min(h - 10, dockTop) - 10);
    const backY = safeBottom - 36;
    const sideRowY = Math.max(118, safeBottom - 70);
    const fwdY = Math.max(82, safeBottom - 104);
    const roadNav = branchInfo?.roadNav || [];

    if (!rowMode && roadNav.length) {
      const slots = { FWD: null, LEFT: null, RIGHT: null, BACK: null };
      roadNav.forEach(opt => { if (!slots[opt.slot]) slots[opt.slot] = opt; });
      if (slots.FWD) drawChevron(cx, fwdY, 22, 'UP', slots.FWD.short, slots.FWD.action, slots.FWD.isTurn);
      if (slots.BACK) drawChevron(cx, backY, 17, 'DOWN', slots.BACK.short, slots.BACK.action, slots.BACK.isTurn);
      if (slots.LEFT) drawChevron(Math.max(88, cx - 154), sideRowY, 20, 'LEFT', slots.LEFT.short, slots.LEFT.action, true);
      if (slots.RIGHT) drawChevron(Math.min(w - 88, cx + 154), sideRowY, 20, 'RIGHT', slots.RIGHT.short, slots.RIGHT.action, true);
    } else {
      drawChevron(cx, fwdY, 22, 'UP', 'Tiến (bấm)', 1, false);
      drawChevron(cx, backY, 17, 'DOWN', 'Lùi', -1, false);
    }

    const sideY = Math.max(96, Math.min(safeBottom - 108, h * 0.52));
    const drawSideTurn = (sx, sy, isLeft) => {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 26, 20, 0.72)'; ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(isLeft ? '↺' : '↻', sx, sy + 0.5);
      ctx.font = 'bold 9.5px "Segoe UI", sans-serif'; ctx.fillStyle = '#fef3c7';
      ctx.fillText(isLeft ? 'Trái' : 'Phải', sx, sy + 29);
      ctx.restore();
      this.arrowHitboxes.push({ x: sx, y: sy, r: 22, action: { type: 'YAW', delta: isLeft ? 0.52 : -0.52 } });
    };
    drawSideTurn(32, sideY, true);
    drawSideTurn(w - 32, sideY, false);

    this.renderMinimap(f3d, data, camX, camZ, yaw, branchInfo);
  }

  renderMinimap(f3d, data, camX, camZ, yaw, branchInfo) {
    const ctx = this.mctx;
    const w = this.miniCanvas.width, h = this.miniCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0c1b14'; ctx.fillRect(0, 0, w, h);
    const tx = (x) => ((x + 108) / 216) * w;
    const ty = (z) => ((z + 120) / 245) * h;

    // Đất trống đã bán
    const sp = data.excluded_sold_zone?.polygon_xz || [];
    if (sp.length >= 3) {
      ctx.beginPath(); sp.forEach(([x, z], i) => i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z))); ctx.closePath();
      ctx.fillStyle = 'rgba(100,116,139,0.42)'; ctx.fill();
      ctx.strokeStyle = 'rgba(239,68,68,0.65)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // 3 khu vườn
    (data.plots || []).forEach(p => {
      ctx.beginPath();
      (p.polygon_xz || []).forEach(([x, z], i) => i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(22,163,74,0.34)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();
    });

    const infra = data.infrastructure_3d || {};
    [['pond_1', '#0284c7'], ['pond_2', '#0369a1'], ['pond_manure', '#854d0e']].forEach(([k, col]) => {
      const pd = infra[k]; if (!pd?.center || !pd?.size) return;
      ctx.fillStyle = col;
      ctx.fillRect(tx(pd.center.x - pd.size.width * 0.5), ty(pd.center.z - pd.size.depth * 0.5), Math.max(4, (pd.size.width / 216) * w), Math.max(4, (pd.size.depth / 245) * h));
    });

    // Đường nhựa mặt tiền phía trước trang trại trên minimap
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    [[-104, 119], [-88, 118], [-26, 114], [52, 113], [108, 118]].forEach(([x, z], i) => {
      if (i === 0) ctx.moveTo(tx(x), ty(z)); else ctx.lineTo(tx(x), ty(z));
    });
    ctx.stroke();

    const branches = branchInfo?.branches || [];
    const activeId = branchInfo?.activeBranchId || 'MAIN';
    branches.filter(b => b.id !== activeId).forEach(b => {
      ctx.beginPath(); b.pts.forEach(([x, z], i) => i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z)));
      ctx.strokeStyle = 'rgba(255,235,170,0.58)'; ctx.lineWidth = 2.0; ctx.stroke();
    });
    const actB = branches.find(b => b.id === activeId);
    if (actB) {
      ctx.beginPath(); actB.pts.forEach(([x, z], i) => i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z)));
      ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 3.2; ctx.stroke();
    }

    (branchInfo?.junctions || []).forEach(jc => {
      const jx = tx(jc.x), jy = ty(jc.z);
      ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(jx, jy, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    const px = tx(camX), py = ty(camZ);
    const ang = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    ctx.fillStyle = 'rgba(255,176,0,0.48)';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 20, ang - 0.5, ang + 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff6b00'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}
