// リアルなティラノサウルス v3 の形・色・骨。
// 骨格の比率（全長およそ 12 m、腰の高さ 3 m、頭骨 1.4 m）をもとに、頭を少し大きく、しっぽを短く、足と腕を太く長くして（全長およそ 11 m）、筋肉の束と皮ふのしわを重ねて作る。
// 全身の形・色・眉と背中のこぶは "Tyrannosaurus Rex colored"（myfavoritedinosaur.com and LadyofHats、CC BY 3.0）をもとに、作り変えたもの。
// https://commons.wikimedia.org/wiki/File:Tyrannosaurus_Rex_colored.png （動画の概要欄にもクレジットを書く。README を参照）
// 座標: x が前（頭の向き）、y が上、z が右。地面が y=0。単位はメートル。
import { boxDist, clamp, mix, norm3, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { bodyLoft, fbm3, noise3, outlineLoft, sdMuscle, segment, worley2, worley3 } from "./shape-lib.mjs";

/** z だけをつぶした筒（a と b は同じ z） */
const flatCone = (px, py, pz, a, b, r1, r2, zs) => sdRoundCone(px, py, a[2] + (pz - a[2]) / zs, a, b, r1, r2) * zs;

// ============================================================
// 胴・首・しっぽ：横から見た上と下の輪郭と、横幅
// ============================================================
/**
 * しっぽの形：骨格どおりのまっすぐな長いしっぽを、短くして、先を S の字に持ち上げる。
 * 骨格の座標 [x, y] → 作り変えたあとの座標（腰より前はそのまま）
 */
const TAIL_FROM = -0.6;
const tailShape = ([x, y]) => {
  if (x >= TAIL_FROM) return [x, y];
  const t = (TAIL_FROM - x) / 6.6;
  return [TAIL_FROM - 6.6 * 0.8 * t, y - 0.16 * Math.sin(Math.PI * Math.min(t / 0.55, 1)) + 1.15 * smoothstep(0.35, 1.05, t)];
};
const BODY = bodyLoft([
  // 上の輪郭 x,y   下の輪郭 x,y    横幅   太い高さ 上 下
  [-7.2, 2.86, -7.2, 2.82, 0.016, 0.5, 2, 2],
  [-6.7, 2.885, -6.7, 2.765, 0.05, 0.5, 2, 2],
  [-6.0, 2.93, -6.0, 2.69, 0.095, 0.5, 1.95, 2],
  [-5.0, 3.02, -5.0, 2.61, 0.165, 0.5, 1.9, 2],
  [-4.0, 3.15, -4.0, 2.54, 0.25, 0.5, 1.9, 2],
  [-3.0, 3.31, -3.0, 2.47, 0.35, 0.48, 1.9, 2.05],
  [-2.1, 3.47, -2.1, 2.4, 0.45, 0.47, 1.95, 2.1],
  [-1.3, 3.6, -1.3, 2.31, 0.52, 0.46, 2, 2.1],
  [-0.6, 3.7, -0.6, 2.24, 0.55, 0.46, 2.05, 2.1],
  [0.0, 3.74, 0.0, 2.16, 0.57, 0.46, 2.1, 2.1],
  [0.6, 3.71, 0.6, 2.06, 0.62, 0.45, 2.1, 2.15],
  [1.1, 3.62, 1.12, 1.93, 0.68, 0.45, 2.1, 2.15],
  [1.5, 3.54, 1.6, 1.83, 0.7, 0.46, 2.1, 2.15],
  [1.83, 3.49, 2.07, 1.87, 0.67, 0.47, 2.1, 2.1],
  [2.13, 3.48, 2.52, 2.08, 0.59, 0.48, 2.1, 2.0],
  [2.42, 3.55, 2.88, 2.38, 0.5, 0.5, 2.1, 1.95],
  [2.68, 3.68, 3.12, 2.7, 0.44, 0.5, 2.1, 1.95],
  [2.92, 3.83, 3.31, 2.95, 0.41, 0.5, 2.15, 1.95],
  [3.14, 3.94, 3.48, 3.14, 0.385, 0.5, 2.2, 2.0],
  [3.36, 3.99, 3.62, 3.3, 0.355, 0.5, 2.2, 2.0],
].map(([xt, yt, xb, yb, ...rest]) => [...tailShape([xt, yt]), ...tailShape([xb, yb]), ...rest]));
const BOX_BODY = [-5.95, 1.65, -0.95, 3.85, 4.3, 0.95];

function sdBody(px, py, pz, az) {
  const far = boxDist(px, py, pz, BOX_BODY);
  if (far > 0.6) return far;
  let d = BODY.query(px, py, pz);
  if (d > 0.5) return d;
  if (px > -2.6) {
    // しっぽの付け根から太ももへ入る、いちばん大きな筋肉（尾大腿筋）
    if (px < 0.7) d = smin(d, sdMuscle(px, py, az, [-2.1, 2.8, 0.2], [0.15, 2.76, 0.38], 0.36, 0.22), 0.22);
    // 腰の骨（腸骨）の上のふち
    if (px < 1.2) d = smin(d, sdMuscle(px, py, az, [-0.95, 3.42, 0.24], [0.95, 3.46, 0.3], 0.13, 0.12), 0.12);
    if (px > 0.4) {
      // 肩甲骨とその上の筋肉、胸の筋肉、のど、首の筋肉（上の太い束・横の束）
      d = smin(d, sdMuscle(px, py, az, [1.35, 3.18, 0.6], [2.5, 2.42, 0.47], 0.17, 0.1), 0.12);
      d = smin(d, sdEllipsoid(px, py, az, [2.24, 2.5, 0.36], [0.36, 0.38, 0.2]), 0.22);
      d = smin(d, sdMuscle(px, py, az, [1.75, 3.22, 0.2], [3.46, 3.8, 0.24], 0.27, 0.2), 0.14);
      d = smin(d, sdMuscle(px, py, az, [2.1, 2.87, 0.42], [3.4, 3.42, 0.33], 0.19, 0.14), 0.1);
      d = smin(d, sdMuscle(px, py, pz, [2.6, 2.46, 0], [3.64, 3.32, 0], 0.17, 0.15), 0.14);
    }
  }
  return d;
}

// ============================================================
// 頭：頭骨の断面をつなぐ。u が後ろ→鼻先、v が上（v = 0 が上のくちびるの線）
// ============================================================
/**
 * 頭は、骨格の比率より少しだけ大きく長くする（迫力を出す。大きくしすぎると、頭でっかちに見える）。long は前後、big は上下と左右の倍率。
 * u, v と頭の座標の z は、大きくする前の長さ
 */
const HEAD = { o: [3.36, 3.56], tilt: -0.1, long: 1.2, big: 1.14 };
const HU = HEAD.long, HK = HEAD.big;
const HC = Math.cos(HEAD.tilt), HS = Math.sin(HEAD.tilt);
/**
 * 鼻先をまるくする：u が鼻先に近いほど前へのばして、平らな壁にならないようにする。
 * noseOut は形の表の u → 実際の u、noseIn はその逆
 */
const NOSE = { from: 1.12, tip: 1.425, out: 0.05 };
const noseOut = (u) => (u <= NOSE.from ? u : u + NOSE.out * ((u - NOSE.from) / (NOSE.tip - NOSE.from)) ** 3);
const noseIn = (x) => {
  if (x <= NOSE.from) return x;
  let u = x;
  for (let i = 0; i < 5; i++) {
    const t = (u - NOSE.from) / (NOSE.tip - NOSE.from);
    u -= (u + NOSE.out * t ** 3 - x) / (1 + (3 * NOSE.out * t * t) / (NOSE.tip - NOSE.from));
  }
  return u;
};
/** 体の座標 → 頭の座標 */
const toHead = (px, py) => {
  const x = px - HEAD.o[0], y = py - HEAD.o[1];
  return [noseIn((x * HC + y * HS) / HU), (-x * HS + y * HC) / HK];
};
const fromHead = (u, v, z = 0) => [HEAD.o[0] + noseOut(u) * HU * HC - v * HK * HS, HEAD.o[1] + noseOut(u) * HU * HS + v * HK * HC, z * HK];
const dirFromHead = ([u, v, z]) => [u * HC - v * HS, u * HS + v * HC, z];

/** 下あごは、口を少し開けた形で作る（付け根 JOINT のまわりに GAPE だけ下げる） */
const JOINT = [0.1, -0.03];
export const GAPE = 0.36;
const GC = Math.cos(GAPE), GS = Math.sin(GAPE);
const toJaw = (u, v) => {
  const x = u - JOINT[0], y = v - JOINT[1];
  return [JOINT[0] + x * GC - y * GS, JOINT[1] + x * GS + y * GC];
};
const fromJaw = (u, v, z = 0) => {
  const x = u - JOINT[0], y = v - JOINT[1];
  return fromHead(JOINT[0] + x * GC + y * GS, JOINT[1] - x * GS + y * GC, z);
};

// 上の頭。点は [0 頭のてっぺん, 1 上のかど, 2 横の上, 3 横の中, 4 ほお, 5 くちびるの外, 6 くちびるのふち, 7 内側, 8 口の天井]
const UPPER_ROWS = [
    [1.425, [[0, 0.128], [0.012, 0.125], [0.022, 0.113], [0.027, 0.095], [0.025, 0.077], [0.019, 0.063], [0.012, 0.057], [0.006, 0.056], [0, 0.056]]],
    [1.412, [[0, 0.182], [0.034, 0.176], [0.062, 0.152], [0.076, 0.122], [0.076, 0.078], [0.066, 0.04], [0.048, 0.018], [0.026, 0.024], [0, 0.03]]],
    [1.38, [[0, 0.229], [0.045, 0.223], [0.085, 0.19], [0.105, 0.148], [0.109, 0.09], [0.102, 0.034], [0.08, 0.002], [0.048, 0.018], [0, 0.04]]],
    [1.32, [[0, 0.287], [0.054, 0.281], [0.102, 0.238], [0.13, 0.173], [0.139, 0.1], [0.134, 0.028], [0.11, -0.012], [0.07, 0.015], [0, 0.052]]],
    [1.22, [[0, 0.328], [0.062, 0.324], [0.112, 0.28], [0.147, 0.202], [0.161, 0.114], [0.159, 0.026], [0.134, -0.026], [0.09, 0.012], [0, 0.065]]],
    [1.08, [[0, 0.362], [0.068, 0.36], [0.12, 0.318], [0.158, 0.23], [0.18, 0.13], [0.18, 0.026], [0.155, -0.04], [0.108, 0.008], [0, 0.075]]],
    [0.94, [[0, 0.397], [0.075, 0.396], [0.13, 0.354], [0.17, 0.257], [0.195, 0.142], [0.198, 0.028], [0.172, -0.04], [0.12, 0.01], [0, 0.08]]],
    [0.8, [[0, 0.44], [0.084, 0.441], [0.146, 0.402], [0.188, 0.297], [0.22, 0.16], [0.228, 0.036], [0.2, -0.026], [0.142, 0.018], [0, 0.082]]],
    [0.7, [[0, 0.486], [0.096, 0.491], [0.166, 0.456], [0.21, 0.35], [0.268, 0.19], [0.284, 0.054], [0.256, -0.004], [0.185, 0.032], [0, 0.08]]],
    [0.6, [[0, 0.524], [0.108, 0.531], [0.186, 0.5], [0.24, 0.4], [0.332, 0.214], [0.352, 0.07], [0.32, 0.014], [0.235, 0.04], [0, 0.075]]],
    [0.5, [[0, 0.55], [0.114, 0.558], [0.212, 0.526], [0.29, 0.42], [0.39, 0.236], [0.404, 0.085], [0.37, 0.024], [0.27, 0.038], [0, 0.06]]],
    [0.38, [[0, 0.57], [0.112, 0.572], [0.23, 0.53], [0.342, 0.418], [0.428, 0.24], [0.434, 0.085], [0.396, 0.0], [0.29, 0.0], [0, 0.02]]],
    [0.25, [[0, 0.57], [0.118, 0.565], [0.248, 0.514], [0.366, 0.394], [0.434, 0.226], [0.43, 0.07], [0.386, -0.025], [0.28, -0.04], [0, -0.05]]],
    [0.12, [[0, 0.54], [0.13, 0.53], [0.258, 0.474], [0.356, 0.36], [0.406, 0.205], [0.4, 0.058], [0.352, -0.042], [0.25, -0.07], [0, -0.09]]],
    [0.0, [[0, 0.49], [0.13, 0.48], [0.245, 0.42], [0.32, 0.31], [0.355, 0.17], [0.345, 0.04], [0.3, -0.05], [0.21, -0.08], [0, -0.1]]],
    [-0.1, [[0, 0.42], [0.12, 0.41], [0.21, 0.35], [0.265, 0.26], [0.29, 0.15], [0.28, 0.04], [0.24, -0.04], [0.17, -0.07], [0, -0.09]]],
];
/** 下あごの深さ：くちびるより下の点を、下へのばす */
const deepen = (rows, k) => rows.map(([u, pts]) => [u, pts.map(([z, v]) => [z, v < -0.05 ? -0.05 + (v + 0.05) * k : v])]);
/** 鼻すじの高さ：鼻先のほうを厚く高くする。先が低くて細いと、トカゲのような顔になる */
const SNOUT = 0.24;
const raise = (rows) => rows.map(([u, pts]) => [u, pts.map(([z, v]) => [z, v > 0.09 ? 0.09 + (v - 0.09) * (1 + SNOUT * smoothstep(0.8, 1.34, u)) : v])]);

// 下あご。点は [0 口の底, 1 歯ぐきの内, 2 くちびるの上, 3 くちびるの外, 4 横の上, 5 横の下, 6 下のかど, 7 あごの下]
const LOWER_ROWS = [
    [1.385, [[0, -0.062], [0.012, -0.061], [0.024, -0.062], [0.034, -0.072], [0.036, -0.09], [0.028, -0.108], [0.015, -0.117], [0, -0.119]]],
    [1.368, [[0, -0.055], [0.026, -0.05], [0.054, -0.042], [0.069, -0.056], [0.07, -0.082], [0.054, -0.108], [0.028, -0.124], [0, -0.129]]],
    [1.32, [[0, -0.066], [0.045, -0.055], [0.084, -0.03], [0.104, -0.045], [0.108, -0.086], [0.09, -0.136], [0.05, -0.17], [0, -0.178]]],
    [1.22, [[0, -0.082], [0.062, -0.066], [0.114, -0.026], [0.136, -0.04], [0.144, -0.092], [0.122, -0.155], [0.068, -0.197], [0, -0.208]]],
    [1.08, [[0, -0.09], [0.075, -0.074], [0.134, -0.03], [0.156, -0.045], [0.166, -0.102], [0.14, -0.165], [0.078, -0.203], [0, -0.213]]],
    [0.94, [[0, -0.092], [0.085, -0.075], [0.15, -0.03], [0.173, -0.045], [0.186, -0.107], [0.158, -0.176], [0.088, -0.216], [0, -0.226]]],
    [0.8, [[0, -0.09], [0.1, -0.072], [0.178, -0.022], [0.204, -0.036], [0.22, -0.107], [0.187, -0.192], [0.103, -0.238], [0, -0.25]]],
    [0.7, [[0, -0.084], [0.122, -0.064], [0.224, -0.008], [0.252, -0.022], [0.266, -0.103], [0.223, -0.21], [0.123, -0.262], [0, -0.275]]],
    [0.6, [[0, -0.076], [0.15, -0.052], [0.284, 0.008], [0.315, -0.006], [0.326, -0.098], [0.27, -0.23], [0.15, -0.29], [0, -0.304]]],
    [0.5, [[0, -0.066], [0.175, -0.04], [0.334, 0.02], [0.366, 0.006], [0.374, -0.093], [0.31, -0.244], [0.172, -0.312], [0, -0.328]]],
    [0.38, [[0, -0.045], [0.19, -0.02], [0.362, 0.03], [0.398, 0.012], [0.404, -0.087], [0.334, -0.248], [0.185, -0.322], [0, -0.34]]],
    [0.25, [[0, -0.02], [0.19, 0], [0.36, 0.035], [0.398, 0.01], [0.402, -0.082], [0.335, -0.232], [0.183, -0.303], [0, -0.322]]],
    [0.12, [[0, 0], [0.17, 0.012], [0.326, 0.03], [0.364, 0.0], [0.368, -0.08], [0.307, -0.205], [0.166, -0.268], [0, -0.286]]],
    [0.0, [[0, 0], [0.14, 0.008], [0.26, 0.01], [0.295, -0.02], [0.3, -0.08], [0.25, -0.17], [0.135, -0.217], [0, -0.232]]],
];
/** 目より後ろの、頭の上のほうを細くする */
const narrow = (rows) => rows.map(([u, pts]) => {
  const k = smoothstep(0.8, 0.5, u);
  return [u, pts.map(([z, v], i) => [z * (1 - k * [0, 0.1, 0.13, 0.1, 0.03, 0, 0, 0, 0][i]), v])];
});
const UPPER = outlineLoft(narrow(raise(UPPER_ROWS)), (p) => (p[0][1] + p[6][1]) / 2);
const LOWER = outlineLoft(deepen(LOWER_ROWS, 1.3), (p) => (p[0][1] + p[7][1]) / 2);

/**
 * 歯の並ぶ線：くちびるのふちから inset だけ内側。口の先のまん中から、U の字に後ろへ回る。
 * 返すのは、先からの長さ s での位置 [u, z] を求める関数と、線の点
 */
const toothRow = (loft, lip, uMax, uMin, inset) => {
  const edge = [[uMax + 0.002, 0]];
  for (let i = 0; i <= 90; i++) {
    const u = uMax - (uMax - uMin) * Math.pow(i / 90, 1.7);
    edge.push([u, loft.point(lip, u)[0]]);
  }
  const pts = [];
  for (let i = 0; i < edge.length; i++) {
    const a = edge[Math.max(i - 1, 0)], b = edge[Math.min(i + 1, edge.length - 1)];
    const tu = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tu, tz) || 1;
    const p = [edge[i][0] - (tz / l) * inset, edge[i][1] + (tu / l) * inset];
    if (p[1] > 0.004 && (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.012)) pts.push(p);
  }
  pts.unshift([pts[0][0] + 0.001, 0]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = (s) => {
    let i = 0;
    while (i < len.length - 2 && len[i + 1] < s) i++;
    const t = clamp((s - len[i]) / (len[i + 1] - len[i]), 0, 1);
    return [mix(pts[i][0], pts[i + 1][0], t), mix(pts[i][1], pts[i + 1][1], t)];
  };
  return { pts, at };
};
const ROW_UP = toothRow(UPPER, 6, 1.412, 0.6, 0.027);
const ROW_LO = toothRow(LOWER, 2, 1.372, 0.64, 0.024);
/** 歯の並ぶ線までの距離（歯ぐきのふくらみに使う） */
const rowDist = (row, u, v, az, vOf) => {
  let best = 9;
  for (let i = 0; i < row.pts.length - 1; i++) {
    const [au, az0] = row.pts[i], [bu, bz] = row.pts[i + 1];
    if (u < bu - 0.06 || u > au + 0.06) continue;
    const eu = bu - au, ez = bz - az0;
    const t = clamp(((u - au) * eu + (az - az0) * ez) / (eu * eu + ez * ez), 0, 1);
    best = Math.min(best, Math.hypot(u - au - eu * t, az - az0 - ez * t));
  }
  return Math.hypot(best, v - vOf);
};

// 目：頭骨の目の穴の上のほう。前と横のあいだを向く
const EYE = { u: 0.565, v: 0.408, axis: norm3([0.5, 0.1, 0.86]), r: 0.054 };
{
  // 目の高さで、頭の横の表面をさがして、少し中に置く
  let z = 0.5;
  for (let i = 0; i < 200; i++) {
    const d = UPPER.query(EYE.u, EYE.v, z);
    if (Math.abs(d) < 1e-4) break;
    z -= d * 0.7;
  }
  EYE.c = [EYE.u - EYE.axis[0] * 0.016, EYE.v - EYE.axis[1] * 0.016, z + 0.012 - EYE.axis[2] * 0.026];
}
const EYE_UP = (() => {
  const [a, b, c] = EYE.axis;
  // まぶたの長い向き：前が下がって、にらんでいるように見える
  const side = norm3([c, -0.42, -a]);
  const up = [b * side[2] - c * side[1], c * side[0] - a * side[2], a * side[1] - b * side[0]];
  return { side, up: up[1] < 0 ? up.map((x) => -x) : up };
})();
/** 目を中心にした座標 [左右, 上下, 外向き] */
const eyeLocal = (u, v, az) => {
  const x = ((u - EYE.c[0]) * HU) / HK, y = v - EYE.c[1], z = az - EYE.c[2]; // 目の玉はまるいまま
  const { side, up } = EYE_UP;
  return [x * side[0] + y * side[1] + z * side[2], x * up[0] + y * up[1] + z * up[2], x * EYE.axis[0] + y * EYE.axis[1] + z * EYE.axis[2]];
};
/** まぶたのすき間（アーモンド形）。中がマイナス */
const eyeSlit = (ex, ey) => {
  const w = clamp(1 - (ex / 0.05) ** 2, 0, 1);
  // 上のふちはまっすぐで、後ろだけ少し高い（怒った目）
  const upper = 0.009 * Math.pow(w, 0.4) - 0.1 * ex * w, lower = -0.027 * Math.pow(w, 0.75);
  return Math.max(ey - upper, lower - ey, Math.abs(ex) - 0.049);
};

/** 眉の上にならぶ、角のようなこぶ [u, v, z, 半径] */
const BROW_KNOBS = [[0.8, 0.442, 0.14, 0.018], [0.745, 0.465, 0.162, 0.022], [0.675, 0.494, 0.19, 0.029], [0.595, 0.516, 0.22, 0.025], [0.525, 0.522, 0.246, 0.031], [0.45, 0.518, 0.276, 0.024], [0.39, 0.505, 0.294, 0.026], [0.335, 0.485, 0.306, 0.018]];
const NOSTRIL = [1.3, 0.252, 0.113];
const BOX_HEAD = [2.95, 1.98, -0.74, 5.6, 4.62, 0.74];

function sdHeadLocal(u, v, pz, az) {
  // ---- 上の頭 ----
  let up = UPPER.query(u, v, pz);
  if (up < 0.35) {
    // 目の前の小さな角（涙骨）→ 目の後ろのこぶ（後眼窩骨）と、それをつなぐ眉のふち
    up = smin(up, sdMuscle(u, v, az, [0.79, 0.425, 0.135], [0.6, 0.505, 0.215], 0.05, 0.052), 0.05);
    up = smin(up, sdMuscle(u, v, az, [0.62, 0.495, 0.21], [0.4, 0.505, 0.3], 0.056, 0.052), 0.05);
    if (v > 0.38) for (const [a, b, c, k] of BROW_KNOBS) up = smin(up, sdEllipsoid(u, v, az, [a, b, c], [k * 1.5, k * 0.95, k * 1.1]), 0.026);
    // ほお骨、あごを閉じる筋肉のふくらみ、頭の後ろのふち
    up = smin(up, sdMuscle(u, v, az, [0.8, 0.12, 0.215], [0.4, 0.135, 0.41], 0.05, 0.036), 0.06);
    up = smin(up, sdEllipsoid(u, v, az, [0.31, 0.3, 0.355], [0.13, 0.13, 0.07]), 0.06);
    up = smin(up, sdEllipsoid(u, v, az, [0.08, 0.3, 0.3], [0.07, 0.16, 0.08]), 0.08);
    // 目の前の大きなくぼみ（前眼窩窓）と、目の後ろのくぼみ
    up = smax(up, -sdEllipsoid(u, v, az, [0.88, 0.235, 0.235], [0.15, 0.085, 0.058]), 0.07);
    up = smax(up, -sdEllipsoid(u, v, az, [0.445, 0.33, 0.405], [0.045, 0.11, 0.045]), 0.05);
    // 鼻すじの、でこぼこした骨のこぶ
    if (u > 0.68 && u < 1.28 && az < 0.12) {
      const bumps = noise3(u * 17, 3.1, pz * 15 + 7) * 0.6 + noise3(u * 31, 8.7, pz * 28) * 0.4;
      up -= 0.024 * smoothstep(0.42, 0.75, bumps) * smoothstep(0.68, 0.8, u) * smoothstep(1.28, 1.15, u) * smoothstep(0.115, 0.05, az) * smoothstep(0.24, 0.32, v);
    }
    // 鼻先のまるみ：輪切りをつないだだけだと、先が平らな壁になって、アップで潰れて見える
    up = smin(up, sdEllipsoid(noseOut(u), v, az, [1.315, 0.155, 0], [0.21, 0.155, 0.128]), 0.05);
    // 鼻のあな（ふちが少し盛り上がる）
    up = smin(up, sdEllipsoid(u, v, az, [NOSTRIL[0], NOSTRIL[1], NOSTRIL[2] - 0.012], [0.056, 0.038, 0.026]), 0.022);
    up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] - 0.03, NOSTRIL[1] - 0.012, NOSTRIL[2] - 0.012], [NOSTRIL[0] + 0.032, NOSTRIL[1] + 0.012, NOSTRIL[2] + 0.004], 0.017, 0.036), 0.01);
    // 耳のあな
    up = smax(up, -sdEllipsoid(u, v, az, [0.145, 0.27, 0.42], [0.012, 0.022, 0.05]), 0.012);
    // 歯ぐき（上）
    if (u > 0.5) {
      if (up < 0.06) up = smin(up, rowDist(ROW_UP, u, v, az, UPPER.point(6, clamp(u, 0, 1.41))[1] + 0.024) - 0.017, 0.016);
    }
  }
  // ---- 下あご ----
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, pz);
  if (lo < 0.35) {
    if (ju > 0.5) {
      if (lo < 0.06) lo = smin(lo, rowDist(ROW_LO, ju, jv, az, LOWER.point(2, clamp(ju, 0, 1.37))[1] - 0.02) - 0.016, 0.016);
    }
    // あご先のまるみ（鼻先と同じ理由）
    lo = smin(lo, sdEllipsoid(ju, jv, az, [1.29, -0.125, 0], [0.155, 0.085, 0.09]), 0.04);
    // 舌
    lo = smin(lo, sdMuscle(ju, jv, pz, [0.3, -0.06, 0], [1.16, -0.058, 0], 0.036, 0.088), 0.02);
    // あごの後ろの筋肉
    lo = smin(lo, sdEllipsoid(ju, jv, az, [0.26, -0.1, 0.34], [0.17, 0.13, 0.075]), 0.07);
  }
  // 口の角より後ろはなめらかにつながり、前は離れている
  let d = smin(up, lo, mix(0.11, 0.008, smoothstep(0.36, 0.56, u)));
  // 口の角の、のびた皮（上あごと下あごのあいだ）
  const w = [Math.cos(GAPE / 2), Math.sin(GAPE / 2)];
  const x = u - JOINT[0], y = v - JOINT[1];
  const mu = JOINT[0] + x * w[0] - y * w[1], mv = JOINT[1] + x * w[1] + y * w[0];
  d = smin(d, sdEllipsoid(mu, mv, az, [0.36, 0.0, 0.35], [0.17, 0.12, 0.05]), 0.05);

  // ---- 目 ----
  if (u > 0.35 && u < 0.8 && v > 0.2 && v < 0.6) {
    const [ex, ey, ez] = eyeLocal(u, v, az);
    const r = Math.hypot(ex, ey, ez);
    if (r < 0.16) {
      // 目のまわりのくぼみ → 目の玉の入る穴 → まぶた（すき間のあいた殻）
      d = smax(d, -(Math.hypot(ex * 0.9, ey * 1.05, ez - 0.05) - 0.062), 0.03);
      d = smin(d, r - EYE.r - 0.008, 0.02);
      // 眉のひさし：上まぶたのまるみをかくし、目に影を落とす
      d = smin(d, sdMuscle(ex, ey, ez, [0.085, 0.024, 0.036], [-0.08, 0.047, 0.034], 0.022, 0.024), 0.018);
      d = smax(d, -Math.max(r - EYE.r - 0.001, -ez), 0.004);
      d = smax(d, -Math.max(eyeSlit(ex, ey), r - EYE.r - 0.045, -ez), 0.005);
      const lid = smax(Math.abs(r - EYE.r - 0.0075) - 0.007, -eyeSlit(ex, ey), 0.006);
      if (ez > -0.04) d = smin(d, lid, 0.012);
    }
  }
  return d;
}
const sdHead = (px, py, pz, az) => {
  const far = boxDist(px, py, pz, BOX_HEAD);
  if (far > 0.3) return far;
  const [u, v] = toHead(px, py);
  return sdHeadLocal(u, v, pz / HK, az / HK) * HK;
};

