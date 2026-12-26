// 4本足の恐竜（トリケラトプス・ステゴサウルス・ブラキオサウルス）で、いっしょに使う部品：頭の座標、指とひづめ、骨と重み、皮ふ。
import { clamp, mix, norm3, sdEllipsoid, sdRoundCone, smax, smin, smoothstep } from "../../../scripts/dino3d/sdf.mjs";
import { chainWeights, crease, jointBlend } from "./parts.mjs";
import { fbm3, noise3, outlineLoft, worley3 } from "./shape-lib.mjs";

export const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// ============================================================
// 頭
// ============================================================
/**
 * 頭の座標。u が後ろ→鼻先、v が上。o は置く場所、tilt はかたむき、k は大きさ。
 * 下あごは、付け根 joint のまわりに gape だけ下げた形で作る
 */
export const headFrame = ({ o, tilt, k, joint, gape }) => {
  const HC = Math.cos(tilt), HS = Math.sin(tilt), GC = Math.cos(gape), GS = Math.sin(gape);
  /** 体の座標 → 頭の座標 [u, v, z, |z|] */
  const toHead = (px, py, pz = 0) => {
    const x = (px - o[0]) / k, y = (py - o[1]) / k;
    return [x * HC + y * HS, -x * HS + y * HC, pz / k, Math.abs(pz) / k];
  };
  const fromHead = (u, v, z = 0) => [o[0] + (u * HC - v * HS) * k, o[1] + (u * HS + v * HC) * k, z * k];
  const dirFromHead = ([u, v, z]) => [u * HC - v * HS, u * HS + v * HC, z];
  const toJaw = (u, v) => {
    const x = u - joint[0], y = v - joint[1];
    return [joint[0] + x * GC - y * GS, joint[1] + x * GS + y * GC];
  };
  const fromJaw = (u, v, z = 0) => {
    const x = u - joint[0], y = v - joint[1];
    return fromHead(joint[0] + x * GC + y * GS, joint[1] - x * GS + y * GC, z);
  };
  /** 上あごと下あごの、まん中の線の座標 */
  const toMiddle = (u, v) => {
    const x = u - joint[0], y = v - joint[1], c = Math.cos(gape / 2), s = Math.sin(gape / 2);
    return [joint[0] + x * c - y * s, joint[1] + x * s + y * c];
  };
  return { toHead, fromHead, dirFromHead, toJaw, fromJaw, toMiddle };
};

/** 上の頭の断面。rows は [u, てっぺんの高さ, 横幅の半分, くちびるの高さ, 上のまるさ(1 で角ばる)] */
export const upperLoft = (rows) =>
  outlineLoft(rows.map(([u, t, w, l = 0, sq = 0.5]) => {
    const h = t - l;
    return [u, [[0, t], [w * mix(0.36, 0.52, sq), t - h * mix(0.05, 0.015, sq)], [w * mix(0.7, 0.86, sq), t - h * 0.19], [w * 0.96, t - h * 0.45], [w, t - h * 0.7], [w * 0.95, l + h * 0.09], [w * 0.8, l], [w * 0.5, l + h * 0.05], [0, l + h * 0.1]]];
  }), (p) => (p[0][1] + p[6][1]) / 2);
/** 下あごの断面。rows は [u, くちびるの高さ, 横幅の半分, あごの下の高さ] */
export const lowerLoft = (rows) =>
  outlineLoft(rows.map(([u, l, w, b]) => {
    const h = l - b;
    return [u, [[0, l - h * 0.16], [w * 0.5, l - h * 0.09], [w * 0.82, l], [w * 0.95, l - h * 0.07], [w, l - h * 0.3], [w * 0.86, l - h * 0.72], [w * 0.47, l - h * 0.96], [0, b]]];
  }), (p) => (p[0][1] + p[7][1]) / 2);

