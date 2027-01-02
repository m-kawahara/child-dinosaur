// リアルなプレシオサウルスの形・色・骨。全長およそ 3.5 m。ジュラ紀のはじめごろの海にいた、首の長いは虫類（恐竜ではない）。
// 小さな頭に、かみ合う細い歯。つばさのような4まいの長いひれ。体の皮ふは なめらかで、ひれには小さなウロコがある（2025 年に報告された化石のとおり）。
// 座標: x が前、y が上、z が右。体の中心は y=3.2 にあり、写すときに高さを変える。
import { clamp, mix, sdEllipsoid, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { diamond, flip, makeFin, SIDES, swimBones, swimSkin } from "./marine.mjs";
import { crease, curve, makeEye, rand, sdCurve } from "./parts.mjs";
import { headFrame, lerp3, lowerLoft, mul3, spineChain, tubeRows, upperLoft } from "./quad.mjs";
import { bodyLoft, fbm3, noise3, sdMuscle, worley3 } from "./shape-lib.mjs";

// ---------- 胴・首・しっぽ ----------
const NECK = [[0.66, 3.235, 0.29, 0.125], [0.84, 3.29, 0.235, 0.102], [1.04, 3.36, 0.2, 0.088], [1.24, 3.43, 0.178, 0.079], [1.42, 3.49, 0.162, 0.072], [1.56, 3.53, 0.152, 0.068], [1.66, 3.55, 0.145, 0.066], [1.73, 3.556, 0.13, 0.058]];
const BODY = bodyLoft([
  [-1.56, 3.2, -1.56, 3.165, 0.014],
  [-1.3, 3.235, -1.3, 3.13, 0.038],
  [-1.05, 3.28, -1.05, 3.09, 0.072],
  [-0.8, 3.335, -0.8, 3.03, 0.125],
  [-0.55, 3.395, -0.55, 2.965, 0.205, 0.5, 2, 2.3],
  [-0.25, 3.445, -0.25, 2.92, 0.285, 0.5, 2.1, 2.5],
  [0.05, 3.455, 0.05, 2.91, 0.305, 0.5, 2.1, 2.5],
  [0.3, 3.425, 0.3, 2.94, 0.265, 0.5, 2, 2.4],
  [0.49, 3.385, 0.5, 3.01, 0.19, 0.5, 2, 2.2],
  ...tubeRows(NECK, [0.5, 3.2]),
]);
/** しっぽの先の、たての小さなひれ */
const FLUKE = makeFin({
  o: [-1.1, 3.18, 0], along: [-1, 0, 0], chord: [0, 1, 0], thick: 0.012, rim: 0.003, width: 0.05,
  outline: [[0.0, 0.05], [0.12, 0.13], [0.24, 0.2], [0.33, 0.215], [0.42, 0.13], [0.55, 0.0], [0.45, -0.07], [0.32, -0.115], [0.16, -0.085], [0.0, -0.05]],
});
// ---------- ひれ：細長い、つばさの形 ----------
const FORE = makeFin({
  o: [0.34, 3.06, 0.2], along: [-0.36, -0.2, 0.91], chord: [0.93, 0, 0.37], thick: 0.032, rim: 0.0035, width: 0.07, droop: -0.07,
  outline: [[-0.06, 0.095], [0.12, 0.085], [0.32, 0.098], [0.55, 0.082], [0.78, 0.02], [0.94, -0.085], [0.985, -0.15], [0.95, -0.165], [0.78, -0.145], [0.55, -0.128], [0.32, -0.11], [0.12, -0.082], [-0.06, -0.095]],
});
const HIND = makeFin({
  o: [-0.44, 3.06, 0.14], along: [-0.52, -0.2, 0.83], chord: [0.85, 0, 0.53], thick: 0.029, rim: 0.0035, width: 0.065, droop: -0.06,
  outline: [[-0.06, 0.085], [0.12, 0.075], [0.3, 0.09], [0.52, 0.077], [0.72, 0.02], [0.87, -0.075], [0.915, -0.135], [0.88, -0.15], [0.72, -0.132], [0.52, -0.12], [0.3, -0.102], [0.12, -0.075], [-0.06, -0.085]],
});
const sdBody = (px, py, pz) => {
  const d = BODY.query(px, py, pz);
  return px > -0.95 ? d : smin(d, FLUKE.query(px, py, pz), 0.035);
};

// ---------- 頭（長さ 1 の座標で作って、HK 倍にする） ----------
const HK = 0.27, JOINT = [0.02, -0.09];
export const GAPE = 0.3;
const { toHead, fromHead, dirFromHead, toJaw, fromJaw, toMiddle } = headFrame({ o: [1.69, 3.555], tilt: -0.1, k: HK, joint: JOINT, gape: GAPE });
const UPPER = upperLoft([
  [1.0, 0.01, 0.02, -0.02],
  [0.975, 0.045, 0.062, -0.035],
  [0.9, 0.085, 0.1, -0.042],
  [0.76, 0.125, 0.125, -0.042],
  [0.6, 0.17, 0.152, -0.042],
  [0.44, 0.215, 0.19, -0.05],
  [0.26, 0.246, 0.222, -0.065],
  [0.06, 0.25, 0.232, -0.095],
  [-0.14, 0.235, 0.22, -0.13],
  [-0.3, 0.215, 0.2, -0.15],
]);
const LOWER = lowerLoft([
  [0.965, -0.03, 0.02, -0.06],
  [0.93, -0.035, 0.065, -0.095],
  [0.82, -0.04, 0.1, -0.125],
  [0.64, -0.042, 0.125, -0.145],
  [0.44, -0.05, 0.165, -0.175],
  [0.24, -0.065, 0.2, -0.215],
  [0.04, -0.09, 0.215, -0.24],
  [-0.14, -0.12, 0.205, -0.25],
]);
const NOSTRIL = [0.62, 0.125];
const sdSkull = (u, v, pz, az) => {
  let d = UPPER.query(u, v, pz);
  if (d > 0.4) return d;
  d = smin(d, sdMuscle(u, v, az, [0.56, 0.18, 0.1], [0.26, 0.235, 0.15], 0.026, 0.035), 0.05);
  d = smin(d, sdEllipsoid(u, v, az, [0.04, 0.02, 0.185], [0.17, 0.13, 0.05]), 0.07);
  return d;
};
const EYE = makeEye((u, v, z) => sdSkull(u, v, z, z), { u: 0.41, v: 0.105, axis: [0.32, 0.22, 0.92], r: 0.054, open: 1.15, wide: 1.0, slant: -0.12, sink: 0.016 });
function sdHead(px, py, pz) {
  const [u, v, z, az] = toHead(px, py, pz);
  const far = Math.max(-0.5 - u, u - 1.1, az - 0.34, v - 0.34, -0.7 - v);
  if (far > 0.25) return far * HK;
  let up = sdSkull(u, v, z, az);
  if (up < 0.1) up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] + 0.02, NOSTRIL[1], 0.1], [NOSTRIL[0] - 0.03, NOSTRIL[1] + 0.012, 0.11], 0.009, 0.03), 0.008);
  if (up < 0.1) up = smax(up, -sdEllipsoid(u, v, z, [0.58, -0.06, 0], [0.34, 0.045, 0.085]), 0.02);
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, z);
  if (lo < 0.2) lo = smin(smax(lo, -sdEllipsoid(ju, jv, z, [0.56, -0.035, 0], [0.34, 0.045, 0.085]), 0.02), sdEllipsoid(ju, jv, z, [0.45, -0.075, 0], [0.3, 0.032, 0.06]), 0.02);
  let d = smin(up, lo, mix(0.08, 0.008, smoothstep(0.1, 0.27, u)));
  const [mu, mv] = toMiddle(u, v);
  d = smin(d, sdEllipsoid(mu, mv, az, [0.09, -0.08, 0.14], [0.14, 0.08, 0.055]), 0.045);
  d = smin(d, Math.min(sdEllipsoid(mu, mv, z, [0.04, -0.08, 0], [0.15, 0.12, 0.16]), sdEllipsoid(mu, mv, z, [0.15, -0.08, 0], [0.23, 0.09, 0.11])), 0.04);
  return (u > 0.15 && u < 0.66 ? EYE.carve(d, u, v, az) : d) * HK;
}

