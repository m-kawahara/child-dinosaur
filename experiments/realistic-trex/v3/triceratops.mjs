// リアルなトリケラトプスの形・色・骨。作り方はティラノ（sculpt.mjs）と同じで、骨格の比率に筋肉と皮ふを重ねる。
// 全長およそ 8 m、腰の高さ 2.9 m、頭骨はえりかざりまで 2.3 m。
// 座標: x が前（頭の向き）、y が上、z が右。地面が y=0。単位はメートル。
import { boxDist, clamp, mix, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { chainWeights, crease, curve, flatCone, jointBlend, makeEye, sdCurve } from "./parts.mjs";
import { bodyLoft, fbm3, noise3, outlineLoft, sdMuscle, worley3 } from "./shape-lib.mjs";

// ============================================================
// 胴・首・しっぽ
// ============================================================
const BODY = bodyLoft([
  // 上の輪郭 x,y   下の輪郭 x,y    横幅   太い高さ 上 下
  [-3.6, 1.33, -3.6, 1.29, 0.02, 0.5, 2, 2],
  [-3.25, 1.43, -3.25, 1.29, 0.065, 0.5, 2, 2],
  [-2.75, 1.61, -2.75, 1.34, 0.125, 0.5, 1.95, 2],
  [-2.25, 1.84, -2.25, 1.42, 0.19, 0.5, 1.9, 2],
  [-1.75, 2.12, -1.75, 1.49, 0.27, 0.49, 1.9, 2.05],
  [-1.25, 2.41, -1.25, 1.5, 0.37, 0.48, 1.95, 2.1],
  [-0.75, 2.65, -0.75, 1.42, 0.48, 0.47, 2, 2.1],
  [-0.3, 2.8, -0.3, 1.27, 0.58, 0.47, 2.05, 2.1],
  [0.1, 2.88, 0.1, 1.1, 0.68, 0.47, 2.1, 2.1],
  [0.5, 2.915, 0.5, 0.98, 0.79, 0.46, 2.1, 2.15],
  [0.95, 2.9, 0.95, 0.93, 0.87, 0.46, 2.1, 2.2],
  [1.4, 2.83, 1.42, 0.97, 0.87, 0.47, 2.1, 2.2],
  [1.8, 2.72, 1.86, 1.08, 0.79, 0.48, 2.1, 2.15],
  [2.15, 2.6, 2.28, 1.24, 0.67, 0.49, 2.1, 2.1],
  [2.45, 2.5, 2.64, 1.42, 0.55, 0.5, 2.1, 2.05],
  [2.72, 2.44, 2.94, 1.58, 0.46, 0.5, 2.1, 2.0],
  [2.98, 2.42, 3.2, 1.72, 0.4, 0.5, 2.1, 2.0],
]);
const BOX_BODY = [-3.65, 0.88, -1.0, 3.3, 2.98, 1.0];

function sdBody(px, py, pz, az) {
  const far = boxDist(px, py, pz, BOX_BODY);
  if (far > 0.6) return far;
  let d = BODY.query(px, py, pz);
  if (d > 0.5) return d;
  // 腰の骨の上のふち、しっぽの付け根から太ももへ入る筋肉
  if (px < 1.1) {
    d = smin(d, sdMuscle(px, py, az, [-0.75, 2.6, 0.3], [0.85, 2.72, 0.42], 0.13, 0.13), 0.14);
    if (px < 0.5) d = smin(d, sdMuscle(px, py, az, [-1.9, 1.85, 0.16], [0.1, 1.85, 0.4], 0.3, 0.19), 0.2);
  }
  if (px > 0.9) {
    // 肩甲骨の上の筋肉、胸、首の太い筋肉（えりかざりの裏へ入る）、のど
    d = smin(d, sdMuscle(px, py, az, [1.2, 2.5, 0.62], [2.2, 1.7, 0.64], 0.24, 0.13), 0.14);
    d = smin(d, sdEllipsoid(px, py, az, [2.2, 1.55, 0.42], [0.42, 0.42, 0.24]), 0.24);
    d = smin(d, sdMuscle(px, py, az, [1.75, 2.42, 0.26], [3.15, 2.5, 0.24], 0.27, 0.23), 0.16);
    d = smin(d, sdMuscle(px, py, az, [2.0, 2.02, 0.48], [3.15, 2.12, 0.32], 0.25, 0.15), 0.14);
    d = smin(d, sdMuscle(px, py, pz, [2.2, 1.42, 0], [3.35, 1.78, 0], 0.17, 0.17), 0.16);
  }
  return d;
}

// ============================================================
// 頭。u が後ろ→くちばしの先、v が上（v = 0 が上のくちびるの線）
// ============================================================
// 頭の座標は、大きさ k で割ってある（k を変えると、頭だけ大きく・小さくなる）
const HEAD = { o: [2.92, 2.13], tilt: -0.42, k: 1.12 };
const HC = Math.cos(HEAD.tilt), HS = Math.sin(HEAD.tilt);
/** 体の座標 → 頭の座標 [u, v, z, |z|] */
export const toHead = (px, py, pz = 0) => {
  const x = (px - HEAD.o[0]) / HEAD.k, y = (py - HEAD.o[1]) / HEAD.k;
  return [x * HC + y * HS, -x * HS + y * HC, pz / HEAD.k, Math.abs(pz) / HEAD.k];
};
export const fromHead = (u, v, z = 0) => [HEAD.o[0] + (u * HC - v * HS) * HEAD.k, HEAD.o[1] + (u * HS + v * HC) * HEAD.k, z * HEAD.k];
const dirFromHead = ([u, v, z]) => [u * HC - v * HS, u * HS + v * HC, z];

/** 下あごは、口を少し開けた形で作る */
const JOINT = [0.12, -0.1];
export const GAPE = 0.15;
const GC = Math.cos(GAPE), GS = Math.sin(GAPE);
const toJaw = (u, v) => {
  const x = u - JOINT[0], y = v - JOINT[1];
  return [JOINT[0] + x * GC - y * GS, JOINT[1] + x * GS + y * GC];
};
const fromJaw = (u, v, z = 0) => {
  const x = u - JOINT[0], y = v - JOINT[1];
  return fromHead(JOINT[0] + x * GC + y * GS, JOINT[1] - x * GS + y * GC, z);
};

// 上の頭。点は [0 てっぺん, 1 上のかど, 2 横の上, 3 横の中, 4 ほお, 5 くちびるの外, 6 くちびるのふち, 7 内側, 8 口の天井]
// 前のはしはくちばし（下へかぎ形に曲がる）
const UPPER = outlineLoft([
  [1.45, [[0, -0.045], [0.008, -0.047], [0.014, -0.058], [0.017, -0.074], [0.017, -0.094], [0.014, -0.114], [0.009, -0.125], [0.004, -0.128], [0, -0.128]]],
  [1.425, [[0, 0.045], [0.018, 0.04], [0.031, 0.015], [0.037, -0.025], [0.037, -0.068], [0.032, -0.104], [0.022, -0.122], [0.01, -0.116], [0, -0.11]]],
  [1.37, [[0, 0.14], [0.028, 0.133], [0.05, 0.098], [0.061, 0.045], [0.063, -0.015], [0.058, -0.066], [0.045, -0.092], [0.022, -0.072], [0, -0.062]]],
  [1.27, [[0, 0.24], [0.041, 0.231], [0.074, 0.188], [0.092, 0.118], [0.098, 0.043], [0.092, -0.024], [0.075, -0.052], [0.04, -0.022], [0, -0.006]]],
  [1.15, [[0, 0.325], [0.057, 0.315], [0.106, 0.268], [0.134, 0.183], [0.139, 0.087], [0.128, 0.008], [0.106, -0.02], [0.062, 0.004], [0, 0.02]]],
  [1.0, [[0, 0.385], [0.068, 0.375], [0.127, 0.326], [0.16, 0.229], [0.166, 0.117], [0.154, 0.02], [0.128, -0.01], [0.078, 0.01], [0, 0.03]]],
  [0.85, [[0, 0.42], [0.08, 0.412], [0.15, 0.364], [0.188, 0.26], [0.195, 0.135], [0.183, 0.03], [0.156, 0.0], [0.095, 0.015], [0, 0.035]]],
  [0.7, [[0, 0.465], [0.1, 0.46], [0.186, 0.413], [0.23, 0.302], [0.242, 0.16], [0.23, 0.03], [0.198, -0.005], [0.12, 0.012], [0, 0.035]]],
  [0.55, [[0, 0.532], [0.125, 0.531], [0.234, 0.49], [0.283, 0.37], [0.301, 0.2], [0.29, 0.035], [0.252, -0.012], [0.15, 0.01], [0, 0.03]]],
  [0.4, [[0, 0.585], [0.144, 0.58], [0.268, 0.535], [0.332, 0.41], [0.36, 0.22], [0.354, 0.025], [0.312, -0.045], [0.19, -0.03], [0, -0.01]]],
  [0.25, [[0, 0.6], [0.152, 0.592], [0.284, 0.54], [0.357, 0.41], [0.393, 0.21], [0.388, -0.005], [0.337, -0.092], [0.205, -0.1], [0, -0.1]]],
  [0.1, [[0, 0.58], [0.15, 0.57], [0.28, 0.512], [0.348, 0.38], [0.376, 0.18], [0.366, -0.03], [0.314, -0.125], [0.192, -0.14], [0, -0.15]]],
  [-0.05, [[0, 0.5], [0.14, 0.49], [0.252, 0.432], [0.312, 0.31], [0.333, 0.13], [0.322, -0.055], [0.272, -0.135], [0.17, -0.155], [0, -0.16]]],
  [-0.15, [[0, 0.42], [0.12, 0.41], [0.21, 0.36], [0.262, 0.25], [0.28, 0.1], [0.27, -0.05], [0.23, -0.12], [0.145, -0.14], [0, -0.15]]],
], (p) => (p[0][1] + p[6][1]) / 2);

// 下あご。点は [0 口の底, 1 歯ぐきの内, 2 くちびるの上, 3 くちびるの外, 4 横の上, 5 横の下, 6 下のかど, 7 あごの下]
const LOWER = outlineLoft([
  [1.36, [[0, -0.078], [0.008, -0.078], [0.015, -0.082], [0.02, -0.092], [0.022, -0.107], [0.018, -0.122], [0.01, -0.13], [0, -0.132]]],
  [1.33, [[0, -0.082], [0.014, -0.078], [0.031, -0.073], [0.041, -0.088], [0.044, -0.118], [0.037, -0.152], [0.02, -0.172], [0, -0.177]]],
  [1.22, [[0, -0.075], [0.03, -0.06], [0.057, -0.046], [0.073, -0.061], [0.078, -0.111], [0.066, -0.175], [0.036, -0.215], [0, -0.225]]],
  [1.1, [[0, -0.07], [0.045, -0.05], [0.087, -0.03], [0.105, -0.045], [0.113, -0.111], [0.094, -0.196], [0.052, -0.247], [0, -0.258]]],
  [0.95, [[0, -0.07], [0.06, -0.05], [0.113, -0.025], [0.136, -0.04], [0.145, -0.115], [0.123, -0.216], [0.068, -0.274], [0, -0.286]]],
  [0.8, [[0, -0.07], [0.075, -0.05], [0.14, -0.022], [0.166, -0.038], [0.178, -0.12], [0.152, -0.234], [0.084, -0.297], [0, -0.309]]],
  [0.65, [[0, -0.07], [0.1, -0.05], [0.184, -0.02], [0.212, -0.036], [0.225, -0.126], [0.195, -0.256], [0.106, -0.324], [0, -0.336]]],
  [0.5, [[0, -0.065], [0.13, -0.045], [0.235, -0.016], [0.264, -0.034], [0.28, -0.13], [0.242, -0.275], [0.132, -0.348], [0, -0.36]]],
  [0.35, [[0, -0.06], [0.15, -0.045], [0.276, -0.025], [0.304, -0.05], [0.315, -0.145], [0.274, -0.287], [0.15, -0.36], [0, -0.372]]],
  [0.2, [[0, -0.06], [0.15, -0.05], [0.276, -0.045], [0.302, -0.08], [0.308, -0.16], [0.265, -0.278], [0.144, -0.34], [0, -0.352]]],
  [0.05, [[0, -0.07], [0.13, -0.065], [0.235, -0.065], [0.256, -0.1], [0.258, -0.165], [0.22, -0.248], [0.12, -0.292], [0, -0.302]]],
].map(([u, pts]) => [u, pts.map(([z, v], i) => [z, v + (i > 0 && i < 4 ? 0.022 : i < 5 ? 0.012 : 0)])]), (p) => (p[0][1] + p[7][1]) / 2);

/** くちばし（角と同じ、かたいつめの材質）と皮ふの境目。上あごの側で u がこれより前 */
const beakLine = (v) => 1.235 + 0.09 * smoothstep(0.02, 0.22, v) - 0.06 * smoothstep(0.0, -0.1, v);
const jawBeakLine = (v) => 1.13 + 0.09 * smoothstep(-0.1, -0.22, v);

// ---------- 角 ----------
// 目の上の2本は、前へ上へのびて、先は前を向く。鼻の上の1本は短くて太い
const BROW_HORN = curve([
  [0.47, 0.43, 0.165, 0.128],
  [0.53, 0.6, 0.215, 0.112],
  [0.64, 0.79, 0.27, 0.094],
  [0.8, 0.96, 0.318, 0.074],
  [0.99, 1.08, 0.35, 0.052],
  [1.17, 1.145, 0.362, 0.03],
  [1.32, 1.172, 0.36, 0.009],
]);
const NOSE_HORN = curve([
  [1.06, 0.29, 0, 0.115],
  [1.105, 0.42, 0, 0.086],
  [1.155, 0.54, 0, 0.055],
  [1.2, 0.625, 0, 0.027],
  [1.225, 0.665, 0, 0.009],
]);

// ---------- えりかざり ----------
const FRILL = { base: [0.2, 0.46], up: 0.17, pc: 0.38, A: 0.88, B: 0.88 };
const FE = [-Math.cos(FRILL.up), Math.sin(FRILL.up)], FN = [Math.sin(FRILL.up), Math.cos(FRILL.up)];
const RIM_STEP = 0.232; // ふちの三角の骨（縁後頭骨）の間かく
/**
 * えりかざりの板の座標。p: 付け根から先へ、w: 横、t: 板の面からの高さ（表がプラス）、
 * edge: ふちまでの距離（中がマイナス）、rim: ふちに近いほど 1、bump: ふちの三角の骨 0〜1
 */
const FR = { p: 0, w: 0, t: 0, edge: 0, k: 0, bump: 0, th: 0 };
function frillAt(u, v, pz) {
  const x = u - FRILL.base[0], y = v - FRILL.base[1], w = pz;
  const p = x * FE[0] + y * FE[1];
  // 横へ行くほど後ろへ曲がり、先は少し反り返る
  const bend = 0.34 + 0.3 * smoothstep(0.6, -0.15, p);
  const back = Math.max(p - 0.45, 0);
  const surf = -bend * w * w + 0.16 * back * back - 0.05 * Math.cos(w * 3.2) * smoothstep(0.1, 0.5, p) * smoothstep(1.1, 0.7, p);
  const slope = Math.hypot(1, 2 * bend * w, 0.32 * back);
  // 下のほうは、ほおの骨へ向かって細くなる
  const B = FRILL.B * (1 - 0.3 * smoothstep(0.3, -0.35, p));
  const a = (p - FRILL.pc) / FRILL.A, b = w / B;
  const k0 = Math.hypot(a, b), k1 = Math.hypot(a / FRILL.A, b / B) || 1e-6;
  const ang = Math.atan2(Math.abs(b), a);
  const f = ang / RIM_STEP, near = (f - Math.round(f)) * 2;
  const bump = ang < 2.2 ? Math.pow(Math.max(Math.cos((near * Math.PI) / 2), 0), 1.25) * smoothstep(2.2, 1.75, ang) : 0;
  FR.p = p;
  FR.w = w;
  FR.t = (x * FN[0] + y * FN[1] - surf) / slope;
  FR.k = k0;
  FR.bump = bump;
  FR.edge = (k0 * (k0 - 1)) / k1 - 0.062 * bump;
  FR.th = 0.024 + 0.055 * smoothstep(0.55, -0.05, p) * smoothstep(0.95, 0.45, k0) + 0.012 * smoothstep(0.86, 0.96, k0);
}
const sdFrill = (u, v, pz) => {
  frillAt(u, v, pz);
  const a = FR.edge + 0.02, b = Math.abs(FR.t) - FR.th + 0.012;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 0.016;
};

const NOSTRIL = [1.135, 0.135, 0.13];
const BOX_HEAD = [1.75, 1.05, -1.15, 5.0, 3.75, 1.15];

/** 目と角をつける前の頭（目の場所をさがすのにも使う） */
function sdSkull(u, v, pz, az) {
  let up = UPPER.query(u, v, pz);
  if (up < 0.4) {
    // 目の上の、角の土台。目の前のふち、ほお骨のふくらみ
    up = smin(up, sdEllipsoid(u, v, az, [0.5, 0.44, 0.2], [0.17, 0.14, 0.13]), 0.1);
    up = smin(up, sdMuscle(u, v, az, [0.72, 0.36, 0.185], [0.42, 0.42, 0.335], 0.05, 0.045), 0.06);
    up = smin(up, sdEllipsoid(u, v, az, [0.36, 0.12, 0.345], [0.16, 0.16, 0.075]), 0.09);
    // 目の前のくぼみ、目の後ろのくぼみ
    up = smax(up, -sdEllipsoid(u, v, az, [0.8, 0.22, 0.255], [0.13, 0.07, 0.055]), 0.08);
    up = smax(up, -sdEllipsoid(u, v, az, [0.24, 0.32, 0.445], [0.08, 0.09, 0.05]), 0.08);
  }
  return up;
}
const EYE = makeEye((u, v, z) => sdSkull(u, v, z, z), { u: 0.51, v: 0.272, axis: [0.3, 0.06, 0.95], r: 0.057, sink: 0.012, open: 1.2, wide: 0.86 });

/** 頭の角とくちばしまでの [距離, 根もとからの割合]（色と材質を決めるのにも使う） */
const sdHorns = (u, v, pz, az) => {
  const a = u > 0.2 && v > 0.2 ? sdCurve(u, v, az, BROW_HORN) : [9, 0];
  const b = u > 0.85 && az < 0.25 ? sdCurve(u, v, pz, NOSE_HORN) : [9, 0];
  return a[0] < b[0] ? [...a, 0] : [...b, 1];
};

function sdHeadLocal(u, v, pz, az) {
  let up = sdSkull(u, v, pz, az);
  if (up < 0.5) {
    // 鼻：大きな鼻のあなと、そのまわりの肉
    up = smin(up, sdEllipsoid(u, v, az, [NOSTRIL[0] - 0.02, NOSTRIL[1] + 0.01, 0.1], [0.12, 0.09, 0.055]), 0.05);
    up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] - 0.05, NOSTRIL[1] - 0.02, NOSTRIL[2] + 0.005], [NOSTRIL[0] + 0.05, NOSTRIL[1] + 0.025, NOSTRIL[2] + 0.012], 0.026, 0.05), 0.016);
    // ほおの横へつき出た骨（頬骨の角）
    up = smin(up, sdMuscle(u, v, az, [0.42, 0.14, 0.32], [0.24, -0.16, 0.5], 0.085, 0.06), 0.08);
    up = smin(up, sdRoundCone(u, v, az, [0.285, -0.08, 0.45], [0.235, -0.185, 0.535], 0.05, 0.014), 0.03);
    // くちばしの付け根の、かすかな段
    if (u > 1.05) up -= 0.006 * smoothstep(-0.012, 0.012, u - beakLine(v)) * smoothstep(1.4, 1.3, u);
  }
  // ---- 下あご ----
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, pz);
  if (lo < 0.4) {
    lo = smin(lo, sdMuscle(ju, jv, pz, [0.35, -0.08, 0], [1.12, -0.07, 0], 0.035, 0.06), 0.02); // 舌
    lo = smin(lo, sdEllipsoid(ju, jv, az, [0.26, -0.14, 0.27], [0.18, 0.15, 0.07]), 0.08); // あごの筋肉
    if (ju > 1.0) lo -= 0.005 * smoothstep(-0.012, 0.012, ju - jawBeakLine(jv)) * smoothstep(1.32, 1.24, ju);
  }
  // 口の角より後ろは、ほおの皮でつながっている
  let d = smin(up, lo, mix(0.12, 0.008, smoothstep(0.62, 0.86, u)));
  const x = u - JOINT[0], y = v - JOINT[1], c = Math.cos(GAPE / 2), s = Math.sin(GAPE / 2);
  const mu = JOINT[0] + x * c - y * s, mv = JOINT[1] + x * s + y * c;
  d = smin(d, sdEllipsoid(mu, mv, az, [0.5, -0.03, 0.235], [0.27, 0.13, 0.055]), 0.07);

  // ---- えりかざり ----
  if (u < 0.75) {
    const f = sdFrill(u, v, pz);
    d = smin(d, f, 0.13);
    // まん中のすじと、こぶ
    if (f < 0.2 && FR.p > 0.05 && FR.p < 1.05 && az < 0.2 && FR.t > -0.02) {
      const row = 0.5 + 0.5 * Math.cos((FR.p - 0.22) * 23);
      d -= 0.03 * smoothstep(0.13, 0.0, az) * (0.45 + 0.55 * row) * smoothstep(0.05, 0.2, FR.p) * smoothstep(1.02, 0.85, FR.p);
    }
  }
  // ---- 目と角 ----
  if (u > 0.3 && u < 0.75 && v > 0.08 && v < 0.5) d = EYE.carve(d, u, v, az);
  const [h, , nose] = sdHorns(u, v, pz, az);
  return smin(d, h, nose ? 0.05 : 0.045);
}
const sdHead = (px, py, pz) => {
  const far = boxDist(px, py, pz, BOX_HEAD);
  if (far > 0.3) return far;
  return sdHeadLocal(...toHead(px, py, pz)) * HEAD.k;
};

