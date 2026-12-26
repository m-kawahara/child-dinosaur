// リアルなステゴサウルスの形・色・骨。背中の板は互いちがいに2列、しっぽの先にトゲが4本。
// 全長およそ 7 m、腰の高さ 2.6 m（板をのぞく）。後ろ足が長く、頭は小さくて低い。
// 座標: x が前（頭の向き）、y が上、z が右。地面が y=0。単位はメートル。
import { boxDist, clamp, mix, norm3, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { crease, curve, flatCone, makeEye, rand, sdCurve } from "./parts.mjs";
import { digits, faceRelief, headFrame, hideColor, hideRelief, lerp3, lowerLoft, mul3, quadBones, quadSkin, sdHoofList, sdPaw, spineChain, upperLoft } from "./quad.mjs";
import { bodyLoft, fbm3, noise3, sdMuscle } from "./shape-lib.mjs";

// ============================================================
// 胴・首・しっぽ：腰がいちばん高い弓なりの背中
// ============================================================
const BODY = bodyLoft([
  [-3.75, 1.74, -3.75, 1.7, 0.025, 0.5, 2, 2],
  [-3.35, 1.8, -3.35, 1.64, 0.07, 0.5, 2, 2],
  [-2.8, 1.87, -2.8, 1.61, 0.115, 0.5, 1.95, 2],
  [-2.2, 1.98, -2.2, 1.58, 0.17, 0.5, 1.85, 2],
  [-1.6, 2.13, -1.6, 1.53, 0.24, 0.49, 1.85, 2.05],
  [-1.0, 2.34, -1.0, 1.43, 0.34, 0.47, 1.85, 2.1],
  [-0.5, 2.5, -0.5, 1.28, 0.45, 0.46, 1.85, 2.1],
  [0.0, 2.59, 0.0, 1.1, 0.55, 0.45, 1.85, 2.15],
  [0.4, 2.57, 0.4, 0.95, 0.63, 0.44, 1.85, 2.2],
  [0.8, 2.46, 0.83, 0.84, 0.68, 0.44, 1.9, 2.2],
  [1.2, 2.26, 1.28, 0.79, 0.65, 0.45, 1.9, 2.2],
  [1.55, 2.03, 1.68, 0.79, 0.56, 0.46, 1.95, 2.15],
  [1.85, 1.8, 2.02, 0.84, 0.43, 0.48, 2, 2.1],
  [2.1, 1.62, 2.3, 0.91, 0.32, 0.5, 2, 2],
  [2.35, 1.49, 2.54, 0.97, 0.24, 0.5, 2, 2],
  [2.6, 1.4, 2.76, 1.01, 0.19, 0.5, 2, 2],
  [2.85, 1.34, 2.97, 1.03, 0.16, 0.5, 2, 2],
  [3.08, 1.3, 3.17, 1.04, 0.145, 0.5, 2, 2],
]);
const BOX_BODY = [-3.8, 0.74, -0.8, 3.25, 2.65, 0.8];

function sdBody(px, py, pz, az) {
  const far = boxDist(px, py, pz, BOX_BODY);
  if (far > 0.6) return far;
  let d = BODY.query(px, py, pz);
  if (d > 0.5) return d;
  if (px < 0.9) {
    d = smin(d, sdMuscle(px, py, az, [-0.7, 2.3, 0.24], [0.7, 2.36, 0.33], 0.12, 0.12), 0.13);
    if (px < 0.5) d = smin(d, sdMuscle(px, py, az, [-1.8, 1.79, 0.13], [0.1, 1.58, 0.34], 0.26, 0.17), 0.18);
  }
  if (px > 0.7) {
    d = smin(d, sdMuscle(px, py, az, [0.95, 1.9, 0.45], [1.75, 1.16, 0.47], 0.2, 0.11), 0.12);
    d = smin(d, sdEllipsoid(px, py, az, [1.78, 1.08, 0.3], [0.34, 0.3, 0.18]), 0.2);
    d = smin(d, sdMuscle(px, py, az, [1.4, 1.72, 0.2], [2.9, 1.27, 0.075], 0.15, 0.11), 0.12);
    d = smin(d, sdMuscle(px, py, pz, [1.7, 0.92, 0], [2.95, 1.09, 0], 0.11, 0.12), 0.12);
  }
  return d;
}

// ============================================================
// 頭：細長くて小さい。前のはしは、歯のないくちばし
// ============================================================
const JOINT = [0.03, -0.04];
export const GAPE = 0.14;
const HEAD = { o: [3.05, 1.17], tilt: -0.32, k: 1.22, joint: JOINT, gape: GAPE };
const { toHead, fromHead, dirFromHead, toJaw, fromJaw, toMiddle } = headFrame(HEAD);
const UPPER = upperLoft([
  // u, てっぺん, 横幅, くちびる, 角ばり
  [0.478, -0.012, 0.011, -0.046],
  [0.462, 0.022, 0.028, -0.052],
  [0.42, 0.058, 0.044, -0.04],
  [0.35, 0.094, 0.06, -0.016],
  [0.27, 0.124, 0.075, 0.0],
  [0.18, 0.156, 0.094, 0.0, 0.8],
  [0.1, 0.176, 0.108, -0.006, 0.8],
  [0.02, 0.182, 0.115, -0.022, 0.6],
  [-0.06, 0.17, 0.112, -0.035],
  [-0.12, 0.145, 0.1, -0.045],
]);
const LOWER = lowerLoft([
  [0.452, -0.028, 0.014, -0.05],
  [0.43, -0.02, 0.031, -0.074],
  [0.36, -0.006, 0.05, -0.094],
  [0.27, 0.0, 0.064, -0.11],
  [0.18, 0.0, 0.08, -0.126],
  [0.1, -0.006, 0.092, -0.136],
  [0.02, -0.02, 0.099, -0.136],
  [-0.05, -0.03, 0.095, -0.13],
]);
const BEAK = 0.375, JAW_BEAK = 0.355;
const NOSTRIL = [0.385, 0.036, 0.05];
const BOX_HEAD = [2.85, 0.75, -0.2, 3.72, 1.48, 0.2];

function sdSkull(u, v, pz, az) {
  let up = UPPER.query(u, v, pz);
  if (up > 0.2) return up;
  // 目の上のひさし、ほお、目の前のくぼみ
  up = smin(up, sdMuscle(u, v, az, [0.235, 0.13, 0.068], [0.06, 0.15, 0.1], 0.02, 0.022), 0.025);
  up = smin(up, sdEllipsoid(u, v, az, [0.08, 0.03, 0.095], [0.09, 0.06, 0.03]), 0.035);
  return smax(up, -sdEllipsoid(u, v, az, [0.275, 0.07, 0.095], [0.06, 0.026, 0.022]), 0.03);
}
const EYE = makeEye((u, v, z) => sdSkull(u, v, z, z), { u: 0.148, v: 0.098, axis: [0.22, 0.1, 0.97], r: 0.027, sink: 0.012, open: 1.2, wide: 0.86 });

function sdHeadLocal(u, v, pz, az) {
  let up = sdSkull(u, v, pz, az);
  if (up < 0.2) {
    up = smin(up, sdEllipsoid(u, v, az, [NOSTRIL[0] - 0.006, NOSTRIL[1], 0.036], [0.032, 0.022, 0.018]), 0.014);
    up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] - 0.014, NOSTRIL[1] - 0.004, NOSTRIL[2] + 0.003], [NOSTRIL[0] + 0.014, NOSTRIL[1] + 0.006, NOSTRIL[2] + 0.004], 0.008, 0.016), 0.006);
    up -= 0.0022 * smoothstep(-0.005, 0.005, u - BEAK) * smoothstep(0.465, 0.44, u);
  }
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, pz);
  if (lo < 0.2) {
    lo = smin(lo, sdEllipsoid(ju, jv, az, [0.05, -0.05, 0.085], [0.075, 0.06, 0.026]), 0.03);
    lo -= 0.002 * smoothstep(-0.005, 0.005, ju - JAW_BEAK) * smoothstep(0.435, 0.41, ju);
  }
  let d = smin(up, lo, mix(0.045, 0.004, smoothstep(0.19, 0.27, u)));
  const [mu, mv] = toMiddle(u, v);
  d = smin(d, sdEllipsoid(mu, mv, az, [0.14, -0.012, 0.078], [0.09, 0.045, 0.02]), 0.025);
  return u > 0.02 && u < 0.3 ? EYE.carve(d, u, v, az) : d;
}
const sdHead = (px, py, pz) => {
  const far = boxDist(px, py, pz, BOX_HEAD);
  return far > 0.25 ? far : sdHeadLocal(...toHead(px, py, pz)) * HEAD.k;
};

