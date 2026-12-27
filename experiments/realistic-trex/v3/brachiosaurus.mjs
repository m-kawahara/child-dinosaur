// リアルなブラキオサウルスの形・色・骨。前足が後ろ足より長く、背中は肩へ向かって高くなる。首は高く持ち上がる。
// 黒い体に赤いしま。首からしっぽまで、背中にとげが並ぶ。頭は本物より大きめにして、表情を見えやすくしてある。
// 全長およそ 20 m、頭の高さ 12 m。
// 座標: x が前（頭の向き）、y が上、z が右。地面が y=0。単位はメートル。
import { boxDist, clamp, mix, norm3, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { curve, flatCone, makeEye, rand, sdCurve } from "./parts.mjs";
import { digits, faceRelief, headFrame, hideColor, hideRelief, lerp3, lowerLoft, mul3, quadBones, quadSkin, sdHoofList, sdPaw, spineChain, tubeRows, upperLoft } from "./quad.mjs";
import { bodyLoft, fbm3, sdMuscle } from "./shape-lib.mjs";

// ============================================================
// 胴・首・しっぽ
// ============================================================
const ROWS = [
  [-8.7, 1.71, -8.7, 1.66, 0.03, 0.5, 2, 2],
  [-7.6, 1.99, -7.6, 1.78, 0.095, 0.5, 2, 2],
  [-6.4, 2.43, -6.4, 2.06, 0.165, 0.5, 2, 2],
  [-5.2, 2.94, -5.2, 2.38, 0.25, 0.5, 1.95, 2],
  [-4, 3.48, -4, 2.67, 0.36, 0.49, 1.95, 2.05],
  [-2.9, 3.99, -2.9, 2.82, 0.5, 0.48, 1.95, 2.1],
  [-1.9, 4.41, -1.9, 2.68, 0.72, 0.47, 2, 2.1],
  [-1, 4.733, -1, 2.419, 0.973, 0.46, 2.05, 2.1],
  [0, 5.012, 0, 2.143, 1.243, 0.46, 2.1, 2.15],
  [1, 5.282, 1, 1.938, 1.507, 0.46, 2.1, 2.2],
  [2, 5.522, 2.1, 1.92, 1.592, 0.47, 2.1, 2.2],
  [2.85, 5.702, 3.2, 2.262, 1.396, 0.48, 2.1, 2.15],
  ...tubeRows([
    // x, y, 太さ, 横幅, 角ばり×2, 断面の向き
    [4.0, 4.8, 2.268, 1.08, 2.05, 2.1, 110],
    [4.5, 5.65, 1.793, 0.778, 2, 2, 119],
    [4.9, 6.5, 1.372, 0.572, 2, 2, 128],
    [5.25, 7.35, 1.134, 0.464, 2, 2, 136],
    [5.6, 8.2, 0.972, 0.4, 2, 2, 143],
    [5.95, 9.02, 0.864, 0.351, 2, 2, 147],
    [6.32, 9.8, 0.767, 0.313, 2, 2, 147],
    [6.72, 10.48, 0.68, 0.281, 2, 2, 142],
    [7.12, 10.98, 0.605, 0.251, 2, 2, 137],
    [7.46, 11.27, 0.529, 0.227, 2, 2, 132],
  ], [3.0, 4.0]),
];
const BODY = bodyLoft(ROWS);

/** 背中の線（しっぽの先から頭へ）にそって並ぶ、うしろへかたむいたとげ */
const RIDGE = (() => {
  const line = curve(ROWS.map(([x, y]) => [x, y, 0, 0]), 12), S = [0];
  for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = S[S.length - 1], COUNT = 30;
  const at = (s) => {
    let i = 1;
    while (i < S.length - 1 && S[i] < s) i++;
    const t = (s - S[i - 1]) / (S[i] - S[i - 1]);
    return [0, 1].map((c) => mix(line[i - 1][c], line[i][c], t));
  };
  return Array.from({ length: COUNT }, (_, i) => {
    const k = i / (COUNT - 1), s = L * mix(0.04, 0.985, k), p = at(s), a = at(Math.max(s - 0.05, 0)), b = at(Math.min(s + 0.05, L));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
    const len = 0.24 + 0.42 * Math.sin(Math.PI * Math.min(k * 1.25, 1)) ** 0.8, w = 0.12;
    const pt = (up, back, rad) => [p[0] - ty * up - tx * back, p[1] + tx * up - ty * back, 0, rad];
    return curve([pt(-0.6 * w, 0, w), pt(0.5 * len, 0.14 * len, 0.62 * w), pt(len, 0.5 * len, 0.012)], 3);
  });
})();
/** いちばん近いとげまでの距離と、根もとからの割合 */
const sdRidge = (px, py, az) => {
  let best = [9, 0];
  if (az > 0.5) return best;
  for (const c of RIDGE) {
    const a = c[0], e = c[c.length - 1];
    if (Math.hypot(px - a[0], py - a[1]) > Math.hypot(e[0] - a[0], e[1] - a[1]) + a[3] + 0.35) continue;
    const q = sdCurve(px, py, az, c);
    if (q[0] < best[0]) best = q;
  }
  return best;
};
const BOX_BODY = [-9.1, 1.4, -1.75, 8.0, 12.2, 1.75];

function sdBody(px, py, pz, az) {
  const far = boxDist(px, py, pz, BOX_BODY);
  if (far > 1) return far;
  let d = BODY.query(px, py, pz);
  if (d > 1.1) return d;
  if (px < 1.6) {
    d = smin(d, sdMuscle(px, py, az, [-1.3, 4.38, 0.5], [1.3, 4.86, 0.72], 0.26, 0.25), 0.26);
    if (px < 1) d = smin(d, sdMuscle(px, py, az, [-4.0, 3.02, 0.22], [0.15, 2.95, 0.56], 0.55, 0.32), 0.34);
  }
  if (px > 1.5) {
    d = smin(d, sdMuscle(px, py, az, [1.8, 5.0, 0.95], [3.45, 3.5, 0.98], 0.5, 0.25), 0.26);
    d = smin(d, sdEllipsoid(px, py, az, [3.45, 3.25, 0.62], [0.7, 0.75, 0.4]), 0.45);
    d = smin(d, sdMuscle(px, py, az, [3.05, 4.95, 0.6], [5.3, 7.9, 0.26], 0.33, 0.22), 0.3);
    d = smin(d, sdMuscle(px, py, az, [3.5, 3.9, 0.55], [5.5, 7.4, 0.24], 0.4, 0.25), 0.3);
  }
  return smin(d, sdRidge(px, py, az)[0], 0.06);
}

// ============================================================
// 頭：広い口先と、目の前でもり上がるひたい
// ============================================================
const JOINT = [0.05, -0.05];
export const GAPE = 0.34;
const HEAD = { o: [7.36, 11.3], tilt: -0.36, k: 1.5, joint: JOINT, gape: GAPE };
const { toHead, fromHead, dirFromHead, toJaw, fromJaw, toMiddle } = headFrame(HEAD);
const UPPER = upperLoft([
  // u, てっぺん, 横幅, くちびる, 角ばり
  [0.868, 0.0, 0.03, -0.035],
  [0.84, 0.07, 0.092, -0.048],
  [0.77, 0.125, 0.132, -0.042],
  [0.67, 0.165, 0.148, -0.02],
  [0.57, 0.21, 0.15, -0.005],
  [0.48, 0.285, 0.153, 0.0, 0.35],
  [0.39, 0.352, 0.162, 0.0, 0.25],
  [0.3, 0.382, 0.173, 0.0, 0.25],
  [0.2, 0.368, 0.183, -0.01, 0.35],
  [0.11, 0.328, 0.187, -0.03, 0.5],
  [0.02, 0.28, 0.182, -0.055],
  [-0.08, 0.215, 0.165, -0.08],
  [-0.17, 0.125, 0.14, -0.09],
]);
const LOWER = lowerLoft([
  [0.832, 0.025, 0.045, -0.07],
  [0.79, 0.04, 0.1, -0.115],
  [0.69, 0.056, 0.127, -0.142],
  [0.57, 0.06, 0.131, -0.153],
  [0.44, 0.046, 0.136, -0.168],
  [0.3, 0.024, 0.147, -0.187],
  [0.16, -0.018, 0.157, -0.202],
  [0.04, -0.035, 0.153, -0.204],
  [-0.07, -0.05, 0.142, -0.195],
]);
const NOSTRIL = [0.725, 0.086, 0.118];
const BOX_HEAD = [6.9, 10.0, -0.42, 9.0, 12.2, 0.42];

function sdSkull(u, v, pz, az) {
  let up = UPPER.query(u, v, pz);
  if (up > 0.3) return up;
  up = smin(up, sdMuscle(u, v, az, [0.4, 0.225, 0.13], [0.13, 0.25, 0.165], 0.032, 0.03), 0.04);
  up = smin(up, sdEllipsoid(u, v, az, [0.16, 0.05, 0.155], [0.13, 0.09, 0.045]), 0.05);
  up = smax(up, -sdEllipsoid(u, v, az, [0.47, 0.13, 0.19], [0.1, 0.045, 0.035]), 0.05);
  return up;
}
const EYE = makeEye((u, v, z) => sdSkull(u, v, z, z), { u: 0.262, v: 0.168, axis: [0.2, 0.02, 0.98], r: 0.047, sink: 0.006, open: 1.05, wide: 0.98, slant: -0.42 });

function sdHeadLocal(u, v, pz, az) {
  let up = sdSkull(u, v, pz, az);
  if (up < 0.3) {
    up = smin(up, sdEllipsoid(u, v, az, [NOSTRIL[0] - 0.01, NOSTRIL[1], 0.09], [0.065, 0.042, 0.036]), 0.03);
    up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] - 0.03, NOSTRIL[1] - 0.012, NOSTRIL[2] + 0.004], [NOSTRIL[0] + 0.028, NOSTRIL[1] + 0.012, NOSTRIL[2] + 0.004], 0.014, 0.03), 0.01);
  }
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, pz);
  if (lo < 0.3) {
    lo = smin(lo, sdMuscle(ju, jv, pz, [0.15, -0.03, 0], [0.7, -0.035, 0], 0.024, 0.06), 0.015);
    lo = smin(lo, sdEllipsoid(ju, jv, pz, [0.47, 0.012, 0], [0.27, 0.036, 0.075]), 0.012); // 舌
    lo = smin(lo, sdEllipsoid(ju, jv, az, [0.12, -0.08, 0.13], [0.13, 0.1, 0.045]), 0.05);
  }
  let d = smin(up, lo, mix(0.075, 0.006, smoothstep(0.36, 0.5, u)));
  const [mu, mv] = toMiddle(u, v);
  d = smin(d, sdEllipsoid(mu, mv, az, [0.27, -0.015, 0.13], [0.15, 0.075, 0.035]), 0.045);
  if (u <= 0.05 || u >= 0.48) return d;
  d = EYE.carve(d, u, v, az);
  // 眉のひさし：前が下がった、するどい目つきにする
  const [ex, ey, ez] = EYE.local(u, v, az), k = EYE.k;
  return Math.hypot(ex, ey, ez) < 0.2 * k ? smin(d, sdMuscle(ex / k, ey / k, ez / k, [0.1, 0.02, 0.034], [-0.1, 0.05, 0.032], 0.024, 0.027) * k, 0.016 * k) : d;
}
const sdHead = (px, py, pz) => {
  const far = boxDist(px, py, pz, BOX_HEAD);
  return far > 0.3 ? far : sdHeadLocal(...toHead(px, py, pz)) * HEAD.k;
};