// ============================================================
// 足：後ろ足はまっすぐな柱、前足はひじが少し外へはる
// ============================================================
const HIP = [0.0, 2.1, 0.5], KNEE = [0.42, 1.25, 0.63], ANKLE = [-0.02, 0.5, 0.57], BALL = [0.17, 0.17, 0.56];
const SHOULDER = [2.12, 1.72, 0.6], ELBOW = [1.8, 1.16, 0.78], WRIST = [1.98, 0.43, 0.67], PALM = [2.08, 0.16, 0.67];

/** 指：[向き, 付け根から先までの長さ, 太さ, ひづめがあるか] */
const digits = (c, list) => list.map(([ang, len, r, hoof]) => {
  const dir = [Math.cos(ang), 0, Math.sin(ang)];
  const a = [c[0] + 0.05 * dir[0], 0.12, c[2] + 0.07 * dir[2]], b = [c[0] + len * dir[0], 0.072, c[2] + len * dir[2]];
  return { ang, dir, a, b, r, hoof };
});
const HIND = digits(BALL, [[0.08, 0.27, 0.085, 1], [-0.52, 0.25, 0.08, 1], [0.66, 0.245, 0.078, 1], [1.28, 0.2, 0.066, 1]]);
const FORE = digits(PALM, [[0.12, 0.21, 0.07, 1], [-0.55, 0.2, 0.068, 1], [0.8, 0.195, 0.066, 1], [1.5, 0.165, 0.05, 0], [-1.3, 0.13, 0.05, 0]]);