export function sdBase(px, py, pz) {
  const az = Math.abs(pz), d0 = sdBody(px, py, pz);
  let d = px > 1.45 ? smin(d0, sdHead(px, py, pz), 0.05) : d0;
  if (px > -0.45 && px < 0.75) d = smin(d, FORE.query(px, py, az), 0.1);
  if (px < 0.0 && px > -1.4) d = smin(d, HIND.query(px, py, az), 0.085);
  return d;
}
const where = (px, py, pz) => {
  const az = Math.abs(pz), dB = BODY.query(px, py, pz), df = px > -0.45 && px < 0.75 ? FORE.query(px, py, az) : 9, dh = px < 0 && px > -1.4 ? HIND.query(px, py, az) : 9;
  const fore = df < dh, fins = Math.min(df, dh), fl = px < -1.0 ? FLUKE.query(px, py, pz) : 9;
  const fin = Math.max(smoothstep(0.0, 0.05, dB - fins) * smoothstep(0.05, 0.02, fins), smoothstep(0.0, 0.03, dB - fl) * smoothstep(0.05, 0.02, fl));
  const [u, v, , ha] = toHead(px, py, pz);
  return { dB, fin, part: fl < fins ? FLUKE : fore ? FORE : HIND, u, v, ha, head: px > 1.5 ? smoothstep(-0.25, 0.1, u) : 0 };
};
const mouthOf = (u, v, ha) => {
  if (u < 0.1 || u > 0.99) return 0;
  const [ju, jv] = toJaw(u, v), [, mv] = toMiddle(u, v), upper = mv > -0.003;
  const lip = upper ? UPPER.point(6, clamp(u, -0.2, 0.99)) : LOWER.point(2, clamp(ju, -0.1, 0.96)), deep = smoothstep(0.012, 0.045, lip[0] - ha);
  const k = upper ? smoothstep(0.012, 0, v - lip[1] - 0.03 * deep) : smoothstep(-0.012, 0, jv - lip[1] + 0.05 * deep);
  return k * smoothstep(0.008, -0.008, ha - lip[0]) * smoothstep(0.1, 0.22, u) * smoothstep(0.96, 0.89, u);
};
export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.025 || d < -0.025) return d;
  const { fin, part, u, v, ha, head } = where(px, py, pz);
  BODY.query(px, py, pz);
  const s = BODY.s, a = BODY.a / Math.PI, around = BODY.a * BODY.r;
  let h = 0.008 * (fbm3(px * 4, py * 5, pz * 5, 3) - 0.5) * (1 - 0.8 * head) + 0.0012 * (fbm3(px * 30, py * 30, pz * 30, 3) - 0.5);
  const body = (1 - fin) * (1 - head);
  if (body > 0) {
    // 首の横じわと、わき腹にうっすら見えるあばら
    const warp = 0.03 * (fbm3(px * 7, py * 7, pz * 7, 2) - 0.5), neck = smoothstep(0.45, 0.8, px);
    h -= body * neck * 0.0032 * crease(s + warp, around, 0.032, 0.24, 3, 0.22);
    h += body * 0.0035 * Math.sin(s * 62 + 2 * a) * smoothstep(-0.6, -0.35, px) * smoothstep(0.35, 0.15, px) * smoothstep(0.25, 0.4, a) * smoothstep(0.75, 0.6, a);
    h -= body * 0.0012 * crease(s * 1.0 + warp, around, 0.022, 0.06, 13, 0.2) * (1 - neck);
  }
  if (head > 0) {
    const near = Math.hypot(...EYE.local(u, v, ha)), m = mouthOf(u, v, ha);
    h -= head * (1 - m) * 0.0011 * crease(near, Math.atan2(v - 0.105, u - 0.41) * 0.1, 0.02, 0.09, 61, 0.2) * smoothstep(0.15, 0.1, near) * smoothstep(0.056, 0.066, near);
    h -= head * (1 - m) * 0.0011 * crease(u + 0.3 * v, v + ha, 0.06, 0.2, 63, 0.2) * smoothstep(0.35, 0.1, u);
    const [f1, f2] = worley3(u * 24, v * 24, ha * 24, 11);
    h += head * (1 - m) * 0.0006 * smoothstep(0.02, 0.3, f2 - f1) * smoothstep(0.06, 0.1, near);
  }
  if (fin > 0) {
    part.query(px, py, Math.abs(pz));
    h += fin * 0.0018 * Math.sin(part.c * 105 + 2.5 * part.l + noise3(px * 12, py * 12, pz * 12)) * smoothstep(0.004, 0.03, -part.e) * smoothstep(0.12, 0.35, part.l);
    h += fin * 0.0014 * (smoothstep(0, 0.5, diamond(part.l * 44, part.c * 52)) - 0.5);
  }
  return d - h;
}

