// リアルなプテラノドンの形・色・骨。つばさを広げて、風に乗っている姿で作る。
// つばさを広げた長さ およそ 6 m、頭はくちばしから とさかの先まで 2.1 m。黒い体に、黒くふちどられた真っ赤なつばさ。とさかは剣のように長い。
// 体とうでの骨は距離関数、つばさの膜はうすい1枚の面、体の毛は細い三角形で作る（extras）。
// 座標: x が前（頭の向き）、y が上、z が右。単位はメートル。体の中心は y=3.2 にあり、写すときに高さを変える。
import { boxDist, clamp, mix, norm3, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { chainWeights, crease, curve, makeEye, rand, sdCurve, sdPoly } from "./parts.mjs";
import { headFrame, lerp3, lowerLoft, mul3, upperLoft } from "./quad.mjs";
import { bodyLoft, fbm3, noise3, sdMuscle } from "./shape-lib.mjs";

const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ============================================================
// 胴と首：胴は小さく、むねが深い
// ============================================================
const BODY = bodyLoft([
  [-0.66, 3.085, -0.66, 3.065, 0.012],
  [-0.52, 3.13, -0.52, 3.03, 0.045],
  [-0.36, 3.19, -0.36, 2.96, 0.095],
  [-0.2, 3.25, -0.2, 2.9, 0.135],
  [-0.03, 3.3, -0.02, 2.865, 0.168, 0.55, 2, 1.8],
  [0.1, 3.335, 0.15, 2.885, 0.168, 0.55, 2, 1.75],
  [0.2, 3.36, 0.29, 3.0, 0.128, 0.52, 2, 1.85],
  [0.28, 3.395, 0.38, 3.13, 0.094],
  [0.37, 3.45, 0.47, 3.235, 0.076],
  [0.46, 3.515, 0.56, 3.325, 0.069],
  [0.55, 3.57, 0.64, 3.395, 0.065],
]);
const BOX_BODY = [-0.68, 2.84, -0.2, 0.66, 3.6, 0.2];
function sdBody(px, py, pz, az) {
  const far = boxDist(px, py, pz, BOX_BODY);
  if (far > 0.25) return far;
  let d = BODY.query(px, py, pz);
  // 羽ばたくための、大きなむねの筋肉と、かた
  d = smin(d, sdMuscle(px, py, az, [0.12, 3.0, 0.09], [0.06, 3.22, 0.17], 0.1, 0.06), 0.07);
  return smin(d, sdEllipsoid(px, py, az, [0.08, 3.26, 0.13], [0.12, 0.075, 0.07]), 0.07);
}

// ============================================================
// 頭：歯のない長いくちばしと、うしろへのびる うすいとさか
// ============================================================
const JOINT = [0.02, -0.02];
export const GAPE = 0.07;
const { toHead, fromHead, dirFromHead, toJaw, fromJaw, toMiddle } = headFrame({ o: [0.6, 3.45], tilt: -0.12, k: 1, joint: JOINT, gape: GAPE });
const UPPER = upperLoft([
  // u, てっぺん, 横幅, くちびる
  [1.045, 0.034, 0.003, 0.028],
  [1.0, 0.041, 0.0075, 0.02],
  [0.88, 0.055, 0.0135, 0.01],
  [0.7, 0.077, 0.021, 0.003],
  [0.5, 0.104, 0.029, -0.003],
  [0.36, 0.13, 0.036, -0.007],
  [0.25, 0.156, 0.044, -0.009],
  [0.15, 0.176, 0.054, -0.012],
  [0.05, 0.176, 0.06, -0.018],
  [-0.05, 0.148, 0.056, -0.03],
  [-0.12, 0.1, 0.046, -0.04],
]);
const LOWER = lowerLoft([
  [0.95, 0.032, 0.003, 0.026],
  [0.9, 0.034, 0.007, 0.014],
  [0.75, 0.032, 0.014, -0.012],
  [0.55, 0.024, 0.022, -0.036],
  [0.38, 0.014, 0.03, -0.055],
  [0.22, 0.004, 0.041, -0.072],
  [0.1, -0.008, 0.05, -0.082],
  [0.0, -0.02, 0.052, -0.082],
  [-0.07, -0.03, 0.046, -0.074],
]);
const CREST = [[0.32, 0.12], [0.22, 0.19], [0.08, 0.27], [-0.1, 0.36], [-0.32, 0.45], [-0.58, 0.55], [-0.84, 0.66], [-1.06, 0.78], [-1.07, 0.76], [-0.92, 0.6], [-0.72, 0.44], [-0.5, 0.3], [-0.3, 0.17], [-0.13, 0.06], [0.0, 0.04]];
const sdCrest = (u, v, pz) => {
  const e = sdPoly(u, v, CREST);
  if (e > 0.2) return [e, e];
  const th = 0.0035 + 0.022 * smoothstep(-0.55, 0.12, u) * smoothstep(0, -0.075, e);
  const x = e + 0.006, y = Math.abs(pz) - th;
  return [Math.min(Math.max(x, y), 0) + Math.hypot(Math.max(x, 0), Math.max(y, 0)) - 0.006, e];
};
const BEAK = 0.3;
const NOSTRIL = [0.33, 0.082];
const BOX_HEAD = [-0.62, 3.2, -0.12, 1.68, 4.5, 0.12];
function sdSkull(u, v, pz, az) {
  let up = UPPER.query(u, v, pz);
  if (up > 0.25) return up;
  up = smin(up, sdMuscle(u, v, az, [0.17, 0.128, 0.042], [0.05, 0.138, 0.055], 0.011, 0.012), 0.016);
  up = smin(up, sdEllipsoid(u, v, az, [0.03, 0.03, 0.05], [0.07, 0.05, 0.016]), 0.025);
  return smax(up, -sdEllipsoid(u, v, az, [0.265, 0.07, 0.062], [0.075, 0.026, 0.018]), 0.02);
}
const EYE = makeEye((u, v, z) => sdSkull(u, v, z, z), { u: 0.105, v: 0.098, axis: [0.2, 0.06, 0.98], r: 0.024, sink: 0.006, open: 1.05, wide: 0.98, slant: -0.42 });
function sdHeadLocal(u, v, pz, az) {
  let up = sdSkull(u, v, pz, az);
  up = smin(up, sdCrest(u, v, pz)[0], 0.022);
  if (up < 0.1) up = smax(up, -sdMuscle(u, v, az, [NOSTRIL[0] - 0.02, NOSTRIL[1] - 0.003, 0.04], [NOSTRIL[0] + 0.022, NOSTRIL[1] + 0.002, 0.036], 0.0055, 0.012), 0.005);
  const [ju, jv] = toJaw(u, v);
  let lo = LOWER.query(ju, jv, pz);
  if (lo < 0.2) lo = smin(lo, sdEllipsoid(ju, jv, az, [0.02, -0.035, 0.042], [0.06, 0.04, 0.014]), 0.02);
  let d = smin(up, lo, mix(0.03, 0.002, smoothstep(0.12, 0.22, u)));
  const [mu, mv] = toMiddle(u, v);
  d = smin(d, sdEllipsoid(mu, mv, az, [0.07, -0.006, 0.042], [0.06, 0.03, 0.011]), 0.016);
  if (u <= 0.02 || u >= 0.2) return d;
  d = EYE.carve(d, u, v, az);
  // 眉のひさし：前が下がった、するどい目つきにする
  const [ex, ey, ez] = EYE.local(u, v, az), k = EYE.k;
  return Math.hypot(ex, ey, ez) < 0.2 * k ? smin(d, sdMuscle(ex / k, ey / k, ez / k, [0.1, 0.02, 0.034], [-0.1, 0.05, 0.032], 0.024, 0.027) * k, 0.016 * k) : d;
}
const sdHead = (px, py, pz) => {
  const far = boxDist(px, py, pz, BOX_HEAD);
  return far > 0.25 ? far : sdHeadLocal(...toHead(px, py, pz));
};

// ============================================================
// つばさの骨：かた・ひじ・手首・手のひら、そして とても長い薬指
// ============================================================
const S = [0.08, 3.25, 0.12], E = [-0.13, 3.23, 0.43], W = [0.13, 3.31, 0.88], MC = [0.23, 3.375, 1.5];
const P1 = [0.05, 3.45, 2.2], P2 = [-0.21, 3.49, 2.74], P3 = [-0.47, 3.49, 3.06];
const FINGER = curve([[...MC, 0.036], [0.165, 3.415, 1.85, 0.026], [...P1, 0.027], [-0.07, 3.475, 2.48, 0.02], [...P2, 0.019], [-0.345, 3.495, 2.92, 0.011], [...P3, 0.004]], 4);
const SPAR = [S, E, W, ...FINGER.map((p) => p.slice(0, 3))];
const SPAR_S = SPAR.reduce((a, p, i) => [...a, i ? a[i - 1] + dist3(p, SPAR[i - 1]) : 0], []);
const LEN = SPAR_S[SPAR_S.length - 1];
/** つばさの前のふちの、根もとから s メートルの点 */
const sparAt = (s) => {
  let i = 0;
  while (i < SPAR.length - 2 && SPAR_S[i + 1] < s) i++;
  const t = clamp((s - SPAR_S[i]) / (SPAR_S[i + 1] - SPAR_S[i]), 0, 1);
  return SPAR[i].map((x, c) => mix(x, SPAR[i + 1][c], t));
};
/** いちばん近い前のふちの、根もとからの長さ */
const sparNear = (px, py, az) => {
  let best = 1e9, at = 0;
  for (let i = 0; i < SPAR.length - 1; i++) {
    const a = SPAR[i], b = SPAR[i + 1], l = SPAR_S[i + 1] - SPAR_S[i];
    const t = clamp(((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1]) + (az - a[2]) * (b[2] - a[2])) / (l * l), 0, 1);
    const d = Math.hypot(px - mix(a[0], b[0], t), py - mix(a[1], b[1], t), az - mix(a[2], b[2], t));
    if (d < best) [best, at] = [d, SPAR_S[i] + t * l];
  }
  return at;
};
/** 手首の近くの、3本の小さな指（つめつき） */
const CLAWS = [[0.19, -0.03, 0.04], [0.21, -0.045, 0.0], [0.2, -0.06, -0.045]].map(([dx, dy, dz], i) => {
  const o = [MC[0] + 0.01, MC[1] - 0.012, MC[2] - 0.05 + 0.024 * i], l = 0.62 + 0.1 * i;
  const at = (k, drop) => [o[0] + dx * l * k, o[1] + dy * l * k - drop, o[2] + dz * l * k];
  return { bone: curve([[...o, 0.016], [...at(0.45, -0.012), 0.012], [...at(0.8, 0), 0.0105]], 3), claw: curve([[...at(0.78, 0), 0.0105], [...at(0.98, 0.006), 0.0088], [...at(1.13, 0.03), 0.005], [...at(1.17, 0.052), 0.0012]], 3) };
});
const sdClaws = (px, py, az, key) => {
  if (Math.hypot(px - MC[0] - 0.08, py - MC[1], az - MC[2]) > 0.3) return 9;
  return Math.min(...CLAWS.map((c) => sdCurve(px, py, az, c[key])[0]));
};
function sdArm(px, py, az) {
  if (az < 0.02) return 9;
  let d = 9;
  if (az < 1.75) {
    d = sdRoundCone(px, py, az, S, E, 0.068, 0.047);
    d = smin(d, sdMuscle(px, py, az, [0.07, 3.27, 0.17], [-0.09, 3.245, 0.38], 0.062, 0.044), 0.03);
    d = smin(d, sdRoundCone(px, py, az, E, W, 0.045, 0.034), 0.025);
    d = smin(d, sdMuscle(px, py, az, [-0.09, 3.25, 0.44], [0.06, 3.295, 0.76], 0.047, 0.036), 0.025);
    d = smin(d, sdEllipsoid(px, py, az, W, [0.046, 0.036, 0.046]), 0.02);
    d = smin(d, sdRoundCone(px, py, az, W, MC, 0.031, 0.029), 0.02);
    d = smin(d, sdEllipsoid(px, py, az, MC, [0.041, 0.035, 0.046]), 0.02);
    // 手首から体のほうへのびる細い骨（前の小さな膜をささえる）
    d = smin(d, sdRoundCone(px, py, az, [W[0] + 0.015, W[1], W[2] - 0.02], [0.225, 3.315, 0.62], 0.014, 0.006), 0.02);
    d = smin(d, sdClaws(px, py, az, "bone"), 0.012);
  }
  if (az > 1.3) {
    const f = sdCurve(px, py, az, FINGER)[0];
    d = smin(d, f, 0.012);
    for (const [p, r] of [[P1, 0.031], [P2, 0.0225]]) d = smin(d, sdEllipsoid(px, py, az, p, [r, r * 0.9, r * 1.35]), 0.014);
  }
  return d;
}