// ============================================================
// 足：4本とも太い柱。前足のほうが長い
// ============================================================
const HIP = [0.0, 3.5, 0.72], KNEE = [0.3, 1.9, 0.86], ANKLE = [0.0, 0.64, 0.82], BALL = [0.18, 0.24, 0.82];
const SHOULDER = [3.25, 3.75, 0.92], ELBOW = [2.9, 2.15, 1.08], WRIST = [3.06, 0.85, 1.02], PALM = [3.12, 0.24, 1.02];
const HIND = digits(BALL, [[-0.25, 0.4, 0.12, 1], [0.3, 0.385, 0.11, 1], [-0.85, 0.37, 0.115, 1], [0.85, 0.33, 0.09, 0]], [0.08, 0.1, 0.17, 0.1]);
const FORE = digits(PALM, [[0.1, 0.25, 0.1, 0], [-0.75, 0.27, 0.095, 1], [0.85, 0.24, 0.095, 0]], [0.06, 0.08, 0.18, 0.1]);
const sdHooves = (px, py, az) => (py > 0.4 ? 9 : sdHoofList(px, py, az, px > 1.6 ? FORE : HIND));

const BOX_HIND = [-1.45, -0.02, 0.0, 1.2, 4.6, 1.4];
function sdHind(px, py, az) {
  const far = boxDist(px, py, az, BOX_HIND);
  if (far > 0.8) return far;
  let d = 9;
  if (py > 1.2) {
    d = flatCone(px, py, az, [0.0, 3.42, 0.7], [0.28, 2.05, 0.8], 0.97, 0.48, 0.62);
    d = smin(d, sdEllipsoid(px, py, az, [0.1, 3.0, 0.98], [0.7, 0.98, 0.28]), 0.18);
    d = smin(d, sdMuscle(px, py, az, [0.52, 4.25, 0.76], [0.55, 1.75, 0.9], 0.38, 0.27), 0.13);
    d = smin(d, sdMuscle(px, py, az, [-1.05, 3.72, 0.62], [0.0, 1.5, 0.84], 0.4, 0.27), 0.15);
    d = smin(d, sdEllipsoid(px, py, az, [0.38, 1.9, 0.88], [0.27, 0.34, 0.28]), 0.13);
  }
  if (py < 2.4) {
    d = smin(d, sdRoundCone(px, py, az, [KNEE[0] - 0.04, KNEE[1] - 0.08, KNEE[2]], [ANKLE[0] + 0.03, ANKLE[1], ANKLE[2]], 0.36, 0.28), 0.12);
    d = smin(d, sdMuscle(px, py, az, [0.18, 2.15, 0.9], [-0.02, 0.72, 0.83], 0.33, 0.29), 0.1);
    d = smin(d, sdEllipsoid(px, py, az, [ANKLE[0] + 0.02, ANKLE[1] - 0.04, ANKLE[2]], [0.29, 0.26, 0.29]), 0.1);
    d = smin(d, sdRoundCone(px, py, az, [ANKLE[0] + 0.02, ANKLE[1] - 0.06, ANKLE[2]], [BALL[0] - 0.08, 0.27, BALL[2]], 0.28, 0.315), 0.1);
  }
  if (py < 0.8) {
    d = smin(d, sdEllipsoid(px, py, az, [BALL[0] - 0.08, 0.17, BALL[2]], [0.37, 0.2, 0.34]), 0.09);
    d = smin(d, sdPaw(px, py, az, BALL, HIND, 0.26, 0.06), 0.06);
  }
  return d;
}
const BOX_FORE = [2.0, -0.02, 0.2, 4.0, 5.2, 1.55];
function sdFore(px, py, az) {
  const far = boxDist(px, py, az, BOX_FORE);
  if (far > 0.8) return far;
  let d = 9;
  if (py > 1.4) {
    d = sdRoundCone(px, py, az, SHOULDER, ELBOW, 0.5, 0.35);
    d = smin(d, sdEllipsoid(px, py, az, [3.2, 3.8, 1.0], [0.6, 0.85, 0.28]), 0.18);
    d = smin(d, sdMuscle(px, py, az, [2.35, 4.35, 0.94], [2.8, 1.92, 1.09], 0.42, 0.3), 0.14);
    d = smin(d, sdMuscle(px, py, az, [3.52, 3.95, 0.94], [3.04, 2.0, 1.08], 0.27, 0.26), 0.1);
    d = smin(d, sdEllipsoid(px, py, az, [2.73, 2.18, 1.09], [0.19, 0.27, 0.2]), 0.1);
  }
  if (py < 2.7) {
    d = smin(d, sdRoundCone(px, py, az, ELBOW, WRIST, 0.345, 0.25), 0.12);
    d = smin(d, sdMuscle(px, py, az, [3.0, 2.42, 1.1], [3.07, 0.98, 1.03], 0.29, 0.255), 0.09);
    d = smin(d, sdEllipsoid(px, py, az, WRIST, [0.268, 0.24, 0.268]), 0.1);
    d = smin(d, sdRoundCone(px, py, az, [WRIST[0], WRIST[1] - 0.08, WRIST[2]], [PALM[0] - 0.03, 0.26, PALM[2]], 0.25, 0.285), 0.1);
  }
  if (py < 0.8) {
    d = smin(d, sdEllipsoid(px, py, az, [PALM[0] - 0.03, 0.17, PALM[2]], [0.31, 0.2, 0.3]), 0.09);
    d = smin(d, sdPaw(px, py, az, PALM, FORE, 0.2, 0.04), 0.06);
  }
  return d;
}