// ============================================================
// 背中の板：左右に互いちがい。腰の上がいちばん大きい
// ============================================================
/** 背中の線の高さ */
const backY = (x) => {
  let lo = 0.8, hi = 2.9;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (BODY.query(x, m, 0) < 0) lo = m;
    else hi = m;
  }
  return lo;
};
const PLATE_SHAPE = [[-0.27, -0.14], [-0.44, 0.14], [-0.5, 0.34], [-0.4, 0.62], [-0.17, 0.92], [-0.05, 1.0], [0.05, 0.98], [0.24, 0.78], [0.45, 0.46], [0.48, 0.28], [0.4, 0.1], [0.29, -0.14]];
const PLATES = [
  // [x, 高さ]
  [2.86, 0.13], [2.62, 0.18], [2.34, 0.25], [2.02, 0.34], [1.66, 0.45], [1.26, 0.57], [0.82, 0.69], [0.34, 0.79], [-0.16, 0.85],
  [-0.66, 0.8], [-1.13, 0.68], [-1.54, 0.55], [-1.9, 0.43], [-2.21, 0.34], [-2.48, 0.27], [-2.72, 0.21], [-2.94, 0.16],
].map(([x, H], i) => {
  const side = i % 2 ? 1 : -1, y = backY(x), e = 0.12;
  const T = norm3([2 * e, backY(x + e) - backY(x - e), 0]);
  const tilt = 0.1 * (rand(i, 3) - 0.5) - 0.08; // 少し後ろへかたむく
  const n = [-T[1] * Math.cos(tilt) + T[0] * Math.sin(tilt), T[0] * Math.cos(tilt) + T[1] * Math.sin(tilt)];
  const lean = 0.17 + 0.08 * (rand(i, 5) - 0.5), W = H * (0.98 + 0.12 * rand(i, 7));
  const U = [n[0] * Math.cos(lean), n[1] * Math.cos(lean), side * Math.sin(lean)];
  const A = [n[1], -n[0], 0]; // 板の前後の向き
  const B = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
  const O = [x, y - 0.03, side * (0.045 + 0.06 * H)];
  BODY.query(x, y - 0.1, 0);
  const poly = PLATE_SHAPE.map(([a, b], k) => [a * W * (1 + 0.1 * (rand(i * 13 + k, 11) - 0.5)), b * H * (1 + 0.05 * (rand(i * 13 + k, 17) - 0.5))]);
  return { i, H, W, O, U, A, B, poly, s: BODY.s, C: [0, 1, 2].map((c) => O[c] + U[c] * H * 0.45), R: 0.72 * Math.max(H, W) };
});
const sdPoly = (x, y, P) => {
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
/** いちばん近い板。a は前後、b は上下（0 が根もと、1 が先）、edge はふちまでの距離 */
const PL = { d: 9, a: 0, b: 0, edge: 0, plate: PLATES[0] };
const BOX_PLATES = [-3.2, 1.15, -0.45, 3.1, 3.5, 0.45];
function sdPlates(px, py, pz) {
  const far = boxDist(px, py, pz, BOX_PLATES);
  PL.d = 9;
  if (far > 0.2) return far;
  let near = 9;
  for (const p of PLATES) {
    const r = Math.hypot(px - p.C[0], py - p.C[1], pz - p.C[2]) - p.R;
    if (r > 0.12) {
      near = Math.min(near, r);
      continue;
    }
    const x = px - p.O[0], y = py - p.O[1], z = pz - p.O[2];
    const a = x * p.A[0] + y * p.A[1] + z * p.A[2], b = x * p.U[0] + y * p.U[1] + z * p.U[2], q = x * p.B[0] + y * p.B[1] + z * p.B[2];
    const edge = sdPoly(a, b, p.poly);
    const bow = 0.03 * p.H * Math.sin((a / p.W) * 5 + p.i); // 板は、わずかに波うつ
    const th = 0.006 + 0.034 * smoothstep(0.6 * p.H, -0.05 * p.H, b) * Math.min(1, p.H / 0.5) + 0.01 * smoothstep(0, -0.12, edge);
    const e = edge + 0.016, t = Math.abs(q - bow) - th;
    const d = Math.min(Math.max(e, t), 0) + Math.hypot(Math.max(e, 0), Math.max(t, 0)) - 0.013;
    if (d < PL.d) Object.assign(PL, { d, a: a / p.W, b: b / p.H, edge, plate: p });
  }
  return Math.min(PL.d, near);
}

/** しっぽの先のトゲ（左右に2組） */
const SPIKES = [
  curve([[-3.14, 1.75, 0.02, 0.06], [-3.16, 1.83, 0.17, 0.052], [-3.22, 1.94, 0.36, 0.04], [-3.32, 2.04, 0.56, 0.024], [-3.42, 2.1, 0.72, 0.006]], 4),
  curve([[-3.5, 1.74, 0.02, 0.052], [-3.55, 1.81, 0.15, 0.045], [-3.65, 1.91, 0.32, 0.035], [-3.79, 2.0, 0.49, 0.021], [-3.93, 2.05, 0.62, 0.006]], 4),
];
const sdSpikes = (px, py, pz) => {
  if (px > -2.9) return [px + 3.05 > 0.2 ? px + 3.05 : 0.2, 0];
  const a = sdCurve(px, py, Math.abs(pz), SPIKES[0]), b = sdCurve(px, py, Math.abs(pz), SPIKES[1]);
  return a[0] < b[0] ? a : b;
};

// ============================================================
// 足：後ろ足は柱のようにまっすぐで長い。前足は短く、ひじが外へはる
// ============================================================
const HIP = [0.0, 1.85, 0.42], KNEE = [0.36, 1.06, 0.52], ANKLE = [-0.02, 0.42, 0.47], BALL = [0.14, 0.15, 0.46];
const SHOULDER = [1.66, 1.2, 0.44], ELBOW = [1.36, 0.8, 0.6], WRIST = [1.53, 0.32, 0.53], PALM = [1.6, 0.14, 0.53];
const HIND = digits(BALL, [[0.06, 0.225, 0.075, 1], [-0.52, 0.205, 0.07, 1], [0.66, 0.2, 0.068, 1]]);
const FORE = digits(PALM, [[0.12, 0.175, 0.058, 1], [-0.55, 0.165, 0.057, 1], [0.8, 0.16, 0.052, 0], [1.5, 0.135, 0.045, 0], [-1.3, 0.11, 0.045, 0]]);
const sdHooves = (px, py, az) => (py > 0.22 ? 9 : sdHoofList(px, py, az, px > 0.9 ? FORE : HIND));

const BOX_HIND = [-0.8, -0.02, 0.0, 0.8, 2.4, 0.9];
function sdHind(px, py, az) {
  const far = boxDist(px, py, az, BOX_HIND);
  if (far > 0.5) return far;
  let d = 9;
  if (py > 0.7) {
    d = flatCone(px, py, az, [0.0, 1.84, 0.42], [0.33, 1.14, 0.48], 0.52, 0.27, 0.64);
    d = smin(d, sdEllipsoid(px, py, az, [0.08, 1.6, 0.58], [0.38, 0.54, 0.17]), 0.1);
    d = smin(d, sdMuscle(px, py, az, [0.3, 2.24, 0.45], [0.5, 1.0, 0.55], 0.21, 0.15), 0.07);
    d = smin(d, sdMuscle(px, py, az, [-0.6, 1.98, 0.37], [0.15, 0.86, 0.5], 0.22, 0.15), 0.08);
    d = smin(d, sdEllipsoid(px, py, az, [KNEE[0] + 0.06, KNEE[1], 0.53], [0.145, 0.19, 0.155]), 0.07);
  }
  if (py < 1.35) {
    d = smin(d, sdRoundCone(px, py, az, [KNEE[0] - 0.03, KNEE[1] - 0.05, KNEE[2]], [ANKLE[0] + 0.02, ANKLE[1], ANKLE[2]], 0.19, 0.138), 0.07);
    d = smin(d, sdMuscle(px, py, az, [0.25, 1.2, 0.55], [-0.03, 0.47, 0.48], 0.175, 0.145), 0.05);
    d = smin(d, sdMuscle(px, py, az, [0.44, 1.05, 0.55], [0.06, 0.44, 0.48], 0.1, 0.1), 0.05);
    d = smin(d, sdEllipsoid(px, py, az, [ANKLE[0], ANKLE[1] - 0.02, ANKLE[2]], [0.143, 0.125, 0.143]), 0.06);
    d = smin(d, sdRoundCone(px, py, az, [ANKLE[0], ANKLE[1] - 0.04, ANKLE[2]], [BALL[0] - 0.05, 0.15, BALL[2]], 0.138, 0.158), 0.06);
  }
  if (py < 0.5) d = smin(d, sdPaw(px, py, az, BALL, HIND, 0.2), 0.05);
  return d;
}
const BOX_FORE = [0.85, -0.02, 0.1, 2.0, 1.9, 0.88];
function sdFore(px, py, az) {
  const far = boxDist(px, py, az, BOX_FORE);
  if (far > 0.5) return far;
  let d = 9;
  if (py > 0.5) {
    d = sdRoundCone(px, py, az, SHOULDER, ELBOW, 0.2, 0.145);
    d = smin(d, sdEllipsoid(px, py, az, [1.62, 1.2, 0.49], [0.25, 0.3, 0.15]), 0.08);
    d = smin(d, sdMuscle(px, py, az, [1.18, 1.46, 0.47], [1.33, 0.73, 0.61], 0.17, 0.13), 0.07);
    d = smin(d, sdMuscle(px, py, az, [1.75, 1.22, 0.47], [1.46, 0.75, 0.59], 0.11, 0.1), 0.05);
    d = smin(d, sdEllipsoid(px, py, az, [1.28, 0.81, 0.61], [0.08, 0.1, 0.08]), 0.05);
  }
  if (py < 1.1) {
    d = smin(d, sdRoundCone(px, py, az, ELBOW, WRIST, 0.148, 0.112), 0.06);
    d = smin(d, sdMuscle(px, py, az, [1.42, 0.89, 0.62], [1.53, 0.41, 0.55], 0.12, 0.105), 0.04);
    d = smin(d, sdEllipsoid(px, py, az, WRIST, [0.12, 0.108, 0.12]), 0.05);
    d = smin(d, sdRoundCone(px, py, az, [WRIST[0], WRIST[1] - 0.04, WRIST[2]], [PALM[0] - 0.03, 0.13, PALM[2]], 0.115, 0.13), 0.05);
  }
  if (py < 0.4) d = smin(d, sdPaw(px, py, az, PALM, FORE, 0.158), 0.045);
  return d;
}

// ============================================================
// 全体
// ============================================================
/** 板とトゲをのぞいた体 */
function sdFlesh(px, py, pz) {
  const az = Math.abs(pz);
  let d = sdBody(px, py, pz, az);
  d = smin(d, sdHead(px, py, pz), 0.07);
  d = smin(d, sdHind(px, py, az), mix(0.07, 0.24, smoothstep(1.75, 2.2, py)));
  if (px > 0.25 && px < 0.9 && py > 0.75 && py < 1.9) d = smin(d, sdMuscle(px, py, az, [0.62, 1.65, 0.5], [0.53, 1.0, 0.45], 0.08, 0.08), 0.1);
  d = smin(d, sdFore(px, py, az), mix(0.06, 0.17, smoothstep(1.2, 1.65, py)));
  return smin(d, sdHooves(px, py, az), 0.008);
}
export function sdBase(px, py, pz) {
  let d = smin(sdFlesh(px, py, pz), sdPlates(px, py, pz), 0.045);
  if (px < -2.8) d = smin(d, sdSpikes(px, py, pz)[0], 0.03);
  return smax(d, 0.004 - py, 0.02);
}

const HIDE = {
  size: 0.9, neck: [1.75, 2.2], neckDepth: 0.75, ribs: [0.3, 1.55, 1.05, 2.2], belly: [-0.1, 1.7], tail: [-0.6, -1.2], ridge: 0.4, scutes: 4.2, scuteRare: 0.35, scuteHeight: 0.85,
  joints: [[KNEE, 0.36, 0.013], [ANKLE, 0.28, 0.011], [ELBOW, 0.3, 0.012], [WRIST, 0.25, 0.01]],
  columns: [0.04, 1.53, 0.85, 0.5, 0.9], folds: [[0.4, 0.95, 0.9, 1.85, 0.42], [1.72, 2.2, 0.95, 1.7, 0.2]],
};

function detail(px, py, pz, d) {
  if (d > 0.05 || d < -0.05) return 0;
  // ---- 板：根もとから先へ広がる血管のみぞ ----
  const pl = sdPlates(px, py, pz);
  if (pl < 0.05 && PL.d < d + 0.012 && PL.b > 0.02) {
    const { a, b, plate } = PL, ang = Math.atan2(a, b + 0.45), rad = Math.hypot(a, b + 0.45);
    let h = -0.0055 * crease(ang + 0.05 * noise3(a * 5, b * 5, plate.i), rad, 0.075, 0.55, 71 + plate.i, 0.15);
    h += 0.006 * (fbm3(px * 9, py * 9, pz * 9, 3) - 0.5);
    return h * smoothstep(0.02, 0.15, b) * smoothstep(0.012, 0, PL.d - d);
  }
  if (px < -2.95) {
    const [sd, t] = sdSpikes(px, py, pz);
    if (sd < d + 0.008) return (0.0016 * Math.sin(t * 60) * smoothstep(0.4, 0.05, t) + 0.003 * (fbm3(px * 14, py * 40, pz * 14, 2) - 0.5)) * smoothstep(0.008, 0, sd - d);
  }
  const az = Math.abs(pz), [u, v, , ha] = toHead(px, py, pz);
  const nearHead = boxDist(px, py, pz, BOX_HEAD) <= 0;
  const face = nearHead ? smoothstep(-0.12, 0.02, u) : 0;
  let h = hideRelief(px, py, pz, d, BODY, sdBody(px, py, pz, az), face, HIDE);
  if (face > 0) {
    const [ju] = toJaw(u, v), beak = v > -0.05 ? smoothstep(-0.006, 0.004, u - BEAK) : smoothstep(-0.006, 0.004, ju - JAW_BEAK);
    h += faceRelief(px, py, pz, u, v, ha, EYE, 0.8 * face * (1 - beak), 46, smoothstep(0.26, 0.18, u) * smoothstep(0.0, 0.05, u) * smoothstep(0.05, 0.0, v));
  }
  return h;
}
export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.05 || d < -0.05) return d;
  if (py < 0.22 && sdHooves(px, py, Math.abs(pz)) < d + 0.004) return d;
  return d - detail(px, py, pz, d);
}