// ============================================================
// 足：細く、うしろへのばす
// ============================================================
const HIP = [-0.31, 3.07, 0.085], KNEE = [-0.5, 3.03, 0.26], ANKLE = [-0.83, 3.015, 0.235], TOE = [-0.94, 2.985, 0.23];
const TOES = [-0.32, -0.11, 0.1, 0.3].map((a, i) => {
  const l = 0.15 - 0.012 * Math.abs(i - 1.5), at = (k, dy) => [TOE[0] - l * k * Math.cos(a), TOE[1] + dy, TOE[2] + l * k * Math.sin(a)];
  return { bone: curve([[...at(-0.1, 0), 0.0125], [...at(0.5, 0.004), 0.0095], [...at(0.9, -0.003), 0.008]], 3), claw: curve([[...at(0.86, -0.002), 0.008], [...at(1.1, -0.008), 0.005], [...at(1.28, -0.026), 0.001]], 3) };
});
const sdToes = (px, py, az, key) => (px > -0.8 ? 9 : Math.min(...TOES.map((t) => sdCurve(px, py, az, t[key])[0])));
function sdLeg(px, py, az) {
  if (px > 0 || az > 0.6) return Math.max(px, az - 0.35, 0.05);
  let d = sdRoundCone(px, py, az, HIP, KNEE, 0.062, 0.035);
  d = smin(d, sdEllipsoid(px, py, az, [-0.36, 3.05, 0.12], [0.1, 0.055, 0.065]), 0.04);
  d = smin(d, sdRoundCone(px, py, az, KNEE, ANKLE, 0.033, 0.019), 0.025);
  d = smin(d, sdMuscle(px, py, az, [-0.51, 3.025, 0.262], [-0.68, 3.02, 0.25], 0.036, 0.03), 0.02);
  d = smin(d, sdRoundCone(px, py, az, ANKLE, TOE, 0.022, 0.02), 0.015);
  return smin(d, sdToes(px, py, az, "bone"), 0.012);
}

