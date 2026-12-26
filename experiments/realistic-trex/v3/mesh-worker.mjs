// 形（距離関数）の一部分ずつを、三角形のメッシュにする（build.mjs から、いくつも同時に動かす）。
import { parentPort, workerData } from "node:worker_threads";
import { clamp } from "../../../scripts/dino3d/sdf.mjs";

const { BONES, paint, sdBase, sdf, skin } = await import(workerData.sculpt); // 恐竜ごとの形

const B = 14; // 1つのかたまりのマス目の数（build.mjs と同じにする）
const STEP = 3; // まず、この間かくで粗く測る
const N = B + 2;
const field = new Float32Array(N * N * N);
const mark = new Uint32Array(N * N * N); // 細かく測りずみの印
let stamp = 1;
const at = (i, j, k) => i + 1 + N * (j + 1 + N * (k + 1)); // i, j, k は -1〜B
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const boneIndex = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

const inside = (r, x, y, z, m) =>
  x > r.min[0] + m && x < r.max[0] - m && y > r.min[1] + m && y < r.max[1] - m && z > r.min[2] + m && z < r.max[2] - m && (!r.minAbsZ || Math.abs(z) > r.minAbsZ + m);

function meshBlock(region, higher, [bi, bj, bk]) {
  const { h } = region;
  const o = [region.min[0] + bi * B * h, region.min[1] + bj * B * h, region.min[2] + bk * B * h];
  // 粗く測って、表面の近くだけ細かく測る
  let neg = 0, pos = 0;
  const val = (i, j, k) => sdf(o[0] + i * h, o[1] + j * h, o[2] + k * h);
  for (let k = -1; k <= B; k += STEP) for (let j = -1; j <= B; j += STEP) for (let i = -1; i <= B; i += STEP) field[at(i, j, k)] = val(i, j, k);
  const far = STEP * h * 0.87 * (region.slack ?? 1.35);
  for (let k = -1; k < B; k += STEP)
    for (let j = -1; j < B; j += STEP)
      for (let i = -1; i < B; i += STEP) {
        let near = false, n = 0;
        for (let c = 0; c < 8; c++) {
          const d = field[at(i + (c & 1) * STEP, j + ((c >> 1) & 1) * STEP, k + ((c >> 2) & 1) * STEP)];
          if (d < 0) n++;
          if (Math.abs(d) < far) near = true;
        }
        near ||= n > 0 && n < 8;
        const d0 = field[at(i, j, k)];
        for (let kk = 0; kk <= STEP; kk++)
          for (let jj = 0; jj <= STEP; jj++)
            for (let ii = 0; ii <= STEP; ii++) {
              if (ii % STEP === 0 && jj % STEP === 0 && kk % STEP === 0) continue;
              // 面・辺の点は、となりと重なる。近いほうで測った値を残す
              const edge = ii === STEP || jj === STEP || kk === STEP || ii === 0 || jj === 0 || kk === 0;
              const a = at(i + ii, j + jj, k + kk);
              if (near) {
                if (!edge || mark[a] !== stamp) field[a] = val(i + ii, j + jj, k + kk);
                mark[a] = stamp;
              } else if (mark[a] !== stamp) field[a] = d0;
            }
        if (near) {
          neg += 1;
          pos += 1;
        }
      }
  stamp++;
  if (neg === 0 || pos === 0) return null;

  const verts = [], tris = [];
  const cell = new Map();
  const cv = new Float32Array(8);
  const vertex = (i, j, k) => {
    const key = at(i, j, k);
    const hit = cell.get(key);
    if (hit !== undefined) return hit;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let b = 0; b < 8; b++) cv[b] = field[at(i + (b & 1), j + ((b >> 1) & 1), k + ((b >> 2) & 1))];
    for (const [a, b] of EDGES) {
      if (cv[a] < 0 === cv[b] < 0) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += (a & 1) + t * ((b & 1) - (a & 1));
      sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
      sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1));
      n++;
    }
    const id = verts.length / 3;
    verts.push(o[0] + (i + sx / n) * h, o[1] + (j + sy / n) * h, o[2] + (k + sz / n) * h);
    cell.set(key, id);
    return id;
  };
  const dist = (p, q) => Math.hypot(verts[p * 3] - verts[q * 3], verts[p * 3 + 1] - verts[q * 3 + 1], verts[p * 3 + 2] - verts[q * 3 + 2]);
  const quad = (a, b, c, d) => {
    if (dist(a, c) < dist(b, d)) tris.push(a, b, c, a, c, d);
    else tris.push(a, b, d, b, c, d);
  };
  for (let k = 0; k < B; k++)
    for (let j = 0; j < B; j++)
      for (let i = 0; i < B; i++) {
        const v0 = field[at(i, j, k)] < 0;
        const ex = v0 !== field[at(i + 1, j, k)] < 0, ey = v0 !== field[at(i, j + 1, k)] < 0, ez = v0 !== field[at(i, j, k + 1)] < 0;
        if (!ex && !ey && !ez) continue;
        const x = o[0] + i * h, y = o[1] + j * h, z = o[2] + k * h;
        if (!inside(region, x, y, z, 0)) continue;
        if (higher.some((r) => inside(r, x, y, z, h * 1.6))) continue; // もっと細かい範囲にまかせる（少し重ねる）
        if (ex) {
          const q = [vertex(i, j - 1, k - 1), vertex(i, j, k - 1), vertex(i, j, k), vertex(i, j - 1, k)];
          v0 ? quad(q[0], q[1], q[2], q[3]) : quad(q[3], q[2], q[1], q[0]);
        }
        if (ey) {
          const q = [vertex(i - 1, j, k - 1), vertex(i - 1, j, k), vertex(i, j, k), vertex(i, j, k - 1)];
          v0 ? quad(q[0], q[1], q[2], q[3]) : quad(q[3], q[2], q[1], q[0]);
        }
        if (ez) {
          const q = [vertex(i - 1, j - 1, k), vertex(i, j - 1, k), vertex(i, j, k), vertex(i - 1, j, k)];
          v0 ? quad(q[0], q[1], q[2], q[3]) : quad(q[3], q[2], q[1], q[0]);
        }
      }
  if (tris.length === 0) return null;
  return finish(verts, tris, h);
}