// ============================================================
// 足
// ============================================================
const HIP = [0.02, 2.95, 0.4];
/** ひざを前へ、足首を後ろへずらして、ばねのように曲がった足にする量（高さごと） */
const legBend = (y) => 0.2 * smoothstep(2.9, 1.9, y) - 0.38 * smoothstep(1.8, 0.8, y) + 0.18 * smoothstep(0.75, 0.2, y);
const KNEE0 = [0.72, 1.87, 0.55], ANKLE0 = [0.19, 0.79, 0.45]; // ずらす前
const KNEE = [KNEE0[0] + legBend(KNEE0[1]), KNEE0[1], KNEE0[2]];
const ANKLE = [ANKLE0[0] + legBend(ANKLE0[1]), ANKLE0[1], ANKLE0[2]];
const BALL = [0.4, 0.17, 0.42];
const along = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** 指：[付け根, 骨の長さの並び, 向き（角度）, 太さ] */
const TOES = [
  { ang: 0.03, lens: [0.29, 0.23, 0.17], r: 0.122, dz: 0 },
  { ang: -0.5, lens: [0.23, 0.2], r: 0.112, dz: -0.09 },
  { ang: 0.5, lens: [0.19, 0.16, 0.12], r: 0.108, dz: 0.09 },
].map(({ ang, lens, r, dz }) => {
  const dir = [Math.cos(ang), 0, Math.sin(ang)];
  const pts = [[BALL[0] + 0.02, 0.135, BALL[2] + dz]];
  let h = 0.135;
  for (const l of lens) {
    const p = pts[pts.length - 1];
    h = Math.max(h - 0.028, 0.066);
    pts.push([p[0] + dir[0] * l, h, p[2] + dir[2] * l]);
  }
  return { dir, pts, r };
});
const BOX_LEG = [-1.25, -0.02, 0.0, 1.62, 3.7, 1.12];

