// リアルなモササウルスの形・色・骨。全長およそ 12 m、頭は 1.7 m。白亜紀の終わりごろの海にいた、大きなトカゲのなかま（恐竜ではない）。
// しっぽの先は、化石で見つかっているとおり、骨が下へ曲がった三日月の尾びれ。背中は黒く、おなかは白い。体じゅうに小さなひし形のウロコ。
// 座標: x が前、y が上、z が右。体の中心は y=3.2 にあり、写すときに高さを変える。
import { clamp, mix, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { diamond, flip, makeFin, SIDES, swimBones, swimSkin } from "./marine.mjs";
import { crease, makeEye, rand, sdCurve, curve } from "./parts.mjs";
import { headFrame, lerp3, lowerLoft, mul3, spineChain, upperLoft } from "./quad.mjs";
import { bodyLoft, fbm3, noise3, sdMuscle } from "./shape-lib.mjs";

// ---------- 胴としっぽ ----------
const BODY = bodyLoft([
  [-6.5, 3.06, -6.56, 2.86, 0.035],
  [-5.9, 3.27, -5.95, 2.91, 0.075],
  [-5.1, 3.44, -5.1, 2.88, 0.115],
  [-4.1, 3.57, -4.1, 2.81, 0.175],
  [-3.0, 3.69, -3.0, 2.71, 0.255],
  [-1.9, 3.78, -1.9, 2.6, 0.36],
  [-0.7, 3.87, -0.7, 2.5, 0.49, 0.5, 2, 2.1],
  [0.5, 3.92, 0.5, 2.44, 0.6, 0.5, 2, 2.2],
  [1.6, 3.9, 1.6, 2.47, 0.61, 0.5, 2, 2.2],
  [2.4, 3.8, 2.4, 2.59, 0.52, 0.5, 2, 2.1],
  [2.85, 3.71, 2.85, 2.68, 0.44],
  [3.15, 3.53, 3.15, 2.87, 0.3],
]);
const FLUKE = makeFin({
  o: [-5.75, 3.1, 0], along: [-1, 0, 0], chord: [0, 1, 0], thick: 0.055, rim: 0.009, width: 0.22,
  // 下の葉（骨が通る）が長く、上の葉は少し短い
  outline: [[-0.1, 0.1], [0.35, 0.22], [0.72, 0.62], [1.12, 1.02], [1.3, 1.08], [1.2, 0.78], [1.0, 0.32], [0.98, 0.02], [1.16, -0.45], [1.56, -0.98], [1.92, -1.34], [1.84, -1.38], [1.3, -1.16], [0.75, -0.66], [0.3, -0.27], [-0.1, -0.17]],
});
const TAILBONE = curve([[-5.7, 3.1, 0, 0.13], [-6.35, 2.93, 0, 0.085], [-6.9, 2.5, 0, 0.055], [-7.35, 2.0, 0, 0.022]], 4);
// ---------- ひれ（手足） ----------
const FORE = makeFin({
  o: [1.95, 2.86, 0.46], along: [-0.52, -0.42, 0.78], chord: [0.82, -0.05, 0.5], thick: 0.085, rim: 0.011, width: 0.17, droop: 0.06,
  outline: [[-0.1, 0.2], [0.25, 0.22], [0.65, 0.3], [1.05, 0.27], [1.4, 0.08], [1.62, -0.19], [1.6, -0.27], [1.3, -0.33], [0.95, -0.36], [0.6, -0.32], [0.3, -0.21], [-0.1, -0.2]],
});
const HIND = makeFin({
  o: [-0.95, 2.78, 0.34], along: [-0.6, -0.42, 0.7], chord: [0.78, -0.05, 0.6], thick: 0.065, rim: 0.01, width: 0.14, droop: 0.05,
  outline: [[-0.1, 0.15], [0.2, 0.16], [0.5, 0.22], [0.8, 0.2], [1.05, 0.04], [1.2, -0.16], [1.17, -0.22], [0.95, -0.26], [0.7, -0.27], [0.45, -0.24], [0.2, -0.15], [-0.1, -0.15]],
});
const sdBody = (px, py, pz) => {
  const d = BODY.query(px, py, pz);
  return px > -5.2 ? d : smin(d, Math.min(smin(FLUKE.query(px, py, pz), sdCurve(px, py, pz, TAILBONE)[0], 0.07)), 0.12);
};

// ---------- 頭：がっしりした円すい形の鼻先、太いあご ----------
const JOINT = [-0.02, -0.12];
const HK = 1.12;
export const GAPE = 0.34;
const { toHead, fromHead, dirFromHead, toJaw, fromJaw, toMiddle } = headFrame({ o: [3.1, 3.2], tilt: -0.02, k: HK, joint: JOINT, gape: GAPE });
const UPPER = upperLoft([
  [1.7, 0.03, 0.03, -0.015],
  [1.665, 0.07, 0.07, -0.035],
  [1.58, 0.12, 0.112, -0.05],
  [1.42, 0.178, 0.15, -0.058],
  [1.15, 0.245, 0.19, -0.06],
  [0.85, 0.315, 0.24, -0.066],
  [0.55, 0.4, 0.305, -0.078],
  [0.3, 0.46, 0.365, -0.1],
  [0.05, 0.495, 0.41, -0.14],
  [-0.2, 0.505, 0.42, -0.19],
  [-0.45, 0.49, 0.39, -0.22],
]);
const LOWER = lowerLoft([
  [1.61, -0.02, 0.03, -0.065],
  [1.55, -0.035, 0.08, -0.11],
  [1.4, -0.048, 0.12, -0.155],
  [1.1, -0.056, 0.165, -0.2],
  [0.8, -0.062, 0.215, -0.245],
  [0.5, -0.074, 0.28, -0.3],
  [0.25, -0.095, 0.34, -0.36],
  [0.0, -0.13, 0.385, -0.41],
  [-0.25, -0.17, 0.38, -0.43],
]);
const NOSTRIL = [1.2, 0.17];
const sdSkull = (u, v, pz, az) => {
  let d = UPPER.query(u, v, pz);
  if (d > 0.4) return d;
  d = smin(d, sdMuscle(u, v, az, [0.62, 0.33, 0.2], [0.12, 0.42, 0.28], 0.05, 0.06), 0.07); // 眉の上の、ほねばった出っぱり
  d = smin(d, sdEllipsoid(u, v, az, [0.02, 0.12, 0.33], [0.26, 0.2, 0.11]), 0.1); // かむ力のもとの、ほおの筋肉
  d = smin(d, sdMuscle(u, v, pz, [1.5, 0.13, 0], [0.8, 0.31, 0], 0.03, 0.07), 0.06); // 鼻すじ
  return smax(d, -sdEllipsoid(u, v, az, [0.72, 0.19, 0.31], [0.26, 0.07, 0.045]), 0.07); // 目の前のくぼみ
};
const EYE = makeEye((u, v, z) => sdSkull(u, v, z, z), { u: 0.36, v: 0.235, axis: [0.3, 0.2, 0.93], r: 0.058, open: 1.0, wide: 1.05, slant: -0.3, sink: 0.018 });
const TONGUE = curve([[0.2, -0.13, 0, 0.1], [0.6, -0.085, 0, 0.088], [0.95, -0.07, 0, 0.062], [1.2, -0.05, 0, 0.034]], 4);
function sdHead(px, py, pz) {
  const [u, v, z, az] = toHead(px, py, pz);
  const far = Math.max(-0.7 - u, u - 1.8, az - 0.6, v - 0.7, -1.3 - v);
  if (far > 0.25) return far * HK;
  let up = sdSkull(u, v, z, az);
  if (up < 0.1) up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] + 0.06, NOSTRIL[1] + 0.005, 0.15], [NOSTRIL[0] - 0.07, NOSTRIL[1] + 0.03, 0.165], 0.014, 0.05), 0.012);
  if (up < 0.1 && u > 0.35) up = smax(up, -sdEllipsoid(u, v, z, [0.95, -0.085, 0], [0.62, 0.07, 0.115]), 0.03); // 口の天井
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, z);
  if (lo < 0.3) {
    lo = smax(lo, -sdEllipsoid(ju, jv, z, [0.85, -0.05, 0], [0.68, 0.075, 0.13]), 0.03);
    lo = smin(lo, sdCurve(ju, jv * 1.5 + 0.03, z, TONGUE)[0] * 0.7, 0.02);
    lo = smin(lo, sdEllipsoid(ju, jv, az, [0.02, -0.22, 0.28], [0.3, 0.17, 0.12]), 0.1);
  }
  let d = smin(up, lo, mix(0.14, 0.012, smoothstep(0.12, 0.42, u)));
  const [mu, mv] = toMiddle(u, v);
  d = smin(d, sdEllipsoid(mu, mv, az, [0.1, -0.1, 0.27], [0.24, 0.13, 0.085]), 0.07); // 口の角の、のびる皮ふ
  d = smin(d, Math.min(sdEllipsoid(mu, mv, z, [0.02, -0.1, 0], [0.24, 0.2, 0.3]), sdEllipsoid(mu, mv, z, [0.24, -0.1, 0], [0.4, 0.15, 0.2])), 0.06); // のどのおく
  return (u > 0.1 && u < 0.62 ? EYE.carve(d, u, v, az) : d) * HK;
}

