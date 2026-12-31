// クイズ動画（src/quiz/）の、恐竜がかくれているしげみ。だい1わのリアルな映像と同じ森・同じ光で、恐竜はいない。
// 0 コマ目がじっとしているところで、LOOP コマで、ガサガサゆれて元にもどる（くり返せる）。
// /quiz-forest.html?spp=40&w=1920&h=1080&from=0&to=24 を開くと、out/realistic-trex-v3/v3-quiz-f0000.jpg などに保存する。
// 全部まとめて作るのは scripts/draw-quiz-forest.mjs
import * as THREE from "three";
import { Engine } from "./engine.js";
import { noiseTexture, pebbleTexture, wrinkleTexture } from "./textures.js";
import { buildWorld } from "./world.js";

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? Number(q.get(k)) : d);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LOOP = 24, TAU = Math.PI * 2, deg = Math.PI / 180;

const VIEW = { pos: [11.3, 1.55, 9.5], target: [0.2, 1.75, 0], fov: 27, focus: 14, aperture: 0.03 };
/** しげみのシダ [x, z, 大きさ, 葉の数, 明るさ]。画面のまん中より少し右の、奥から手前へ */
const right = V(9.5, 0, -11.1).normalize(), near = V(11.1, 0, 9.5).normalize();
const THICKET = [];
for (let row = 0; row < 4; row++) for (let i = 0; i < 7; i++) {
  const side = (i - 3) * 0.88 + (row % 2) * 0.35, tall = 1 - 0.36 * (Math.abs(i - 3) / 3) ** 1.5;
  const p = right.clone().multiplyScalar(1.25 + side).addScaledVector(near, row * 0.75 - 1.2);
  THICKET.push([p.x, p.z, (3.9 - row * 0.62) * tall, 17, 0.75 + 0.1 * row]);
}

async function main() {
  const canvas = document.getElementById("c"), W = num("w", 1920), H = num("h", 1080), spp = num("spp", 40);
  const engine = new Engine(canvas, num("shadow", 2048));
  const tex = { pebble: pebbleTexture(1024, 40, 7), wrinkle: wrinkleTexture(1024, 7, 21), noise: noiseTexture(512, 3) };
  // main.js の LIGHTS.morning と同じ
  const az = 150 * deg, el = 40 * deg;
  engine.setLight({ sunDir: V(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)), sunColor: V(11.5, 9.6, 7.2), zenith: V(0.26, 0.38, 0.58), horizon: V(0.72, 0.78, 0.78), glow: V(1.5, 1.15, 0.7), ground: V(0.085, 0.07, 0.046), fogColor: V(0.11, 0.13, 0.135) });
  engine.u.uFog.value.set(0.0055, 0.04, 0.05, 0.5);
  engine.u.uGobo.value = tex.noise;
  engine.u.uGap.value = 0.46;
  engine.u.uGoboShift.value.set(8, 0);
  engine.u.uCanopy.value.set(0.94, 0.97);
  engine.focus = { center: V(0.3, 1.6, 0), radius: 7.6, depth: 40 };

  const [dx, dz] = [VIEW.target[0] - VIEW.pos[0], VIEW.target[2] - VIEW.pos[2]];
  const view = { pos: [VIEW.pos[0], VIEW.pos[2]], dir: Math.atan2(dz, dx), half: Math.atan(Math.tan((VIEW.fov / 2) * deg) * (16 / 9)) + 0.03, near: Math.hypot(VIEW.pos[0], VIEW.pos[2]) + 2, gap: 9, trees: 96, front: [[-0.95, 5.2, 0.7], [1.0, 5.4, 0.8]], logs: [[-0.42, 2.0, 6, 0.3, 0.5]] };
  const world = buildWorld(engine, tex, { seed: num("seed", 5), views: [view], thicket: THICKET });

  // しげみの葉を、根もとから少しずつかたむける
  const base = [], M = new THREE.Matrix4(), R = new THREE.Matrix4(), T = new THREE.Matrix4(), P = V(0, 0, 0);
  for (const { mesh, from, to } of world.userData.thicket) for (let i = from; i < to; i++) {
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(i, m);
    const h = Math.abs(Math.sin(i * 127.1 + from * 311.7) * 43758.5453) % 1;
    base.push({ mesh, i, m, phase: h * TAU, beat: 2 + (i % 2), size: 0.07 + 0.09 * h });
  }
  const shake = (t) => {
    for (const b of base) {
      const a = (TAU * b.beat * t) / LOOP + b.phase, k = b.size * (Math.sin(a) - Math.sin(b.phase)), k2 = 0.6 * b.size * (Math.cos(a) - Math.cos(b.phase));
      P.setFromMatrixPosition(b.m);
      R.makeRotationFromEuler(new THREE.Euler(k2 * near.x + k * right.z, 0, -k * right.x + k2 * near.z));
      M.copy(b.m).setPosition(0, 0, 0).premultiply(R).premultiply(T.makeTranslation(P.x, P.y, P.z));
      b.mesh.setMatrixAt(b.i, M);
    }
    for (const { mesh } of world.userData.thicket) mesh.instanceMatrix.needsUpdate = true;
  };

  engine.renderer.setSize(W, H, false);
  engine.resize(W, H);
  for (let f = num("from", 0); f < num("to", LOOP); f += num("step", 1)) {
    const t0 = performance.now();
    await engine.render(VIEW, { passes: spp, sunSize: 0.03, onStep: (s) => shake(f === 0 ? 0 : f + 0.6 * (s - 0.5)) });
    engine.output({ exposure: 2.6, contrast: 1.75, saturation: 1.15, levels: [0.012, 0.8], bloom: 0.1, vignette: 0.3 });
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.97));
    await fetch(`/save?name=v3-quiz-f${String(f).padStart(4, "0")}`, { method: "POST", body: blob, headers: { "content-type": "image/jpeg" } });
    document.title = `${f} (${((performance.now() - t0) / 1000).toFixed(1)}s)`;
  }
  document.title = "できました";
}
main().catch((e) => { document.title = `失敗: ${e.message}`; console.error(e); });