function sdLeg(x, py, az) {
  const far = boxDist(x, py, az, BOX_LEG);
  if (far > 0.5) return far;
  const px = x - legBend(py);
  let d = 9;
  if (py > 1.2) {
    // 太もも：腰から広がる大きな外側の筋肉、前の束、後ろの束（ひざのうしろへ入る）
    d = flatCone(px, py, az, [0.02, 2.92, 0.5], [0.64, 1.98, 0.52], 0.7, 0.36, 0.62);
    d = smin(d, sdEllipsoid(px, py, az, [0.2, 2.62, 0.66], [0.54, 0.66, 0.25]), 0.12);
    d = smin(d, sdMuscle(px, py, az, [0.38, 3.45, 0.52], [0.93, 1.82, 0.57], 0.3, 0.23), 0.045);
    d = smin(d, sdMuscle(px, py, az, [-0.78, 3.25, 0.46], [0.4, 1.6, 0.55], 0.31, 0.22), 0.05);
    d = smin(d, sdMuscle(px, py, az, [-0.66, 2.88, 0.34], [0.36, 1.85, 0.45], 0.27, 0.2), 0.12);
    // ひざ
    d = smin(d, sdEllipsoid(px, py, az, [KNEE0[0] + 0.1, KNEE0[1] - 0.02, 0.555], [0.155, 0.21, 0.16]), 0.08);
  }
  if (py < 2.2) {
    // すね：骨のすじ、ふくらはぎ（外と内）、前の筋肉、アキレスけん
    const [K, A, B2] = [KNEE0, ANKLE0, BALL];
    d = smin(d, sdRoundCone(px, py, az, [K[0] - 0.02, K[1] - 0.05, K[2] - 0.01], [A[0] + 0.02, A[1] + 0.03, A[2]], 0.19, 0.105), 0.08);
    d = smin(d, sdMuscle(px, py, az, [0.5, 2.06, K[2] + 0.06], [0.17, 0.95, A[2] + 0.02], 0.205, 0.15), 0.05);
    d = smin(d, sdMuscle(px, py, az, [0.48, 2.0, K[2] - 0.09], [0.18, 1.0, A[2] - 0.03], 0.185, 0.13), 0.05);
    d = smin(d, sdMuscle(px, py, az, [0.83, 1.9, K[2] + 0.04], [0.29, 0.86, A[2] + 0.02], 0.12, 0.115), 0.045);
    d = smin(d, sdRoundCone(px, py, az, [0.18, 1.25, A[2] + 0.01], [0.07, 0.8, A[2]], 0.065, 0.045), 0.06);
    // 足首、足の甲（3本の骨が並ぶ）、後ろのけん
    d = smin(d, sdEllipsoid(px, py, az, [A[0], A[1], A[2]], [0.13, 0.13, 0.145]), 0.06);
    d = smin(d, sdEllipsoid(px, py, az, [0.072, 0.76, A[2]], [0.062, 0.095, 0.075]), 0.05);
    d = smin(d, sdRoundCone(px, py, az, [0.2, 0.74, A[2]], [0.385, 0.24, B2[2]], 0.12, 0.145), 0.05);
    d = smin(d, sdRoundCone(px, py, az, [0.215, 0.7, A[2] - 0.062], [0.385, 0.22, B2[2] - 0.076], 0.07, 0.09), 0.035);
    d = smin(d, sdRoundCone(px, py, az, [0.215, 0.7, A[2] + 0.062], [0.385, 0.22, B2[2] + 0.076], 0.07, 0.09), 0.035);
    d = smin(d, sdRoundCone(px, py, az, [0.08, 0.72, A[2]], [0.29, 0.17, B2[2]], 0.048, 0.064), 0.05);
  }
  if (py < 0.6) {
    // 足のうらの肉球と、3本の指（節ごとにふくらむ）、後ろの小さな指
    d = smin(d, sdEllipsoid(px, py, az, [BALL[0] - 0.02, 0.1, BALL[2]], [0.185, 0.115, 0.175]), 0.05);
    for (const { pts, r } of TOES) {
      for (let i = 0; i < pts.length - 1; i++) {
        const t = i / (pts.length - 1);
        const a = pts[i], b = pts[i + 1];
        d = smin(d, sdRoundCone(px, py, az, a, b, mix(r, r * 0.6, t), mix(r, r * 0.6, t + 1 / (pts.length - 1))), 0.03);
        const m = along(a, b, 0.55);
        d = smin(d, sdEllipsoid(px, py, az, [m[0], Math.max(m[1] - 0.03, 0.045), m[2]], [0.095, 0.055, r * 0.9 * (1 - 0.35 * t)]), 0.025);
      }
    }
    d = smin(d, sdRoundCone(px, py, az, [0.29, 0.44, BALL[2] - 0.1], [0.25, 0.3, BALL[2] - 0.15], 0.045, 0.034), 0.03);
  }
  return d;
}