// ============================================================
// 全体
// ============================================================
export function sdBase(px, py, pz) {
  const az = Math.abs(pz);
  let d = sdBody(px, py, pz, az);
  d = smin(d, sdHead(px, py, pz), 0.11);
  d = smin(d, sdHind(px, py, az), mix(0.12, 0.45, smoothstep(3.4, 4.2, py)));
  if (px > 0.4 && px < 1.7 && py > 1.5 && py < 3.8) d = smin(d, sdMuscle(px, py, az, [1.1, 3.3, 0.95], [0.72, 2.0, 0.8], 0.15, 0.15), 0.2);
  d = smin(d, sdFore(px, py, az), mix(0.11, 0.35, smoothstep(3.7, 4.6, py)));
  d = smin(d, sdHooves(px, py, az), 0.01);
  return smax(d, 0.004 - py, 0.02);
}

const HIDE = {
  size: 1.9, neck: [3.3, 4.3], neckDepth: 0.95, ribs: [0.6, 2.9, 2.7, 4.9], belly: [-0.4, 3.4], tail: [-1.2, -2.8], ridge: 0.8, scutes: 3.0, scuteRare: 0.45, scuteHeight: 0.8,
  joints: [[KNEE, 0.72, 0.024], [ANKLE, 0.52, 0.018], [ELBOW, 0.66, 0.022], [WRIST, 0.5, 0.018]],
  columns: [0.08, 3.06, 1.9, 0.92, 1.6], folds: [[0.7, 1.75, 1.9, 3.7, 0.75], [3.4, 4.2, 2.9, 4.6, 0.4]],
};
function detail(px, py, pz, d) {
  if (d > 0.07 || d < -0.07) return 0;
  const az = Math.abs(pz), [u, v, , ha] = toHead(px, py, pz);
  const face = boxDist(px, py, pz, BOX_HEAD) <= 0 ? smoothstep(-0.18, 0.04, u) : 0;
  let h = hideRelief(px, py, pz, d, BODY, sdBody(px, py, pz, az), face, HIDE);
  if (face > 0) h += faceRelief(px, py, pz, u, v, ha, EYE, 0.8 * face, 27, smoothstep(0.5, 0.38, u) * smoothstep(0.05, 0.15, u) * smoothstep(0.08, 0.0, v));
  return h;
}
export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.07 || d < -0.07) return d;
  if (py < 0.35 && sdHooves(px, py, Math.abs(pz)) < d + 0.004) return d;
  return d - detail(px, py, pz, d);
}