// ============================================================
// 色：むらさきがかった茶色の体に、黄土色の板
// ============================================================
const PAL = {
  back: [0.185, 0.15, 0.155], flank: [0.365, 0.292, 0.268], belly: [0.6, 0.505, 0.42], band: [0.12, 0.095, 0.105], warm: [0.41, 0.265, 0.245], foot: [0.28, 0.24, 0.225],
  hoof: [0.2, 0.17, 0.15], plate: [0.6, 0.4, 0.18], plateLight: [0.74, 0.57, 0.31], plateDark: [0.21, 0.115, 0.08], plateRed: [0.52, 0.22, 0.1],
  hornRoot: [0.33, 0.27, 0.22], horn: [0.63, 0.54, 0.41], hornTip: [0.25, 0.2, 0.165], beak: [0.2, 0.17, 0.15], face: [0.37, 0.29, 0.265], lid: [0.17, 0.13, 0.12], mouth: [0.3, 0.15, 0.14],
};
export function paint([px, py, pz]) {
  const az = Math.abs(pz);
  if (sdHooves(px, py, az) < 0.006) return { rgb: lerp3(PAL.hoof, [0.4, 0.34, 0.28], 0.4 * fbm3(px * 24, py * 8, pz * 24, 2)), wet: 0.2, scale: 0, wrinkle: 0.12 };
  if (px < -2.95) {
    const [sd, t] = sdSpikes(px, py, pz);
    if (sd < 0.01 && t > 0.08) {
      const st = fbm3(px * 10, py * 40, pz * 10, 3);
      const c = lerp3(lerp3(PAL.hornRoot, PAL.horn, smoothstep(0.08, 0.35, t)), PAL.hornTip, smoothstep(0.7, 1, t));
      return { rgb: mul3(c, 0.7 + 0.6 * st), wet: 0.2, scale: 0, wrinkle: 0.1 };
    }
  }
  const hide = hideColor(px, py, pz, BODY, PAL, { ...HIDE, bands: 1.7, warm: 0.5 });
  let { c } = hide, wet = 0, scale = 1, face = 0;
  const { a, n1, n2, n3 } = hide;
  sdPlates(px, py, pz);
  if (PL.d < 0.03) {
    // 板：黄土色の地に、根もとから赤みがさし、ふちと放射状のすじが暗い
    const { a: pa, b, edge, plate } = PL, on = smoothstep(0.03, 0.008, PL.d) * smoothstep(-0.02, 0.1, b);
    const ang = Math.atan2(pa, b + 0.45), ray = fbm3(ang * 9 + plate.i * 7, b * 1.6, plate.i, 3);
    let q = lerp3(PAL.plate, PAL.plateLight, smoothstep(0.35, 0.65, n1 + 0.4 * (ray - 0.5)));
    q = lerp3(q, PAL.plateRed, 0.75 * smoothstep(0.55, 0.1, b + 0.5 * (ray - 0.5)));
    q = lerp3(q, PAL.plateDark, 0.6 * smoothstep(0.52, 0.68, ray));
    q = lerp3(q, PAL.plateDark, 0.85 * smoothstep(-0.13 * plate.H - 0.02, -0.01, edge + 0.07 * plate.H * (n2 - 0.5)));
    q = mul3(q, 0.85 + 0.3 * n3);
    c = lerp3(c, q, on);
    scale = 1 - on;
    wet = 0.1 * on;
    if (on > 0.5) return { rgb: c, wet, scale: 0.25 * (1 - on), wrinkle: 0.35 };
  }
  if (boxDist(px, py, pz, BOX_HEAD) <= 0) {
    const [u, v, , ha] = toHead(px, py, pz), [ju, jv] = toJaw(u, v);
    face = smoothstep(-0.1, 0.03, u);
    let q = lerp3(PAL.face, PAL.back, 0.8 * smoothstep(0.1, 0.16, v + 0.04 * (n2 - 0.5)));
    q = lerp3(q, PAL.belly, 0.65 * smoothstep(-0.05, -0.1, jv));
    q = lerp3(q, PAL.warm, 0.5 * smoothstep(0.09, 0.03, Math.hypot(u - 0.1, v - 0.03)));
    q = lerp3(q, PAL.band, 0.45 * smoothstep(0.54, 0.68, fbm3(px * 11 + 8, py * 11, pz * 11, 3)));
    q = lerp3(q, PAL.lid, 0.6 * smoothstep(0.038, 0.024, Math.hypot(...EYE.local(u, v, ha))));
    const [, mv] = toMiddle(u, v), upper = mv > -0.03;
    const beak = upper ? smoothstep(-0.004, 0.004, u - BEAK) : smoothstep(-0.004, 0.004, ju - JAW_BEAK);
    q = lerp3(q, lerp3(PAL.beak, PAL.horn, 0.35 * fbm3(u * 30, v * 90, pz * 90, 3)), beak);
    // 口のすき間の中と、鼻のあなの奥
    const lip = upper ? UPPER.point(6, clamp(u, -0.1, 0.47)) : LOWER.point(2, clamp(ju, -0.04, 0.45));
    const inside = u > 0.2 && u < 0.445 ? smoothstep(0, -0.008, ha - lip[0]) * (upper ? smoothstep(0.02, 0.008, v - lip[1]) : smoothstep(-0.02, -0.008, jv - lip[1])) : 0;
    q = lerp3(q, PAL.mouth, inside);
    q = lerp3(q, [0.05, 0.035, 0.03], smoothstep(0.016, 0.008, Math.hypot((u - NOSTRIL[0]) * 0.6, v - NOSTRIL[1])) * smoothstep(0.006, -0.002, ha - NOSTRIL[2]) * smoothstep(0.02, 0.03, ha));
    const er = Math.hypot(...EYE.local(u, v, ha));
    wet = Math.max(wet, 0.1 * beak * face, 0.6 * inside * face, 0.5 * smoothstep(EYE.r + 0.006, EYE.r + 0.002, er));
    scale *= 1 - face * Math.max(beak, inside);
    c = lerp3(c, q, face);
  }
  c = mul3(c, 0.82 + 0.3 * n3 + 0.12 * (n2 - 0.5));
  return { rgb: c, wet, scale: scale * (1 - 0.35 * face), wrinkle: clamp(0.6 + 0.6 * (n1 - 0.5) + 0.35 * smoothstep(0.55, 0.8, a) - 0.45 * face, 0, 1) * scale };
}