/** つめ：太い根もとから、下へ曲がりながらとがる。[点の並び] */
const clawPoints = (tip, dir, len, r, drop) =>
  [0, 0.35, 0.7, 1].map((t) => [tip[0] + dir[0] * len * t, Math.max(tip[1] + 0.012 - drop * t * t, 0.014), tip[2] + dir[2] * len * t, r * (1 - 0.82 * t)]);
const FOOT_CLAWS = [
  ...TOES.map(({ dir, pts, r }, i) => clawPoints(pts[pts.length - 1], dir, i === 0 ? 0.26 : 0.23, r * 0.64, 0.05)),
  [[0.25, 0.3, BALL[2] - 0.15, 0.027], [0.245, 0.255, BALL[2] - 0.17, 0.019], [0.262, 0.215, BALL[2] - 0.18, 0.006]],
];
function sdChainSmooth(px, py, az, pts) {
  let d = 9;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, sdRoundCone(px, py, az, pts[i], pts[i + 1], pts[i][3], pts[i + 1][3]));
  return d;
}

// ============================================================
// 腕：小さくて、2本指
// ============================================================
const SHOULDER = [2.36, 2.44, 0.47];
/** 腕の長さの倍率。下の数字は、のばす前の形（肩のまわりにのばす） */
const ARM = 1.42;
const toArm = (px, py, az) => [px, py, az].map((v, i) => SHOULDER[i] + (v - SHOULDER[i]) / ARM);
const fromArm = (p) => p.map((v, i) => SHOULDER[i] + (v - SHOULDER[i]) * ARM);
const ELBOW0 = [2.2, 2.12, 0.575], WRIST0 = [2.42, 1.98, 0.555];
const ELBOW = fromArm(ELBOW0), WRIST = fromArm(WRIST0), FINGERTIP = fromArm([2.58, 1.85, 0.55]);
const FINGERS = [
  [[2.42, 1.98, 0.575, 0.043], [2.49, 1.9, 0.585, 0.036], [2.535, 1.83, 0.58, 0.027]],
  [[2.43, 1.985, 0.53, 0.04], [2.52, 1.93, 0.525, 0.034], [2.58, 1.865, 0.52, 0.026]],
];
const HAND_CLAWS = [
  [[2.535, 1.83, 0.58, 0.024], [2.552, 1.77, 0.575, 0.016], [2.54, 1.71, 0.565, 0.004]],
  [[2.58, 1.865, 0.52, 0.023], [2.605, 1.81, 0.515, 0.015], [2.598, 1.75, 0.507, 0.004]],
];
const BOX_ARM = [2.02, 1.68, 0.3, 2.7, 2.72, 0.75];
function sdArm(x, y, z) {
  const [px, py, az] = toArm(x, y, z);
  const far = boxDist(px, py, az, BOX_ARM);
  if (far > 0.35) return far * ARM;
  let d = sdRoundCone(px, py, az, SHOULDER, ELBOW0, 0.12, 0.078);
  d = smin(d, sdMuscle(px, py, az, [2.4, 2.46, 0.5], [2.24, 2.12, 0.585], 0.1, 0.075), 0.04);
  d = smin(d, sdEllipsoid(px, py, az, [ELBOW0[0] - 0.02, ELBOW0[1], ELBOW0[2]], [0.07, 0.075, 0.065]), 0.03);
  d = smin(d, sdRoundCone(px, py, az, ELBOW0, WRIST0, 0.076, 0.05), 0.04);
  d = smin(d, sdEllipsoid(px, py, az, [2.43, 1.98, 0.553], [0.062, 0.05, 0.056]), 0.025);
  for (const f of FINGERS) d = smin(d, sdChainSmooth(px, py, az, f), 0.018);
  return d * ARM;
}