// ============================================================
// 全体
// ============================================================
export function sdBase(px, py, pz) {
  const az = Math.abs(pz);
  let d = smin(sdBody(px, py, pz, az), sdHead(px, py, pz), 0.045);
  d = smin(d, sdArm(px, py, az), 0.045);
  d = smin(d, sdLeg(px, py, az), 0.035);
  return smin(d, Math.min(sdClaws(px, py, az, "claw"), sdToes(px, py, az, "claw")), 0.004);
}
/** 毛の長さ（メートル）。くちばし・とさか・つばさ・足先には生えない */
export function furLength(px, py, pz) {
  const az = Math.abs(pz), [u, v] = toHead(px, py, pz);
  let k = smoothstep(0.62, 0.3, az) * smoothstep(-0.66, -0.52, px);
  if (boxDist(px, py, pz, BOX_HEAD) <= 0) {
    k *= smoothstep(0.17, 0.02, u) * mix(1, smoothstep(0.004, 0.03, sdCrest(u, v, pz)[0]), smoothstep(0.08, 0.13, v));
    k *= smoothstep(0.03, 0.05, Math.hypot(...EYE.local(u, v, az)));
  }
  return 0.024 * k * mix(0.55, 1, smoothstep(0.62, 0.45, px)) * mix(1, 0.6, smoothstep(0.15, 0.35, az));
}
export function sdf(px, py, pz) {
  const d = sdBase(px, py, pz);
  if (d > 0.03 || d < -0.03) return d;
  const az = Math.abs(pz), [u, v] = toHead(px, py, pz), fur = furLength(px, py, pz) / 0.024;
  let h = 0.006 * fur * (fbm3(px * 14, py * 26, pz * 26, 3) - 0.5);
  if (boxDist(px, py, pz, BOX_HEAD) <= 0 && u < 0.32) {
    // 顔の細かいしわと、とさかの、先へ流れるすじ
    const crest = sdCrest(u, v, pz)[0] < d + 0.006 && v > 0.13 ? 1 : 0;
    h -= (1 - fur) * (1 - crest) * 0.0016 * crease(u, v, 0.02, 0.014, 5, 0.2) * smoothstep(0.31, 0.24, u);
    h += crest * (1 - fur) * 0.003 * (fbm3(u * 7 + v * 5, (v - 0.36 * -u) * 60, 1.3, 3) - 0.5);
  } else if (u > 0.3) h += 0.0008 * (fbm3(u * 9, v * 120, pz * 120, 2) - 0.5);
  if (az > 0.3 || px < -0.45) h += (1 - fur) * 0.0028 * (fbm3(px * 38, py * 38, pz * 22, 3) - 0.5) - (1 - fur) * 0.001 * crease(px + py, az, 0.016, 0.03, 9, 0.2);
  return d - h;
}