// ============================================================
// 色：黒い体に、赤いしま。のどとおなかは明るい
// ============================================================
/** 日なたでも黒く見えるように、皮ふのてかりを弱める */
export const SHEEN = 0.3;
const PAL = {
  back: [0.024, 0.021, 0.022], flank: [0.045, 0.037, 0.035], belly: [0.3, 0.23, 0.17], band: [0.55, 0.075, 0.016], warm: [0.2, 0.055, 0.022], foot: [0.09, 0.08, 0.075],
  hoof: [0.33, 0.285, 0.235], face: [0.05, 0.042, 0.04], lip: [0.35, 0.15, 0.08], lid: [0.15, 0.145, 0.145], mouth: [0.42, 0.16, 0.15], spineRoot: [0.3, 0.12, 0.06], spineTip: [0.85, 0.62, 0.35],
};
export function paint([px, py, pz]) {
  const az = Math.abs(pz);
  if (sdHooves(px, py, az) < 0.008) return { rgb: lerp3(PAL.hoof, [0.42, 0.37, 0.31], 0.4 * fbm3(px * 18, py * 7, pz * 18, 2)), wet: 0.15, scale: 0, wrinkle: 0.12 };
  const hide = hideColor(px, py, pz, BODY, PAL, { ...HIDE, bands: 2.8, bandDepth: 1, warm: 0.4 });
  const { a, n1, n2, n3 } = hide;
  let { c } = hide, wet = 0, scale = 1, face = 0;
  const [rd, rt] = sdRidge(px, py, az), spine = smoothstep(0.03, 0.005, rd) * smoothstep(0.12, 0.25, rt);
  c = lerp3(c, lerp3(PAL.spineRoot, PAL.spineTip, rt), spine);
  scale *= 1 - spine;
  if (boxDist(px, py, pz, BOX_HEAD) <= 0) {
    const [u, v, , ha] = toHead(px, py, pz), [ju, jv] = toJaw(u, v), [, mv] = toMiddle(u, v), upper = mv > -0.035;
    face = smoothstep(-0.16, 0.05, u);
    let q = lerp3(PAL.face, PAL.back, 0.8 * smoothstep(0.2, 0.32, v + 0.08 * (n2 - 0.5)));
    q = lerp3(q, PAL.belly, 0.65 * smoothstep(-0.07, -0.16, jv));
    q = lerp3(q, PAL.lip, 0.6 * smoothstep(0.06, 0.02, Math.abs(mv + 0.02)) * smoothstep(0.35, 0.55, u));
    q = lerp3(q, PAL.band, 0.45 * smoothstep(0.54, 0.68, fbm3(px * 6 + 8, py * 6, pz * 6, 3)));
    q = lerp3(q, PAL.lid, 0.6 * smoothstep(0.062, 0.038, Math.hypot(...EYE.local(u, v, ha))));
    const lip = upper ? UPPER.point(6, clamp(u, -0.1, 0.86)) : LOWER.point(2, clamp(ju, -0.06, 0.83));
    const inside = u > 0.38 && u < 0.83 ? smoothstep(0, -0.012, ha - lip[0]) * (upper ? smoothstep(0.075, 0.05, v - lip[1]) : smoothstep(-0.075, -0.05, jv - lip[1])) : 0;
    q = lerp3(q, PAL.mouth, inside);
    q = lerp3(q, [0.05, 0.04, 0.035], smoothstep(0.03, 0.014, Math.hypot((u - NOSTRIL[0]) * 0.6, v - NOSTRIL[1])) * smoothstep(0.008, -0.004, ha - NOSTRIL[2]) * smoothstep(0.05, 0.07, ha));
    wet = Math.max(0.6 * inside * face, 0.5 * smoothstep(EYE.r + 0.008, EYE.r + 0.003, Math.hypot(...EYE.local(u, v, ha))));
    scale *= 1 - face * inside;
    c = lerp3(c, q, face);
  }
  c = mul3(c, 0.82 + 0.3 * n3 + 0.12 * (n2 - 0.5));
  return { rgb: c, wet, scale: scale * (1 - 0.3 * face), wrinkle: clamp(0.65 + 0.6 * (n1 - 0.5) + 0.35 * smoothstep(0.55, 0.8, a) - 0.45 * face, 0, 1) * scale };
}