const sdClaws = (px, py, az) => {
  let d = 9;
  if (py < 0.45) for (const c of FOOT_CLAWS) d = Math.min(d, sdChainSmooth(px, py, az, c));
  else if (px > 2.4 && px < 2.95 && py < 1.85) {
    const [x, y, z] = toArm(px, py, az);
    for (const c of HAND_CLAWS) d = Math.min(d, sdChainSmooth(x, y, z, c) * ARM);
  }
  return d;
};

// ============================================================
// 全体
// ============================================================
/** こまかいしわを入れる前の形 */
function sdBase(px, py, pz) {
  const az = Math.abs(pz);
  let d = sdBody(px, py, pz, az);
  d = smin(d, sdHead(px, py, pz, az), 0.13);
  // 太ももと胴：上ではなめらかにとけこみ、前（わき腹との境目）はくぼみを残す
  d = smin(d, sdLeg(px, py, az), mix(0.085, 0.3, smoothstep(2.85, 3.4, py)));
  if (px > 0.5 && px < 1.4 && py > 1.6 && py < 3.0) d = smin(d, sdMuscle(px, py, az, [1.02, 2.62, 0.62], [0.98, 1.96, 0.48], 0.09, 0.09), 0.1); // わき腹からひざへの皮
  d = smin(d, sdArm(px, py, az), 0.09);
  d = smin(d, sdClaws(px, py, az), 0.008);
  return smax(d, 0.004 - py, 0.02);
}

/** しわのみぞ。細長いマス目の境目に入れる（a にそった向きの間かく sa、直角の向きの長さ sb） */
const crease = (a, b, sa, sb, seed, width = 0.16) => {
  const [f1, f2] = worley2(a / sa, b / sb, seed);
  const e = (f2 - f1) / width;
  return Math.exp(-e * e);
};

/** 首から背中、しっぽへ並ぶこぶ（0〜1）。s は体にそった長さ、around は背すじのまん中からの長さ */
const backKnob = (s, around) => {
  if (around > 0.42) return 0;
  let k = 0;
  // [まん中からの距離, 並ぶ間かく, 大きさ, ずらし]
  for (const [off, step, size, shift] of [[0, 0.16, 0.058, 0], [0.14, 0.21, 0.05, 0.5], [0.3, 0.33, 0.044, 0.2]]) {
    const t = s / step + shift, c = (t - Math.floor(t) - 0.5) * step;
    k = Math.max(k, smoothstep(1, 0.25, Math.hypot(c * 0.8, around - off) / (size * (0.75 + 0.5 * noise3(Math.floor(t) * 3.7, off * 40, 1.5)))));
  }
  return k * smoothstep(1.2, 2.8, s);
};

/** 皮ふの凹凸（外向きがプラス）。d は表面までのおよその距離 */
function detail(px, py, pz, d) {
  if (d > 0.05 || d < -0.05) return 0;
  const az = Math.abs(pz);
  const [u, v] = toHead(px, py);
  const head = smoothstep(-0.02, 0.2, u) * smoothstep(-0.75, -0.45, v);
  const foot = 1 - smoothstep(0.5, 1.0, py);
  let h = 0;
  // 体ぜんたいの、ゆるい凹凸（肉のむら）
  h += 0.02 * (fbm3(px * 1.7, py * 1.7, pz * 1.7 + 4, 3) - 0.5) * (1 - head) * (1 - foot);
  h += 0.007 * (fbm3(px * 6, py * 6, pz * 6, 3) - 0.5) * (1 - 0.4 * head);

  // 体にそった座標：s はしっぽの先からの長さ、around は背中からぐるっと回った長さ
  const db = head < 1 ? BODY.query(px, py, pz) : 9;
  const s = BODY.s, around = BODY.a * BODY.r * Math.sign(pz || 1);
  const onBody = 1 - smoothstep(0.02, 0.1, db - d);
  if (onBody > 0 && head < 1) {
    const w = onBody * (1 - head);
    const warp = 0.09 * (fbm3(px * 2.1, py * 2.1, pz * 2.1, 2) - 0.5);
    // 首からのど：輪のように回る深いしわ。のど側ほど深い
    const neck = smoothstep(1.75, 2.35, px + (py - 3) * 0.25) * w;
    if (neck > 0) {
      const throat = smoothstep(0.35, 0.8, BODY.a / Math.PI);
      const c = crease(s + warp, around, 0.085, 0.42, 3) * mix(0.45, 1, throat);
      const c2 = crease(s + warp * 1.4, around, 0.038, 0.2, 9, 0.2);
      h -= neck * (0.017 * c + 0.0045 * c2);
    }
    // あばら：皮の下にうっすら
    const rib = smoothstep(0.85, 1.2, px) * smoothstep(2.15, 1.75, px) * smoothstep(2.05, 2.35, py) * smoothstep(3.4, 3.1, py) * w;
    if (rib > 0) h += 0.0075 * rib * Math.sin((px + (py - 2.6) * 0.22) * 26 + 2.2 * noise3(px * 2, py * 2, 5));
    // おなか：横に走る浅いしわ
    const belly = smoothstep(0.62, 0.82, BODY.a / Math.PI) * smoothstep(0.1, 0.5, px) * smoothstep(2.3, 1.9, px) * w;
    if (belly > 0) h -= belly * 0.0085 * crease(s + warp, around, 0.12, 0.5, 21);
    // しっぽ：骨の節ごとの、かすかな輪
    const tail = smoothstep(-0.9, -1.8, px) * w;
    if (tail > 0) h -= tail * 0.0055 * crease(s + warp * 0.6, around, 0.13, 0.5, 31);
    // 背すじ：角のようなこぶが、列になって並ぶ
    h += 0.03 * w * backKnob(s, Math.abs(around));
    // 背中とわき腹に、まばらな大きいウロコ
    const back = smoothstep(0.62, 0.3, BODY.a / Math.PI) * w * (1 - 0.6 * neck);
    if (back > 0) {
      const [f1, , id] = worley3(px * 7.5, py * 7.5, pz * 7.5, 5);
      if (id > 0.52) h += back * 0.0085 * smoothstep(0.23, 0.08, f1) * (0.6 + 0.8 * (id - 0.52));
    }
  }
  // 足の付け根・ひざ・足首のしわ
  const [, tThigh] = segment(px, py, az, HIP, KNEE);
  const knee = smoothstep(0.42, 0.12, Math.hypot(px - KNEE[0], (py - KNEE[1]) * 0.9, (az - KNEE[2]) * 0.7));
  if (knee > 0) h -= knee * 0.011 * crease(py + 0.35 * px, pz + px * 0.6, 0.062, 0.24, 41);
  const ankle = smoothstep(0.3, 0.08, Math.hypot(px - ANKLE[0], py - ANKLE[1] + 0.02, (az - ANKLE[2]) * 0.6));
  if (ankle > 0) h -= ankle * 0.0085 * crease(py - 0.25 * px, pz * 1.2 + px, 0.042, 0.17, 43);
  const groin = smoothstep(0.55, 0.85, px) * smoothstep(1.35, 1.0, px) * smoothstep(1.75, 2.1, py) * smoothstep(3.15, 2.7, py) * smoothstep(0.35, 0.55, az);
  if (groin > 0) h -= groin * 0.013 * crease(px + 0.18 * (py - 2.3) + 0.05 * noise3(px * 3, py * 3, pz * 3), py, 0.075, 0.45, 45);
  const rump = smoothstep(-0.25, -0.5, px) * smoothstep(-1.25, -0.85, px) * smoothstep(1.9, 2.15, py) * smoothstep(3.0, 2.6, py);
  if (rump > 0) h -= rump * 0.011 * crease(px * 0.8 - 0.5 * py, py + pz, 0.09, 0.4, 47);
  // 足の指の上の、横にならぶうろこ板
  if (py < 0.3 && py > 0.05) {
    for (const { pts, dir } of TOES) {
      const t = (px - pts[0][0]) * dir[0] + (az - pts[0][2]) * dir[2];
      const side = Math.abs(-(px - pts[0][0]) * dir[2] + (az - pts[0][2]) * dir[0]);
      if (t > -0.05 && t < 0.8 && side < 0.09) {
        const q = Math.abs(((t * 21) % 1 + 1) % 1 - 0.5) * 2;
        h -= 0.0065 * smoothstep(0.8, 1, q) * smoothstep(0.07, 0.04, side) * smoothstep(0.05, 0.1, py);
      }
    }
  }
  // 腕のしわ
  if (px > 1.9 && px < 2.9 && py < 2.6 && az > 0.35) h -= 0.005 * crease(py + 0.4 * px, pz, 0.036, 0.12, 51) * smoothstep(2.6, 2.4, py);

  // 顔：骨にはりついた、ごつごつした皮。目のまわりは細かいしわ
  if (head > 0) {
    const [ju] = toJaw(u, v);
    const front = Math.max(u, ju);
    h += head * 0.0095 * (fbm3(px * 11 + 3, py * 11, pz * 11, 3) - 0.5);
    const [f1, f2, id] = worley3(px * 24, py * 24, pz * 24, 11);
    const top = smoothstep(0.24, 0.36, v) * smoothstep(0.6, 0.85, u);
    const plates = head * (0.12 + 0.75 * top + 0.4 * smoothstep(0.55, 0.7, noise3(px * 5 + 3, py * 5, pz * 5))) * smoothstep(0.35, 0.6, front);
    h += plates * (0.0045 * smoothstep(0.02, 0.22, f2 - f1) + 0.004 * (id - 0.5));
    const [ex, ey, ez] = eyeLocal(u, v, az / HK);
    const er = Math.hypot(ex, ey * 1.1, ez * 0.6);
    const lids = smoothstep(0.052, 0.062, er) * smoothstep(0.15, 0.085, er);
    if (lids > 0) h -= lids * 0.0052 * crease(er + 0.008 * noise3(px * 25, py * 25, pz * 25), Math.atan2(ey, ex) * 0.085, 0.0165, 0.075, 61, 0.22);
    // ほおとあごの付け根の、縦のしわ
    const corner = smoothstep(0.62, 0.4, u) * smoothstep(0.05, 0.25, u) * smoothstep(0.26, 0.05, v);
    if (corner > 0) h -= head * corner * 0.0095 * crease(u + 0.22 * v + 0.02 * noise3(px * 7, py * 7, pz * 7), v * 1.0 + pz * 0.5, 0.058, 0.26, 63);
    // くちびるのふちの、歯の根もとに合わせたふくらみ
    const lipU = smoothstep(0.075, 0.03, Math.abs(v - 0.015)) * smoothstep(0.55, 0.75, u);
    h += lipU * 0.0042 * Math.sin(u * 76);
  }
  return h;
}