// ============================================================
// 色：背中もおなかも黒っぽく、つばさととさかは真っ赤
// ============================================================
/** つばさの膜：赤。前とうしろのふち、先のほう、血管は黒い */
const MEMBRANE = { root: [0.55, 0.05, 0.03], tip: [0.75, 0.1, 0.04], mottle: [0.2, 0.02, 0.02], edge: [0.025, 0.018, 0.02], vein: [0.12, 0.01, 0.01] };
const PAL = {
  back: [0.04, 0.036, 0.038], flank: [0.09, 0.075, 0.075], belly: [0.3, 0.25, 0.22], dark: [0.02, 0.018, 0.02],
  skin: [0.12, 0.08, 0.075], skinDark: [0.05, 0.035, 0.035], face: [0.14, 0.1, 0.09], crest: [0.72, 0.06, 0.03], crestHot: [0.95, 0.4, 0.06], crestDark: [0.05, 0.02, 0.02],
  beak: [0.82, 0.62, 0.3], beakTip: [0.1, 0.06, 0.05], claw: [0.15, 0.125, 0.11], lid: [0.2, 0.13, 0.115], mouth: [0.5, 0.25, 0.22],
};
export function paint([px, py, pz]) {
  const az = Math.abs(pz), n1 = fbm3(px * 5 + 3, py * 5, pz * 5, 3), n2 = fbm3(px * 22, py * 22, pz * 22, 3);
  if (Math.min(sdClaws(px, py, az, "claw"), sdToes(px, py, az, "claw")) < 0.002) return { rgb: PAL.claw, wet: 0.3, scale: 0, wrinkle: 0.05 };
  const [u, v] = toHead(px, py, pz), headBox = boxDist(px, py, pz, BOX_HEAD) <= 0;
  BODY.query(px, py, pz);
  const fur = furLength(px, py, pz) / 0.024;
  // 高さで、おなかと背中の色を分ける
  const mid = px < 0.2 ? mix(3.06, 3.13, smoothstep(-0.4, 0.15, px)) : mix(3.13, 3.44, smoothstep(0.2, 0.56, px));
  const up = smoothstep(-0.05, 0.09, py - mid + 0.05 * (n1 - 0.5));
  let c = lerp3(PAL.belly, PAL.flank, smoothstep(0, 0.45, up));
  c = lerp3(c, PAL.back, smoothstep(0.4, 1, up));
  c = lerp3(c, PAL.dark, 0.5 * smoothstep(0.55, 0.7, n2) * up);
  // うでと足は、毛のない皮ふ
  let sk = lerp3(PAL.skin, PAL.skinDark, clamp(smoothstep(0.4, 0.66, n2) * 0.7 + 0.35 * smoothstep(1.4, 2.6, az), 0, 1));
  sk = lerp3(sk, PAL.dark, 0.35 * smoothstep(0.56, 0.7, n1));
  c = lerp3(sk, c, smoothstep(0, 0.35, fur));
  let wet = 0, wrinkle = 0.35 * (1 - fur);
  if (headBox) {
    const e = sdCrest(u, v, pz), crest = smoothstep(0.012, 0.0, e[0]) * smoothstep(0.1, 0.17, v - 0.12 * smoothstep(0, -0.1, u) * 0) * (1 - fur);
    let q = lerp3(PAL.face, PAL.flank, smoothstep(0.1, 0, u));
    q = lerp3(q, PAL.skinDark, 0.4 * smoothstep(0.5, 0.65, n2));
    // くちばし：根もとは黄色っぽく、先へ向かって暗い
    const bk = smoothstep(0.24, 0.34, u + 0.03 * (n1 - 0.5));
    let b = lerp3(PAL.beak, PAL.beakTip, smoothstep(0.6, 0.98, u + 0.1 * (fbm3(u * 6, v * 50, 2, 3) - 0.5)));
    b = lerp3(b, PAL.crestHot, 0.35 * smoothstep(0.55, 0.3, u));
    q = lerp3(q, b, bk);
    // とさか：赤。上のふちと先は暗く、すじが入る
    const line = fbm3(u * 5, (v + 0.36 * u) * 34, 4.2, 3);
    let k = lerp3(PAL.crest, PAL.crestHot, smoothstep(0.42, 0.62, line));
    k = lerp3(k, PAL.crestDark, 0.75 * smoothstep(-0.045, -0.004, e[1] + 0.02 * (n2 - 0.5)) + 0.4 * smoothstep(0.55, 0.7, fbm3(u * 9 + 7, v * 9, 1, 3)));
    k = lerp3(k, PAL.crestDark, 0.7 * smoothstep(-0.52, -0.74, u));
    q = lerp3(q, k, crest);
    q = lerp3(q, PAL.crest, 0.55 * (1 - bk) * (1 - crest) * smoothstep(0.075, 0.03, Math.hypot(u - 0.11, v - 0.1)));
    q = lerp3(q, PAL.lid, 0.65 * smoothstep(0.031, 0.02, Math.hypot(...EYE.local(u, v, az))));
    // 口の中と、鼻のあな
    const [ju, jv] = toJaw(u, v), [, mv] = toMiddle(u, v), upper = mv > -0.004;
    const lip = upper ? UPPER.point(6, clamp(u, -0.1, 1.03)) : LOWER.point(2, clamp(ju, -0.05, 0.94));
    const inside = u > 0.16 && u < 0.98 ? smoothstep(0, -0.004, az - lip[0]) * (upper ? smoothstep(0.012, 0.004, v - lip[1]) : smoothstep(-0.012, -0.004, jv - lip[1])) : 0;
    q = lerp3(q, PAL.mouth, inside);
    q = lerp3(q, [0.05, 0.035, 0.03], smoothstep(0.007, 0.004, Math.hypot((u - NOSTRIL[0]) * 0.28, v - NOSTRIL[1])) * smoothstep(0.02, 0.03, az));
    const face = Math.max(smoothstep(-0.02, 0.08, u) * (1 - fur), crest);
    c = lerp3(c, q, face);
    wet = Math.max(0.12 * bk * face, 0.5 * inside, 0.5 * smoothstep(EYE.r + 0.005, EYE.r + 0.002, Math.hypot(...EYE.local(u, v, az))));
    wrinkle *= 1 - bk;
  }
  return { rgb: mul3(c, 0.88 + 0.24 * n2), wet, scale: 0, wrinkle };
}