const sdPaw = (px, py, az, c, list, pad) => {
  let d = sdEllipsoid(px, py, az, [c[0] - 0.05, 0.09, c[2]], [pad, 0.11, pad * 0.9]);
  for (const { a, b, r } of list) {
    d = smin(d, sdRoundCone(px, py, az, a, b, r * 1.12, r), 0.045);
    d = smin(d, sdEllipsoid(px, py, az, [b[0], 0.05, b[2]], [r * 1.05, 0.05, r * 1.05]), 0.03);
  }
  return d;
};
/** ひづめ：指の先を前からつつむ、まるい板 */
const sdHooves = (px, py, az) => {
  if (py > 0.25) return 9;
  let d = 9;
  for (const { dir, b, r, hoof } of px > 1.2 ? FORE : HIND) {
    if (!hoof) continue;
    const x = px - b[0], z = az - b[2], f = x * dir[0] + z * dir[2], s = -x * dir[2] + z * dir[0];
    d = Math.min(d, smax(sdEllipsoid(f, py, s, [r * 0.42, 0.034, 0], [r * 0.98, r * 1.05, r * 1.02]), -(f - r * 0.18 + 0.35 * (py - 0.05)), 0.012));
  }
  return d;
};

const BOX_HIND = [-0.95, -0.02, 0.0, 0.95, 2.75, 1.05];
function sdHind(px, py, az) {
  const far = boxDist(px, py, az, BOX_HIND);
  if (far > 0.5) return far;
  let d = 9;
  if (py > 0.8) {
    d = flatCone(px, py, az, [0.0, 2.06, 0.5], [0.38, 1.34, 0.58], 0.62, 0.33, 0.66);
    d = smin(d, sdEllipsoid(px, py, az, [0.1, 1.86, 0.71], [0.45, 0.6, 0.2]), 0.12);
    d = smin(d, sdMuscle(px, py, az, [0.36, 2.55, 0.57], [0.57, 1.18, 0.66], 0.25, 0.18), 0.08);
    d = smin(d, sdMuscle(px, py, az, [-0.7, 2.28, 0.46], [0.18, 1.0, 0.61], 0.26, 0.18), 0.09);
    d = smin(d, sdEllipsoid(px, py, az, [KNEE[0] + 0.07, KNEE[1], 0.64], [0.17, 0.22, 0.185]), 0.08);
  }
  if (py < 1.55) {
    d = smin(d, sdRoundCone(px, py, az, [KNEE[0] - 0.03, KNEE[1] - 0.05, KNEE[2]], [ANKLE[0] + 0.02, ANKLE[1], ANKLE[2]], 0.225, 0.165), 0.08);
    d = smin(d, sdMuscle(px, py, az, [0.3, 1.42, 0.67], [-0.03, 0.56, 0.58], 0.21, 0.175), 0.06);
    d = smin(d, sdMuscle(px, py, az, [0.51, 1.24, 0.67], [0.07, 0.52, 0.58], 0.12, 0.12), 0.06);
    d = smin(d, sdEllipsoid(px, py, az, [ANKLE[0], ANKLE[1] - 0.02, ANKLE[2]], [0.17, 0.15, 0.172]), 0.07);
    d = smin(d, sdRoundCone(px, py, az, [ANKLE[0], ANKLE[1] - 0.04, ANKLE[2]], [BALL[0] - 0.05, 0.17, BALL[2]], 0.165, 0.19), 0.07);
  }
  if (py < 0.5) d = smin(d, sdPaw(px, py, az, BALL, HIND, 0.24), 0.06);
  return d;
}
const BOX_FORE = [1.1, -0.02, 0.15, 2.55, 2.6, 1.12];
function sdFore(px, py, az) {
  const far = boxDist(px, py, az, BOX_FORE);
  if (far > 0.5) return far;
  let d = 9;
  if (py > 0.75) {
    d = sdRoundCone(px, py, az, SHOULDER, ELBOW, 0.26, 0.185);
    d = smin(d, sdEllipsoid(px, py, az, [2.06, 1.72, 0.67], [0.3, 0.38, 0.19]), 0.1);
    d = smin(d, sdMuscle(px, py, az, [1.58, 2.08, 0.66], [1.76, 1.06, 0.79], 0.22, 0.16), 0.09);
    d = smin(d, sdMuscle(px, py, az, [2.2, 1.75, 0.64], [1.94, 1.08, 0.77], 0.14, 0.13), 0.06);
    d = smin(d, sdEllipsoid(px, py, az, [1.7, 1.17, 0.79], [0.1, 0.13, 0.1]), 0.06);
  }
  if (py < 1.5) {
    d = smin(d, sdRoundCone(px, py, az, ELBOW, WRIST, 0.19, 0.142), 0.07);
    d = smin(d, sdMuscle(px, py, az, [1.88, 1.28, 0.81], [1.98, 0.56, 0.69], 0.16, 0.14), 0.05);
    d = smin(d, sdMuscle(px, py, az, [1.74, 1.18, 0.76], [1.9, 0.52, 0.67], 0.11, 0.12), 0.05);
    d = smin(d, sdEllipsoid(px, py, az, [WRIST[0], WRIST[1], WRIST[2]], [0.153, 0.135, 0.153]), 0.06);
    d = smin(d, sdRoundCone(px, py, az, [WRIST[0], WRIST[1] - 0.05, WRIST[2]], [PALM[0] - 0.03, 0.15, PALM[2]], 0.146, 0.168), 0.06);
  }
  if (py < 0.45) d = smin(d, sdPaw(px, py, az, PALM, FORE, 0.205), 0.05);
  return d;
}

