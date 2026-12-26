import { renderSize } from './device-compat.mjs';
/**
 * AETHER DRIFT // ZERO-G v2.0 — Custom WebGL 3D Engine
 * Zero external dependencies. Hardware-accelerated 3D rendering with
 * Fresnel rim-lit hard-surface shaders, distance fog, starfield warp,
 * orbital backdrops, shield bubbles, and procedural aerospace geometry.
 */

export const Mat4 = {
  create() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  },

  perspective(out, fovy, aspect, near, far) {
    const f = 1.0 / Math.tan(fovy * 0.5);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  },

  lookAt(out, eye, center, up) {
    let zx = eye[0] - center[0];
    let zy = eye[1] - center[1];
    let zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  },

  multiply(out, a, b) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    for (let i = 0; i < 4; i++) {
      const bi = i * 4;
      const b0 = b[bi], b1 = b[bi + 1], b2 = b[bi + 2], b3 = b[bi + 3];
      out[bi]     = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
      out[bi + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
      out[bi + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
      out[bi + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    }
    return out;
  },

  fromTRS(out, pos, rot, scale) {
    const sx = Math.sin(rot[0]), cx = Math.cos(rot[0]);
    const sy = Math.sin(rot[1]), cy = Math.cos(rot[1]);
    const sz = Math.sin(rot[2]), cz = Math.cos(rot[2]);

    const r00 = cy * cz + sy * sx * sz;
    const r01 = cx * sz;
    const r02 = -sy * cz + cy * sx * sz;
    const r10 = -cy * sz + sy * sx * cz;
    const r11 = cx * cz;
    const r12 = sy * sz + cy * sx * cz;
    const r20 = sy * cx;
    const r21 = -sx;
    const r22 = cy * cx;

    const scx = scale[0], scy = scale[1], scz = scale[2];
    out[0] = r00 * scx; out[1] = r01 * scx; out[2] = r02 * scx; out[3] = 0;
    out[4] = r10 * scy; out[5] = r11 * scy; out[6] = r12 * scy; out[7] = 0;
    out[8] = r20 * scz; out[9] = r21 * scz; out[10] = r22 * scz; out[11] = 0;
    out[12] = pos[0];   out[13] = pos[1];   out[14] = pos[2];   out[15] = 1;
    return out;
  },

  project(worldPos, vp, width, height) {
    const x = worldPos[0], y = worldPos[1], z = worldPos[2];
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.001) return { x: -9999, y: -9999, z: 1, visible: false };
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const ndcZ = cz / cw;
    return {
      x: (ndcX * 0.5 + 0.5) * width,
      y: (1 - (ndcY * 0.5 + 0.5)) * height,
      z: ndcZ,
      visible: ndcZ >= -1 && ndcZ <= 1 && Math.abs(ndcX) <= 1.25 && Math.abs(ndcY) <= 1.25
    };
  }
};

class GeoBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
  }

  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    this.positions.push(...a, ...b, ...c);
    this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.colors.push(...color, ...color, ...color);
  }

  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  box(cx, cy, cz, sx, sy, sz, color) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const p = [
      [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz],
      [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz]
    ];
    this.quad(p[0], p[1], p[2], p[3], color);
    this.quad(p[5], p[4], p[7], p[6], color);
    this.quad(p[4], p[0], p[3], p[7], color);
    this.quad(p[1], p[5], p[6], p[2], color);
    this.quad(p[3], p[2], p[6], p[7], color);
    this.quad(p[4], p[5], p[1], p[0], color);
  }

  icoSphere(radius, detail, colorA, colorB, jitter = 0) {
    const t = (1 + Math.sqrt(5)) / 2;
    const rawVerts = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ].map((v) => {
      const l = Math.hypot(v[0], v[1], v[2]);
      const j = 1 + (jitter ? (Math.sin(v[0] * 7 + v[1] * 13 + v[2] * 5) * jitter) : 0);
      return [(v[0] / l) * radius * j, (v[1] / l) * radius * j, (v[2] / l) * radius * j];
    });
    let faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];
    const mid = (a, b) => {
      const m = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
      const l = Math.hypot(m[0], m[1], m[2]) || 1;
      const j = 1 + (jitter ? Math.sin(m[0] * 9 + m[1] * 11 + m[2] * 7) * jitter : 0);
      return [(m[0] / l) * radius * j, (m[1] / l) * radius * j, (m[2] / l) * radius * j];
    };
    let tris = faces.map(([i, j, k]) => [rawVerts[i], rawVerts[j], rawVerts[k]]);
    for (let d = 0; d < detail; d++) {
      const next = [];
      for (const [a, b, c] of tris) {
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      tris = next;
    }
    tris.forEach(([a, b, c], idx) => {
      this.tri(a, b, c, idx % 2 === 0 ? colorA : colorB);
    });
  }

  build() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      count: this.positions.length / 3
    };
  }
}

