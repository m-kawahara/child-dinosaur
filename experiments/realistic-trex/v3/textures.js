// 肌の細かい模様（くり返し使える四角いタイル）を作る。
// 中身は RG = 高さの傾き（0.5 が平ら）、B = 高さ（みぞは 0）、A = 1枚ごとの乱数
import * as THREE from "three";

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 端がつながるノイズ（x, y は 0〜1、freq は1辺のマス目の数） */
const tileNoise = (seed, freq) => {
  const r = rng(seed);
  const g = Float32Array.from({ length: freq * freq }, r);
  return (x, y) => {
    x = (x - Math.floor(x)) * freq;
    y = (y - Math.floor(y)) * freq;
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => g[(i % freq) + freq * (j % freq)];
    return mix(mix(at(ix, iy), at(ix + 1, iy), fx), mix(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
  };
};

/** ちらばった点（1辺 n 個くらい）。少し押し合わせて、自然な並びにする。大きさもふぞろい */
const scatter = (n, seed, sizeVar) => {
  const r = rng(seed);
  const pts = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push({ x: (i + 0.5 * (j % 2) + 0.5 + 0.75 * (r() - 0.5)) / n, y: (j + 0.5 + 0.75 * (r() - 0.5)) / n, w: 0, id: r(), tx: r() - 0.5, ty: r() - 0.5 });
  for (const p of pts) p.w = (sizeVar * Math.pow(r(), 2.2)) / n;
  const wrap = (d) => d - Math.round(d);
  for (let it = 0; it < 7; it++) {
    const grid = Array.from({ length: n * n }, () => []);
    for (const p of pts) {
      p.x -= Math.floor(p.x);
      p.y -= Math.floor(p.y);
      grid[Math.min(n - 1, Math.floor(p.x * n)) + n * Math.min(n - 1, Math.floor(p.y * n))].push(p);
    }
    for (const p of pts) {
      const gi = Math.floor(p.x * n), gj = Math.floor(p.y * n);
      let fx = 0, fy = 0;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++)
          for (const q of grid[((gi + i + n) % n) + n * ((gj + j + n) % n)]) {
            if (q === p) continue;
            const dx = wrap(p.x - q.x), dy = wrap(p.y - q.y), d = Math.hypot(dx, dy) + 1e-6;
            const want = 1.02 / n + p.w + q.w;
            if (d < want) {
              fx += (dx / d) * (want - d) * 0.24;
              fy += (dy / d) * (want - d) * 0.24;
            }
          }
      p.nx = p.x + fx;
      p.ny = p.y + fy;
    }
    for (const p of pts) {
      p.x = p.nx;
      p.y = p.ny;
    }
  }
  const grid = Array.from({ length: n * n }, () => []);
  for (const p of pts) {
    p.x -= Math.floor(p.x);
    p.y -= Math.floor(p.y);
    grid[Math.min(n - 1, Math.floor(p.x * n)) + n * Math.min(n - 1, Math.floor(p.y * n))].push(p);
  }
  /** (x, y) にいちばん近い点と2番目。[近い点, 近い点までの差 dx, dy, 境目までの距離（マス目の単位）] */
  const out = [null, 0, 0, 0];
  return (x, y) => {
    x -= Math.floor(x);
    y -= Math.floor(y);
    const gi = Math.floor(x * n), gj = Math.floor(y * n);
    let b1 = 9, b2 = 9, best = null, bx = 0, by = 0;
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++)
        for (const q of grid[((gi + i + n) % n) + n * ((gj + j + n) % n)]) {
          const dx = wrap(x - q.x), dy = wrap(y - q.y);
          const d = Math.hypot(dx, dy) - q.w;
          if (d < b1) {
            b2 = b1;
            b1 = d;
            best = q;
            bx = dx;
            by = dy;
          } else if (d < b2) b2 = d;
        }
    out[0] = best;
    out[1] = bx * n;
    out[2] = by * n;
    out[3] = (b2 - b1) * n;
    return out;
  };
};