export function sdBase(px, py, pz) {
  const az = Math.abs(pz), d0 = sdBody(px, py, pz);
  let d = px > 2.2 ? smin(d0, sdHead(px, py, pz), 0.3) : d0;
  if (px > 0 && px < 2.9) d = smin(d, FORE.query(px, py, az), 0.16);
  if (px < 0.2 && px > -2.8) d = smin(d, HIND.query(px, py, az), 0.13);
  return d;
}
/** 場所ごとの様子：ひれ・頭・口の中の割合 */
const where = (px, py, pz) => {
  const az = Math.abs(pz), dB = BODY.query(px, py, pz), fins = Math.min(px > 0 ? FORE.query(px, py, az) : 9, px < 0.2 ? HIND.query(px, py, az) : 9), fl = px < -5.2 ? FLUKE.query(px, py, pz) : 9;
  const fin = Math.max(smoothstep(0.0, 0.12, dB - fins) * smoothstep(0.12, 0.06, fins), px < -5.5 ? smoothstep(0.0, 0.08, dB - fl) : 0);
  const [u, v, , ha] = toHead(px, py, pz), head = px > 2.6 ? smoothstep(-0.25, 0.15, u) : 0;
  return { dB, fin, u, v, ha, head };
};
const mouthOf = (u, v, ha) => {
  if (u < 0.1 || u > 1.68) return 0;
  const [ju, jv] = toJaw(u, v), [, mv] = toMiddle(u, v), upper = mv > -0.004;
  const lip = upper ? UPPER.point(6, clamp(u, -0.2, 1.69)) : LOWER.point(2, clamp(ju, -0.2, 1.6));
  const k = upper ? smoothstep(0.02, 0.0, v - lip[1] - 0.05 * smoothstep(0.02, 0.08, lip[0] - ha)) : smoothstep(-0.02, 0.0, jv - lip[1] + 0.08 * smoothstep(0.02, 0.08, lip[0] - ha));
  return k * smoothstep(0.012, -0.012, ha - lip[0]) * smoothstep(0.1, 0.3, u) * smoothstep(1.63, 1.54, u);
};
export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.06 || d < -0.06) return d;
  const { fin, u, v, ha, head } = where(px, py, pz), s = (BODY.query(px, py, pz), BODY.s), a = BODY.a / Math.PI;
  const mouth = head > 0 ? mouthOf(u, v, ha) : 0, bare = Math.max(fin, head);
  let h = 0.016 * (fbm3(px * 1.5, py * 1.8, pz * 1.8, 3) - 0.5) + 0.006 * (fbm3(px * 7, py * 7, pz * 7, 3) - 0.5) * (1 - mouth);
  // 体のウロコ：ひし形で、後ろへ流れる。おなかは なめらか
  const k = (1 - bare) * mix(1, 0.45, smoothstep(0.6, 0.85, a));
  if (k > 0) {
    const q = diamond(s / 0.1, a * 31 + 0.05 * noise3(s * 2, a * 8, 1));
    h += k * 0.0075 * (smoothstep(0, 0.45, q) - 0.6);
    h -= k * 0.012 * smoothstep(0.25, 0.7, a) * crease(s + 0.12 * fbm3(px * 2, py * 2, pz * 2, 2), BODY.a * BODY.r, 0.34, 1.5, 7, 0.14) * smoothstep(0.5, 2.6, px);
  }
  if (head > 0 && mouth < 1) {
    const g = head * (1 - mouth), near = Math.hypot(...EYE.local(u, v, ha));
    const f = diamond(u * 17 + 0.3 * noise3(u * 6, v * 6, 2), (v + 0.3 * ha) * 19);
    h += g * 0.004 * (smoothstep(0, 0.4, f) - 0.6) * smoothstep(0.06, 0.1, near);
    h -= g * 0.007 * smoothstep(0.14, 0.09, near) * smoothstep(0.058, 0.07, near) * crease(near, Math.atan2(v - 0.24, u - 0.36) * 0.1, 0.02, 0.09, 61, 0.2);
    h -= g * 0.009 * crease(u + 0.3 * v, v + ha, 0.075, 0.34, 63, 0.15) * smoothstep(0.35, 0.05, u);
  }
  if (fin > 0) {
    // ひれの中の、指の骨のすじ
    const f = px > 0 ? FORE : px > -4 ? HIND : FLUKE, n = px > -4 ? 30 : 16;
    f.query(px, py, Math.abs(pz));
    h += fin * 0.006 * Math.sin(f.c * n + 1.2 * f.l + 0.6 * noise3(px * 5, py * 5, pz * 5)) * smoothstep(0.01, 0.07, -f.e) * smoothstep(0.1, 0.35, f.l);
    h += fin * 0.003 * (diamond(f.l * 34, f.c * 20) - 0.5);
  }
  return d - h;
}