export const Meshes = {
  kestrel() {
    const g = new GeoBuilder();
    const hull = [0.68, 0.73, 0.78], dark = [0.22, 0.26, 0.32], visor = [0.16, 0.85, 0.96], glow = [1.0, 0.56, 0.12];
    const nose = [0, 0, -2.5], fTL = [-0.36, 0.24, -0.4], fTR = [0.36, 0.24, -0.4], fBL = [-0.42, -0.18, -0.4], fBR = [0.42, -0.18, -0.4];
    const bTL = [-0.52, 0.30, 1.6], bTR = [0.52, 0.30, 1.6], bBL = [-0.55, -0.22, 1.6], bBR = [0.55, -0.22, 1.6];
    g.tri(nose, fTR, fTL, hull); g.tri(nose, fBR, fTR, dark); g.tri(nose, fTL, fBL, dark); g.tri(nose, fBL, fBR, dark);
    g.quad(fTL, fTR, bTR, bTL, hull); g.quad(fTR, fBR, bBR, bTR, dark); g.quad(fBL, fTL, bTL, bBL, dark); g.quad(fBR, fBL, bBL, bBR, dark); g.quad(bTR, bBR, bBL, bTL, dark);
    const cF = [0, 0.24, -1.25], cT = [0, 0.54, -0.25], cB = [0, 0.34, 0.55], cL = [-0.26, 0.24, -0.25], cR = [0.26, 0.24, -0.25];
    g.tri(cF, cR, cT, visor); g.tri(cF, cT, cL, visor); g.tri(cB, cT, cR, visor); g.tri(cB, cL, cT, visor);
    for (const s of [-1, 1]) {
      const rF = [s * 0.42, 0, -0.55], rB = [s * 0.52, 0, 1.4], tF = [s * 2.35, -0.12, 0.95], tB = [s * 2.15, -0.12, 1.48];
      const rFT = [s * 0.42, 0.14, -0.55], rBT = [s * 0.52, 0.14, 1.4], tFT = [s * 2.35, -0.05, 0.95], tBT = [s * 2.15, -0.05, 1.48];
      if (s > 0) { g.quad(rFT, tFT, tBT, rBT, hull); g.quad(rF, rB, tB, tF, dark); g.quad(rF, tF, tFT, rFT, hull); g.quad(tB, rB, rBT, tBT, dark); }
      else { g.quad(rFT, rBT, tBT, tFT, hull); g.quad(rF, tF, tB, rB, dark); g.quad(rF, rFT, tFT, tF, hull); g.quad(tB, tBT, rBT, rB, dark); }
      const fbF = [s * 0.46, 0.24, 0.45], fbB = [s * 0.50, 0.24, 1.55], fTop = [s * 0.92, 0.98, 1.58], fTopF = [s * 0.80, 0.82, 1.05];
      if (s > 0) { g.quad(fbF, fTopF, fTop, fbB, dark); g.quad(fbB, fTop, fTopF, fbF, hull); }
      else { g.quad(fbF, fbB, fTop, fTopF, dark); g.quad(fbB, fbF, fTopF, fTop, hull); }
      g.box(s * 2.24, -0.08, 0.95, 0.12, 0.12, 0.9, dark); g.box(s * 2.24, -0.08, 0.45, 0.08, 0.08, 0.14, glow);
      g.box(s * 0.34, 0.04, 1.65, 0.34, 0.32, 0.55, dark); g.box(s * 0.34, 0.04, 1.94, 0.24, 0.22, 0.08, glow);
    }
    return g.build();
  },

  bastion() {
    const g = new GeoBuilder();
    const armor = [0.58, 0.62, 0.66], trim = [0.24, 0.27, 0.31], amber = [1.0, 0.62, 0.14], visor = [0.16, 0.85, 0.96];
    g.box(0, 0.05, 0.1, 1.25, 0.62, 2.8, armor); g.box(0, 0.42, -0.25, 0.72, 0.26, 1.15, visor); g.box(0, -0.05, -1.55, 0.9, 0.42, 0.7, trim);
    for (const s of [-1, 1]) {
      g.box(s * 1.15, -0.02, -0.2, 0.68, 0.48, 2.5, trim); g.box(s * 1.15, 0, -1.65, 0.26, 0.26, 0.75, armor);
      g.box(s * 1.15, 0, -2.05, 0.16, 0.16, 0.12, amber); g.box(s * 2.05, -0.1, 0.55, 1.2, 0.16, 1.25, armor);
      g.box(s * 2.6, 0.12, 0.75, 0.14, 0.65, 0.9, trim); g.box(s * 0.45, 0.04, 1.62, 0.42, 0.42, 0.25, amber);
      g.box(s * 1.15, 0, 1.12, 0.36, 0.32, 0.18, amber);
    }
    return g.build();
  },

  phantom() {
    const g = new GeoBuilder();
    const slate = [0.20, 0.24, 0.30], white = [0.82, 0.86, 0.90], cyan = [0.14, 0.92, 1.0];
    const tip = [0, 0, -3.1], mT = [0, 0.28, 0.2], mB = [0, -0.18, 0.2], mL = [-0.42, 0.02, 0.2], mR = [0.42, 0.02, 0.2];
    const rL = [-0.36, 0.04, 1.85], rR = [0.36, 0.04, 1.85], rT = [0, 0.24, 1.85], rB = [0, -0.14, 1.85];
    g.tri(tip, mR, mT, white); g.tri(tip, mT, mL, white); g.tri(tip, mB, mR, slate); g.tri(tip, mL, mB, slate);
    g.quad(mL, mT, rT, rL, slate); g.quad(mT, mR, rR, rT, slate); g.quad(mR, mB, rB, rR, slate); g.quad(mB, mL, rL, rB, slate);
    g.box(0, 0.18, -0.65, 0.24, 0.16, 1.25, cyan);
    for (const s of [-1, 1]) {
      const rF = [s * 0.34, 0, 0.45], rBk = [s * 0.36, 0, 1.6], tF = [s * 2.55, 0.08, -1.25], tBk = [s * 2.25, 0.08, -0.45];
      if (s > 0) { g.quad(rF, tF, tBk, rBk, white); g.quad(rBk, tBk, tF, rF, slate); }
      else { g.quad(rF, rBk, tBk, tF, white); g.quad(rBk, rF, tF, tBk, slate); }
      g.box(s * 0.24, 0.04, 1.9, 0.22, 0.2, 0.15, cyan);
    }
    return g.build();
  },

  vanguard() {
    const g = new GeoBuilder();
    const body = [0.22, 0.24, 0.28], plate = [0.85, 0.22, 0.18], core = [1.0, 0.45, 0.1];
    const nose = [0, 0, 2.2], tail = [0, 0, -1.6], top = [0, 0.55, 0], bot = [0, -0.45, 0], left = [-1.95, 0, -0.8], right = [1.95, 0, -0.8];
    g.tri(nose, top, right, plate); g.tri(nose, left, top, plate); g.tri(nose, right, bot, body); g.tri(nose, bot, left, body);
    g.tri(tail, right, top, body); g.tri(tail, top, left, body); g.tri(tail, bot, right, body); g.tri(tail, left, bot, body);
    g.box(0, 0.05, 0.35, 0.65, 0.42, 0.65, core);
    return g.build();
  },

  turret() {
    const g = new GeoBuilder();
    const dark = [0.20, 0.24, 0.30], steel = [0.52, 0.58, 0.64], alert = [1.0, 0.24, 0.20];
    g.box(0, 0, 0, 1.6, 3.2, 1.6, dark); g.box(0, 0, 0, 2.4, 0.75, 2.4, steel);
    g.box(0, 1.35, 0, 1.9, 0.4, 1.9, steel); g.box(0, -1.35, 0, 1.9, 0.4, 1.9, steel);
    g.box(0, 0, 1.25, 0.8, 0.8, 0.35, alert); g.box(0, 0, -1.25, 0.8, 0.8, 0.35, alert);
    return g.build();
  },

  carrier() {
    const g = new GeoBuilder();
    const hull = [0.24, 0.28, 0.34], armor = [0.55, 0.60, 0.66], bay = [1.0, 0.52, 0.14], red = [0.95, 0.22, 0.18];
    g.box(0, 0, 0, 6.4, 2.6, 5.2, hull);
    g.box(0, 1.45, -0.4, 3.8, 0.8, 3.6, armor);
    g.box(0, -0.2, 2.65, 3.4, 1.2, 0.25, bay);
    for (const s of [-1, 1]) {
      g.box(s * 4.2, 0.1, 0.2, 2.2, 1.8, 4.4, armor);
      g.box(s * 4.2, 0.1, 2.45, 0.9, 0.9, 0.3, red);
    }
    return g.build();
  },

  cruiser() {
    const g = new GeoBuilder();
    const hull = [0.28, 0.32, 0.38], armor = [0.64, 0.68, 0.74], crimson = [0.92, 0.18, 0.16], reactor = [1.0, 0.68, 0.14];
    g.box(0, 0, 0, 4.2, 2.2, 7.5, hull); g.box(0, 1.2, -0.5, 2.6, 0.9, 4.8, armor);
    g.box(0, 0, 3.85, 1.8, 1.4, 0.6, reactor);
    for (const s of [-1, 1]) {
      g.box(s * 4.4, 0.1, 0.4, 4.8, 1.1, 3.2, armor); g.box(s * 6.8, -0.1, 1.2, 1.2, 2.8, 4.2, hull);
      g.box(s * 6.8, -0.1, 3.35, 0.8, 1.8, 0.3, crimson); g.box(s * 3.5, 0.9, 1.8, 1.1, 0.7, 1.4, crimson);
    }
    return g.build();
  },

  sovereign() {
    // Sector 05 Final Boss — Aether Sovereign Dreadnought
    const g = new GeoBuilder();
    const dark = [0.16, 0.19, 0.24], steel = [0.66, 0.72, 0.78], core = [1.0, 0.48, 0.12], crimson = [1.0, 0.18, 0.18];
    g.box(0, 0, 0, 5.4, 3.4, 9.2, dark);
    g.box(0, 2.1, -0.6, 3.4, 1.2, 6.0, steel);
    g.box(0, 0, 4.75, 2.4, 2.2, 0.7, core);
    for (const s of [-1, 1]) {
      g.box(s * 5.6, 0.4, 0.2, 6.2, 1.4, 4.4, steel);
      g.box(s * 8.8, 0.0, 1.6, 1.8, 4.4, 5.2, dark);
      g.box(s * 8.8, 0.0, 4.3, 1.2, 2.8, 0.35, crimson);
      g.box(s * 4.8, -1.5, 1.4, 2.2, 1.2, 2.8, crimson);
    }
    return g.build();
  },

  leviathan() {
    const g = new GeoBuilder();
    const dark = [0.14, 0.12, 0.24], violet = [0.68, 0.26, 0.96], glow = [0.22, 0.92, 1.0];
    g.box(0, 0, 0, 4.4, 2.4, 8.6, dark);
    g.box(0, 1.3, -0.4, 2.4, 0.9, 5.2, violet);
    g.box(0, 0, 4.4, 1.8, 1.4, 0.5, glow);
    for (const s of [-1, 1]) {
      g.box(s * 5.2, 0.3, 0.5, 5.8, 0.8, 3.4, dark);
      g.box(s * 8.2, -0.2, 1.8, 1.4, 3.2, 4.8, violet);
      g.box(s * 8.2, -0.2, 4.3, 0.8, 1.8, 0.3, glow);
    }
    return g.build();
  },

  nexus() {
    const g = new GeoBuilder();
    const core = [0.14, 0.22, 0.32], crystal = [0.22, 0.92, 1.0], amber = [1.0, 0.65, 0.14];
    g.icoSphere(3.2, 1, crystal, core, 0.12);
    g.box(0, 0, 0, 10.5, 0.9, 1.4, core);
    g.box(0, 0, 0, 0.9, 10.5, 1.4, core);
    for (const s of [-1, 1]) {
      g.box(s * 5.2, 0, 0, 1.6, 2.4, 2.4, amber);
      g.box(0, s * 5.2, 0, 2.4, 1.6, 2.4, amber);
    }
    return g.build();
  },

  asteroid() {
    const g = new GeoBuilder();
    g.icoSphere(2.8, 1, [0.34, 0.36, 0.40], [0.24, 0.26, 0.30], 0.22);
    return g.build();
  },

  planet() {
    const g = new GeoBuilder();
    g.icoSphere(34, 2, [0.18, 0.32, 0.48], [0.12, 0.22, 0.36], 0.0);
    return g.build();
  },

  laserGate() {
    const g = new GeoBuilder();
    g.box(0, 0, 0, 42, 0.55, 0.55, [1.0, 0.22, 0.18]);
    g.box(-21.5, 0, 0, 1.8, 2.8, 1.8, [0.42, 0.48, 0.55]);
    g.box(21.5, 0, 0, 1.8, 2.8, 1.8, [0.42, 0.48, 0.55]);
    return g.build();
  },

  gateRing(segments = 12, radius = 9.5, thickness = 0.65) {
    const g = new GeoBuilder();
    const frame = [0.30, 0.36, 0.42], glow = [0.16, 0.88, 0.98];
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
      const rIn = radius - thickness, rOut = radius + thickness;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const inF0 = [c0 * rIn, s0 * rIn, 0.45], inF1 = [c1 * rIn, s1 * rIn, 0.45], outF0 = [c0 * rOut, s0 * rOut, 0.45], outF1 = [c1 * rOut, s1 * rOut, 0.45];
      const inB0 = [c0 * rIn, s0 * rIn, -0.45], inB1 = [c1 * rIn, s1 * rIn, -0.45], outB0 = [c0 * rOut, s0 * rOut, -0.45], outB1 = [c1 * rOut, s1 * rOut, -0.45];
      const col = i % 2 === 0 ? glow : frame;
      g.quad(inF0, outF0, outF1, inF1, col); g.quad(outB0, inB0, inB1, outB1, col);
      g.quad(inB0, inF0, inF1, inB1, glow); g.quad(outF0, outB0, outB1, outF1, frame);
    }
    return g.build();
  },

  tunnelRib() {
    const g = new GeoBuilder();
    const steel = [0.18, 0.22, 0.28], trim = [0.36, 0.42, 0.50], R = 36;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * R, y = Math.sin(a) * R;
      g.box(x, y, 0, 5.5, 5.5, 4.0, steel);
      g.box(x * 0.9, y * 0.9, 0, 1.4, 1.4, 4.4, trim);
    }
    return g.build();
  },

  bolt() {
    const g = new GeoBuilder();
    g.box(0, 0, 0, 0.24, 0.24, 2.8, [1, 1, 1]);
    return g.build();
  },

  missile() {
    const g = new GeoBuilder();
    g.box(0, 0, 0, 0.34, 0.34, 1.8, [0.95, 0.95, 0.98]);
    g.box(0, 0, 0.95, 0.26, 0.26, 0.35, [1.0, 0.52, 0.12]);
    return g.build();
  },

  shard() {
    const g = new GeoBuilder();
    const a = [0, 0.6, 0], b = [-0.5, -0.4, 0.4], c = [0.5, -0.4, 0.4], d = [0, -0.3, -0.6], col = [1, 1, 1];
    g.tri(a, b, c, col); g.tri(a, c, d, col); g.tri(a, d, b, col); g.tri(b, d, c, col);
    return g.build();
  }
};

