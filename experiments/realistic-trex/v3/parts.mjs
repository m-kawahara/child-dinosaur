// ティラノ以外のリアルな恐竜（triceratops.mjs など）で、いっしょに使う部品：しわ・目・角・ひづめ・骨の重み。
// 基準にしているティラノの形（sculpt.mjs）は変えたくないので、ここには足さずに分けてある。
import { clamp, norm3, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { worley2 } from "./shape-lib.mjs";

/** しわのみぞ。細長いマス目の境目に入れる（a にそった向きの間かく sa、直角の向きの長さ sb） */
export const crease = (a, b, sa, sb, seed, width = 0.16) => {
  const [f1, f2] = worley2(a / sa, b / sb, seed);
  const e = (f2 - f1) / width;
  return Math.exp(-e * e);
};

export const rand = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** 平らな多角形の、ふちまでの距離（中はマイナス）。P は [x, y] の点 */
export const sdPoly = (x, y, P) => {
  let d = 1e9, sign = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = x - P[i][0], wy = y - P[i][1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const a = y >= P[i][1], b = y < P[j][1], c = ex * wy > ey * wx;
    if ((a && b && c) || (!a && !b && !c)) sign = -sign;
  }
  return sign * Math.sqrt(d);
};

/** z だけをつぶした筒（a と b は同じ z） */
export const flatCone = (px, py, pz, a, b, r1, r2, zs) => sdRoundCone(px, py, a[2] + (pz - a[2]) / zs, a, b, r1, r2) * zs;

/** 点 [x, y, z, 太さ] のあいだを、なめらかな曲線で細かく分ける（角やつめ用） */
export const curve = (pts, per = 5) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};
/** 曲線の筒までの [距離, 根もとからの割合 0〜1] */
export const sdCurve = (px, py, pz, pts) => {
  let best = 9, at = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const d = sdRoundCone(px, py, pz, a, b, a[3], b[3]);
    if (d < best) {
      best = d;
      const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
      at = (i + clamp(((px - a[0]) * bx + (py - a[1]) * by + (pz - a[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1)) / (pts.length - 1);
    }
  }
  return [best, at];
};

/**
 * 目：頭の座標 (u, v) の高さで表面をさがして、少し中に置く。surface(u, v, z) は頭の形までの距離。
 * 返すのは { c: 中心, axis, up, r, local, carve }。carve(d, u, v, az) で、目のくぼみ・穴・まぶたを作る
 */
export const makeEye = (surface, { u, v, axis, r, slant = -0.16, sink = 0.026, open = 1, wide = 1 }) => {
  const n = norm3(axis);
  let z = 0.6;
  for (let i = 0; i < 300; i++) {
    const d = surface(u, v, z);
    if (Math.abs(d) < 1e-4) break;
    z -= clamp(d * 0.7, -0.02, 0.02);
  }
  const k = r / 0.054; // もとはティラノの目（半径 5.4cm）の寸法
  const c = [u - n[0] * 0.016 * k, v - n[1] * 0.016 * k, z + (0.012 - n[2] * sink) * k];
  const side = norm3([n[2], slant, -n[0]]);
  let up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]];
  if (up[1] < 0) up = up.map((x) => -x);
  /** 目を中心にした座標 [左右, 上下, 外向き] */
  const local = (pu, pv, az) => {
    const x = pu - c[0], y = pv - c[1], q = az - c[2];
    return [x * side[0] + y * side[1] + q * side[2], x * up[0] + y * up[1] + q * up[2], x * n[0] + y * n[1] + q * n[2]];
  };
  const slit = (ex, ey) => {
    const w = clamp(1 - (ex / (0.056 * k * wide)) ** 2, 0, 1);
    return Math.max(ey - 0.0185 * k * open * Math.pow(w, 0.55), -0.026 * k * open * Math.pow(w, 0.75) - ey, Math.abs(ex) - 0.055 * k * wide);
  };
  const carve = (d, pu, pv, az) => {
    const [ex, ey, ez] = local(pu, pv, az);
    const q = Math.hypot(ex, ey, ez);
    if (q > 0.16 * k) return d;
    d = smax(d, -(Math.hypot(ex * 0.9, ey * 1.05, ez - 0.05 * k) - 0.056 * k), 0.035 * k);
    d = smin(d, q - r - 0.008 * k, 0.02 * k);
    d = smax(d, -Math.max(q - r - 0.001, -ez), 0.004);
    d = smax(d, -Math.max(slit(ex, ey), q - r - 0.045 * k, -ez), 0.005);
    const lid = smax(Math.abs(q - r - 0.006 * k) - 0.0055 * k, -slit(ex, ey), 0.006);
    return ez > -0.01 ? smin(d, lid, 0.028 * k) : d; // まぶたを、まわりの皮ふへなだらかにつなぐ
  };
  return { c, axis: n, up, r, k, local, carve };
};

/** 関節を通る面の、どちら側か → 先の骨の重み（0〜1） */
export const jointBlend = (p, joint, from, to, width) => {
  const a = norm3([joint[0] - from[0], joint[1] - from[1], joint[2] - from[2]]);
  const b = norm3([to[0] - joint[0], to[1] - joint[1], to[2] - joint[2]]);
  const d = norm3([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
  return smoothstep(-width, width, (p[0] - joint[0]) * d[0] + (p[1] - joint[1]) * d[1] + (p[2] - joint[2]) * d[2]);
};

/** 背骨の重み。chain は、しっぽの先から頭へ並べた { n: 骨の名前, s: 体にそった長さ } */
export const chainWeights = (chain, s) => {
  const out = [];
  let rest = 1;
  for (let i = chain.length - 1; i > 0; i--) {
    const room = Math.min(chain[i].s - chain[i - 1].s, i < chain.length - 1 ? chain[i + 1].s - chain[i].s : 9);
    const w = smoothstep(chain[i].s - 0.48 * room, chain[i].s + 0.48 * room, s);
    if (w > 0) out.push([chain[i].n, rest * w]);
    rest *= 1 - w;
    if (rest <= 0) return out;
  }
  out.push([chain[0].n, rest]);
  return out;
};