// ---------- 色 ----------
const PAL = {
  back: [0.085, 0.11, 0.135], flank: [0.2, 0.255, 0.28], belly: [0.82, 0.8, 0.72], dark: [0.035, 0.045, 0.06], pale: [0.44, 0.49, 0.48],
  mouth: [0.72, 0.36, 0.34], throat: [0.3, 0.09, 0.09], tongue: [0.66, 0.34, 0.36], scar: [0.6, 0.6, 0.56],
};
/** 古いきず：[はじめ, 終わり]（頭の座標の、u と v） */
const SCARS = [[0.95, 0.24, 0.7, 0.05], [0.9, 0.27, 0.66, 0.09], [0.84, 0.3, 0.63, 0.14], [0.14, 0.36, -0.12, 0.2]];
export function paint([px, py, pz]) {
  const { fin, u, v, ha, head } = where(px, py, pz);
  BODY.query(px, py, pz);
  const s = BODY.s, a0 = BODY.a / Math.PI, n1 = fbm3(px * 1.1 + 4, py * 1.1, pz * 1.1, 4), n2 = fbm3(px * 5, py * 5, pz * 5, 4), n3 = fbm3(px * 24, py * 24, pz * 24, 3);
  let a = a0;
  // 頭では、くちびるの線より下を明るくする
  if (head > 0) a = mix(a, 0.5 - (v - 0.02) * 1.0, head);
  a += 0.17 * (n1 - 0.5) + 0.1 * (n2 - 0.5);
  let c = lerp3(PAL.back, PAL.flank, smoothstep(0.2, 0.5, a));
  // わき腹の、ちぎれたしま
  const w = s * 1.15 + 1.6 * (fbm3(px * 0.9, py * 1.4, pz * 0.9 + 3, 4) - 0.5) - 1.3 * a, band = smoothstep(0.17, 0.33, Math.abs(w - Math.floor(w) - 0.5));
  c = lerp3(c, PAL.dark, 0.8 * (1 - band) * smoothstep(0.1, 0.3, a) * (1 - 0.75 * head));
  c = lerp3(c, PAL.pale, 0.5 * smoothstep(0.55, 0.7, n2) * smoothstep(0.24, 0.46, a));
  const edge = smoothstep(0.53, 0.63, a + 0.03 * (n3 - 0.5));
  c = lerp3(c, PAL.belly, edge);
  c = lerp3(c, PAL.flank, 0.45 * edge * smoothstep(0.56, 0.72, n2) * smoothstep(0.85, 0.6, a));
  c = lerp3(c, PAL.dark, 0.45 * smoothstep(0.58, 0.68, fbm3(px * 9 + 7, py * 9, pz * 9, 3)) * (1 - edge));
  if (fin > 0) {
    const f = px > 0 ? FORE : px > -4 ? HIND : FLUKE;
    f.query(px, py, Math.abs(pz));
    let q = lerp3(PAL.flank, PAL.dark, smoothstep(0.1, 0.8, f.l + 0.3 * (n2 - 0.5)));
    q = lerp3(q, PAL.dark, smoothstep(-0.1, 0.0, f.e));
    q = lerp3(q, PAL.pale, 0.3 * smoothstep(0.56, 0.7, n2));
    c = lerp3(c, q, fin);
  }
  let wet = 0.16, wrinkle = 0.25 + 0.35 * fin, scale = 0.55 * (1 - fin) * (1 - 0.5 * edge);
  if (head > 0) {
    const near = Math.hypot(...EYE.local(u, v, ha));
    c = lerp3(c, PAL.dark, 0.75 * smoothstep(0.15, 0.07, near) * head);
    for (const [x0, y0, x1, y1] of SCARS) {
      const bx = x1 - x0, by = y1 - y0, t = clamp(((u - x0) * bx + (v - y0) * by) / (bx * bx + by * by), 0, 1);
      if (pz > 0) c = lerp3(c, PAL.scar, 0.75 * smoothstep(0.011, 0.004, Math.hypot(u - x0 - bx * t, v - y0 - by * t) + 0.006 * (n3 - 0.5)) * Math.sin(Math.PI * clamp(t, 0.08, 0.92)));
    }
    const m = mouthOf(u, v, ha), [ju, jv] = toJaw(u, v), tongue = smoothstep(0.02, 0.0, sdCurve(ju, jv * 1.5 + 0.03, pz, TONGUE)[0]);
    c = lerp3(c, lerp3(lerp3(PAL.throat, PAL.mouth, smoothstep(0.2, 0.75, u)), PAL.tongue, tongue), Math.max(m, tongue * smoothstep(0.2, 0.3, u)));
    c = lerp3(c, [0.02, 0.02, 0.025], head * smoothstep(0.035, 0.018, Math.hypot((u - NOSTRIL[0]) * 0.42, v - NOSTRIL[1] - 0.018)) * (1 - m));
    wet = Math.max(wet, 0.55 * m, 0.5 * smoothstep(EYE.r + 0.012, EYE.r + 0.004, near));
    wrinkle *= 1 - 0.5 * head;
    scale *= 1 - m;
  }
  return { rgb: mul3(c, 0.85 + 0.3 * n3), wet, scale, wrinkle };
}