const LIT_VS = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec3 aColor;
uniform mat4 uModel;
uniform mat4 uViewProj;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNorm);
  vColor = aColor;
  gl_Position = uViewProj * wp;
}
`;

const LIT_FS = `
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor;
uniform vec3 uCamPos;
uniform vec3 uTint;
uniform float uEmissive;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uLightDir;
uniform vec3 uKeyColor;
uniform vec3 uRimColor;
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uLightDir);
  float diff = max(dot(N, L), 0.0);
  float fill = max(dot(N, normalize(vec3(-0.6, -0.4, 0.6))), 0.0) * 0.35;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.55;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 base = vColor * uTint;
  vec3 lit = base * (0.24 + diff * uKeyColor + fill * uRimColor)
           + uKeyColor * spec * 0.45
           + uRimColor * fresnel * 0.42
           + base * uEmissive;
  float dist = length(uCamPos - vWorldPos);
  float fogFactor = clamp(1.0 - exp(-pow(dist * uFogDensity, 1.65)), 0.0, 1.0);
  gl_FragColor = vec4(mix(lit, uFogColor, fogFactor), 1.0);
}
`;

const STAR_VS = `
attribute vec3 aPos;
attribute float aSize;
uniform mat4 uViewProj;
uniform float uZOffset;
uniform float uWarp;
varying float vAlpha;
void main() {
  vec3 p = aPos;
  p.z = mod(p.z + uZOffset, 420.0) - 380.0;
  gl_Position = uViewProj * vec4(p, 1.0);
  float dist = max(10.0, -p.z);
  gl_PointSize = clamp((aSize * (240.0 / dist)) * (1.0 + uWarp * 1.1), 1.2, 7.2);
  vAlpha = clamp(1.0 - (dist / 390.0), 0.12, 0.96);
}
`;

const STAR_FS = `
precision mediump float;
varying float vAlpha;
uniform vec3 uStarColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = dot(c, c);
  if (r > 0.25) discard;
  gl_FragColor = vec4(uStarColor, smoothstep(0.25, 0.02, r) * vAlpha);
}
`;

export class Engine3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.gfxQuality = 'high';
    this.contextLost = false;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL not supported on this browser/GPU.');
    this.gl = gl;

    this._onContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this._onContextRestored = () => {
      const theme = this.theme;
      try { this.contextLost = false; this._initGpuResources(); this.theme = theme; this.resize(); }
      catch (error) { this.contextLost = true; console.warn('Graphics restoration failed', error); }
    };
    canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this._initGpuResources();
  }

  _initGpuResources() {
    const gl = this.gl;
    this.litProg = this._createProgram(LIT_VS, LIT_FS);
    this.starProg = this._createProgram(STAR_VS, STAR_FS);

    this.litLoc = {
      aPos: gl.getAttribLocation(this.litProg, 'aPos'),
      aNorm: gl.getAttribLocation(this.litProg, 'aNorm'),
      aColor: gl.getAttribLocation(this.litProg, 'aColor'),
      uModel: gl.getUniformLocation(this.litProg, 'uModel'),
      uViewProj: gl.getUniformLocation(this.litProg, 'uViewProj'),
      uCamPos: gl.getUniformLocation(this.litProg, 'uCamPos'),
      uTint: gl.getUniformLocation(this.litProg, 'uTint'),
      uEmissive: gl.getUniformLocation(this.litProg, 'uEmissive'),
      uFogColor: gl.getUniformLocation(this.litProg, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(this.litProg, 'uFogDensity'),
      uLightDir: gl.getUniformLocation(this.litProg, 'uLightDir'),
      uKeyColor: gl.getUniformLocation(this.litProg, 'uKeyColor'),
      uRimColor: gl.getUniformLocation(this.litProg, 'uRimColor')
    };

    this.starLoc = {
      aPos: gl.getAttribLocation(this.starProg, 'aPos'),
      aSize: gl.getAttribLocation(this.starProg, 'aSize'),
      uViewProj: gl.getUniformLocation(this.starProg, 'uViewProj'),
      uZOffset: gl.getUniformLocation(this.starProg, 'uZOffset'),
      uWarp: gl.getUniformLocation(this.starProg, 'uWarp'),
      uStarColor: gl.getUniformLocation(this.starProg, 'uStarColor')
    };

    this.meshes = {};
    for (const key of Object.keys(Meshes)) {
      this._uploadMesh(key, Meshes[key]());
    }
    this._initStarfield(1600);

    this.proj = Mat4.create();
    this.view = Mat4.create();
    this.vp = Mat4.create();
    this.model = Mat4.create();
    this.camPos = [0, 2.5, 11];
    this.theme = {
      fogColor: [0.028, 0.042, 0.064],
      fogDensity: 0.0044,
      keyColor: [1.0, 0.88, 0.72],
      rimColor: [0.16, 0.82, 0.96],
      starColor: [0.85, 0.93, 1.0],
      lightDir: [0.55, 0.75, 0.45]
    };
    this.resize();
  }

  _compile(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  _createProgram(vs, fs) {
    const gl = this.gl;
    const p = gl.createProgram();
    gl.attachShader(p, this._compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  _uploadMesh(name, data) {
    const gl = this.gl;
    const makeBuf = (arr) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      return b;
    };
    this.meshes[name] = { pos: makeBuf(data.positions), norm: makeBuf(data.normals), col: makeBuf(data.colors), count: data.count };
  }

  _initStarfield(count) {
    const gl = this.gl;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 26 + Math.random() * 145;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(a) * r;
      pos[i * 3 + 2] = Math.random() * 420 - 380;
      sizes[i] = 0.8 + Math.random() * 2.5;
    }
    this.starCount = count;
    this.starPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    this.starSizeBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starSizeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sizes, gl.STATIC_DRAW);
  }

  setQuality(q) {
    this.gfxQuality = q === 'auto' ? 'balanced' : (q === 'low' || q === 'balanced') ? q : 'high';
    this.resize();
  }

  resize() {
    if (this.contextLost) return;
    const {width: w, height: h} = renderSize(this.canvas.clientWidth, this.canvas.clientHeight, window.devicePixelRatio, this.gfxQuality);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
  }

  beginFrame(eye, target, up, fovDeg) {
    if (this.contextLost) return;
    const gl = this.gl;
    this.resize();
    this.camPos = eye;
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    Mat4.perspective(this.proj, (fovDeg * Math.PI) / 180, aspect, 0.4, 620);
    Mat4.lookAt(this.view, eye, target, up);
    Mat4.multiply(this.vp, this.proj, this.view);
    const fc = this.theme.fogColor;
    gl.clearColor(fc[0], fc[1], fc[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  drawStars(zOffset, warp) {
    const gl = this.gl;
    gl.useProgram(this.starProg);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.uniformMatrix4fv(this.starLoc.uViewProj, false, this.vp);
    gl.uniform1f(this.starLoc.uZOffset, zOffset);
    gl.uniform1f(this.starLoc.uWarp, warp);
    gl.uniform3fv(this.starLoc.uStarColor, this.theme.starColor);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starPosBuf);
    gl.enableVertexAttribArray(this.starLoc.aPos);
    gl.vertexAttribPointer(this.starLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starSizeBuf);
    gl.enableVertexAttribArray(this.starLoc.aSize);
    gl.vertexAttribPointer(this.starLoc.aSize, 1, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, this.starCount);
    gl.disableVertexAttribArray(this.starLoc.aPos);
    gl.disableVertexAttribArray(this.starLoc.aSize);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  beginLitPass() {
    const gl = this.gl;
    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.litLoc.uViewProj, false, this.vp);
    gl.uniform3fv(this.litLoc.uCamPos, this.camPos);
    gl.uniform3fv(this.litLoc.uFogColor, this.theme.fogColor);
    gl.uniform1f(this.litLoc.uFogDensity, this.theme.fogDensity);
    gl.uniform3fv(this.litLoc.uLightDir, this.theme.lightDir);
    gl.uniform3fv(this.litLoc.uKeyColor, this.theme.keyColor);
    gl.uniform3fv(this.litLoc.uRimColor, this.theme.rimColor);
    this._boundMesh = null;
  }

  drawMesh(name, pos, rot, scale, tint = [1, 1, 1], emissive = 0.0) {
    const gl = this.gl;
    const mesh = this.meshes[name];
    if (!mesh) return;
    if (this._boundMesh !== name) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
      gl.enableVertexAttribArray(this.litLoc.aPos);
      gl.vertexAttribPointer(this.litLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm);
      gl.enableVertexAttribArray(this.litLoc.aNorm);
      gl.vertexAttribPointer(this.litLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.col);
      gl.enableVertexAttribArray(this.litLoc.aColor);
      gl.vertexAttribPointer(this.litLoc.aColor, 3, gl.FLOAT, false, 0, 0);
      this._boundMesh = name;
    }
    Mat4.fromTRS(this.model, pos, rot, scale);
    gl.uniformMatrix4fv(this.litLoc.uModel, false, this.model);
    gl.uniform3fv(this.litLoc.uTint, tint);
    gl.uniform1f(this.litLoc.uEmissive, emissive);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  projectToScreen(worldPos) {
    return Mat4.project(worldPos, this.vp, this.width, this.height);
  }
}