// ============================================================
// 骨と重み
// ============================================================
const SIDES = [["R", 1], ["L", -1]];
const flip = ([a, b, c], s) => [a, b, s * c];
export const BONES = [
  ["hips", null, [-0.28, 3.1, 0], [-0.1, 3.13, 0]],
  ["spine1", "hips", [-0.1, 3.13, 0], [0.12, 3.19, 0]],
  ["spine2", "spine1", [0.12, 3.19, 0], [0.31, 3.27, 0]],
  ["neck1", "spine2", [0.31, 3.27, 0], [0.42, 3.35, 0]],
  ["neck2", "neck1", [0.42, 3.35, 0], [0.51, 3.42, 0]],
  ["neck3", "neck2", [0.51, 3.42, 0], fromHead(0, 0.05)],
  ["head", "neck3", fromHead(0, 0.05), fromHead(1.0, 0.03)],
  ["jaw", "head", fromHead(...JOINT), fromJaw(0.9, 0)],
  ...SIDES.flatMap(([t, s]) => [
    [`upperArm.${t}`, "spine2", S, E], [`forearm.${t}`, `upperArm.${t}`, E, W], [`hand.${t}`, `forearm.${t}`, W, MC],
    [`wing1.${t}`, `hand.${t}`, MC, P1], [`wing2.${t}`, `wing1.${t}`, P1, P2], [`wing3.${t}`, `wing2.${t}`, P2, P3],
    [`thigh.${t}`, "hips", HIP, KNEE], [`shin.${t}`, `thigh.${t}`, KNEE, ANKLE], [`foot.${t}`, `shin.${t}`, ANKLE, [-1.08, 2.98, 0.23]],
  ].map(([n, p, a, b]) => [n, p, flip(a, s), flip(b, s)])),
];
const sAt = (x, y) => (BODY.query(x, y, 0), BODY.s);
const CHAIN = [["hips", -0.28, 3.1], ["spine1", -0.1, 3.13], ["spine2", 0.12, 3.19], ["neck1", 0.31, 3.27], ["neck2", 0.42, 3.35], ["neck3", 0.51, 3.42], ["head", 0.6, 3.49]].map(([n, x, y]) => ({ n, s: sAt(x, y) }));
const WING = ["upperArm", "forearm", "hand", "wing1", "wing2", "wing3"];
const JOINTS = [E, W, MC, P1, P2].map((p) => sparNear(...p));
/** つばさの骨の重み。s は根もとからの長さ、width は関節のまわりで混ぜるはば */
const wingWeights = (s, width) => {
  const w = [1];
  JOINTS.forEach((j, i) => {
    const t = smoothstep(j - width, j + width, s);
    w.push(w[i] * t);
    w[i] *= 1 - t;
  });
  return w;
};
export function skin(px, py, pz) {
  const az = Math.abs(pz), t = pz >= 0 ? "R" : "L", out = new Map();
  const put = (n, w) => w > 0.002 && out.set(n, (out.get(n) ?? 0) + w);
  const dB = Math.min(sdBody(px, py, pz, az), sdHead(px, py, pz)), dA = Math.min(sdArm(px, py, az), sdClaws(px, py, az, "claw")), dL = Math.min(sdLeg(px, py, az), sdToes(px, py, az, "claw"));
  const arm = smoothstep(-0.03, 0.05, dB - dA) * smoothstep(0.1, 0.2, az), leg = px < -0.2 ? smoothstep(-0.03, 0.04, dB - dL) * (1 - arm) : 0;
  if (arm > 0) wingWeights(sparNear(px, py, az), 0.035).forEach((w, i) => put(`${WING[i]}.${t}`, arm * w));
  if (leg > 0) {
    const shin = smoothstep(0.03, -0.03, px - KNEE[0]), foot = smoothstep(0.02, -0.02, px - ANKLE[0]);
    put(`thigh.${t}`, leg * (1 - shin));
    put(`shin.${t}`, leg * shin * (1 - foot));
    put(`foot.${t}`, leg * foot);
  }
  const rest = 1 - arm - leg;
  if (rest > 0) {
    const [u, v] = toHead(px, py, pz), hd = sdHead(px, py, pz) < 0.03 ? smoothstep(-0.1, 0.02, sdBody(px, py, pz, az) > 0.012 ? 1 : u) : 0;
    const [ju] = toJaw(u, v), ang = Math.atan2(v - JOINT[1], Math.max(u - JOINT[0], 0.01)) + GAPE / 2;
    const jaw = hd * (ju > -0.03 && v < 0.05 ? smoothstep(0.05, -0.05, ang) * smoothstep(0.0, 0.07, ju) : 0);
    put("jaw", rest * jaw);
    put("head", rest * (hd - jaw));
    BODY.query(px, py, pz);
    if (hd < 1) chainWeights(CHAIN, BODY.s).forEach(([n, w]) => put(n, rest * (1 - hd) * w));
  }
  return out;
}