// ---------- 色：深い青緑の背中に、明るいはん点。おなかは白っぽい ----------
const PAL = {
  back: [0.125, 0.165, 0.175], flank: [0.3, 0.37, 0.355], belly: [0.87, 0.84, 0.74], dark: [0.04, 0.075, 0.09], spot: [0.55, 0.6, 0.52], warm: [0.44, 0.38, 0.26],
  mouth: [0.76, 0.42, 0.4], throat: [0.34, 0.12, 0.12],
};
export function paint([px, py, pz]) {
  const { fin, part, u, v, ha, head } = where(px, py, pz);
  BODY.query(px, py, pz);
  const n1 = fbm3(px * 3 + 4, py * 3, pz * 3, 4), n2 = fbm3(px * 14, py * 14, pz * 14, 4), n3 = fbm3(px * 60, py * 60, pz * 60, 3);
  let a = BODY.a / Math.PI;
  if (head > 0) a = mix(a, 0.52 - (v + 0.01) * 1.9, head);
  a += 0.12 * (n1 - 0.5) + 0.07 * (n2 - 0.5);
  let c = lerp3(PAL.back, PAL.flank, smoothstep(0.16, 0.5, a));
  c = lerp3(c, PAL.warm, 0.35 * smoothstep(0.5, 0.68, n1) * smoothstep(0.3, 0.5, a));
  // はん点：大きいものと小さいもの
  const g = mix(1, 0.5, smoothstep(0.5, 1.2, px)), spot = (f, seed, size) => {
    const [f1, , id] = worley3((px / g) * f, (py / g) * f, (pz / g) * f, seed);
    return smoothstep(size * (0.6 + 0.6 * id), size * (0.6 + 0.6 * id) - 0.1, f1 + 0.95 * (n2 - 0.5)) * (id > 0.4 ? 1 : 0);
  };
  const edge = smoothstep(0.55, 0.68, a), top = (1 - edge) * (1 - fin);
  c = lerp3(c, PAL.dark, 0.6 * spot(8, 21, 0.5) * top);
  c = lerp3(c, PAL.spot, 0.55 * spot(13, 5, 0.34) * top * (1 - 0.5 * head));
  c = lerp3(c, PAL.belly, edge);
  c = lerp3(c, PAL.flank, 0.4 * edge * smoothstep(0.56, 0.7, n2) * smoothstep(0.85, 0.65, a));
  if (fin > 0) {
    part.query(px, py, Math.abs(pz));
    let q = lerp3(PAL.flank, PAL.back, smoothstep(0.05, 0.5, part.l + 0.3 * (n1 - 0.5)));
    q = lerp3(q, PAL.dark, 0.85 * smoothstep(0.45, 1, part.l + 0.25 * (n2 - 0.5)));
    q = lerp3(q, PAL.dark, 0.7 * smoothstep(-0.03, 0, part.e));
    q = lerp3(q, PAL.spot, 0.55 * smoothstep(0.58, 0.68, n2) * (1 - part.l));
    c = lerp3(c, q, fin);
  }
  let wet = 0.24, wrinkle = 0.14 + 0.1 * fin;
  if (head > 0) {
    const near = Math.hypot(...EYE.local(u, v, ha)), m = mouthOf(u, v, ha);
    c = lerp3(c, PAL.dark, 0.7 * head * smoothstep(0.12, 0.065, near));
    // 目から後ろへのびる、黒いすじ
    c = lerp3(c, PAL.dark, 0.6 * head * smoothstep(0.05, 0.015, Math.abs(v - 0.1 + 0.12 * (0.4 - u)) + 0.04 * (n2 - 0.5)) * smoothstep(0.42, 0.34, u) * smoothstep(-0.15, 0.1, u));
    c = lerp3(c, lerp3(PAL.throat, PAL.mouth, smoothstep(0.12, 0.4, u)), m);
    c = lerp3(c, [0.02, 0.025, 0.03], head * smoothstep(0.03, 0.015, Math.hypot((u - NOSTRIL[0] + 0.005) * 0.5, v - NOSTRIL[1] - 0.006)) * (1 - m));
    wet = Math.max(wet, 0.55 * m, 0.5 * smoothstep(EYE.r + 0.012, EYE.r + 0.004, near));
  }
  return { rgb: mul3(c, 0.87 + 0.26 * n3), wet, scale: 0, wrinkle };
}