export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.05 || d < -0.05) return d;
  if (py < 0.42 || (px > 2.4 && py < 1.75)) {
    // つめは、つるつる
    if (sdClaws(px, py, Math.abs(pz)) < d + 0.004) return d;
  }
  return d - detail(px, py, pz, d);
}

// ============================================================
// 色（sRGB 0〜1）と、材質の値
// ============================================================
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const PAL = {
  back: [0.2, 0.1, 0.045],
  flank: [0.5, 0.315, 0.1],
  belly: [0.56, 0.525, 0.46],
  band: [0.125, 0.055, 0.032],
  ember: [0.42, 0.21, 0.06],
  rust: [0.34, 0.145, 0.05],
  face: [0.47, 0.275, 0.085],
  lip: [0.52, 0.35, 0.19],
  foot: [0.17, 0.1, 0.066],
  knob: [0.62, 0.45, 0.18],
  claw: [0.15, 0.13, 0.115],
  gum: [0.5, 0.16, 0.15],
  tongue: [0.68, 0.17, 0.17],
  throat: [0.16, 0.05, 0.05],
  lid: [0.08, 0.05, 0.038],
};

/** 口の中の度合い（上は天井と歯ぐき、下は底と舌） */
function mouthInside(u, v, az) {
  if (u < 0.12 || v < -0.8 || v > 0.3) return [0, 0];
  let up = 0, lo = 0;
  if (u < 1.43 && UPPER.query(u, v, az) < 0.04) {
    const [lz, lv] = UPPER.point(6, clamp(u, 0, 1.42));
    const vc = (UPPER.point(0, clamp(u, 0, 1.42))[1] + lv) / 2;
    up = smoothstep(0.0, 0.06, UPPER.a - Math.atan2(lz, lv - vc));
  }
  const [ju, jv] = toJaw(u, v);
  if (ju < 1.4 && LOWER.query(ju, jv, az) < (az < 0.12 ? 0.14 : 0.05)) {
    const [lz, lv] = LOWER.point(2, clamp(ju, 0, 1.38));
    const vc = (LOWER.point(0, clamp(ju, 0, 1.38))[1] + LOWER.point(7, clamp(ju, 0, 1.38))[1]) / 2;
    lo = smoothstep(0.0, 0.08, Math.atan2(lz, lv - vc) - LOWER.a);
  }
  // くちびるより外の皮ふには色をつけない
  const inner = (loft, i, x) => smoothstep(0.0, -0.02, az - loft.point(i, x)[0]);
  return [up * inner(UPPER, 6, clamp(u, 0, 1.42)) * smoothstep(1.4, 1.375, u), lo * inner(LOWER, 2, clamp(ju, 0, 1.38)) * smoothstep(1.36, 1.335, ju)];
}