// ============================================================
// 足の指
// ============================================================
/** 指：[向き, 付け根から先までの長さ, 太さ, ひづめがあるか] */
export const digits = (c, list, [a0, a1, ya, yb] = [0.05, 0.07, 0.12, 0.072]) => list.map(([ang, len, r, hoof]) => {
  const dir = [Math.cos(ang), 0, Math.sin(ang)];
  return { ang, dir, a: [c[0] + a0 * dir[0], ya, c[2] + a1 * dir[2]], b: [c[0] + len * dir[0], yb, c[2] + len * dir[2]], r, hoof };
});
export const sdPaw = (px, py, az, c, list, pad, back = 0.05) => {
  let d = sdEllipsoid(px, py, az, [c[0] - back, 0.09, c[2]], [pad, 0.11, pad * 0.9]);
  for (const { a, b, r } of list) {
    d = smin(d, sdRoundCone(px, py, az, a, b, r * 1.12, r), 0.045);
    d = smin(d, sdEllipsoid(px, py, az, [b[0], 0.05, b[2]], [r * 1.05, 0.05, r * 1.05]), 0.03);
  }
  return d;
};
/** ひづめ：指の先を前からつつむ、まるい板 */
export const sdHoofList = (px, py, az, list) => {
  let d = 9;
  for (const { dir, b, r, hoof } of list) {
    if (!hoof) continue;
    const x = px - b[0], z = az - b[2], f = x * dir[0] + z * dir[2], s = -x * dir[2] + z * dir[0];
    d = Math.min(d, smax(sdEllipsoid(f, py, s, [r * 0.42, 0.034, 0], [r * 0.98, r * 1.05, r * 1.02]), -(f - r * 0.18 + 0.35 * (py - 0.05)), 0.012));
  }
  return d;
};

// ============================================================
// 骨と重み
// ============================================================
const HIND_NAMES = ["thigh", "shin", "foot", "toe"], FORE_NAMES = ["upperArm", "forearm", "hand", "finger"];
const limb = (names, root, pts, sgn, tag) => names.map((n, i) => [`${n}.${tag}`, i ? `${names[i - 1]}.${tag}` : root, [pts[i][0], pts[i][1], sgn * pts[i][2]], [pts[i + 1][0], pts[i + 1][1], sgn * pts[i + 1][2]]]);
/** 骨の並び [名前, 親, 始まり, 終わり]。spine と tails は [名前, [x, y]]、leg と arm は関節の並び（最後は指の先） */
export const quadBones = ({ spine, tails, leg, arm, headTip, jaw, jawTip, tailTip }) => [
  ...spine.map(([n, p], i) => [n, i ? spine[i - 1][0] : null, [...p, 0], i < spine.length - 1 ? [...spine[i + 1][1], 0] : headTip]),
  ["jaw", "head", jaw, jawTip],
  ...tails.map(([n, p], i) => [n, i ? tails[i - 1][0] : "hips", [...p, 0], i < tails.length - 1 ? [...tails[i + 1][1], 0] : tailTip]),
  ...[[1, "R"], [-1, "L"]].flatMap(([sgn, tag]) => [...limb(HIND_NAMES, "hips", leg, sgn, tag), ...limb(FORE_NAMES, "spine2", arm, sgn, tag)]),
];
/** 背骨の関節の、体にそった長さ */
export const spineChain = (body, spine, tails) => [...tails].reverse().concat(spine).map(([n, [x, y]]) => {
  body.query(x, y, 0);
  return { n, s: body.s };
});

/**
 * 頂点の重みを求める関数を作る。dist は部品までの距離 { body, head, hind, fore }、
 * headGate(u) は首と頭の境目、jawOf(u, v, az) は下あごにつく割合、hind / fore は [関節の並び, ひざと足首のぼかし, 付け根のぼかし, 付け根の向き]。
 * extra(p) が { s } を返した所（背中の板など）は、背骨のその場所にかたくつける
 */
