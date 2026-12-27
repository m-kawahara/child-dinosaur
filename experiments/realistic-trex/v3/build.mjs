// リアルなティラノサウルス v3 のモデルを作って out/realistic-trex-v3/model.{bin,json} に書き出す。
// 使い方: node experiments/realistic-trex/v3/build.mjs [粗さ] [細かくする範囲] [--dino=triceratops]
// 粗さは 1 が本番、2〜3 なら速くて粗い（形を見る用）。--dino をつけると、その恐竜を <名前>.{bin,json} に書き出す
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

const dino = process.argv.find((a) => a.startsWith("--dino="))?.slice(7);
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const sculpt = dino ? `./${dino}.mjs` : "./sculpt.mjs";
const NAME = dino ?? "model";
const { BONES, extras, EYES, GAPE, REGIONS, sdf, SHEEN = 1, TEETH } = await import(sculpt);

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "..", "..", "..", "out", "realistic-trex-v3");
const coarse = Number(args[0] ?? 1);
const only = args[1]?.split(","); // ここに書いた範囲だけ細かく、ほかは粗く作る（例: 1 head）
const B = 14;
const started = Date.now();
const log = (m) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${m}`);

// 表面の通っていそうなかたまりだけを選ぶ
const jobs = [];
REGIONS.forEach((r0, ri) => {
  const region = { ...r0, h: r0.h * (only && !only.includes(r0.name) ? 2.6 : coarse) };
  const higher = REGIONS.slice(0, ri);
  const size = B * region.h;
  const n = [0, 1, 2].map((i) => Math.ceil((region.max[i] - region.min[i]) / size));
  const blocks = [];
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) {
        const d = sdf(region.min[0] + (i + 0.5) * size, region.min[1] + (j + 0.5) * size, region.min[2] + (k + 0.5) * size);
        if (Math.abs(d) < size * 0.87 * 1.5 + 0.04) blocks.push([i, j, k]);
      }
  for (let i = 0; i < blocks.length; i += 12) jobs.push({ region, higher, blocks: blocks.slice(i, i + 12) });
});
log(`${jobs.length} jobs`);

const parts = [];
const threads = Math.max(2, availableParallelism() - 2);
await Promise.all(
  Array.from({ length: Math.min(threads, jobs.length) }, () =>
    new Promise((resolve, reject) => {
      const w = new Worker(new URL("./mesh-worker.mjs", import.meta.url), { workerData: { sculpt } });
      const next = () => {
        const job = jobs.pop();
        if (job) w.postMessage(job);
        else w.terminate().then(resolve);
      };
      w.on("message", (p) => {
        parts.push(...p);
        next();
      });
      w.on("error", reject);
      next();
    }),
  ),
);
if (extras) parts.push(...extras(parts, coarse)); // つばさの膜や毛など、形（距離関数）では作れないうすいもの
const vertexCount = parts.reduce((s, p) => s + p.position.length / 3, 0);
const indexCount = parts.reduce((s, p) => s + p.index.length, 0);
log(`${vertexCount} vertices, ${indexCount / 3} triangles`);

const FIELDS = { position: [Float32Array, 3], normal: [Int16Array, 4], color: [Uint8Array, 4], aux: [Uint8Array, 4], skinIndex: [Uint8Array, 4], skinWeight: [Uint8Array, 4] };
const offsets = {};
let size = 0;
for (const [name, [T, n]] of Object.entries(FIELDS)) {
  offsets[name] = size;
  size += vertexCount * n * T.BYTES_PER_ELEMENT;
}
offsets.index = size;
size += indexCount * 4;
const bin = new ArrayBuffer(size);
for (const [name, [T, n]] of Object.entries(FIELDS)) {
  const out = new T(bin, offsets[name], vertexCount * n);
  let o = 0;
  for (const p of parts) {
    out.set(p[name], o);
    o += p[name].length;
  }
}
const index = new Uint32Array(bin, offsets.index, indexCount);
let o = 0, base = 0;
for (const p of parts) {
  for (let i = 0; i < p.index.length; i++) index[o++] = p.index[i] + base;
  base += p.position.length / 3;
}
const names = BONES.map((b) => b[0]);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `${NAME}.bin`), new Uint8Array(bin));
writeFileSync(
  join(OUT, `${NAME}.json`),
  JSON.stringify({ vertexCount, indexCount, offsets, gape: GAPE, sheen: SHEEN, bones: BONES.map(([name, parent, head, tail]) => ({ name, parent: parent ? names.indexOf(parent) : -1, head, tail })), teeth: TEETH, eyes: EYES }),
);
log(`wrote ${NAME}.bin (${(size / 1e6).toFixed(1)} MB)`);