// ---------- 骨と重み ----------
const SPINE = [["hips", [-0.45, 3.19]], ["spine1", [-0.12, 3.19]], ["spine2", [0.22, 3.19]], ["neck1", [0.55, 3.21]], ["neck2", [0.78, 3.27]], ["neck3", [0.98, 3.34]], ["neck4", [1.17, 3.405]], ["neck5", [1.36, 3.47]], ["neck6", [1.53, 3.522]], ["head", [1.68, 3.553]]];
const TAILS = [["tail1", [-0.7, 3.18]], ["tail2", [-0.92, 3.18]], ["tail3", [-1.14, 3.18]], ["tail4", [-1.34, 3.18]]];
const FINS = { fore: { fin: FORE, root: "spine2" }, hind: { fin: HIND, root: "hips" } };
export const BONES = swimBones({ spine: SPINE, tails: TAILS, headTip: fromHead(1, 0), jaw: fromHead(...JOINT), jawTip: fromJaw(0.9, -0.05), tailTip: [-1.6, 3.18, 0], fins: FINS });
export const skin = swimSkin({
  body: BODY, dBody: sdBody, chain: spineChain(BODY, SPINE, TAILS), fins: FINS, soft: 0.05,
  head: (px, py, pz) => {
    if (px < 1.5) return [0, 0];
    const [u, v] = toHead(px, py, pz), ang = Math.atan2(v - JOINT[1], Math.max(u - JOINT[0], 0.02)) + GAPE / 2;
    return [smoothstep(-0.3, 0.02, u), smoothstep(-0.06, 0.1, u) * smoothstep(0.1, -0.1, ang)];
  },
});

