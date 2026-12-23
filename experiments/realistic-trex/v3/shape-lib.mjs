// リアルなティラノサウルス v3 の、形を作る部品：ノイズと、断面をつないだ形（ロフト）。
// 基本の距離関数（楕円体・筒・なめらかな合体）は scripts/dino3d/sdf.mjs のものを使う。
import { clamp, mix, sdEllipsoid, smoothstep } from "../../../scripts/dino3d/sdf.mjs";

// ---------- ノイズ ----------
/** 整数の格子点 → 0〜1 の乱数 */
export const hash3 = (x, y, z) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export const noise3 = (x, y, z) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const a = mix(mix(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), fx), mix(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), fx), fy);
  const b = mix(mix(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), fx), mix(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), fx), fy);
  return mix(a, b, fz);
};
/** 細かさのちがうノイズを重ねる（およそ 0〜1、まん中 0.5） */
export const fbm3 = (x, y, z, octaves = 4) => {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * noise3(x, y, z);
    n += a;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.2;
    z = z * 2.03 + 3.1;
    a *= 0.5;
  }
  return s / n;
};

/** 平らな面のボロノイ。[いちばん近い点までの距離, 2番目までの距離, 近い点の乱数] */
export const worley2 = (x, y, seed = 0) => {
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j;
      const dx = cx + 0.1 + 0.8 * hash3(cx, cy, seed) - x;
      const dy = cy + 0.1 + 0.8 * hash3(cx, cy, seed + 57) - y;
      const d = dx * dx + dy * dy;
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = hash3(cx, cy, seed + 131);
      } else if (d < f2) f2 = d;
    }
  return [Math.sqrt(f1), Math.sqrt(f2), id];
};
/** 立体のボロノイ */
export const worley3 = (x, y, z, seed = 0) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let f1 = 9, f2 = 9, id = 0;
  for (let k = -1; k <= 1; k++)
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = ix + i, cy = iy + j, cz = iz + k;
        const dx = cx + 0.1 + 0.8 * hash3(cx, cy, cz + seed) - x;
        const dy = cy + 0.1 + 0.8 * hash3(cx + 91, cy, cz + seed) - y;
        const dz = cz + 0.1 + 0.8 * hash3(cx, cy + 73, cz + seed) - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < f1) {
          f2 = f1;
          f1 = d;
          id = hash3(cx + 17, cy + 29, cz + seed);
        } else if (d < f2) f2 = d;
      }
  return [Math.sqrt(f1), Math.sqrt(f2), id];
};

// ---------- 形 ----------
/** a→b を長い軸にした楕円体（縦の太さ rs、横（z）の太さ rz） */
export const sdMuscle = (px, py, pz, a, b, rs, rz) => {
  const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
  const L = Math.hypot(ex, ey, ez);
  const ux = ex / L, uy = ey / L, uz = ez / L;
  const vl = Math.hypot(ux, uy);
  const vx = -uy / vl, vy = ux / vl;
  const wx = -uz * vy, wy = uz * vx, wz = ux * vy - uy * vx;
  const qx = px - (a[0] + b[0]) / 2, qy = py - (a[1] + b[1]) / 2, qz = pz - (a[2] + b[2]) / 2;
  return sdEllipsoid(qx * ux + qy * uy + qz * uz, qx * vx + qy * vy, qx * wx + qy * wy + qz * wz, ORIGIN, [L / 2, rs, rz]);
};
const ORIGIN = [0, 0, 0];