export const quadSkin = ({ body, chain, dist, toHead, headGate, jawOf, hind, fore, soft = 0.05, reach = [0.14, 0.05], extra }) => (px, py, pz) => {
  const az = Math.abs(pz), tag = pz >= 0 ? "R" : "L", p = [px, py, az];
  const out = new Map();
  const add = (n, w) => w > 1e-4 && out.set(n, (out.get(n) ?? 0) + w);
  const stiff = extra?.(px, py, pz);
  if (stiff) {
    for (const [n, w] of chainWeights(chain, stiff.s)) add(n, w);
    return out;
  }
  const d = dist(px, py, pz, az);
  const share = (a, o, k) => 1 / (1 + Math.exp(clamp((a - o) / k, -40, 40)));
  const [u, v, , ha] = toHead(px, py, pz);
  const head = share(d.head, d.body, soft * 0.7) * smoothstep(0.12, 0.05, d.head) * (d.body > 0.1 ? 1 : headGate(u, v));
  // 遠くの部品までの距離は箱までの粗い値なので、すぐ近くの部品だけを数える
  const wf = (1 - head) * share(d.fore, d.body, soft) * smoothstep(reach[0], reach[1], d.fore), wh = (1 - head) * (1 - wf) * share(d.hind, d.body, soft) * smoothstep(reach[0], reach[1], d.hind);
  const trunk0 = Math.max(0, 1 - head - wf - wh);
  const leg = (w, names, { joints: [A, B, C, D], widths, root, dir }) => {
    const k1 = jointBlend(p, B, A, C, widths[0]), k2 = jointBlend(p, C, B, D, widths[1]);
    const k3 = smoothstep(-0.08, 0.1, px - D[0] - 0.35 * (py - D[1]));
    const r = smoothstep(root[0], root[1], (px - A[0]) * dir[0] + (A[1] - py) * dir[1]);
    add(`${names[3]}.${tag}`, w * k1 * k2 * k3);
    add(`${names[2]}.${tag}`, w * k1 * k2 * (1 - k3));
    add(`${names[1]}.${tag}`, w * k1 * (1 - k2));
    add(`${names[0]}.${tag}`, w * (1 - k1) * r);
    return w * (1 - k1) * (1 - r);
  };
  if (wh > 0) add("hips", leg(wh, HIND_NAMES, hind));
  let trunk = trunk0;
  if (wf > 0) trunk += leg(wf, FORE_NAMES, fore);
  if (head > 0) {
    const jaw = jawOf(u, v, ha);
    add("jaw", head * jaw);
    add("head", head * (1 - jaw));
  }
  if (trunk > 0) {
    body.query(px, py, pz);
    for (const [n, w] of chainWeights(chain, body.s)) add(n, trunk * w);
  }
  return out;
};

// ============================================================
// 皮ふ
// ============================================================
/**
 * 胴と足の凹凸。cfg の長さは体の大きさ size（1 で全長 8 m くらい）に合わせてのびちぢみする。
 * neck / belly / ribs / tail は、しわの出る範囲 [始まり, 終わり]（体にそった x）、joints は [関節, 広さ, 深さ]
 */