// ============================================================
// 全体
// ============================================================
export function sdBase(px, py, pz) {
  const az = Math.abs(pz);
  let d = sdBody(px, py, pz, az);
  d = smin(d, sdHead(px, py, pz), 0.12);
  d = smin(d, sdHind(px, py, az), mix(0.08, 0.28, smoothstep(2.0, 2.5, py)));
  if (px > 0.3 && px < 1.0 && py > 0.9 && py < 2.2) d = smin(d, sdMuscle(px, py, az, [0.72, 1.95, 0.64], [0.62, 1.2, 0.56], 0.1, 0.1), 0.12); // わき腹からひざへの皮
  d = smin(d, sdFore(px, py, az), mix(0.07, 0.2, smoothstep(1.7, 2.3, py)));
  d = smin(d, sdHooves(px, py, az), 0.008);
  return smax(d, 0.004 - py, 0.02);
}

/** 皮ふの凹凸（外向きがプラス） */
function detail(px, py, pz, d) {
  if (d > 0.05 || d < -0.05) return 0;
  const az = Math.abs(pz);
  const [u, v, hz, ha] = toHead(px, py, pz);
  let h = 0;
  // ---- 角：根もとの輪と、たてのすじ ----
  const nearHead = boxDist(px, py, pz, BOX_HEAD) <= 0;
  const [hd, ht] = nearHead ? sdHorns(u, v, hz, ha) : [9, 0];
  if (hd < d + 0.012) {
    const g = fbm3(u * 6 + 4, v * 6, pz * 6, 2);
    h += 0.0035 * Math.sin(ht * 95 + 5 * g) * smoothstep(0.45, 0.08, ht);
    h += 0.0045 * (fbm3(u * 26 - v * 9, v * 9 - u * 5, pz * 34, 2) - 0.5) * smoothstep(1, 0.5, ht);
    return h * smoothstep(0.012, 0.0, hd - d);
  }
  const face = nearHead ? smoothstep(-0.05, 0.2, u) : 0;
  // ---- えりかざり ----
  let frill = 0;
  if (nearHead && u < 0.5) {
    const f = sdFrill(u, v, hz);
    frill = smoothstep(0.05, 0.0, f - d) * smoothstep(0.0, 0.2, FR.p);
    if (frill > 0) {
      const { p, w, t, k, bump } = FR;
      // 表は、放射状に走る血管のみぞと、大小のうろこ
      const ang = Math.atan2(w, p + 0.5), rad = Math.hypot(w, p + 0.5);
      if (t > 0) h -= frill * 0.0075 * crease(ang * 1.1 + 0.05 * noise3(p * 4, w * 4, 2), rad, 0.085, 0.75, 71, 0.13) * smoothstep(0.98, 0.8, k);
      const [f1, f2, id] = worley3(px * 11, py * 11, pz * 11, 13);
      h += frill * (0.0055 * smoothstep(0.02, 0.25, f2 - f1) + 0.007 * (id > 0.7 ? smoothstep(0.3, 0.1, f1) : 0)) * (1 - 0.8 * bump * smoothstep(0.9, 1.0, k));
      h += frill * 0.012 * (fbm3(px * 4, py * 4, pz * 4, 3) - 0.5);
    }
  }
  const head = Math.max(face, frill);
  const foot = 1 - smoothstep(0.3, 0.75, py);
  h += 0.022 * (fbm3(px * 1.6, py * 1.6, pz * 1.6 + 4, 3) - 0.5) * (1 - head) * (1 - foot);
  h += 0.008 * (fbm3(px * 6, py * 6, pz * 6, 3) - 0.5) * (1 - 0.4 * head);

  const db = BODY.query(px, py, pz);
  const s = BODY.s, a = BODY.a / Math.PI, around = BODY.a * BODY.r * Math.sign(pz || 1);
  const w = (1 - smoothstep(0.03, 0.14, db - d)) * (1 - head);
  if (w > 0) {
    const warp = 0.1 * (fbm3(px * 2.1, py * 2.1, pz * 2.1, 2) - 0.5);
    // 首と肩のあいだ：深い、たてのしわ
    const neck = smoothstep(1.95, 2.45, px) * w;
    if (neck > 0) h -= neck * (0.019 * crease(s + warp, around, 0.1, 0.5, 3) + 0.005 * crease(s + warp * 1.4, around, 0.042, 0.22, 9, 0.2));
    // あばら
    const rib = smoothstep(0.55, 0.85, px) * smoothstep(1.75, 1.35, px) * smoothstep(1.25, 1.6, py) * smoothstep(2.65, 2.3, py) * w;
    if (rib > 0) h += 0.0055 * rib * Math.sin((px + (py - 1.8) * 0.2) * 24 + 2.2 * noise3(px * 2, py * 2, 5));
    // おなかと、しっぽの輪
    const belly = smoothstep(0.58, 0.8, a) * smoothstep(-0.1, 0.4, px) * smoothstep(2.2, 1.8, px) * w;
    if (belly > 0) h -= belly * 0.01 * crease(s + warp, around, 0.12, 0.55, 21);
    const tail = smoothstep(-0.6, -1.2, px) * w;
    if (tail > 0) h -= tail * 0.007 * crease(s + warp * 0.6, around, 0.11, 0.45, 31);
    // 背すじのこぶ
    const ridge = smoothstep(0.15, 0.03, az) * smoothstep(0.3, 0.1, a) * smoothstep(2.3, 1.7, px) * w;
    if (ridge > 0) h += ridge * 0.013 * smoothstep(0.3, 0.75, noise3(px * 7, 1.5, 2.5));
    // 皮ふの化石にある、まん中がとがった大きなうろこ（まわりを中くらいのうろこがかこむ）
    const back = smoothstep(0.78, 0.5, a) * w * (1 - 0.7 * neck);
    if (back > 0) {
      const [f1, , id] = worley3(px * 3.4, py * 3.4, pz * 3.4, 5);
      if (id > 0.25) h += back * (0.011 * smoothstep(0.24, 0.17, f1) + 0.012 * smoothstep(0.1, 0.0, f1));
      const [g1, g2] = worley3(px * 13, py * 13, pz * 13, 17);
      h += back * 0.0045 * smoothstep(0.02, 0.24, g2 - g1);
    }
  }
  // 足のしわ：ひざ・足首・ひじ・手首・足の付け根
  const joint = (c, r, k, sa, sb, seed) => {
    const q = smoothstep(r, r * 0.3, Math.hypot(px - c[0], (py - c[1]) * 0.9, (az - c[2]) * 0.65));
    return q > 0 ? q * k * crease(py + 0.3 * (px - c[0]) + 0.03 * noise3(px * 6, py * 6, pz * 6), pz + px * 0.6, sa, sb, seed) : 0;
  };
  if (head < 1 && py < 1.8) {
    h -= joint(KNEE, 0.4, 0.014, 0.07, 0.3, 41) + joint(ANKLE, 0.32, 0.012, 0.05, 0.22, 43) + joint(ELBOW, 0.34, 0.013, 0.06, 0.26, 45) + joint(WRIST, 0.28, 0.011, 0.045, 0.2, 47);
    const col = smoothstep(0.2, 0.3, py) * smoothstep(1.0, 0.7, py);
    if (col > 0) h -= col * 0.0055 * crease(py + 0.04 * noise3(px * 5, py * 5, pz * 5), Math.atan2(az - 0.6, px - (px > 1 ? 1.98 : 0.05)) * 0.14, 0.04, 0.17, 49);
  }
  const pit = smoothstep(0.45, 0.75, px) * smoothstep(1.05, 0.8, px) * smoothstep(1.1, 1.4, py) * smoothstep(2.2, 1.8, py) * smoothstep(0.4, 0.6, az);
  if (pit > 0) h -= pit * 0.015 * crease(px + 0.15 * (py - 1.6), py, 0.08, 0.5, 51);
  const arm = smoothstep(2.15, 2.35, px) * smoothstep(2.75, 2.5, px) * smoothstep(1.2, 1.4, py) * smoothstep(2.3, 2.0, py) * (1 - head);
  if (arm > 0) h -= arm * 0.013 * crease(px - 0.25 * (py - 1.7), py, 0.075, 0.45, 53);

  // ---- 顔 ----
  if (face > 0) {
    const [ju, jv] = toJaw(u, v);
    const beak = Math.max(smoothstep(-0.02, 0.01, u - beakLine(v)) * (v > -0.13 - 0.15 * (u - 1.2) ? 1 : 0), jv < -0.03 ? smoothstep(-0.02, 0.01, ju - jawBeakLine(jv)) : 0);
    if (beak > 0) h += beak * 0.003 * (fbm3(u * 14, v * 30, pz * 30, 2) - 0.5);
    const k = face * (1 - beak) * (1 - 0.7 * frill);
    h += k * 0.011 * (fbm3(px * 10 + 3, py * 10, pz * 10, 3) - 0.5);
    const [f1, f2, id] = worley3(px * 21, py * 21, pz * 21, 11);
    h += k * (0.0052 * smoothstep(0.02, 0.24, f2 - f1) + 0.005 * (id - 0.5)) * smoothstep(-0.02, 0.06, Math.hypot(...EYE.local(u, v, ha)) - 0.06);
    // 目のまわりの、輪になったしわ
    const [ex, ey, ez] = EYE.local(u, v, ha);
    const er = Math.hypot(ex, ey * 1.1, ez * 0.6);
    const lids = smoothstep(0.045, 0.055, er) * smoothstep(0.17, 0.09, er);
    if (lids > 0) h -= lids * 0.0065 * crease(er + 0.008 * noise3(px * 25, py * 25, pz * 25), Math.atan2(ey, ex) * 0.085, 0.017, 0.08, 61, 0.22);
    // ほおのしわ
    const cheek = smoothstep(0.9, 0.65, u) * smoothstep(0.15, 0.35, u) * smoothstep(0.16, 0.0, v);
    if (cheek > 0) h -= k * cheek * 0.012 * crease(u + 0.25 * v + 0.02 * noise3(px * 7, py * 7, pz * 7), v + pz * 0.5, 0.06, 0.28, 63);
  }
  return h;
}