/** 高さの表 → 傾き・高さ・乱数のテクスチャ。slope は傾きのかけ算（1辺を 1 としたとき） */
const pack = (size, height, id, slope) => {
  const data = new Uint8Array(size * size * 4);
  const m = size - 1;
  let lo = Infinity, hi = -Infinity;
  for (const h of height) {
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (height[((x + 1) & m) + size * y] - height[((x - 1) & m) + size * y]) * 0.5 * size * slope;
      const dy = (height[x + size * ((y + 1) & m)] - height[x + size * ((y - 1) & m)]) * 0.5 * size * slope;
      const o = (x + size * y) * 4;
      data[o] = clamp(Math.round((dx * 0.25 + 0.5) * 255), 0, 255);
      data[o + 1] = clamp(Math.round((dy * 0.25 + 0.5) * 255), 0, 255);
      data[o + 2] = Math.round(((height[x + size * y] - lo) / (hi - lo)) * 255);
      data[o + 3] = Math.round(id[x + size * y] * 255);
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

/** 小石のようなウロコ。1辺に n 枚くらい */
export const pebbleTexture = (size, n, seed) => {
  const near = scatter(n, seed, 0.55);
  const warp1 = tileNoise(seed + 1, 24), warp2 = tileNoise(seed + 2, 24), grain = tileNoise(seed + 3, 256), grain2 = tileNoise(seed + 4, 128), depth = tileNoise(seed + 5, 9);
  const height = new Float32Array(size * size), id = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const [p, dx, dy, edge] = near(u + (warp1(u, v) - 0.5) * 0.35 / n, v + (warp2(u, v) - 0.5) * 0.35 / n);
      const e = clamp(edge / 0.62, 0, 1);
      // まるく盛り上がり、境目は細いみぞ。1枚ごとに少し傾いて、光り方がちがう
      let h = 1 - Math.pow(1 - e, 2.4);
      h = h * (0.72 + 0.4 * p.id) + (dx * p.tx + dy * p.ty) * 0.42 * e;
      h *= 0.65 + 0.7 * depth(u, v);
      h += 0.07 * (grain(u, v) - 0.5) + 0.08 * (grain2(u, v) - 0.5);
      height[x + size * y] = h;
      id[x + size * y] = p.id;
    }
  return pack(size, height, id, 1 / n / 2.2);
};

/** ゾウの皮ふのような、深いしわと細いしわの網目 */
export const wrinkleTexture = (size, n, seed) => {
  const big = scatter(n, seed, 0.7), mid = scatter(n * 2 + 1, seed + 10, 0.5), small = scatter(n * 5, seed + 20, 0.4);
  const w1 = tileNoise(seed + 1, 12), w2 = tileNoise(seed + 2, 12), w3 = tileNoise(seed + 3, 40), w4 = tileNoise(seed + 4, 40);
  const d1 = tileNoise(seed + 5, 7), d2 = tileNoise(seed + 6, 11), soft = tileNoise(seed + 7, 18), grain = tileNoise(seed + 8, 200);
  const height = new Float32Array(size * size), id = new Float32Array(size * size);
  const groove = (e, w) => Math.exp(-((e / w) ** 2)) * 0.75 + 0.25 * Math.exp(-e / (w * 2.5));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const ax = ((w1(u, v) - 0.5) * 0.9 + (w3(u, v) - 0.5) * 0.22) / n, ay = ((w2(u, v) - 0.5) * 0.9 + (w4(u, v) - 0.5) * 0.22) / n;
      const b = big(u + ax, v + ay), eb = b[3], ib = b[0].id;
      const em = mid(u + ax * 0.7, v + ay * 0.7)[3];
      const es = small(u + ax * 0.4, v + ay * 0.4)[3];
      let h = -1.0 * groove(eb, 0.1) * smoothstep(0.2, 0.62, d1(u, v)) - 0.55 * groove(em, 0.15) * smoothstep(0.25, 0.7, d2(u, v)) - 0.2 * groove(es, 0.2);
      h += 0.35 * (soft(u, v) - 0.5) + 0.05 * (grain(u, v) - 0.5) + 0.22 * smoothstep(0, 0.7, eb);
      height[x + size * y] = h;
      id[x + size * y] = ib;
    }
  return pack(size, height, id, 1 / n / 3.2);
};

/** 地面や色むらに使う、白黒のノイズ（4種類の細かさを RGBA に） */
export const noiseTexture = (size, seed) => {
  const layer = (f, s) => {
    const o = [0, 1, 2, 3].map((i) => tileNoise(seed + s * 10 + i, f << i));
    return (u, v) => (o[0](u, v) * 8 + o[1](u, v) * 4 + o[2](u, v) * 2 + o[3](u, v)) / 15;
  };
  const L = [layer(4, 1), layer(8, 2), layer(16, 3), layer(32, 4)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) L.forEach((f, i) => (data[(x + size * y) * 4 + i] = Math.round(f(x / size, y / size) * 255)));
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};