export function hideRelief(px, py, pz, d, body, dBody, bare, cfg) {
  const az = Math.abs(pz), z = cfg.size, foot = 1 - smoothstep(0.3 * z, 0.75 * z, py);
  let h = 0.022 * z * (fbm3((px * 1.6) / z, (py * 1.6) / z, (pz * 1.6) / z + 4, 3) - 0.5) * (1 - bare) * (1 - foot);
  h += 0.008 * (fbm3(px * 6, py * 6, pz * 6, 3) - 0.5) * (1 - 0.4 * bare);
  body.query(px, py, pz);
  const s = body.s, a = body.a / Math.PI, around = body.a * body.r * Math.sign(pz || 1);
  const w = (1 - smoothstep(0.03 * z, 0.14 * z, dBody - d)) * (1 - bare);
  if (w > 0) {
    const warp = 0.1 * z * (fbm3((px * 2.1) / z, (py * 2.1) / z, (pz * 2.1) / z, 2) - 0.5);
    const span = ([x0, x1]) => smoothstep(x0, x1, px); // x0 > x1 なら、後ろへ向かって強くなる
    const neck = span(cfg.neck) * w;
    if (neck > 0) h -= neck * cfg.neckDepth * (0.019 * crease(s + warp, around, 0.1 * z, 0.5 * z, 3) + 0.005 * crease(s + warp * 1.4, around, 0.042 * z, 0.22 * z, 9, 0.2));
    if (cfg.ribs) {
      const [x0, x1, y0, y1] = cfg.ribs, e = 0.3 * z;
      const rib = smoothstep(x0, x0 + e, px) * smoothstep(x1, x1 - e, px) * smoothstep(y0, y0 + e, py) * smoothstep(y1, y1 - e, py) * w;
      if (rib > 0) h += 0.0055 * z * rib * Math.sin(((px + (py - y0) * 0.2) * 24) / z + 2.2 * noise3((px * 2) / z, (py * 2) / z, 5));
    }
    const belly = smoothstep(0.58, 0.8, a) * smoothstep(cfg.belly[0], cfg.belly[0] + 0.5 * z, px) * smoothstep(cfg.belly[1], cfg.belly[1] - 0.4 * z, px) * w;
    if (belly > 0) h -= belly * 0.01 * z * crease(s + warp, around, 0.12 * z, 0.55 * z, 21);
    const tail = span(cfg.tail) * w;
    if (tail > 0) h -= tail * 0.007 * z * crease(s + warp * 0.6, around, 0.11 * z, 0.45 * z, 31);
    const ridge = smoothstep(0.15 * z, 0.03 * z, az) * smoothstep(0.3, 0.1, a) * w * (cfg.ridge ?? 1);
    if (ridge > 0) h += ridge * 0.013 * z * smoothstep(0.3, 0.75, noise3((px * 7) / z, (py * 5) / z, 2.5));
    const back = smoothstep(0.86, 0.55, a) * w * (1 - 0.6 * neck);
    if (back > 0) {
      const f = cfg.scutes ?? 3.4;
      const [f1, , id] = worley3(px * f, py * f, pz * f, 5);
      if (id > (cfg.scuteRare ?? 0.25)) h += back * (cfg.scuteHeight ?? 1) * (0.011 * smoothstep(0.24, 0.17, f1) + 0.012 * smoothstep(0.1, 0.0, f1));
      const [g1, g2] = worley3(px * 13, py * 13, pz * 13, 17);
      h += back * 0.0045 * smoothstep(0.02, 0.24, g2 - g1);
    }
  }
  // 足のしわ：ひざ・足首・ひじ・手首と、柱のような足の横じわ
  if (bare < 1) {
    for (const [c, r, k] of cfg.joints) {
      const q = smoothstep(r, r * 0.3, Math.hypot(px - c[0], (py - c[1]) * 0.9, (az - c[2]) * 0.65));
      if (q > 0) h -= q * k * crease(py + 0.3 * (px - c[0]) + 0.03 * z * noise3((px * 6) / z, (py * 6) / z, (pz * 6) / z), pz + px * 0.6, r * 0.17, r * 0.72, 41);
    }
    const [x0, x1, y1, zc, split] = cfg.columns;
    const col = smoothstep(0.2 * z, 0.3 * z, py) * smoothstep(y1, y1 * 0.7, py);
    if (col > 0) h -= col * 0.0055 * z * crease(py + 0.04 * z * noise3((px * 5) / z, (py * 5) / z, (pz * 5) / z), Math.atan2(az - zc, px - (px > split ? x1 : x0)) * 0.14 * z, 0.04 * z, 0.17 * z, 49);
  }
  // わき腹と足の付け根の、たてのしわ
  for (const [x0, x1, y0, y1, z0] of cfg.folds) {
    const e = (x1 - x0) * 0.35, f = (y1 - y0) * 0.3;
    const q = smoothstep(x0, x0 + e, px) * smoothstep(x1, x1 - e, px) * smoothstep(y0, y0 + f, py) * smoothstep(y1, y1 - f, py) * smoothstep(z0 - 0.1, z0 + 0.1, az) * (1 - bare);
    if (q > 0) h -= q * 0.014 * z * crease(px + 0.15 * (py - y0), py, 0.08 * z, 0.5 * z, 51);
  }
  return h;
}

/** 顔の凹凸：うろこ、目のまわりの輪になったしわ、ほおのしわ。f はうろこの細かさ */
export function faceRelief(px, py, pz, u, v, ha, eye, k, f = 21, cheek = 0) {
  let h = k * 0.011 * (21 / f) * (fbm3((px * f) / 2 + 3, (py * f) / 2, (pz * f) / 2, 3) - 0.5);
  const [ex, ey, ez] = eye.local(u, v, ha), er = Math.hypot(ex, ey * 1.1, ez * 0.6);
  const [f1, f2, id] = worley3(px * f, py * f, pz * f, 11);
  h += k * (21 / f) * (0.0052 * smoothstep(0.02, 0.24, f2 - f1) + 0.005 * (id - 0.5)) * smoothstep(-0.02, 0.06, Math.hypot(ex, ey, ez) - 1.05 * eye.r);
  const q = eye.r / 0.057;
  const lids = smoothstep(0.045 * q, 0.055 * q, er) * smoothstep(0.17 * q, 0.09 * q, er);
  if (lids > 0) h -= lids * 0.0065 * q * crease(er + 0.008 * q * noise3(px * 25, py * 25, pz * 25), Math.atan2(ey, ex) * 0.085 * q, 0.017 * q, 0.08 * q, 61, 0.22);
  if (cheek > 0) h -= k * cheek * 0.012 * (21 / f) * crease(u + 0.25 * v + 0.02 * noise3(px * 7, py * 7, pz * 7), v + pz * 0.5, 0.06 * (21 / f), 0.28 * (21 / f), 63);
  return h;
}