export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.05 || d < -0.05) return d;
  if (py < 0.25 && sdHooves(px, py, Math.abs(pz)) < d + 0.004) return d;
  return d - detail(px, py, pz, d);
}

// ============================================================
// 色（sRGB 0〜1）と、材質の値
// ============================================================
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const PAL = {
  back: [0.235, 0.165, 0.112],
  flank: [0.43, 0.305, 0.195],
  belly: [0.6, 0.5, 0.375],
  band: [0.15, 0.105, 0.08],
  rust: [0.5, 0.255, 0.125],
  face: [0.4, 0.29, 0.195],
  foot: [0.3, 0.245, 0.195],
  hoof: [0.2, 0.17, 0.145],
  frill: [0.47, 0.285, 0.165],
  frillDark: [0.14, 0.09, 0.07],
  frillLight: [0.68, 0.54, 0.37],
  hornRoot: [0.31, 0.25, 0.19],
  horn: [0.6, 0.51, 0.385],
  hornTip: [0.23, 0.185, 0.15],
  beak: [0.215, 0.18, 0.15],
  gum: [0.42, 0.22, 0.2],
  tongue: [0.55, 0.33, 0.31],
  throat: [0.15, 0.07, 0.065],
  lid: [0.16, 0.12, 0.095],
};