// ---------- 骨と重み ----------
const SPINE = [["hips", [-1.0, 3.2]], ["spine1", [0.1, 3.22]], ["spine2", [1.1, 3.22]], ["neck1", [1.95, 3.22]], ["neck2", [2.45, 3.22]], ["neck3", [2.85, 3.23]], ["head", [3.1, 3.23]]];
const TAILS = [["tail1", [-1.9, 3.19]], ["tail2", [-2.8, 3.19]], ["tail3", [-3.7, 3.19]], ["tail4", [-4.5, 3.18]], ["tail5", [-5.2, 3.15]], ["tail6", [-5.85, 3.08]]];
const FINS = { fore: { fin: FORE, root: "spine2" }, hind: { fin: HIND, root: "hips" } };
export const BONES = swimBones({ spine: SPINE, tails: TAILS, headTip: fromHead(1.6, 0.05), jaw: fromHead(...JOINT), jawTip: fromJaw(1.5, -0.1), tailTip: [-7.3, 2.0, 0], fins: FINS });
export const skin = swimSkin({
  body: BODY, dBody: sdBody, chain: spineChain(BODY, SPINE, TAILS), fins: FINS, soft: 0.1,
  head: (px, py, pz) => {
    if (px < 2.5) return [0, 0];
    const [u, v] = toHead(px, py, pz), ang = Math.atan2(v - JOINT[1], Math.max(u - JOINT[0], 0.02)) + GAPE / 2;
    return [smoothstep(-0.34, 0.08, u), smoothstep(-0.12, 0.16, u) * smoothstep(0.1, -0.1, ang)];
  },
});