// ============================================================
// 骨と重み
// ============================================================
const SPINE = [["hips", [0.0, 3.9]], ["spine1", [1.1, 3.95]], ["spine2", [2.3, 4.1]], ["neck1", [4.0, 4.8]], ["neck2", [5.02, 6.8]], ["neck3", [5.95, 9.02]], ["head", [7.3, 11.14]]];
const TAILS = [["tail1", [-1.3, 3.66]], ["tail2", [-2.5, 3.42]], ["tail3", [-3.8, 3.12]], ["tail4", [-5.1, 2.68]], ["tail5", [-6.4, 2.25]], ["tail6", [-7.6, 1.89]]];
const LEG = [HIP, KNEE, ANKLE, BALL, [0.56, 0.1, 0.84]], ARM = [SHOULDER, ELBOW, WRIST, PALM, [3.4, 0.1, 1.04]];
export const BONES = quadBones({ spine: SPINE, tails: TAILS, leg: LEG, arm: ARM, headTip: fromHead(0.86, 0), jaw: fromHead(...JOINT), jawTip: fromJaw(0.83, -0.04), tailTip: [-8.7, 1.68, 0] });
export const skin = quadSkin({
  body: BODY, chain: spineChain(BODY, SPINE, TAILS), toHead, soft: 0.09, reach: [0.3, 0.1],
  dist: (px, py, pz, az) => {
    const hoof = sdHooves(px, py, az);
    return { body: sdBody(px, py, pz, az), head: sdHead(px, py, pz), hind: Math.min(sdHind(px, py, az), px < 1.6 ? hoof : 9), fore: Math.min(sdFore(px, py, az), px > 1.6 ? hoof : 9) };
  },
  headGate: (u) => smoothstep(-0.22, 0.03, u),
  jawOf: (u, v) => {
    // くちびるの線は、口のおくほど口のまん中より上にあるので、分かれ目もずらす
    const [ju, jv] = toJaw(u, v), ang = Math.atan2(v - JOINT[1], Math.max(u - JOINT[0], 0.02)) + GAPE / 2, mid = 0.075 / Math.max(ju, 0.2);
    return ju > -0.04 && jv > -0.32 ? smoothstep(mid + 0.07, mid - 0.07, ang) * smoothstep(0.03, 0.2, ju) : 0;
  },
  hind: { joints: LEG, widths: [0.4, 0.22], root: [-0.9, 0.75], dir: [0.3, 0.95] },
  fore: { joints: ARM, widths: [0.34, 0.2], root: [-0.75, 0.6], dir: [-0.2, 0.97] },
});