/** 頂点の色と材質。{ rgb, wet: ぬれたつや, scale: うろこの強さ, wrinkle: 細かいしわの強さ } */
export function paint([px, py, pz], [nx, ny]) {
  const az = Math.abs(pz);
  if (sdHooves(px, py, az) < 0.006) return { rgb: lerp3(PAL.hoof, [0.4, 0.34, 0.27], 0.4 * fbm3(px * 24, py * 8, pz * 24, 2)), wet: 0.2, scale: 0, wrinkle: 0.12 };
  const [u, v, hz, ha] = toHead(px, py, pz);
  const nearHead = boxDist(px, py, pz, BOX_HEAD) <= 0;
  const n1 = fbm3(px * 0.9, py * 0.9, pz * 0.9 + 9, 3);
  const n2 = fbm3(px * 3.1 + 5, py * 3.1, pz * 3.1, 4);
  const n3 = fbm3(px * 11, py * 11 + 3, pz * 11, 3);

  // ---- 角 ----
  if (nearHead) {
    const [hd, ht] = sdHorns(u, v, hz, ha);
    if (hd < 0.012 && ht > 0.06) {
      const streak = fbm3(u * 24 - v * 8, v * 8, pz * 40, 3);
      let c = lerp3(PAL.hornRoot, PAL.horn, smoothstep(0.08, 0.38, ht + 0.12 * (n2 - 0.5)));
      c = lerp3(c, PAL.hornTip, smoothstep(0.62, 0.98, ht + 0.16 * (streak - 0.5)));
      c = mul3(c, 0.7 + 0.6 * streak);
      return { rgb: c, wet: 0.16 + 0.14 * smoothstep(0.5, 1, ht), scale: 0, wrinkle: 0.2 * smoothstep(0.5, 0.1, ht) };
    }
  }
  const foot = 1 - smoothstep(0.3, 1.0, py);

  // ---- 胴：背中は暗く、おなかは明るい。背中からわき腹へ、ちぎれた帯 ----
  BODY.query(px, py, pz);
  const a = BODY.a / Math.PI + 0.16 * (n1 - 0.5) + 0.07 * (n2 - 0.5), s = BODY.s;
  let c = lerp3(PAL.back, PAL.flank, smoothstep(0.14, 0.4, a));
  c = lerp3(c, PAL.belly, smoothstep(0.62, 0.86, a) * (1 - foot));
  c = lerp3(c, PAL.rust, 0.42 * smoothstep(0.46, 0.7, fbm3(px * 0.7 + 20, py * 0.7, pz * 0.7, 3)) * smoothstep(0.75, 0.45, a));
  const bw = s * 1.9 + 2.4 * (fbm3(px * 0.8, py * 1.6, pz * 0.8 + 3, 4) - 0.5) - 0.7 * a;
  const bands = 1 - smoothstep(0.1, 0.32, Math.abs(bw - Math.floor(bw) - 0.5) + 0.5 * (n2 - 0.5));
  const broken = smoothstep(0.34, 0.62, fbm3(px * 1.9 + 31, py * 1.9, pz * 1.9, 3));
  c = lerp3(c, PAL.band, 0.8 * clamp(bands * (smoothstep(0.62, 0.2, a) + 0.35 * smoothstep(-0.8, -2.2, px)) * mix(0.45, 1.25, broken), 0, 1) * (1 - foot));
  // 大きなうろこは、少し明るい
  const [f1, , id] = worley3(px * 3.4, py * 3.4, pz * 3.4, 5);
  if (id > 0.25) c = lerp3(c, mul3(PAL.belly, 0.85), 0.34 * smoothstep(0.24, 0.15, f1) * smoothstep(0.85, 0.6, a) * (1 - foot));
  // 足：下へいくほど灰色がかる
  c = lerp3(c, PAL.foot, 0.85 * (1 - smoothstep(0.35, 1.35, py + 0.3 * (n1 - 0.5))));

  let wet = 0, scale = 1, head = 0;
  if (nearHead) {
    // ---- えりかざり：さび色の地に、暗いふちどりの明るい斑。仲間や敵に見せる模様 ----
    const f = sdFrill(u, v, hz), { p, w, t, k, bump } = FR;
    const on = smoothstep(0.06, 0.01, f) * smoothstep(-0.05, 0.18, p);
    const face = smoothstep(-0.02, 0.2, u) * (1 - on);
    head = Math.max(face, on);
    if (on > 0) {
      const wp = p + 0.1 * (n2 - 0.5), ww = Math.abs(w) + 0.1 * (fbm3(px * 3 + 40, py * 3, pz * 3, 3) - 0.5);
      let q = lerp3(PAL.frill, PAL.rust, smoothstep(0.35, 0.65, n1));
      // 左右の大きな目玉もよう
      const spot = Math.hypot(wp - 0.64, (ww - 0.4) * 1.1) + 0.09 * (fbm3(px * 4.5 + 7, py * 4.5, pz * 4.5, 3) - 0.5) + 0.05 * (n3 - 0.5);
      q = lerp3(q, PAL.frillLight, 0.62 * smoothstep(0.3, 0.22, spot));
      q = lerp3(q, PAL.frillDark, 0.88 * smoothstep(0.2, 0.135, spot));
      
      // ふちは暗い帯、三角の骨は明るい
      const kk = k + 0.07 * (n2 - 0.5);
      q = lerp3(q, PAL.frillDark, 0.85 * smoothstep(0.76, 0.84, kk) * smoothstep(0.97, 0.92, kk));
      q = lerp3(q, PAL.frillLight, 0.8 * smoothstep(0.95, 1.0, k) * smoothstep(0.15, 0.5, bump));
      q = lerp3(q, PAL.frillDark, 0.5 * smoothstep(0.55, 0.7, fbm3(px * 5 + 8, py * 5, pz * 5, 3)));
      if (t < 0) q = lerp3(q, PAL.flank, 0.75 * smoothstep(0.0, -0.02, t)); // 裏は体の色
      c = lerp3(c, q, on);
    }
    if (face > 0) {
      const [ju, jv] = toJaw(u, v);
      let q = lerp3(PAL.face, PAL.back, 0.8 * smoothstep(0.3, 0.46, v + 0.1 * (n2 - 0.5)));
      q = lerp3(q, PAL.belly, 0.7 * smoothstep(-0.12, -0.28, jv));
      q = lerp3(q, PAL.rust, 0.6 * smoothstep(0.2, 0.05, Math.hypot(u - 0.42, (v - 0.14) * 1.2)) + 0.4 * smoothstep(0.9, 1.1, u) * smoothstep(0.1, 0.25, v));
      q = lerp3(q, PAL.band, 0.5 * smoothstep(0.54, 0.68, fbm3(px * 5.5 + 8, py * 5.5, pz * 5.5, 3)));
      // 目から鼻へ走る、暗いすじ
      q = lerp3(q, PAL.band, 0.55 * smoothstep(0.07, 0.03, Math.abs(v - 0.26 + 0.12 * (u - 0.5)) + 0.05 * (n2 - 0.5)) * smoothstep(0.5, 0.58, u) * smoothstep(1.0, 0.85, u));
      q = lerp3(q, PAL.lid, 0.6 * smoothstep(0.08, 0.05, Math.hypot(...EYE.local(u, v, ha))));
      // くちばし
      const upper = v > toMouth(u);
      const beak = upper ? smoothstep(-0.008, 0.008, u - beakLine(v)) : smoothstep(-0.008, 0.008, ju - jawBeakLine(jv));
      if (beak > 0) {
        const st = fbm3(u * 9, v * 34, pz * 34, 3);
        q = lerp3(q, lerp3(PAL.beak, PAL.horn, 0.28 * smoothstep(0.42, 0.7, st) + 0.3 * smoothstep(1.32, 1.45, u)), beak);
        scale = 1 - beak;
        wet = 0.2 * beak;
      }
      // 鼻のあなの奥、口の中
      q = lerp3(q, [0.05, 0.035, 0.03], smoothstep(0.045, 0.02, Math.hypot((u - NOSTRIL[0]) * 0.62, v - NOSTRIL[1], (ha - NOSTRIL[2] + 0.03) * 0.6)) * smoothstep(0.02, 0.0, ha - NOSTRIL[2]));
      const inside = mouthInside(u, v, ha, upper);
      if (inside > 0) {
        const tongue = !upper && ha < 0.07 && ju > 0.4 && ju < 1.12 ? 1 : 0;
        let m = mul3(lerp3(PAL.gum, PAL.tongue, tongue), 0.75 + 0.45 * fbm3(px * 14, py * 14, pz * 14, 3));
        m = lerp3(PAL.throat, m, smoothstep(0.55, 0.95, u));
        q = lerp3(q, m, inside);
        wet = Math.max(wet, 0.8 * inside);
        scale *= 1 - inside;
      }
      const er = Math.hypot(...EYE.local(u, v, ha));
      if (er < EYE.r + 0.01) wet = Math.max(wet, 0.5 * smoothstep(EYE.r + 0.01, EYE.r + 0.004, er));
      c = lerp3(c, q, face);
    }
  }
  c = mul3(c, 0.82 + 0.3 * n3 + 0.12 * (n2 - 0.5));
  const wrinkle = clamp(0.6 + 0.6 * (n1 - 0.5) + 0.35 * smoothstep(0.55, 0.8, a) - 0.45 * head, 0, 1) * scale;
  return { rgb: c, wet, scale: scale * (1 - 0.2 * smoothstep(0.6, 0.85, a) * (1 - head)), wrinkle };
}
/** 上あごと下あごの、まん中の線の高さ */
function toMouth(u) {
  return JOINT[1] - Math.tan(GAPE / 2) * (u - JOINT[0]) + 0.03;
}
function mouthInside(u, v, az, upper) {
  if (u < 0.6) return 0;
  if (upper) {
    if (u > 1.44) return 0;
    const [lz, lv] = UPPER.point(6, u);
    return smoothstep(0.0, -0.015, az - lz) * smoothstep(0.03, 0.0, v - lv - 0.03) * (UPPER.query(u, v, az) < 0.04 ? 1 : 0);
  }
  const [ju, jv] = toJaw(u, v);
  if (ju > 1.35) return 0;
  const [lz, lv] = LOWER.point(2, clamp(ju, 0.05, 1.35));
  return smoothstep(0.0, -0.015, az - lz) * smoothstep(-0.06, -0.03, jv - lv);
}