/** 頂点の色と材質。返すのは { rgb, wet: ぬれたつや, claw, scale: うろこの強さ, wrinkle: 細かいしわの強さ } */
export function paint([px, py, pz], [nx, ny]) {
  const az = Math.abs(pz);
  if (sdClaws(px, py, az) < 0.006) {
    const t = clamp((py < 0.6 ? 1 - py / 0.09 : 0.5), 0, 1);
    return { rgb: lerp3(PAL.claw, [0.36, 0.32, 0.27], 0.35 * fbm3(px * 30, py * 30, pz * 30, 2) + 0.15 * t), wet: 0.35, claw: 1, scale: 0, wrinkle: 0 };
  }
  const [u, v] = toHead(px, py);
  const head = smoothstep(-0.02, 0.22, u) * smoothstep(-0.75, -0.45, v);
  const foot = 1 - smoothstep(0.35, 1.1, py);
  const n1 = fbm3(px * 0.8, py * 0.8, pz * 0.8 + 9, 3);
  const n2 = fbm3(px * 3.1 + 5, py * 3.1, pz * 3.1, 4);
  const n3 = fbm3(px * 11, py * 11 + 3, pz * 11, 3);

  // 背中は暗く、わき腹は中くらい、おなかは明るい（高さでなく体の回りの角度で決める）
  BODY.query(px, py, pz);
  const a = BODY.a / Math.PI + 0.16 * (n1 - 0.5) + 0.07 * (n2 - 0.5);
  let c = lerp3(PAL.back, PAL.flank, smoothstep(0.16, 0.42, a));
  c = lerp3(c, PAL.belly, smoothstep(0.58, 0.7, a + 0.16 * (n2 - 0.5) + 0.1 * (n3 - 0.5)) * (1 - foot));
  c = lerp3(c, PAL.ember, 0.45 * smoothstep(0.5, 0.75, fbm3(px * 0.55 + 20, py * 0.55, pz * 0.55, 3)));

  // 背中からわき腹へのびる、ちぎれた暗い帯。しっぽでは輪になる
  const s = BODY.s;
  const bw = s * 1.75 + 2.6 * (fbm3(px * 0.75, py * 1.6, pz * 0.8 + 3, 4) - 0.5) - 0.8 * a;
  const bands = 1 - smoothstep(0.1, 0.34, Math.abs(bw - Math.floor(bw) - 0.5) + 0.5 * (n2 - 0.5));
  const reach = smoothstep(0.68, 0.24, a) + 0.4 * smoothstep(-1.5, -4, px);
  const broken = smoothstep(0.34, 0.62, fbm3(px * 1.9 + 31, py * 1.9, pz * 1.9, 3));
  c = lerp3(c, PAL.band, 0.88 * clamp(bands * reach * mix(0.5, 1.25, broken), 0, 1) * (1 - head) * (1 - foot));
  c = lerp3(c, PAL.knob, 0.4 * backKnob(s, BODY.a * BODY.r) * (1 - head));
  // 明るいウロコの小さな点々
  c = lerp3(c, PAL.belly, 0.28 * smoothstep(0.62, 0.72, fbm3(px * 7.5 + 2, py * 7.5, pz * 7.5, 2)) * smoothstep(0.15, 0.4, a) * (1 - head));
  // わき腹から首の、ふちのはっきりした大きなまだら
  const blot = fbm3(px * 1.35 + 60, py * 1.7, pz * 1.35, 4) + 0.12 * (n2 - 0.5);
  c = lerp3(c, mul3(PAL.band, 1.5), 0.35 * smoothstep(0.53, 0.57, blot) * smoothstep(0.82, 0.5, a) * (1 - head) * (1 - foot));
  c = lerp3(c, mul3(PAL.belly, 0.82), 0.3 * smoothstep(0.45, 0.4, blot) * smoothstep(0.22, 0.5, a) * (1 - head) * (1 - foot));
  // 太ももの外側にも、うすいまだら
  c = lerp3(c, PAL.band, 0.32 * smoothstep(0.56, 0.7, n2) * (1 - foot) * (1 - head) * smoothstep(0.75, 0.4, a));

  // 足：灰色がかり、下は土でよごれる
  // 太ももの外側はわき腹と同じ色、ひざから下は灰色がかる
  const outer = smoothstep(0.42, 0.62, az) * smoothstep(-1.0, -0.6, px) * smoothstep(1.35, 1.0, px) * smoothstep(3.0, 2.5, py);
  c = lerp3(c, lerp3(PAL.ember, PAL.flank, smoothstep(0.35, 0.65, n2)), 0.6 * outer);
  // 腕の外がわも、わき腹と同じ色
  if (px > 1.9 && px < 2.9 && py < 2.6 && az > 0.35) c = lerp3(c, lerp3(PAL.flank, PAL.ember, n2), 0.8 * smoothstep(0.03, 0.0, sdArm(px, py, az)) * smoothstep(0.5, 0.62, az));
  c = lerp3(c, PAL.foot, 0.92 * (1 - smoothstep(0.35, 1.35, py + 0.3 * (n1 - 0.5))));

  // 顔
  if (head > 0) {
    const [ju, jv] = toJaw(u, v);
    let f = lerp3(PAL.face, PAL.back, smoothstep(0.24, 0.42, v + 0.1 * (n2 - 0.5)));
    f = lerp3(f, PAL.belly, 0.62 * smoothstep(-0.08, -0.22, jv) * smoothstep(1.35, 0.9, ju));
    // 眉・鼻すじ・ほおに、さび色
    const brow = smoothstep(0.24, 0.08, Math.hypot(u - 0.6, (v - 0.49) * 1.3, (az / HK - 0.21) * 0.8));
    const snout = smoothstep(0.24, 0.33, v) * smoothstep(0.72, 0.95, u) * smoothstep(0.14, 0.04, az / HK);
    f = lerp3(f, PAL.rust, clamp(0.55 * brow + 0.42 * snout, 0, 0.7) * (0.55 + 0.9 * (n2 - 0.3)));
    // 眉のこぶは黄色い角の色
    let knob = 0;
    if (v > 0.38) for (const [a0, b0, c0, k] of BROW_KNOBS) knob = Math.max(knob, smoothstep(k * 1.35, k * 0.7, Math.hypot((u - a0) * 0.75, v - b0 - k * 0.35, az / HK - c0)));
    f = lerp3(f, PAL.knob, 0.7 * knob * (0.6 + 0.8 * n3));
    // くちびるのふちは明るく、あごに暗いまだら
    const lip = Math.max(smoothstep(0.085, 0.02, Math.abs(v - 0.0)) * smoothstep(0.45, 0.7, u), smoothstep(0.07, 0.02, Math.abs(jv + 0.05)) * smoothstep(0.45, 0.7, ju));
    f = lerp3(f, PAL.lip, 0.55 * lip);
    f = lerp3(f, PAL.band, 0.5 * smoothstep(0.55, 0.68, fbm3(px * 5.5 + 8, py * 5.5, pz * 5.5, 3)) * smoothstep(1.25, 1.0, Math.max(u, ju))); // 鼻先とあごの先が黒いと、平らに見える
    // 目のまわりは暗い
    const [ex, ey, ez] = eyeLocal(u, v, az / HK);
    const er = Math.hypot(ex * 0.85, ey, ez);
    f = lerp3(f, PAL.lid, 0.85 * smoothstep(0.098, 0.062, er));
    c = lerp3(c, f, head);
  }
  c = mul3(c, 0.82 + 0.3 * n3 + 0.12 * (n2 - 0.5));

  // 鼻のあな・耳のあなの奥は暗い
  const hole = Math.min(Math.hypot((u - NOSTRIL[0]) * 0.55, v - NOSTRIL[1], az / HK - NOSTRIL[2] + 0.02), Math.hypot(u - 0.145, (v - 0.27) * 0.6, az / HK - 0.375));
  c = lerp3(c, [0.05, 0.035, 0.03], head * smoothstep(0.026, 0.012, hole));

  // 口の中
  let wet = 0, scale = 1;
  if (head > 0) {
    const [up, lo] = mouthInside(u, v, az / HK);
    const inside = Math.max(up, lo) * smoothstep(0.24, 0.4, u);
    if (inside > 0) {
      const [ju, jv] = toJaw(u, v);
      const isTongue = lo > up && az / HK < 0.1 && ju > 0.3 && ju < 1.17 ? smoothstep(0.1, 0.082, az / HK) * smoothstep(-0.09, -0.06, jv) : 0;
      let m = lerp3(PAL.gum, PAL.tongue, isTongue);
      m = mul3(m, 0.78 + 0.45 * fbm3(px * 14, py * 14, pz * 14, 3));
      m = lerp3(PAL.throat, m, smoothstep(0.3, 0.72, u));
      c = lerp3(c, m, inside);
      wet = 0.85 * inside;
      scale = 1 - inside;
    }
    const [ex, ey, ez] = eyeLocal(u, v, az / HK);
    const er = Math.hypot(ex, ey, ez);
    // ぬれているのは、目に近いまぶたのふちだけ（くぼみの奥までぬらすと、空が映って白い点になる）
    if (er < 0.064 && ez > 0) wet = Math.max(wet, 0.3 * smoothstep(0.064, 0.058, er) * smoothstep(0.006, 0.001, eyeSlit(ex, ey)));
  }
  const wrinkle = clamp(0.55 + 0.6 * (n1 - 0.5) + 0.35 * smoothstep(0.55, 0.8, a) - 0.5 * head, 0, 1) * scale;
  return { rgb: c, wet, claw: 0, scale: scale * (1 - 0.25 * smoothstep(0.6, 0.85, a) * (1 - head)), wrinkle };
}

// ============================================================
// 骨と重み
// ============================================================
const SPINE = [
  // 胴と首：骨の名前と、始まりの位置（終わりは次の骨の始まり）
  ["hips", [0.0, 3.3]],
  ["spine1", [0.7, 3.25]],
  ["spine2", [1.45, 3.15]],
  ["neck1", [2.1, 2.93]],
  ["neck2", [2.62, 3.05]],
  ["neck3", [3.03, 3.27]],
  ["head", [3.42, 3.55]],
];
const TAILS = [
  ["tail1", [-0.75, 3.15]],
  ["tail2", [-1.6, 3.0]],
  ["tail3", [-2.6, 2.94]],
  ["tail4", [-3.6, 2.89]],
  ["tail5", [-4.7, 2.83]],
  ["tail6", [-5.8, 2.81]],
].map(([n, p]) => [n, tailShape(p)]);
const jawHead = fromHead(...JOINT);
const legBones = (sgn, tag) => {
  const z = (p) => [p[0], p[1], sgn * p[2]];
  const tip = TOES[0].pts[TOES[0].pts.length - 1];
  return [
    [`thigh.${tag}`, "hips", z(HIP), z(KNEE)],
    [`shin.${tag}`, `thigh.${tag}`, z(KNEE), z(ANKLE)],
    [`foot.${tag}`, `shin.${tag}`, z(ANKLE), z(BALL)],
    [`toe.${tag}`, `foot.${tag}`, z(BALL), [tip[0], tip[1], sgn * tip[2]]],
  ];
};
const armBones = (sgn, tag) => {
  const z = (p) => [p[0], p[1], sgn * p[2]];
  return [
    [`upperArm.${tag}`, "neck1", z(SHOULDER), z(ELBOW)],
    [`forearm.${tag}`, `upperArm.${tag}`, z(ELBOW), z(WRIST)],
    [`hand.${tag}`, `forearm.${tag}`, z(WRIST), z(FINGERTIP)],
  ];
};
/** [名前, 親, 始まり, 終わり] */
export const BONES = [
  ...SPINE.map(([n, p], i) => [n, i ? SPINE[i - 1][0] : null, [...p, 0], i < SPINE.length - 1 ? [...SPINE[i + 1][1], 0] : fromHead(1.42, 0.15)]),
  ["jaw", "head", jawHead, fromJaw(1.38, -0.09)],
  ...TAILS.map(([n, p], i) => [n, i ? TAILS[i - 1][0] : "hips", [...p, 0], i < TAILS.length - 1 ? [...TAILS[i + 1][1], 0] : [...tailShape([-7.2, 2.84]), 0]]),
  ...legBones(1, "R"),
  ...legBones(-1, "L"),
  ...armBones(1, "R"),
  ...armBones(-1, "L"),
];

// 背骨の関節の、体にそった長さ（しっぽの先から）
const sOf = ([x, y]) => {
  BODY.query(x, y, 0);
  return BODY.s;
};
const CHAIN = [...TAILS].reverse().concat(SPINE).map(([n, p]) => ({ n, s: sOf(p) }));