// ---------- 歯：細長く、外へ開いて、上下がかみ合う ----------
const row = (bone, from, to, n, place, sgn) => SIDES.flatMap(([, s], si) => Array.from({ length: n }, (_, i) => {
  const r = (k) => rand(i + 40 * si + (sgn < 0 ? 200 : 0), k) - 0.5, t = (i + 0.5 + 0.2 * r(1)) / n, u = mix(from, to, t), [z, v] = place(u), to3 = bone === "head" ? fromHead : fromJaw;
  const base = to3(u, v + sgn * 0.012, Math.max(z - 0.002, 0.008)), tip = to3(u + 0.02 + 0.03 * t, v - sgn * 0.1, Math.max(z - 0.002, 0.008) + 0.05);
  const d = base.map((b, k) => tip[k] - b), L = Math.hypot(...d), len = (0.066 + 0.05 * t ** 1.5 + 0.016 * r(2)) * HK;
  return { bone, base: flip(base, s), dir: flip(d.map((x) => x / L), s), bend: [-1, 0, 0], length: len, radius: 0.0098 * HK, tone: 0.8 + 0.4 * r(4) };
}));
export const TEETH = [...row("head", 0.34, 0.96, 14, (u) => UPPER.point(6, u), 1), ...row("jaw", 0.36, 0.93, 13, (u) => LOWER.point(2, u), -1)];
export const EYES = SIDES.map(([, s]) => ({ center: flip(fromHead(...EYE.c), s), axis: flip(dirFromHead(EYE.axis), s), up: flip(dirFromHead(EYE.up), s), radius: EYE.r * 0.985 * HK, iris: { inner: [0.5, 0.34, 0.1], outer: [0.14, 0.08, 0.03] }, slit: false }));
export const SHEEN = 0.85;
export const REGIONS = [
  { name: "head", min: [1.56, 3.36, -0.09], max: [2.0, 3.66, 0.09], h: 0.0014, slack: 2.2 },
  { name: "fins", min: [-1.2, 2.7, -1.2], max: [0.7, 3.3, 1.2], h: 0.0034, slack: 3, minAbsZ: 0.3 },
  { name: "fluke", min: [-1.75, 3.0, -0.07], max: [-1.0, 3.45, 0.07], h: 0.0034, slack: 3 },
  { name: "body", min: [-1.8, 2.7, -1.25], max: [2.05, 3.75, 1.25], h: 0.0042 },
];