// ============================================================
// 骨と重み
// ============================================================
const SPINE = [
  ["hips", [0.0, 2.35]],
  ["spine1", [0.65, 2.3]],
  ["spine2", [1.35, 2.2]],
  ["neck1", [2.05, 2.05]],
  ["neck2", [2.4, 2.03]],
  ["neck3", [2.68, 2.05]],
  ["head", [2.95, 2.12]],
];
const TAILS = [
  ["tail1", [-0.65, 2.15]],
  ["tail2", [-1.15, 2.02]],
  ["tail3", [-1.65, 1.85]],
  ["tail4", [-2.15, 1.66]],
  ["tail5", [-2.6, 1.51]],
  ["tail6", [-3.05, 1.41]],
];
const TOE_TIP = [0.45, 0.06, 0.58], FINGER_TIP = [2.3, 0.06, 0.69];
const limb = (names, root, pts, sgn, tag) => names.map((n, i) => [`${n}.${tag}`, i ? `${names[i - 1]}.${tag}` : root, [pts[i][0], pts[i][1], sgn * pts[i][2]], [pts[i + 1][0], pts[i + 1][1], sgn * pts[i + 1][2]]]);
const LEG = [HIP, KNEE, ANKLE, BALL, TOE_TIP], ARM = [SHOULDER, ELBOW, WRIST, PALM, FINGER_TIP];
/** [名前, 親, 始まり, 終わり] */
export const BONES = [
  ...SPINE.map(([n, p], i) => [n, i ? SPINE[i - 1][0] : null, [...p, 0], i < SPINE.length - 1 ? [...SPINE[i + 1][1], 0] : fromHead(1.42, 0)]),
  ["jaw", "head", fromHead(...JOINT), fromJaw(1.34, -0.1)],
  ...TAILS.map(([n, p], i) => [n, i ? TAILS[i - 1][0] : "hips", [...p, 0], i < TAILS.length - 1 ? [...TAILS[i + 1][1], 0] : [-3.6, 1.31, 0]]),
  ...[[1, "R"], [-1, "L"]].flatMap(([sgn, tag]) => [
    ...limb(["thigh", "shin", "foot", "toe"], "hips", LEG, sgn, tag),
    ...limb(["upperArm", "forearm", "hand", "finger"], "spine2", ARM, sgn, tag),
  ]),
];
const CHAIN = [...TAILS].reverse().concat(SPINE).map(([n, [x, y]]) => {
  BODY.query(x, y, 0);
  return { n, s: BODY.s };
});