// ============================================================
// 骨と重み
// ============================================================
const SPINE = [["hips", [0.0, 1.95]], ["spine1", [0.6, 1.85]], ["spine2", [1.2, 1.6]], ["neck1", [1.85, 1.33]], ["neck2", [2.25, 1.24]], ["neck3", [2.65, 1.19]], ["head", [3.05, 1.17]]];
const TAILS = [["tail1", [-0.6, 1.92]], ["tail2", [-1.1, 1.87]], ["tail3", [-1.65, 1.82]], ["tail4", [-2.2, 1.78]], ["tail5", [-2.75, 1.74]], ["tail6", [-3.2, 1.72]]];
const LEG = [HIP, KNEE, ANKLE, BALL, [0.36, 0.06, 0.48]], ARM = [SHOULDER, ELBOW, WRIST, PALM, [1.78, 0.06, 0.55]];
export const BONES = quadBones({ spine: SPINE, tails: TAILS, leg: LEG, arm: ARM, headTip: fromHead(0.47, 0), jaw: fromHead(...JOINT), jawTip: fromJaw(0.45, -0.03), tailTip: [-3.75, 1.72, 0] });
const TAIL_S = (BODY.query(-3.45, 1.72, 0), BODY.s);
export const skin = quadSkin({
  body: BODY, chain: spineChain(BODY, SPINE, TAILS), toHead,
  dist: (px, py, pz, az) => {
    const hoof = sdHooves(px, py, az);
    return { body: sdBody(px, py, pz, az), head: sdHead(px, py, pz), hind: Math.min(sdHind(px, py, az), px < 0.9 ? hoof : 9), fore: Math.min(sdFore(px, py, az), px > 0.9 ? hoof : 9) };
  },
  headGate: (u) => smoothstep(-0.14, 0.02, u),
  jawOf: (u, v) => {
    const [ju, jv] = toJaw(u, v), ang = Math.atan2(v - JOINT[1], Math.max(u - JOINT[0], 0.01)) + GAPE / 2;
    return ju > -0.02 && jv > -0.2 ? smoothstep(0.07, -0.07, ang) * smoothstep(0.02, 0.12, ju) : 0;
  },
  hind: { joints: LEG, widths: [0.19, 0.11], root: [-0.45, 0.36], dir: [0.42, 0.9] },
  fore: { joints: ARM, widths: [0.14, 0.09], root: [-0.32, 0.24], dir: [-0.3, 0.95] },
  extra: (px, py, pz) => {
    if (px < -2.95 && sdSpikes(px, py, pz)[0] < 0.015) return { s: TAIL_S };
    sdPlates(px, py, pz);
    return PL.d < 0.015 && PL.b > 0.04 ? { s: PL.plate.s } : null;
  },
});

export const TEETH = [];
export const EYES = [1, -1].map((s) => {
  const flip = ([a, b, c]) => [a, b, s * c];
  return { center: flip(fromHead(...EYE.c)), axis: flip(dirFromHead(EYE.axis)), up: flip(dirFromHead(EYE.up)), radius: EYE.r * HEAD.k };
});
export const REGIONS = [
  { name: "face", min: [2.88, 0.75, -0.2], max: [3.72, 1.48, 0.2], h: 0.0046, slack: 3 },
  { name: "plates", min: [-3.15, 1.25, -0.4], max: [3.05, 3.5, 0.4], h: 0.0095, slack: 3 },
  { name: "spikes", min: [-4.02, 1.6, -0.8], max: [-3.05, 2.2, 0.8], h: 0.0085, slack: 3 },
  { name: "feet", min: [-0.32, -0.03, -0.92], max: [2.0, 0.48, 0.92], h: 0.0095 },
  { name: "body", min: [-3.8, 0.36, -0.92], max: [3.3, 2.7, 0.92], h: 0.0125 },
];