/** 背骨の重み：となりの骨と、関節のまわりでなめらかに入れかわる */
function spineWeights(s) {
  const out = [];
  let rest = 1;
  for (let i = CHAIN.length - 1; i > 0; i--) {
    const room = Math.min(CHAIN[i].s - CHAIN[i - 1].s, i < CHAIN.length - 1 ? CHAIN[i + 1].s - CHAIN[i].s : 9);
    const b = 0.48 * room;
    const w = smoothstep(CHAIN[i].s - b, CHAIN[i].s + b, s);
    if (w > 0) out.push([CHAIN[i].n, rest * w]);
    rest *= 1 - w;
    if (rest <= 0) return out;
  }
  // しっぽの先の骨（いちばん後ろ）
  out.push([CHAIN[0].n, rest]);
  return out;
}

const jointBlend = (p, joint, from, to, width) => {
  // 関節を通る面の、どちら側か（−1〜1 くらい）→ 先の骨の重み
  const a = norm3([joint[0] - from[0], joint[1] - from[1], joint[2] - from[2]]);
  const b = norm3([to[0] - joint[0], to[1] - joint[1], to[2] - joint[2]]);
  const d = norm3([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
  return smoothstep(-width, width, (p[0] - joint[0]) * d[0] + (p[1] - joint[1]) * d[1] + (p[2] - joint[2]) * d[2]);
};

/** 頂点の重み。Map(骨の名前 → 重み) */
export function skin(px, py, pz) {
  const az = Math.abs(pz), tag = pz >= 0 ? "R" : "L";
  const p = [px, py, az];
  const out = new Map();
  const add = (n, w) => w > 1e-4 && out.set(n, (out.get(n) ?? 0) + w);
  const dBody = sdBody(px, py, pz, az), dHead = sdHead(px, py, pz, az), dLeg = Math.min(sdLeg(px, py, az), py < 0.5 ? sdClaws(px, py, az) : 9);
  const dArm = Math.min(sdArm(px, py, az), px > 2.4 && py < 2 ? sdClaws(px, py, az) : 9);
  // 部品どうしの割合（表面に近い部品ほど重い）
  const share = (d, o, k) => 1 / (1 + Math.exp((d - o) / k));
  const arm = share(dArm, Math.min(dBody, dHead, dLeg), 0.022);
  const leg = (1 - arm) * share(dLeg, dBody, 0.05);
  const [u, v] = toHead(px, py);
  const head = (1 - arm) * (1 - leg) * smoothstep(-0.1, 0.16, u - 0.12 * Math.max(0, -v - 0.2)) * share(dHead, dBody, 0.05);
  const body = Math.max(0, 1 - arm - leg - head);

  if (arm > 0) {
    const e = jointBlend(p, ELBOW, SHOULDER, WRIST, 0.06), w = jointBlend(p, WRIST, ELBOW, FINGERTIP, 0.045);
    add(`hand.${tag}`, arm * e * w);
    add(`forearm.${tag}`, arm * e * (1 - w));
    const root = smoothstep(-0.12, 0.1, (SHOULDER[1] - py) * 0.85 + (SHOULDER[0] - px) * 0.4);
    add(`upperArm.${tag}`, arm * (1 - e) * root);
    add("neck1", arm * (1 - e) * (1 - root) * 0.6);
    add("spine2", arm * (1 - e) * (1 - root) * 0.4);
  }
  if (leg > 0) {
    const kn = jointBlend(p, KNEE, HIP, ANKLE, 0.24), an = jointBlend(p, ANKLE, KNEE, BALL, 0.12), ba = smoothstep(-0.08, 0.1, px - BALL[0] - 0.35 * (py - BALL[1]));
    // 太ももの上のほうは、腰についたまま、だんだん足につれて動く
    const along = (px - HIP[0]) * 0.53 + (HIP[1] - py) * 0.85;
    const th = smoothstep(-0.62, 0.5, along);
    add(`toe.${tag}`, leg * kn * an * ba);
    add(`foot.${tag}`, leg * kn * an * (1 - ba));
    add(`shin.${tag}`, leg * kn * (1 - an));
    add(`thigh.${tag}`, leg * (1 - kn) * th);
    add("hips", leg * (1 - kn) * (1 - th));
  }
  if (head > 0) {
    // 下あご：上あごと下あごのどちらに近いか。口の角の後ろでは、だんだん頭につく
    const [ju, jv] = toJaw(u, v);
    const x = u - JOINT[0], y = v - JOINT[1];
    const ang = Math.atan2(y, Math.max(x, 0.02)) + GAPE / 2; // 口のまん中の線からの角度
    const lower = u < 1.43 && ju > -0.05 ? smoothstep(0.1, -0.1, ang) : 0;
    const near = smoothstep(0.02, 0.24, ju);
    const jaw = lower * near * (jv > -0.6 ? 1 : 0);
    add("jaw", head * jaw);
    add("head", head * (1 - jaw));
  }
  if (body > 0) {
    BODY.query(px, py, pz);
    for (const [n, w] of spineWeights(BODY.s)) add(n, body * w);
  }
  return out;
}

// ============================================================
// 歯：1本ずつ、曲がった円すい。長さはふぞろい
// ============================================================
const rand = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const TEETH = (() => {
  const teeth = [];
  const jawDir = ([x, y, z]) => dirFromHead([x * GC + y * GS, -x * GS + y * GC, z]);
  // [くちびるから出る長さ, 次の歯までの間]。上：前の4本は小さく、7〜9本目がいちばん長い
  const upper = [[0.034, 0.036], [0.038, 0.037], [0.042, 0.039], [0.046, 0.046], [0.064, 0.054], [0.086, 0.06], [0.1, 0.062], [0.104, 0.061], [0.094, 0.059], [0.082, 0.057], [0.07, 0.055], [0.056, 0.053], [0.044, 0.05], [0.032, 0.048], [0.024, 0]];
  const lower = [[0.03, 0.035], [0.044, 0.042], [0.06, 0.052], [0.068, 0.057], [0.066, 0.057], [0.06, 0.056], [0.054, 0.055], [0.05, 0.054], [0.045, 0.053], [0.038, 0.052], [0.032, 0.05], [0.026, 0]];
  const row = (list, path, bone, loft, lip, up) => {
    let s = 0.02;
    list.forEach(([len, step], i) => {
      const [u, z] = path.at(s), [, v] = loft.point(lip, u);
      const [u2, z2] = path.at(s + 0.01);
      // 歯ならびの外向き（前歯は前へ、奥歯は横へ少しかたむく）
      const tu = u2 - u, tz = z2 - z, l = Math.hypot(tu, tz) || 1;
      const out = [tz / l, -tu / l];
      for (const sgn of [1, -1]) {
        const vis = 1.15 * len * (0.74 + 0.42 * rand(i, sgn + (up ? 5 : 9)));
        const hide = 0.034;
        const lean = up ? 0.1 : 0.05;
        const dir = norm3([out[0] * lean - (up ? 0.1 : 0.03) * (i > 3 ? 1 : 0.2) + 0.05 * (rand(i, sgn + 21) - 0.5), up ? -1 : 1, sgn * (out[1] * lean) + 0.06 * (rand(i, sgn + 31) - 0.5)]);
        const back = [-(i > 3 ? 1 : 0.9 * out[0]), 0, sgn * (i > 3 ? 0 : -0.9 * out[1])]; // 先は口の奥のほうへ曲がる
        const base = [u, v + (up ? hide : -hide), sgn * z];
        teeth.push({ bone, base: up ? fromHead(...base) : fromJaw(...base), dir: up ? dirFromHead(dir) : jawDir(dir), bend: up ? dirFromHead(back) : jawDir(back), length: (vis + hide) * HK, radius: (0.0088 + 0.128 * len) * HK, side: sgn, tone: rand(i, sgn + 41) });
      }
      s += step;
    });
  };
  row(upper, ROW_UP, "head", UPPER, 6, true);
  row(lower, ROW_LO, "jaw", LOWER, 2, false);
  return teeth;
})();

/** 目（別のメッシュ）。頭の骨につける */
export const EYES = [1, -1].map((s) => {
  const flip = ([a, b, c]) => [a, b, s * c];
  return {
    center: flip(fromHead(...EYE.c)),
    axis: flip(dirFromHead(EYE.axis)),
    up: flip(dirFromHead(EYE_UP.up)),
    radius: EYE.r * HK * 0.98, // まぶたから、ふちがはみ出さないように少し小さく
    iris: { inner: [0.85, 0.46, 0.035], outer: [0.5, 0.12, 0.008] }, // 金色から、ふちのオレンジへ
    slit: true, // たてに細いひとみ
  };
});

/** 細かさのちがう3つの範囲。頭と手足は細かく作る（scale をかけて全体の粗さを変える） */
export const REGIONS = [
  { name: "head", min: [3.3, 1.98, -0.74], max: [5.6, 4.62, 0.74], h: 0.009 },
  { name: "hands", min: [1.94, 1.34, -0.86], max: [2.86, 2.24, 0.86], h: 0.0085, minAbsZ: 0.33 },
  { name: "feet", min: [-0.35, -0.03, -1.12], max: [1.7, 0.62, 1.12], h: 0.0095 },
  { name: "body", min: [-5.95, 0.5, -1.12], max: [3.5, 4.32, 1.12], h: 0.0135 },
];
export { sdBase, toHead, fromHead };
