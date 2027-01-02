// 海のは虫類（モササウルス・プレシオサウルス）で、いっしょに使う部品：ひれ、骨と重み、口の中の判定、ウロコ。
import { clamp, mix, norm3, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { chainWeights, sdPoly } from "./parts.mjs";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** 点をなめらかにつないだ、閉じた輪郭 */
const closed = (P, per) => P.flatMap((_, i) => {
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => P[(i + k + P.length) % P.length]);
  return Array.from({ length: per }, (_, k) => {
    const t = k / per;
    return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3));
  });
});

/**
 * ひれ。根もと o から along の向きへのびる板で、chord が前のふちの向き。outline は [根もとからの長さ, 前後] の輪郭。
 * 前のふちが厚く、うしろのふちがうすい。droop は先が下がる（上がる）量。
 * query は距離を返し、l（根もとからの割合）・c（前後）・e（ふちまでの距離）を残す
 */
export function makeFin({ o, along, chord, outline, thick, rim = 0.01, width, droop = 0 }) {
  const A = norm3(along), k = dot(chord, A), C = norm3(chord.map((v, i) => v - A[i] * k)), N = cross(A, C);
  const P = closed(outline, 5), len = Math.max(...P.map((p) => p[0])), c0 = Math.max(...P.map((p) => Math.abs(p[1]))), reach = Math.hypot(len, c0) + thick;
  const at = (l, c, n = 0) => o.map((v, i) => v + A[i] * l + C[i] * c + N[i] * (n + (droop * l * l) / len));
  const fin = { len, at, l: 0, c: 0, e: 0 };
  fin.query = (px, py, pz) => {
    const q = [px - o[0], py - o[1], pz - o[2]], far = Math.hypot(...q) - reach;
    const l = dot(q, A), c = dot(q, C), n = dot(q, N) - (droop * l * l) / len;
    fin.l = l / len;
    fin.c = c;
    if (far > 0.4 * len) return (fin.e = far);
    const e = (fin.e = sdPoly(l, c, P));
    const th = rim + thick * mix(1, 0.34, clamp(l / len, 0, 1)) * smoothstep(0, -width, e) * mix(0.7, 1.1, smoothstep(-width, width, c));
    const x = e + rim, y = Math.abs(n) - th;
    return (Math.min(Math.max(x, y), 0) + Math.hypot(Math.max(x, 0), Math.max(y, 0)) - rim) * 0.9;
  };
  return fin;
}

const SIDES = [["R", 1], ["L", -1]];
const flip = ([a, b, c], s) => [a, b, s * c];
/** 骨：背骨・あご・しっぽと、ひれ（付け根と先の2本ずつ） */
export const swimBones = ({ spine, tails, headTip, jaw, jawTip, tailTip, fins }) => [
  ...spine.map(([n, p], i) => [n, i ? spine[i - 1][0] : null, [...p, 0], i < spine.length - 1 ? [...spine[i + 1][1], 0] : headTip]),
  ["jaw", "head", jaw, jawTip],
  ...tails.map(([n, p], i) => [n, i ? tails[i - 1][0] : "hips", [...p, 0], i < tails.length - 1 ? [...tails[i + 1][1], 0] : tailTip]),
  ...SIDES.flatMap(([t, s]) => Object.entries(fins).flatMap(([name, { fin, root }]) => [
    [`${name}.${t}`, root, flip(fin.at(0, 0), s), flip(fin.at(fin.len * 0.5, 0), s)],
    [`${name}Tip.${t}`, `${name}.${t}`, flip(fin.at(fin.len * 0.5, 0), s), flip(fin.at(fin.len, 0), s)],
  ])),
];
/** 頂点の重み。head(px, py, pz) は [頭につく割合, 下あごの割合]、soft はひれの付け根のぼかし */
export const swimSkin = ({ body, dBody, chain, fins, head, soft }) => (px, py, pz) => {
  const az = Math.abs(pz), tag = pz >= 0 ? "R" : "L", out = new Map();
  const put = (n, w) => w > 1e-3 && out.set(n, (out.get(n) ?? 0) + w);
  const [hd, jaw] = head(px, py, pz);
  put("head", hd * (1 - jaw));
  put("jaw", hd * jaw);
  let rest = 1 - hd;
  const d0 = dBody(px, py, pz);
  for (const [name, { fin }] of Object.entries(fins)) {
    const d = fin.query(px, py, az), l = fin.l, k = rest * smoothstep(-soft, soft, d0 - d) * smoothstep(0.02, 0.3, l) * smoothstep(0.14, 0.05, d / fin.len);
    const tip = smoothstep(0.3, 0.75, l);
    put(`${name}.${tag}`, k * (1 - tip));
    put(`${name}Tip.${tag}`, k * tip);
    rest -= k;
  }
  if (rest > 1e-3) {
    body.query(px, py, pz);
    for (const [n, w] of chainWeights(chain, body.s)) put(n, rest * w);
  }
  return out;
};

/** ひし形のウロコ（x は体にそった向き、y は回りの向き。どちらもウロコの数）。ふちは 0、まん中は 1 */
export const diamond = (x, y) => {
  const f = (v) => 1 - Math.abs(v - Math.floor(v) - 0.5) * 2;
  return Math.min(f(x + y), f(x - y));
};
export { flip, SIDES };