// ============================================================
// つばさの膜と毛（距離関数では作れない、うすいもの）
// ============================================================
const names = BONES.map((b) => b[0]);
class Part {
  constructor(n) {
    Object.assign(this, { position: new Float32Array(n * 3), normal: new Int16Array(n * 4), color: new Uint8Array(n * 4), aux: new Uint8Array(n * 4), skinIndex: new Uint8Array(n * 4), skinWeight: new Uint8Array(n * 4), index: [] });
  }
  put(i, p, n, rgb, { wet = 0, cavity = 0.5, ao = 1, wrinkle = 0, thin = 0 }, weights) {
    this.position.set(p, i * 3);
    this.normal.set([...n.map((x) => x * 32767), thin * 32767], i * 4);
    this.color.set([...rgb, wet].map((x) => Math.round(clamp(x, 0, 1) * 255)), i * 4);
    this.aux.set([cavity, ao, 0, wrinkle].map((x) => Math.round(clamp(x, 0, 1) * 255)), i * 4);
    const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0);
    const q = top.map(([, w]) => Math.round((w / sum) * 255));
    q[0] += 255 - q.reduce((a, b) => a + b, 0);
    top.forEach(([name], k) => {
      this.skinIndex[i * 4 + k] = names.indexOf(name);
      this.skinWeight[i * 4 + k] = q[k];
    });
  }
  done() {
    this.index = new Uint32Array(this.index);
    return this;
  }
}
/** なめらかな曲線の上の、0〜1 の点 */
const along = (pts) => {
  const c = curve(pts, 10);
  return (t) => {
    const f = clamp(t, 0, 1) * (c.length - 1), i = Math.min(Math.floor(f), c.length - 2);
    return c[i].map((x, k) => mix(x, c[i + 1][k], f - i));
  };
};
const TRAIL = along([[-0.83, 3.015, 0.235], [-0.7, 3.06, 0.52], [-0.575, 3.14, 0.92], [-0.49, 3.22, 1.36], [-0.435, 3.3, 1.8], [-0.415, 3.375, 2.24], [-0.43, 3.44, 2.66], P3]);
const INNER = along([S, [-0.08, 3.2, 0.13], [-0.26, 3.12, 0.12], [-0.42, 3.06, 0.19], [-0.52, 3.03, 0.255], [-0.68, 3.02, 0.25], [-0.83, 3.015, 0.235]]);
const FRONT = along([[0.3, 3.31, 0.075], [0.285, 3.315, 0.2], [0.245, 3.315, 0.4], [0.225, 3.315, 0.62], [0.17, 3.315, 0.78], W]);