/** 点から線分までの距離と、線分のどこか（0〜1） */
export const segment = (px, py, pz, a, b) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const t = clamp(((px - a[0]) * bx + (py - a[1]) * by + (pz - a[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return [Math.hypot(px - a[0] - bx * t, py - a[1] - by * t, pz - a[2] - bz * t), t];
};

// 間隔のちがう点をなめらかにつなぐ（位置 xs での値 ys。両どなりから傾きを決める）
const tangents = (xs, ys) =>
  xs.map((x, i) => {
    if (i === 0) return (ys[1] - ys[0]) / (xs[1] - xs[0]);
    if (i === xs.length - 1) return (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]);
    const h0 = x - xs[i - 1], h1 = xs[i + 1] - x;
    const d0 = (ys[i] - ys[i - 1]) / h0, d1 = (ys[i + 1] - ys[i]) / h1;
    return (d0 * h1 + d1 * h0) / (h0 + h1);
  });
const spline = (xs, ys) => {
  const m = tangents(xs, ys);
  return (x) => {
    let i = 0;
    while (i < xs.length - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = clamp((x - xs[i]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
};

const NT = 384; // 断面の角度の細かさ（上 0 〜 下 π）

/**
 * 断面（横幅 z、上下 v の点の並び。右半分だけ、上のまん中 → 下のまん中）を、中心からの角度ごとの半径に直す
 */
const outlineToPolar = (pts, vc, out, offset) => {
  // 左右対称なので、両はしの外側に鏡うつしの点を足して、なめらかにつなぐ
  const n = pts.length;
  const P = [[-pts[1][0], pts[1][1]], ...pts, [-pts[n - 2][0], pts[n - 2][1]]];
  const ang = [], rad = [];
  const STEPS = 28;
  for (let i = 1; i <= n - 1; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let k = 0; k < STEPS; k++) {
      const t = k / STEPS, t2 = t * t, t3 = t2 * t;
      const f = (c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3);
      const z = Math.max(f(0), 0), v = f(1) - vc;
      ang.push(Math.atan2(z, v));
      rad.push(Math.hypot(z, v));
    }
  }
  ang.push(Math.PI);
  rad.push(Math.abs(pts[n - 1][1] - vc));
  let j = 0;
  for (let i = 0; i < NT; i++) {
    const a = (i / (NT - 1)) * Math.PI;
    while (j < ang.length - 2 && ang[j + 1] < a) j++;
    const d = ang[j + 1] - ang[j];
    out[offset + i] = d > 1e-9 ? mix(rad[j], rad[j + 1], clamp((a - ang[j]) / d, 0, 1)) : Math.max(rad[j], rad[j + 1]);
  }
};

/**
 * 断面をつないだ形。frames は細かく並べた断面（{ c: 中心, N: 上向き, T: 進む向き }）、radii はその半径の表。
 * query(px, py, pz) は距離を返し、loft.s（根もとからの長さ）・loft.a（角度）・loft.r（その角度の半径）を残す
 */
class Loft {
  constructor(frames, radii) {
    this.n = frames.length;
    this.radii = radii;
    this.f = new Float64Array(this.n * 7); // cx cy Nx Ny Tx Ty s
    let s = 0;
    frames.forEach((fr, i) => {
      if (i > 0) s += Math.hypot(fr.c[0] - frames[i - 1].c[0], fr.c[1] - frames[i - 1].c[1]);
      this.f.set([fr.c[0], fr.c[1], fr.N[0], fr.N[1], fr.T[0], fr.T[1], s], i * 7);
    });
    this.length = s;
    this.s = this.a = this.r = 0;
  }
  at(i, a) {
    const x = clamp(a / Math.PI, 0, 1) * (NT - 1);
    const j = Math.min(Math.floor(x), NT - 2);
    const o = i * NT + j;
    return mix(this.radii[o], this.radii[o + 1], x - j);
  }
  query(px, py, pz) {
    const { f, n } = this;
    const side = (i) => (px - f[i * 7]) * f[i * 7 + 4] + (py - f[i * 7 + 1]) * f[i * 7 + 5];
    let lo = 0, hi = n - 1, over = 0, t = 0;
    const d0 = side(0), d1 = side(n - 1);
    if (d0 <= 0) {
      hi = 1;
      over = -d0;
    } else if (d1 >= 0) {
      lo = n - 2;
      t = 1;
      over = d1;
    } else {
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (side(m) > 0) lo = m;
        else hi = m;
      }
      const a = side(lo), b = -side(hi);
      t = a / (a + b || 1);
    }
    const o = lo * 7, q = o + 7;
    const cx = mix(f[o], f[q], t), cy = mix(f[o + 1], f[q + 1], t);
    const nx = mix(f[o + 2], f[q + 2], t), ny = mix(f[o + 3], f[q + 3], t);
    const nl = Math.hypot(nx, ny);
    const v = ((px - cx) * nx + (py - cy) * ny) / nl;
    const az = Math.abs(pz);
    const rho = Math.hypot(az, v);
    const a = Math.atan2(az, v);
    const r0 = this.at(lo, a), r1 = this.at(lo + 1, a);
    const r = mix(r0, r1, t);
    this.s = mix(f[o + 6], f[q + 6], t);
    this.a = a;
    this.r = r;
    // 半径の変わり方で割って、本当の距離に近づける
    const da = 0.02;
    const ra = (mix(this.at(lo, a + da), this.at(lo + 1, a + da), t) - mix(this.at(lo, a - da), this.at(lo + 1, a - da), t)) / (2 * da * Math.max(r, 0.02));
    const rs = (r1 - r0) / Math.max(f[q + 6] - f[o + 6], 1e-5);
    const d = (rho - r) / Math.sqrt(1 + ra * ra + rs * rs);
    return over > 0 ? Math.hypot(Math.max(d, 0), over) : d; // はしの外側は、はしの面までの距離
  }
}

/**
 * 胴・首・しっぽ用。rows は [上の輪郭 x, y, 下の輪郭 x, y, 横幅の半分, いちばん太い高さ(0〜1), 上のふくらみ, 下のふくらみ]。
 * ふくらみは 2 で楕円、小さいと三角に、大きいと四角に近づく
 */
export const bodyLoft = (rows, count = 700) => {
  const S = rows.map(([xt, yt, xb, yb, w, m = 0.5, nt = 2, nb = 2]) => ({ xt, yt, xb, yb, w, m, nt, nb }));
  const len = [0];
  for (let i = 1; i < S.length; i++) {
    const mid = (k) => [(S[k].xt + S[k].xb) / 2, (S[k].yt + S[k].yb) / 2];
    const [a, b] = [mid(i - 1), mid(i)];
    len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const key = (k) => spline(len, S.map((r) => r[k]));
  const K = Object.fromEntries(["xt", "yt", "xb", "yb", "w", "m", "nt", "nb"].map((k) => [k, key(k)]));
  const frames = [];
  const radii = new Float32Array(count * NT);
  for (let i = 0; i < count; i++) {
    const s = (i / (count - 1)) * len[len.length - 1];
    const g = Object.fromEntries(Object.entries(K).map(([k, f]) => [k, f(s)]));
    const dx = g.xt - g.xb, dy = g.yt - g.yb, L = Math.hypot(dx, dy);
    const N = [dx / L, dy / L];
    frames.push({ c: [g.xb + dx * g.m, g.yb + dy * g.m], N, T: [N[1], -N[0]] });
    const top = L * (1 - g.m), bot = L * g.m;
    for (let j = 0; j < NT; j++) {
      const a = (j / (NT - 1)) * Math.PI;
      const z = Math.abs(Math.sin(a)) / g.w, v = Math.cos(a);
      const V = Math.abs(v) / (v >= 0 ? top : bot);
      // 上と下でふくらみがちがうので、横（v = 0）の近くでなめらかに切りかえる
      const e = mix(g.nb, g.nt, smoothstep(-0.5, 0.5, v));
      radii[i * NT + j] = 1 / Math.pow(Math.pow(z, e) + Math.pow(V, e), 1 / e);
    }
  }
  return new Loft(frames, radii);
};

/** 頭用。まっすぐな軸 u にそって、点で描いた断面をつなぐ。stations は [u, [[z, v], ...]]（点の数はどれも同じ） */
export const outlineLoft = (stations, centerOf, count = 560) => {
  const rows = [...stations].sort((a, b) => a[0] - b[0]);
  const us = rows.map((r) => r[0]);
  const np = rows[0][1].length;
  const curves = Array.from({ length: np }, (_, i) => [0, 1].map((c) => spline(us, rows.map((r) => r[1][i][c]))));
  const frames = [];
  const radii = new Float32Array(count * NT);
  const u0 = us[0], u1 = us[us.length - 1];
  for (let i = 0; i < count; i++) {
    // 鼻先は形が急に変わるので、前のほうほど細かく並べる
    const t = i / (count - 1);
    const u = mix(u0, u1, 1 - Math.pow(1 - t, 1.6));
    const pts = curves.map(([z, v]) => [Math.max(z(u), 0), v(u)]);
    pts[0][0] = pts[np - 1][0] = 0;
    const vc = centerOf(pts);
    frames.push({ c: [u, vc], N: [0, 1], T: [1, 0] });
    outlineToPolar(pts, vc, radii, i * NT);
  }
  const loft = new Loft(frames, radii);
  loft.u0 = u0;
  /** u での、i 番目の点の位置 [z, v]（歯や色の位置を決めるのに使う） */
  loft.point = (i, u) => [curves[i][0](u), curves[i][1](u)];
  return loft;
};