/** 胴と足の色：背中は暗く、おなかは明るい。背中からわき腹へ、ちぎれた帯やまだら。返すのは [色, 体の回りの角度 0〜1, むら] */
export function hideColor(px, py, pz, body, pal, cfg) {
  const z = cfg.size;
  const n1 = fbm3((px * 0.9) / z, (py * 0.9) / z, (pz * 0.9) / z + 9, 3), n2 = fbm3(px * 3.1 + 5, py * 3.1, pz * 3.1, 4), n3 = fbm3(px * 11, py * 11 + 3, pz * 11, 3);
  const foot = 1 - smoothstep(0.3 * z, 1.0 * z, py);
  body.query(px, py, pz);
  const a = body.a / Math.PI + 0.16 * (n1 - 0.5) + 0.07 * (n2 - 0.5), s = body.s;
  let c = lerp3(pal.back, pal.flank, smoothstep(0.14, 0.4, a));
  c = lerp3(c, pal.belly, smoothstep(0.62, 0.86, a) * (1 - foot));
  c = lerp3(c, pal.warm, (cfg.warm ?? 0.42) * smoothstep(0.46, 0.7, fbm3((px * 0.7) / z + 20, (py * 0.7) / z, (pz * 0.7) / z, 3)) * smoothstep(0.75, 0.45, a));
  const bw = (s * (cfg.bands ?? 1.9)) / z + 2.4 * (fbm3((px * 0.8) / z, (py * 1.6) / z, (pz * 0.8) / z + 3, 4) - 0.5) - 0.7 * a;
  const bands = 1 - smoothstep(0.1, 0.32, Math.abs(bw - Math.floor(bw) - 0.5) + 0.5 * (n2 - 0.5));
  const broken = smoothstep(0.34, 0.62, fbm3((px * 1.9) / z + 31, (py * 1.9) / z, (pz * 1.9) / z, 3));
  c = lerp3(c, pal.band, (cfg.bandDepth ?? 0.8) * clamp(bands * smoothstep(0.68, 0.22, a) * mix(0.45, 1.25, broken), 0, 1) * (1 - foot));
  const f = cfg.scutes ?? 3.4;
  const [f1, , id] = worley3(px * f, py * f, pz * f, 5);
  if (id > (cfg.scuteRare ?? 0.25)) c = lerp3(c, mul3(pal.belly, 0.85), 0.34 * smoothstep(0.24, 0.15, f1) * smoothstep(0.85, 0.6, a) * (1 - foot));
  c = lerp3(c, pal.foot, 0.85 * (1 - smoothstep(0.35 * z, 1.35 * z, py + 0.3 * z * (n1 - 0.5))));
  return { c, a, n1, n2, n3, foot };
}

/**
 * 胴のあとに、首を細い筒でつなぐための行を作る（bodyLoft 用）。points は [x, y, 太さ, 横幅, 上のふくらみ, 下のふくらみ]。
 * 上下の点は、筒の進む向きに直角に置く。before は、ひとつ前の行のまん中
 */
export const tubeRows = (points, before) => points.map(([x, y, T, w, nt = 2, nb = 2, turn], i) => {
  const a = i ? points[i - 1] : before, b = points[Math.min(i + 1, points.length - 1)];
  const [tx, ty] = norm3([b[0] - a[0], b[1] - a[1], 0]);
  if (turn === undefined) return [x - (ty * T) / 2, y + (tx * T) / 2, x + (ty * T) / 2, y - (tx * T) / 2, w, 0.5, nt, nb];
  // 断面の向き（度）を決めて切る。急に曲がる所で、となりの断面と交わらないようにする
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180), L = T / 2 / (s * tx - c * ty);
  return [x + c * L, y + s * L, x - c * L, y - s * L, w, 0.5, nt, nb];
});