function finish(verts, tris, h) {
  const n = verts.length / 3;
  const position = new Float32Array(verts), normal = new Int16Array(n * 4), color = new Uint8Array(n * 4), aux = new Uint8Array(n * 4);
  const skinIndex = new Uint8Array(n * 4), skinWeight = new Uint8Array(n * 4);
  const nrm = new Float32Array(n * 3);
  // 傾きは、正四面体の4点で測る（6点より速い）
  const g = [0, 0, 0];
  let sum = 0;
  const grad = (x, y, z, e) => {
    const p = sdf(x + e, y + e, z + e), q = sdf(x + e, y - e, z - e), r = sdf(x - e, y + e, z - e), t = sdf(x - e, y - e, z + e);
    g[0] = (p + q - r - t) / (4 * e);
    g[1] = (p - q + r - t) / (4 * e);
    g[2] = (p - q - r + t) / (4 * e);
    sum = p + q + r + t;
  };
  const e = h * 0.45;
  for (let v = 0; v < n; v++) {
    let x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2];
    // 頂点を、本当の表面にのせ直す
    const d = sdf(x, y, z);
    grad(x, y, z, e);
    const g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
    if (g2 > 1e-6) {
      const lim = (h * 0.6) / Math.sqrt(g2), s = clamp(d / g2, -lim, lim);
      x -= g[0] * s;
      y -= g[1] * s;
      z -= g[2] * s;
    }
    grad(x, y, z, e);
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    const nx = g[0] / l, ny = g[1] / l, nz = g[2] / l;
    position.set([x, y, z], v * 3);
    nrm.set([nx, ny, nz], v * 3);
    normal.set([nx * 32767, ny * 32767, nz * 32767, 0], v * 4);

    // くぼみ（しわのみぞは 0、出っぱりは 1、平らは 0.5）。まわりの平均の高さから
    const lap = (sum - 4 * sdf(x, y, z)) / (2 * e * e);
    const cavity = 0.5 + 0.5 * Math.tanh((lap - 4) / 70);
    // まわりの囲まれぐあい（1 = ひらけている）
    let occ = 0;
    for (const [t, w] of [[0.03, 1.5], [0.09, 0.9], [0.22, 0.55], [0.5, 0.3]]) occ += w * Math.max(0, t - sdBase(x + nx * t, y + ny * t, z + nz * t)) / t;
    const ao = clamp(1 - occ * 0.42, 0, 1);

    const p = paint([x, y, z], [nx, ny, nz]);
    color.set([...p.rgb.map((q) => Math.round(clamp(q, 0, 1) * 255)), Math.round(clamp(p.wet, 0, 1) * 255)], v * 4);
    aux.set([cavity, ao, p.scale, p.wrinkle].map((q) => Math.round(clamp(q, 0, 1) * 255)), v * 4);

    const top = [...skin(x, y, z).entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((a, b) => a + b[1], 0);
    const q = top.map(([, w]) => Math.round((w / total) * 255));
    q[0] += 255 - q.reduce((a, b) => a + b, 0);
    top.forEach(([name], i) => {
      skinIndex[v * 4 + i] = boneIndex[name];
      skinWeight[v * 4 + i] = q[i];
    });
  }
  // のせ直したときに裏返った小さな三角形を、法線に合わせる
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const mx = nrm[a] + nrm[b] + nrm[c], my = nrm[a + 1] + nrm[b + 1] + nrm[c + 1], mz = nrm[a + 2] + nrm[b + 2] + nrm[c + 2];
    if ((uy * vz - uz * vy) * mx + (uz * vx - ux * vz) * my + (ux * vy - uy * vx) * mz < 0) [tris[t + 1], tris[t + 2]] = [tris[t + 2], tris[t + 1]];
  }
  return { position, normal, color, aux, skinIndex, skinWeight, index: new Uint32Array(tris) };
}

parentPort.on("message", ({ region, higher, blocks }) => {
  const parts = blocks.map((b) => meshBlock(region, higher, b)).filter(Boolean);
  parentPort.postMessage(parts, parts.flatMap((p) => Object.values(p).map((a) => a.buffer)));
});