/** 歯：葉をはさんで切る、短いへらの形。口の前のほうに並ぶ */
export const TEETH = [true, false].flatMap((up) => {
  const loft = up ? UPPER : LOWER, place = up ? fromHead : fromJaw, side = up ? -1 : 1, front = up ? 0.845 : 0.805;
  return Array.from({ length: 9 }, (_, i) => front - 0.32 * (i / 8) ** 1.25).flatMap((u, i) => {
    const [z, v] = loft.point(up ? 6 : 2, u);
    return [1, -1].map((s) => {
      const at = (h, back = 0) => place(u - back, v + side * h, s * z * 0.93), base = at(-0.03), tip = at(0.05, 0.004), toBack = at(-0.03, 1);
      const len = 0.03 + (0.03 - 0.0015 * i) * (0.9 + 0.2 * rand(i, s + (up ? 5 : 9)));
      return { bone: up ? "head" : "jaw", base, dir: norm3(tip.map((x, c) => x - base[c])), bend: norm3(toBack.map((x, c) => x - base[c])), length: len * HEAD.k, radius: 0.0165 * HEAD.k, side: s };
    });
  });
});
export const EYES = [1, -1].map((s) => {
  const flip = ([a, b, c]) => [a, b, s * c];
  return { center: flip(fromHead(...EYE.c)), axis: flip(dirFromHead(EYE.axis)), up: flip(dirFromHead(EYE.up)), radius: EYE.r * HEAD.k * 0.985, iris: { inner: [0.95, 0.5, 0.035], outer: [0.55, 0.13, 0.008] }, slit: true };
});
export const REGIONS = [
  { name: "face", min: [6.95, 10.0, -0.42], max: [9.0, 12.2, 0.42], h: 0.0085, slack: 3 },
  { name: "feet", min: [-0.6, -0.03, -1.5], max: [3.8, 0.75, 1.5], h: 0.015 },
  { name: "neck", min: [2.4, 5.6, -1.4], max: [8.1, 12.2, 1.4], h: 0.018 },
  { name: "body", min: [-9.1, 0.6, -1.85], max: [5.8, 6.8, 1.85], h: 0.021 },
];