/** 頂点の重み。Map(骨の名前 → 重み) */
export function skin(px, py, pz) {
  const az = Math.abs(pz), tag = pz >= 0 ? "R" : "L", p = [px, py, az];
  const out = new Map();
  const add = (n, w) => w > 1e-4 && out.set(n, (out.get(n) ?? 0) + w);
  const dBody = sdBody(px, py, pz, az), dHead = sdHead(px, py, pz), hoof = sdHooves(px, py, az);
  const dHind = Math.min(sdHind(px, py, az), px < 1.2 ? hoof : 9), dFore = Math.min(sdFore(px, py, az), px > 1.2 ? hoof : 9);
  const share = (d, o, k) => 1 / (1 + Math.exp(clamp((d - o) / k, -40, 40)));
  const [u, v, , ha] = toHead(px, py, pz);
  const head = share(dHead, dBody, 0.035) * smoothstep(0.12, 0.05, dHead) * (dBody > 0.1 ? 1 : smoothstep(-0.35, 0.05, u));
  // 遠くの部品までの距離は箱までの粗い値なので、すぐ近くの部品だけを数える
  const fore = (1 - head) * share(dFore, dBody, 0.05) * smoothstep(0.14, 0.05, dFore), hind = (1 - head) * (1 - fore) * share(dHind, dBody, 0.05) * smoothstep(0.14, 0.05, dHind);
  const body = Math.max(0, 1 - head - fore - hind);

  const leg = (w, names, [A, B, C, D], root, widths) => {
    const k1 = jointBlend(p, B, A, C, widths[0]), k2 = jointBlend(p, C, B, D, widths[1]);
    const k3 = smoothstep(-0.08, 0.1, px - D[0] - 0.35 * (py - D[1]));
    add(`${names[3]}.${tag}`, w * k1 * k2 * k3);
    add(`${names[2]}.${tag}`, w * k1 * k2 * (1 - k3));
    add(`${names[1]}.${tag}`, w * k1 * (1 - k2));
    add(`${names[0]}.${tag}`, w * (1 - k1) * root);
    return w * (1 - k1) * (1 - root);
  };
  if (hind > 0) add("hips", leg(hind, ["thigh", "shin", "foot", "toe"], LEG, smoothstep(-0.5, 0.42, (px - HIP[0]) * 0.44 + (HIP[1] - py) * 0.9), [0.22, 0.13]));
  let trunk = body;
  if (fore > 0) trunk += leg(fore, ["upperArm", "forearm", "hand", "finger"], ARM, smoothstep(-0.38, 0.3, (SHOULDER[0] - px) * 0.3 + (SHOULDER[1] - py) * 0.95), [0.17, 0.11]);
  if (head > 0) {
    const [ju, jv] = toJaw(u, v);
    const ang = Math.atan2(v - JOINT[1], Math.max(u - JOINT[0], 0.02)) + GAPE / 2;
    const jaw = ju > -0.05 && jv > -0.5 && u < 1.45 && ha < 0.4 ? smoothstep(0.07, -0.07, ang) * smoothstep(0.05, 0.3, ju) : 0;
    add("jaw", head * jaw);
    add("head", head * (1 - jaw));
  }
  if (trunk > 0) {
    BODY.query(px, py, pz);
    for (const [n, w] of chainWeights(CHAIN, BODY.s)) add(n, trunk * w);
  }
  return out;
}

/** 歯は、ほおの皮に隠れて外からは見えない */
export const TEETH = [];
export const EYES = [1, -1].map((s) => {
  const flip = ([a, b, c]) => [a, b, s * c];
  return { center: flip(fromHead(...EYE.c)), axis: flip(dirFromHead(EYE.axis)), up: flip(dirFromHead(EYE.up)), radius: EYE.r * HEAD.k };
});

/** 細かさのちがう範囲。slack は、粗く測ったときに表面の近くとみなす広さ（目や、えりかざりの裏に穴があかないように広くする） */
export const REGIONS = [
  { name: "face", min: [3.15, 1.05, -0.68], max: [5.0, 3.2, 0.68], h: 0.008, slack: 3 },
  { name: "frill", min: [1.85, 1.6, -1.12], max: [3.75, 3.72, 1.12], h: 0.0105, slack: 3 },
  { name: "feet", min: [-0.42, -0.03, -1.08], max: [2.5, 0.55, 1.08], h: 0.0095 },
  { name: "body", min: [-3.66, 0.4, -1.12], max: [3.5, 3.05, 1.12], h: 0.0135 },
];