// ---------- 歯：太い円すい形で、後ろへ曲がる ----------
const row = (bone, from, to, n, place, down) => SIDES.flatMap(([, s], si) => Array.from({ length: n }, (_, i) => {
  const r = (k) => rand(i + 40 * si + (down ? 200 : 0), k) - 0.5, t = (i + 0.5 + 0.22 * r(1)) / n, u = mix(from, to, t), [z, v] = place(u);
  const len = (0.08 + 0.032 * Math.sin(Math.PI * t) + 0.03 * r(2)) * (i % 4 === 3 ? 0.66 : 1), to3 = bone === "head" ? fromHead : fromJaw, sgn = down ? -1 : 1;
  const base = to3(u, v - sgn * 0.026 * -1, Math.max(z - 0.022, 0.012)), tip = to3(u - 0.02, v - sgn * 0.15, Math.max(z - 0.022, 0.012) + 0.022);
  const d = base.map((b, k) => tip[k] - b), L = Math.hypot(...d);
  return { bone, base: flip(base, s), dir: flip(d.map((x) => x / L), s), bend: [-1, 0, 0], length: (len + 0.026) * HK, radius: 0.0265 + 0.004 * r(3), tone: r(4) + 0.5 };
}));
export const TEETH = [...row("head", 0.42, 1.655, 15, (u) => UPPER.point(6, u), false), ...row("jaw", 0.44, 1.57, 14, (u) => LOWER.point(2, u), true)];
export const EYES = SIDES.map(([, s]) => ({ center: flip(fromHead(...EYE.c), s), axis: flip(dirFromHead(EYE.axis), s), up: flip(dirFromHead(EYE.up), s), radius: EYE.r * 0.985 * HK, iris: { inner: [0.75, 0.5, 0.12], outer: [0.3, 0.16, 0.03] }, slit: false }));
export const SHEEN = 0.8;
export const REGIONS = [
  { name: "head", min: [2.8, 2.1, -0.62], max: [5.14, 3.9, 0.62], h: 0.0066, slack: 2.2 },
  { name: "fins", min: [-2.4, 1.5, -2.0], max: [2.8, 3.3, 2.0], h: 0.0105, slack: 3, minAbsZ: 0.66 },
  { name: "fluke", min: [-7.8, 1.6, -0.3], max: [-5.3, 4.3, 0.3], h: 0.0105, slack: 3 },
  { name: "body", min: [-7.9, 1.5, -2.1], max: [5.2, 4.4, 2.1], h: 0.0105 },
];