/** 膜の1まい。at(a, b) が場所、look が色と厚み、weigh が骨の重み */
function sheet(na, nb, at, look, weigh) {
  return SIDES.map(([tag, s]) => {
    const part = new Part((na + 1) * (nb + 1)), P = [];
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) P.push(at(i / na, j / nb));
    const id = (i, j) => clamp(j, 0, nb) * (na + 1) + clamp(i, 0, na);
    for (let j = 0; j <= nb; j++)
      for (let i = 0; i <= na; i++) {
        const k = id(i, j);
        let n = cross(sub(P[id(i + 1, j)], P[id(i - 1, j)]), sub(P[id(i, j + 1)], P[id(i, j - 1)]));
        const l = Math.hypot(...n);
        n = l > 1e-12 ? n.map((x) => x / l) : [0, 1, 0];
        if (n[1] < 0) n = n.map((x) => -x);
        const { rgb, ...rest } = look(i / na, j / nb, P[k]);
        part.put(k, flip(P[k], s), flip(n, s), rgb, rest, weigh(i / na, j / nb, tag));
        if (i < na && j < nb) part.index.push(k, k + 1, id(i, j + 1), k + 1, id(i + 1, j + 1), id(i, j + 1));
      }
    return part.done();
  });
}
function wingSheets(coarse) {
  const main = (a, b) => {
    const top = sparAt(a * LEN), low = TRAIL(a), inn = INNER(b);
    const p0 = [0, 1, 2].map((c) => mix(top[c], low[c], b) + (1 - a) ** 3 * (inn[c] - mix(S[c], ANKLE[c], b)));
    const chord = dist3(top, low);
    // 風を受けて上へふくらみ、うしろのふちは少しはためく
    let y = 0.13 * chord * Math.sin(Math.PI * b ** 0.75) * smoothstep(0, 0.16, a);
    y += 0.012 * b * b * Math.sin(a * 34 + 1) * smoothstep(0, 0.12, a) * smoothstep(1, 0.9, a);
    y += 0.006 * (noise3(a * 26, b * 3, 5) - 0.5) * Math.sin(Math.PI * b);
    // 膜の中の、細いすじ（先のほうほど、骨と平行に流れる）
    const f = a * LEN - 0.35 * b * chord * smoothstep(0.35, 0.9, a);
    y += 0.0006 * Math.sin((f / 0.0165) * Math.PI * 2 + 3 * noise3(a * 14, b * 2, 9)) * smoothstep(0.01, 0.12, b) * (0.5 + noise3(a * 30, b * 5, 2));
    return [p0[0], p0[1] + y, p0[2]];
  };
  const veins = (x, z, k) => {
    // 前のふちから、うしろの外がわへ枝分かれして流れる血管
    const q = x * 0.55 + z, r = x - z * 0.3 + 0.09 * (fbm3(x * 6, z * 6, k, 3) - 0.5), w = q + 0.12 * (fbm3(x * 5 + 9, z * 5, k, 3) - 0.5);
    return Math.max(crease(r, w, 0.62, 0.17, 31 + k, 0.03) * (0.4 + 0.9 * noise3(x * 4, z * 4, 3)), 0.5 * crease(r, w, 0.24, 0.062, 47 + k, 0.045) * smoothstep(0.35, 0.7, noise3(x * 7, z * 7, 8)));
  };
  const mainLook = (a, b, p) => {
    const n = fbm3(p[0] * 5, 2, p[2] * 5, 4), fine = fbm3(p[0] * 30, 1, p[2] * 30, 2), v = veins(p[0], p[2], 1);
    let c = lerp3(MEMBRANE.root, MEMBRANE.tip, smoothstep(0.35, 0.65, n));
    c = lerp3(c, MEMBRANE.mottle, 0.38 * smoothstep(0.5, 0.72, fbm3(p[0] * 9 + 4, 7, p[2] * 9, 3)));
    c = lerp3(c, MEMBRANE.edge, clamp(0.85 * smoothstep(0.14, 0.0, b) + 0.9 * smoothstep(0.84, 0.92, b + 0.06 * (n - 0.5)) + 0.95 * smoothstep(0.62, 0.86, a + 0.1 * (n - 0.5)), 0, 0.96));
    c = lerp3(c, MEMBRANE.vein, 0.45 * v);
    return { rgb: mul3(c, 0.86 + 0.28 * fine), wrinkle: 0.25, ao: mix(0.72, 1, smoothstep(0, 0.12, a)), thin: clamp((0.95 - 0.35 * v - 0.55 * smoothstep(0.3, 0, b) - 0.35 * smoothstep(0.94, 1, b)) * mix(1.1, 0.5, smoothstep(0.35, 0.68, n)) * mix(0.55, 1, smoothstep(0, 0.22, a)), 0.05, 1) };
  };
  const mainBones = (a, b, tag) => {
    const w = new Map(), side = (1 - smoothstep(0.0, 0.2, a)) * smoothstep(0, 0.12, b + 0.03);
    wingWeights(a * LEN, 0.04 + 0.2 * b).forEach((x, i) => x > 0.002 && w.set(`${WING[i]}.${tag}`, x * (1 - side)));
    if (side > 0) {
      const leg = smoothstep(0.45, 0.62, b), shin = smoothstep(0.66, 0.78, b);
      w.set("spine1", side * (1 - leg) * smoothstep(0.35, 0.1, b));
      w.set("hips", side * (1 - leg) * smoothstep(0.1, 0.35, b));
      w.set(`thigh.${tag}`, side * leg * (1 - shin));
      w.set(`shin.${tag}`, side * leg * shin);
    }
    return w;
  };
  const front = (a, b) => {
    const lead = FRONT(a), arm = sparAt(a * JOINTS[1]);
    const p = [0, 1, 2].map((c) => mix(lead[c], arm[c], b));
    p[1] += 0.1 * dist3(lead, arm) * Math.sin(Math.PI * b) - 0.012 * (1 - b) ** 2 * Math.sin(Math.PI * a) + 0.0009 * Math.sin((p[2] / 0.018) * Math.PI * 2 + 3 * noise3(a * 9, b * 3, 1));
    return p;
  };
  const frontLook = (a, b, p) => {
    const m = mainLook(0.3, 0.5, p);
    return { ...m, rgb: lerp3(m.rgb, MEMBRANE.edge, 0.5 * smoothstep(0.12, 0, b)), thin: m.thin * smoothstep(1.0, 0.8, b), ao: mix(0.75, 1, smoothstep(0, 0.2, a)) };
  };
  const frontBones = (a, b, tag) => {
    const w = new Map(), body = 1 - smoothstep(0.02, 0.5, a);
    w.set("spine2", body * mix(1, 0.4, b));
    wingWeights(a * JOINTS[1], 0.12).forEach((x, i) => x > 0.002 && w.set(`${WING[i]}.${tag}`, x * (1 - body * mix(1, 0.4, b))));
    return w;
  };
  const k = 1 / Math.sqrt(coarse);
  return [...sheet(Math.round(1500 * k), Math.round(64 * k), main, mainLook, mainBones), ...sheet(Math.round(420 * k), Math.round(36 * k), front, frontLook, frontBones)];
}

/** 毛：できあがった体の表面から、細い三角形をたくさん生やす。後ろへねかせる */
function furPart(parts, coarse) {
  const DENSITY = 95000 / coarse, blades = [];
  let seed = 1;
  for (const p of parts)
    for (let t = 0; t < p.index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p.index[t + k]), at = (i) => p.position.subarray(i * 3, i * 3 + 3);
      const A = at(a), B = at(b), C = at(c), len = furLength(...A);
      if (len < 0.003) continue;
      const area = Math.hypot(...cross(sub(B, A), sub(C, A))) / 2;
      let n = area * DENSITY + rand(seed++, 1);
      for (n = Math.floor(n); n > 0; n--) {
        const r1 = Math.sqrt(rand(seed++, 2)), r2 = rand(seed++, 3);
        blades.push({ p, a, len, o: [0, 1, 2].map((k) => A[k] * (1 - r1) + B[k] * r1 * (1 - r2) + C[k] * r1 * r2), id: seed });
      }
    }
  const part = new Part(blades.length * 4);
  blades.forEach(({ p, a, len, o, id }, i) => {
    const n = [0, 1, 2].map((k) => p.normal[a * 4 + k] / 32767), r = (k) => rand(id, k) - 0.5;
    // 毛の流れ：頭から後ろへ。皮ふにそわせて、少しだけ立てる
    const f = norm3([-1 + 0.3 * r(4), -0.18 + 0.3 * r(5), 0.3 * r(6)]), dn = f[0] * n[0] + f[1] * n[1] + f[2] * n[2];
    const flow = norm3(add(f, n, -dn)), dir = norm3(add(flow, n, 0.42 + 0.35 * r(7))), tip = norm3(add(flow, n, 0.12 + 0.3 * r(8)));
    const side = norm3(cross(dir, n)), L = len * (0.75 + 0.6 * (r(9) + 0.5)), w = 0.0013 * (0.8 + 0.5 * (r(10) + 0.5));
    const root = add(o, n, -0.002), mid = add(root, dir, L * 0.55), end = add(mid, tip, L * 0.55);
    const rgb = [0, 1, 2].map((k) => p.color[a * 4 + k] / 255), tone = 0.92 + 0.22 * (r(11) + 0.5), ao = p.aux[a * 4 + 1] / 255;
    const bones = [0, 1, 2, 3].filter((k) => p.skinWeight[a * 4 + k]).map((k) => [names[p.skinIndex[a * 4 + k]], p.skinWeight[a * 4 + k]]);
    const nn = norm3(add(n, side, 0.4 * r(12)));
    part.put(i * 4, add(root, side, -w), nn, mul3(rgb, 0.6 * tone), { ao: ao * 0.8 }, bones);
    part.put(i * 4 + 1, add(root, side, w), nn, mul3(rgb, 0.6 * tone), { ao: ao * 0.8 }, bones);
    part.put(i * 4 + 2, mid, nn, mul3(rgb, tone), { ao }, bones);
    part.put(i * 4 + 3, end, nn, mul3(rgb, 1.12 * tone), { ao }, bones);
    // 根もとが太く、まん中で細くなる
    part.index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  });
  return part.done();
}
export const extras = (parts, coarse) => [...wingSheets(coarse), furPart(parts, coarse)];

export const TEETH = [];
export const EYES = SIDES.map(([, s]) => ({ center: flip(fromHead(...EYE.c), s), axis: flip(dirFromHead(EYE.axis), s), up: flip(dirFromHead(EYE.up), s), radius: EYE.r * 0.985, iris: { inner: [0.95, 0.5, 0.035], outer: [0.55, 0.13, 0.008] }, slit: true }));
export const REGIONS = [
  { name: "face", min: [0.42, 3.2, -0.09], max: [1.68, 3.78, 0.09], h: 0.0034, slack: 3 },
  { name: "crest", min: [-0.62, 3.5, -0.06], max: [0.95, 4.5, 0.06], h: 0.0042, slack: 3 },
  { name: "fingers", min: [0.1, 3.22, -1.62], max: [0.5, 3.46, 1.62], h: 0.0036, slack: 3, minAbsZ: 1.36 },
  { name: "feet", min: [-1.2, 2.92, -0.36], max: [-0.78, 3.06, 0.36], h: 0.0036, slack: 3 },
  { name: "arms", min: [-0.52, 3.12, -3.1], max: [0.36, 3.56, 3.1], h: 0.006, slack: 3, minAbsZ: 0.24 },
  { name: "body", min: [-0.86, 2.82, -0.42], max: [0.72, 3.64, 0.42], h: 0.0062 },
];
