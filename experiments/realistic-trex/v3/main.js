// ページの本体。?views=... などで何を描くかを選び、描き終わると out/ に保存する。
//
// リアルなティラノサウルス（第3版）の作り方。できた動画は、だい1わの「ほんもの」の映像に使っている。
//   1. 体を作る        node experiments/realistic-trex/v3/build.mjs        （約30秒。out/realistic-trex-v3/model.*）
//   2. サーバーを動かす  node experiments/realistic-trex/serve.mjs           （http://localhost:5178）
//   3. 写真（各1分ほど）
//      全身  /v3.html?scene=forest&spp=320&w=2560&h=1440&jaw=0.17&views=hero&world=hero,portrait&save=realistic-trex-v3
//      顔    /v3.html?scene=forest&spp=400&w=2560&h=1440&jaw=0.17&views=portrait&world=portrait,hero&save=realistic-trex-v3-face
//   だい1わの、場面ごとの映像（オープニングからエンディングまで）は、npm run film で全部作れる（scripts/draw-film.mjs）
//   4. 動画のコマ（12分ほど。from= と to= で、一部だけ描き直せる）
//      /v3.html?scene=forest&clip=1&spp=30&w=1920&h=1080
//   5. 音をつけてまとめる  node experiments/realistic-trex/v3/sound.mjs && node experiments/realistic-trex/v3/encode.mjs
//   6. だい1わで使う     out/realistic-trex-v3.mp4 を public/real/trex.mp4 にコピーする
// ほかの恐竜は、build.mjs に --dino=triceratops、ページに dino=triceratops をつける
//      /v3.html?dino=triceratops&scene=forest&spp=320&w=2560&h=1440&views=hero&save=realistic-triceratops
// 海のは虫類（モササウルス・プレシオサウルス）は scene=ocean。動画は npm run sea（scripts/draw-sea.mjs）
//      1枚だけ  /v3.html?dino=mosasaurus&scene=ocean&clip=sheet&frames=90&cols=1&spp=160&w=2560&h=1440&save=realistic-mosasaurus
// 形だけ見るとき  /v3.html?views=side,front34,head,mouth　　動きだけ見るとき  /v3.html?scene=forest&clip=sheet&spp=8&w=384&h=216&cols=6
import * as THREE from "three";
import { clipCamera, clipPose, FPS, SECONDS, STEPS } from "./clip.js";
import { CLIPS } from "./clips.js";
import { filmBeats, filmOf } from "./films.js";
import { castOf, isSumo } from "./group.js";
import { Engine } from "./engine.js";
import { buildOcean, SEA_LIGHT, SEA_LOOK } from "./ocean.js";
import { applyFly, applyPose, restBall, restPalm } from "./rig.js";
import { SEA_CLIPS } from "./sea-clips.js";
import { COMMON, plainVert } from "./shaders.js";
import { noiseTexture, pebbleTexture, wrinkleTexture } from "./textures.js";
import { addMawashi, loadTrex } from "./trex.js";
import { buildWorld } from "./world.js";

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? Number(q.get(k)) : d);
const status = (s) => {
  document.getElementById("status").textContent = s;
  document.title = s;
};
const mix = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

async function save(canvas, name, type = "image/png") {
  const blob = await new Promise((r) => canvas.toBlob(r, type, 0.97));
  await fetch(`/save?name=${name}`, { method: "POST", body: blob, headers: { "content-type": type } });
}

const deg = Math.PI / 180;
/** 太陽の方角（0 が恐竜の正面、90 が手前の横）と高さから、向きを作る */
const sunAt = (az, el) => V(Math.cos(el * deg) * Math.cos(az * deg), Math.sin(el * deg), Math.cos(el * deg) * Math.sin(az * deg));

const LIGHTS = {
  // 形を見るための、明るい光
  studio: { sunDir: V(0.55, 0.75, 0.6), sunColor: V(3.4, 3.2, 2.9), zenith: V(0.42, 0.5, 0.62), horizon: V(0.8, 0.82, 0.84), glow: V(0, 0, 0), ground: V(0.32, 0.3, 0.28), fogColor: V(0.7, 0.72, 0.74), fog: [0.0005, 0.1, 0] },
  // 朝の森：低い太陽が、前のほうの横からさす
  morning: { sunDir: sunAt(150, 40), sunColor: V(11.5, 9.6, 7.2), zenith: V(0.26, 0.38, 0.58), horizon: V(0.72, 0.78, 0.78), glow: V(1.5, 1.15, 0.7), ground: V(0.085, 0.07, 0.046), fogColor: V(0.11, 0.13, 0.135), fog: [0.0055, 0.04, 0.05], canopy: [0.94, 0.97] },
};

const VIEWS = {
  side: { pos: [-0.1, 2.4, 26], target: [-0.1, 2.3, 0], fov: 15.5 },
  front34: { pos: [13, 2.0, 11.5], target: [0.4, 2.15, 0], fov: 21 },
  front: { pos: [19, 2.1, 0.01], target: [0, 2.2, 0], fov: 15 },
  rear34: { pos: [-13, 3.2, 14], target: [-1.6, 2.0, 0], fov: 22 },
  top: { pos: [-1.2, 26, 0.02], target: [-1.2, 0, 0], fov: 14.5 },
  low: { pos: [6.2, 1.0, 5.4], target: [1.3, 2.5, 0], fov: 34 },
  head: { pos: [4.2, 3.95, 6.2], target: [3.95, 3.88, 0], fov: 15.5 },
  head34: { pos: [8.6, 3.6, 3.3], target: [3.95, 3.86, 0], fov: 17 },
  headFront: { pos: [11, 3.7, 0.01], target: [3.9, 3.85, 0], fov: 12.5 },
  mouth: { pos: [6.6, 3.55, 2.6], target: [4.1, 3.72, 0.05], fov: 22 },
  foot: { pos: [3.6, 0.9, 3.2], target: [0.5, 0.35, 0.3], fov: 24 },
  arm: { pos: [4.6, 2.2, 3.6], target: [2.35, 2.2, 0.4], fov: 22 },
};

/** ティラノとちがうカメラを使う恐竜 */
const DINO_VIEWS = {
  triceratops: {
    side: { pos: [1.0, 2.0, 26], target: [1.0, 2.0, 0], fov: 12.6 },
    front34: { pos: [11, 1.7, 9.5], target: [1.4, 1.95, 0], fov: 23 },
    front: { pos: [19, 2.0, 0.01], target: [0, 2.0, 0], fov: 15 },
    rear34: { pos: [-10, 3.2, 12], target: [0.2, 1.5, 0], fov: 20 },
    top: { pos: [0.5, 26, 0.02], target: [0.5, 0, 0], fov: 12 },
    head: { pos: [4.0, 2.7, 9], target: [3.7, 2.7, 0], fov: 24 },
    head34: { pos: [9, 2.5, 5.2], target: [3.6, 2.6, 0], fov: 26 },
    headFront: { pos: [12, 2.5, 0.01], target: [3.4, 2.65, 0], fov: 21 },
    eye: { pos: [5.6, 2.35, 3.4], target: [3.55, 2.1, 0.25], fov: 15 },
    foot: { pos: [4.2, 0.9, 4.2], target: [1.2, 0.5, 0.5], fov: 28 },
  },
  stegosaurus: {
    side: { pos: [-0.2, 1.7, 26], target: [-0.2, 1.7, 0], fov: 11 },
    front34: { pos: [11, 1.9, 9.5], target: [0.2, 1.65, 0], fov: 20 },
    front: { pos: [19, 1.9, 0.01], target: [0, 1.7, 0], fov: 12 },
    rear34: { pos: [-11, 3.0, 11], target: [-0.6, 1.7, 0], fov: 20 },
    top: { pos: [-0.2, 26, 0.02], target: [-0.2, 0, 0], fov: 11 },
    head: { pos: [3.45, 1.3, 5], target: [3.35, 1.12, 0], fov: 18 },
    head34: { pos: [6.2, 1.5, 2.9], target: [3.3, 1.12, 0], fov: 18 },
    foot: { pos: [3.8, 0.9, 4.2], target: [0.8, 0.5, 0.4], fov: 24 },
  },
  pteranodon: {
    side: { pos: [0.1, 3.4, 16], target: [0.1, 3.4, 0], fov: 9 },
    front34: { pos: [7.5, 5.2, 7.5], target: [0, 3.3, 0], fov: 25 },
    under: { pos: [5.5, 0.6, 6], target: [0, 3.3, 0], fov: 30 },
    front: { pos: [14, 3.6, 0.01], target: [0, 3.35, 0], fov: 17 },
    top: { pos: [0.1, 18, 0.02], target: [0.1, 3, 0], fov: 21 },
    rear34: { pos: [-7.5, 5.2, 7.5], target: [0, 3.3, 0], fov: 25 },
    head: { pos: [0.75, 3.6, 5], target: [0.72, 3.55, 0], fov: 21 },
    head34: { pos: [3.6, 3.9, 2.6], target: [0.65, 3.5, 0], fov: 22 },
    headEye: { pos: [1.5, 3.7, 1.8], target: [0.75, 3.55, 0], fov: 16 },
    arm: { pos: [2.6, 3.9, 3.4], target: [0.1, 3.3, 0.9], fov: 24 },
    foot: { pos: [-2.6, 3.7, 2.4], target: [-0.7, 3.05, 0.1], fov: 18 },
  },
  mosasaurus: {
    side: { pos: [-1.3, 3.1, 40], target: [-1.3, 3.1, 0], fov: 10.6 },
    front34: { pos: [14, 4.2, 12], target: [-0.3, 3.0, 0], fov: 28 },
    front: { pos: [19, 3.2, 0.01], target: [0, 3.1, 0], fov: 16 },
    rear34: { pos: [-15, 5.5, 12], target: [-1.6, 3.0, 0], fov: 28 },
    top: { pos: [-1.3, 40, 0.02], target: [-1.3, 3, 0], fov: 11.5 },
    head: { pos: [4.0, 3.2, 9], target: [3.9, 3.1, 0], fov: 15 },
    head34: { pos: [9.2, 3.6, 4.2], target: [3.9, 3.05, 0], fov: 19 },
    headEye: { pos: [5.6, 3.7, 2.6], target: [3.6, 3.35, 0.2], fov: 20 },
  },
  plesiosaurus: {
    side: { pos: [0.1, 3.3, 16], target: [0.1, 3.3, 0], fov: 8 },
    front34: { pos: [5.5, 4.0, 5.2], target: [0.15, 3.2, 0], fov: 24 },
    front: { pos: [9, 3.4, 0.01], target: [0, 3.2, 0], fov: 15 },
    rear34: { pos: [-5.5, 4.2, 5.2], target: [0, 3.15, 0], fov: 25 },
    top: { pos: [0.1, 18, 0.02], target: [0.1, 3, 0], fov: 9 },
    head: { pos: [1.9, 3.6, 2.4], target: [1.85, 3.58, 0], fov: 12 },
    head34: { pos: [3.3, 3.75, 1.2], target: [1.85, 3.57, 0], fov: 13 },
    headEye: { pos: [2.5, 3.72, 0.9], target: [1.87, 3.58, 0.03], fov: 15 },
  },
  brachiosaurus: {
    side: { pos: [0, 5.9, 72], target: [0, 5.9, 0], fov: 11.5 },
    front34: { pos: [30, 4, 27], target: [0.4, 5.6, 0], fov: 20 },
    front: { pos: [52, 5, 0.01], target: [0, 5.9, 0], fov: 14 },
    rear34: { pos: [-29, 7, 29], target: [-0.6, 5.4, 0], fov: 20 },
    top: { pos: [0, 80, 0.02], target: [0, 0, 0], fov: 12 },
    head: { pos: [7.8, 11.2, 9], target: [7.7, 11.15, 0], fov: 14 },
    head34: { pos: [13.6, 11.6, 5.6], target: [7.8, 11.1, 0], fov: 13 },
    foot: { pos: [9, 1.8, 9.5], target: [1.6, 1.1, 0.8], fov: 23 },
  },
};
/** 森の中でとる写真。aperture はレンズの半径、focus はピントの距離（書かなければ target まで） */
const SHOTS = {
  hero: { pos: [11.3, 1.25, 9.5], target: [0.35, 2.3, 0], fov: 29, focus: 12.2, aperture: 0.075, gap: 0.32, front: [[-0.95, 5.2, 1.0], [-0.7, 6.4, 0.7], [0.92, 6.0, 1.05], [1.05, 5.0, 0.9]], logs: [[-0.62, 1.5, 6, 0.3, 0.4]] },
  portrait: { pos: [12.9, 2.5, 7.5], target: [4.05, 3.32, 0.12], fov: 13, focus: 10.75, aperture: 0.065 },
};
const DINO_SHOTS = {
  triceratops: {
    hero: { pos: [11.2, 1.05, 8.2], target: [1.25, 1.95, 0], fov: 23.5, focus: 10.4, aperture: 0.07, gap: 0.32, front: [[-0.95, 5.2, 1.0], [-0.7, 6.4, 0.7], [0.92, 6.0, 1.05], [1.05, 5.0, 0.9]], logs: [[-0.62, 1.5, 6, 0.3, 0.4]] },
    portrait: { pos: [10.2, 1.75, 7.2], target: [3.75, 2.62, 0.1], fov: 20.5, focus: 9.3, aperture: 0.055 },
  },
  stegosaurus: {
    hero: { pos: [9.6, 1.3, 10.4], target: [-0.1, 1.85, 0], fov: 24.5, focus: 12.4, aperture: 0.07, gap: 0.32, front: [[-0.95, 5.2, 1.0], [-0.7, 6.4, 0.7], [0.92, 6.0, 1.05], [1.05, 5.0, 0.9]], logs: [[-0.62, 1.5, 6, 0.3, 0.4]] },
    portrait: { pos: [7.4, 1.35, 6.6], target: [2.6, 1.55, 0.1], fov: 17, focus: 7.6, aperture: 0.05 },
  },
  pteranodon: {
    hero: { pos: [9.2, 20.6, 7.6], target: [0.12, 23.82, 0.1], fov: 22.5, focus: 12.7, aperture: 0.05, gap: 9, trees: 60 },
    portrait: { pos: [4.2, 23.0, 5.6], target: [0.72, 24.3, 0.15], fov: 19, focus: 6.4, aperture: 0.03, gap: 9, trees: 60 },
  },
  brachiosaurus: {
    hero: { pos: [21.5, 1.7, 20.5], target: [0.9, 6.4, 0], fov: 32, focus: 28.5, aperture: 0.07, gap: 0.3, front: [[-0.95, 8.0, 1.2], [-0.7, 10.0, 1.0], [0.92, 9.0, 1.3], [1.05, 7.0, 1.1]], logs: [[-0.55, 3.0, 9, 0.42, 0.4]] },
    portrait: { pos: [12.6, 10.2, 13.6], target: [7.3, 10.5, 0.3], fov: 14, focus: 14, aperture: 0.06 },
  },
};
const MORNING_PLAIN = { wide: 2.2, open: [75, 120], haze: 0.42, cloud: 0.6, light: { zenith: V(0.1, 0.23, 0.48), horizon: V(0.5, 0.62, 0.7), canopy: [0, 0.97] } };
/** 大きな恐竜のために、空き地と、影を細かく計算する範囲を広げる */
const DINO_ROOM = {
  // みんながそろう、広い野原。オープニングは朝、エンディングは夕方
  ending: { wide: 2.2, open: [75, 120], haze: 0.42, cloud: 0.75, light: { sunDir: sunAt(152, 13), sunColor: V(12.5, 6.4, 2.9), zenith: V(0.15, 0.17, 0.34), horizon: V(0.88, 0.43, 0.21), glow: V(2.2, 0.95, 0.4), fogColor: V(0.2, 0.125, 0.1), canopy: [0, 0.97] } },
  opening: MORNING_PLAIN,
  bout: MORNING_PLAIN,
  thumbnail: MORNING_PLAIN,
  pteranodon: { wide: 1.8, open: [13, 25], haze: 0.6, up: 20.6, tall: true, cloud: 0.6, light: { zenith: V(0.1, 0.23, 0.48), horizon: V(0.5, 0.62, 0.7) }, focus: { center: V(0.2, 23.8, 0), radius: 4.2, depth: 50 } },
  brachiosaurus: { wide: 1.8, open: [13, 25], haze: 0.55, focus: { center: V(-0.6, 5.6, 0), radius: 13.6, depth: 60 } },
};
/** 森を作るための、カメラの向きと写る幅 */
const shotView = ({ pos, target, fov, front, logs, gap }) => {
  const dx = target[0] - pos[0], dz = target[2] - pos[2];
  return { pos: [pos[0], pos[2]], dir: Math.atan2(dz, dx), half: Math.atan(Math.tan((fov / 2) * deg) * (16 / 9)) + 0.03, near: Math.hypot(pos[0], pos[2]) + 2, front, logs, gap };
};

/** 動画のカメラが動く範囲を、ぜんぶ含む幅で森を作る */
const CLIP_VIEW = { pos: [10.6, 8.6], dir: Math.atan2(-8.6, -9.6), half: 0.68, near: 15.5, trees: 96, gap: 9, front: [[-0.5, 5.0, 0.8], [-0.36, 6.2, 0.6], [0.46, 5.6, 0.8], [0.62, 4.6, 0.9], [-0.7, 6.8, 0.9]], logs: [[-0.42, 2.0, 6, 0.3, 0.5]] };

/** 写真のポーズ：右足をふみ出して、顔を少しこちらへ向ける */
const photoPose = (trex, look = 1) => {
  const R = restBall(trex, "R"), L = restBall(trex, "L");
  return {
    hips: { y: -0.05, pitch: 0.02, roll: 0.02 },
    legs: { L: { ball: [L[0] + 0.62, L[1]], met: 0.12 }, R: { ball: [R[0] - 0.58, R[1] + 0.04], met: -0.36, toe: 0.02 } },
    spine: [[0, -0.03 * look], [0.01, -0.05 * look]],
    neck: [[-0.1, -0.08 * look], [-0.1, -0.1 * look], [-0.03, -0.09 * look]],
    head: [0.02, -0.12 * look, 0.05 * look],
    tail: [[0, 0.03], [0, 0.05], [0.01, 0.07], [0.02, 0.08], [0.02, 0.08], [0.02, 0.06]],
    arms: { R: [0.1, 0.1, 0], L: [-0.1, 0, 0.1] },
  };
};

/** 4本足の写真のポーズ：ゆっくり歩いている途中。頭を少しこちらへ向ける */
const walkPose = (t, look = 1) => {
  const at = (rest, dx, dy = 0) => [rest[0] + dx, rest[1] + dy];
  return {
    hips: { y: -0.02, pitch: 0.01 },
    legs: { R: { ball: at(restBall(t, "R"), -0.3, 0.02), met: -0.24 }, L: { ball: at(restBall(t, "L"), 0.36), met: 0.1 } },
    fore: { R: { ball: at(restPalm(t, "R"), 0.24), met: 0.08 }, L: { ball: at(restPalm(t, "L"), -0.3, 0.02), met: -0.22 } },
    spine: [[0, -0.02 * look], [0, -0.03 * look]],
    neck: [[0.02, -0.06 * look], [0.02, -0.07 * look], [0.02, -0.07 * look]],
    head: [0.03, -0.1 * look, 0.05 * look],
    tail: [[0, 0.04], [0, 0.06], [0.01, 0.08], [0.02, 0.09], [0.03, 0.09], [0.03, 0.08]],
  };
};
/** とんでいる写真のポーズ：手前のつばさを上げて、ゆっくり曲がっている */
const glidePose = (look = 1) => ({
  turn: {
    hips: [0.08, 0, -0.42 * look],
    neck1: [-0.02, -0.04 * look], neck2: [-0.05, -0.04 * look], neck3: [-0.08, -0.04 * look], head: [-0.16, -0.04 * look, 0.12 * look],
    "upperArm.R": [0, 0, -0.1], "wing1.R": [0, 0.04, -0.06], "wing2.R": [0, 0.03, -0.06],
    "upperArm.L": [0, 0, 0.12], "wing1.L": [0, -0.04, 0.06], "wing2.L": [0, -0.03, 0.06],
    "thigh.R": [0.02, 0.05], "thigh.L": [-0.03, -0.05], "foot.R": [0.12], "foot.L": [0.05],
  },
});
/** 写真のポーズで、足がつく場所 [x, z]（地面を平らにして、ふみかためる） */
const photoFeet = (t) => {
  if (t.fly) return [];
  const R = restBall(t, "R"), L = restBall(t, "L");
  if (!t.quad) return [[L[0] + 0.62, -0.42], [R[0] - 0.58, 0.42]];
  const r = restPalm(t, "R"), l = restPalm(t, "L");
  return [[L[0] + 0.36, L[2]], [R[0] - 0.3, R[2]], [l[0] - 0.3, l[2]], [r[0] + 0.24, r[2]]];
};

/** 形を見るための、方眼の入った平らな地面 */
function plainFloor(engine) {
  const g = new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2);
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(0.6), 4));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: plainVert,
    uniforms: engine.u,
    fragmentShader: `${COMMON}
    varying vec3 vW, vN;
    void main() {
      vec3 N = vec3(0.0, 1.0, 0.0);
      vec3 grid = vec3(smoothstep(0.02, 0.0, min(abs(fract(vW.x + 0.5) - 0.5), abs(fract(vW.z + 0.5) - 0.5))));
      vec3 a = uGroundAlbedo * (1.0 - 0.25 * grid);
      vec3 c = a / PI * (uSunColor * uSunDir.y * lookup(uSunMap, uSunMat, vW + N * uBias.x) + uEnvColor * max(uEnvDir.y, 0.0) * lookup(uEnvMap, uEnvMat, vW + N * uBias.y));
      gl_FragColor = vec4(haze(c, vW), 1.0);
    }`,
  }));
}

/** 映りこみ用の、空・木立ち・地面 */
const cubeMaterial = (engine) => {
  const { uCube, ...uniforms } = engine.u;
  void uCube;
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${COMMON.replace(/uniform samplerCube uCube;.*/, "")}
    varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir);
      vec3 c = d.y > 0.0 ? skyColor(d) : uGroundAlbedo / PI * (uSunColor * uSunMean.y * 0.7 + uSkyIrr);
      float a = atan(d.z, d.x);
      float trees = 0.1 + 0.05 * sin(a * 7.0) + 0.03 * sin(a * 23.0 + 1.0);
      c = mix(c, vec3(0.03, 0.035, 0.03) + 0.1 * uHorizon, smoothstep(trees + 0.03, trees - 0.03, d.y) * smoothstep(-0.02, 0.02, d.y));
      gl_FragColor = vec4(c, 1.0);
    }`,
  });
};

const STUDIO_LOOK = () => ({ exposure: num("exposure", 0.8), vignette: 0, grain: 0, bloom: 0.03 });
const FOREST_LOOK = () => ({ exposure: num("exposure", 2.6), contrast: num("contrast", 1.75), saturation: num("sat", 1.15), levels: [0.012, 0.8], bloom: 0.1, vignette: 0.3 });

const seaLook = () => ({ ...SEA_LOOK, exposure: num("exposure", SEA_LOOK.exposure) });

/** 動画の森の、手前の草とたおれた木 */
const CLIP_PLANTS = { gap: 9, trees: 96, front: CLIP_VIEW.front, logs: CLIP_VIEW.logs };
/** カメラが動く範囲を、ぜんぶ含む幅で森を作る */
const clipViews = ({ camera, seconds, cuts = [0], cutView }) => cuts.map((from, k) => {
  const to = (cuts[k + 1] ?? seconds) - 1e-3; // カメラを切りかえるときは、それぞれの向きに森を作る
  const list = Array.from({ length: 13 }, (_, i) => shotView(camera(mix(from, to, i / 12)))), mid = list[6];
  const off = (v) => v.dir - mid.dir - 2 * Math.PI * Math.round((v.dir - mid.dir) / (2 * Math.PI));
  const lo = Math.min(...list.map((v) => off(v) - v.half)), hi = Math.max(...list.map((v) => off(v) + v.half));
  return { ...mid, dir: mid.dir + (lo + hi) / 2, half: (hi - lo) / 2, near: Math.max(...list.map((v) => v.near)), ...CLIP_PLANTS, ...(Array.isArray(cutView) ? cutView[k] : cutView) };
});

/** カメラが動いて通る所（0.25 秒ごと） */
const clipEyes = ({ camera, seconds, cuts }) => Array.from({ length: Math.ceil(seconds * 4) }, (_, i) => {
  const { pos: [x, , z] } = camera(i / 4);
  return { x, z, view: cuts.findLastIndex((t) => i / 4 >= t) };
});

/** 動画のコマを1枚ずつ描く。clip=sheet なら、何コマかを1枚に並べて確かめる。fps を小さくすると、試し描き用のあらい動きになる */
async function renderClip(engine, trex, canvas, clip, { forest, name, food, sea }) {
  const FPS = num("fps", clip.fps), W = num("w", 1280), H = num("h", 720), spp = num("spp", 32), total = Math.round(FPS * clip.seconds);
  const shutter = num("shutter", 0.5); // 1コマのうち、シャッターが開いている割合。fps=15 の試し描きは 0.25 で本番と同じ長さ
  const sheet = q.get("clip") === "sheet";
  const frames = sheet ? (q.get("frames") ?? "0,12,24,36,48,60,72,84,96,108,118,124,130,140,156,172,184,200").split(",").map(Number) : Array.from({ length: num("to", total) - num("from", 0) }, (_, i) => i + num("from", 0));
  const cols = sheet ? num("cols", 3) : 1;
  engine.renderer.setSize(W * cols, H * (sheet ? Math.ceil(frames.length / cols) : 1), false);
  engine.resize(W, H);
  if (!sheet) navigator.wakeLock?.request("screen").catch(() => {}); // 長くかかるので、描いているあいだは PC を眠らせない
  const eye = V(0, 0, 0), t0 = performance.now(), actors = clip.actors ?? [{ m: trex, pose: clip.pose, apply: clip.apply }];
  let saving = Promise.resolve();
  /** t 秒のポーズにする。返すのは、1ぴき目のポーズ */
  const put = (t) => (sea?.(t), actors).map(({ m, pose, apply }) => {
    const p = pose(t);
    m.group.position.set(p.x, p.y ?? 0, p.z ?? 0);
    m.group.rotation.y = p.heading ?? 0;
    if (food) clip.props(food, t);
    apply(m, p.pose);
    return p;
  })[0];
  for (let i = 0; i < frames.length; i++) {
    const t = frames[i] / FPS;
    const now = put(t + 0.25 / FPS);
    trex.group.updateMatrixWorld(true);
    trex.eyes[0].getWorldPosition(eye);
    const cam = clip.camera(t);
    for (const k of ["pos", "target"]) if (q.has(k)) cam[k] = q.get(k).split(",").map(Number); // 写真をとるときは、カメラを決められる
    if (q.has("fov")) cam.fov = num("fov");
    // ピントは目に。影の計算は、体のまわりだけ細かく
    const p = V(...cam.pos), axis = V(...cam.target).sub(p).normalize();
    cam.focus = Math.max(1.2, eye.clone().sub(p).dot(axis) + 0.35); // 顔がカメラの横を通りすぎても、ピントがうしろへ行かないように
    cam.aperture *= forest || sea ? num("lens", 1) : 0; // 重ねる回数が少ない試し描きでは、ぼけを小さくする
    engine.focus = clip.focus(now);
    await engine.render(cam, { passes: spp, sunSize: 0.03, onStep: (s) => {
      const now = t + (shutter * s) / FPS, from = clip.carry?.(t), to = from && clip.carry(now);
      put(now);
      return to?.map((v, k) => v - from[k]);
    }, syncEvery: 8 });
    engine.output(sea ? seaLook() : forest ? FOREST_LOOK() : STUDIO_LOOK(), sheet ? [W * (i % cols), H * (Math.ceil(frames.length / cols) - 1 - Math.floor(i / cols)), W, H] : undefined);
    if (!sheet) {
      await saving; // 前のコマの保存を待つあいだに、このコマを描いておく
      saving = save(canvas, `${name}-f${String(frames[i]).padStart(4, "0")}`, "image/jpeg");
      await new Promise((r) => setTimeout(r, 0));
    }
    status(`${i + 1}/${frames.length} コマ（${((performance.now() - t0) / 1000).toFixed(0)} 秒）`);
  }
  await saving;
  if (sheet) await save(canvas, q.get("save") ?? "v3-clip");
  status(`できました（${((performance.now() - t0) / 1000).toFixed(1)} 秒）`);
}

async function main() {
  const canvas = document.getElementById("c");
  status("模様を作っています…");
  await new Promise((r) => setTimeout(r, 0));
  const engine = new Engine(canvas, num("shadow", 2048));
  const tex = { pebble: pebbleTexture(1024, 40, 7), wrinkle: wrinkleTexture(1024, 7, 21), noise: noiseTexture(512, 3) };
  const dino = (q.get("dino") ?? "").replace(/[^a-z]/g, ""); // 書かなければティラノ
  const load = async (kind) => {
    const m = await loadTrex(engine, tex, "/model/", !kind || kind === "trex" ? "model" : kind);
    return Object.assign(m, { quad: Boolean(m.bones["finger.R"]), fly: Boolean(m.bones["wing1.R"]), swim: Boolean(m.bones["foreTip.R"]) });
  };
  // みんながそろう映像（group.js）では、出てくる恐竜を全部読む
  const kinds = castOf(dino, q.get("film")), loaded = await Promise.all(kinds.map(load)), trex = loaded[0];
  trex.cast = Object.fromEntries(kinds.map((k, i) => [k, loaded[i]]));
  if (isSumo(q.get("film"))) for (const [k, m] of Object.entries(trex.cast)) addMawashi(engine, tex, m, k);
  Object.assign(VIEWS, DINO_VIEWS[dino]);
  Object.assign(SHOTS, DINO_SHOTS[dino]);
  window.__t = { engine, trex, THREE };

  const spp = num("spp", 48);
  engine.u.uClay.value = num("clay", 0);
  const forest = q.get("scene") === "forest", ocean = q.get("scene") === "ocean"; // ocean は、海のは虫類の動画（clip）と、だい3わの場面（film=episode3）だけで使える
  const room = DINO_ROOM[dino] ?? {};
  const light = ocean ? { ...SEA_LIGHT } : { ...LIGHTS[forest ? "morning" : "studio"], ...(forest && room.light) };
  if (q.has("sun")) light.sunDir = V(...q.get("sun").split(",").map(Number));
  engine.setLight(light);
  engine.u.uFog.value.set(...light.fog, 0.5);
  engine.u.uGobo.value = tex.noise;
  engine.u.uGap.value = num("gap", 0.46);
  if (room.open) engine.u.uOpen.value.set(...room.open);
  if (room.cloud) engine.u.uCloud.value = room.cloud;
  if (room.haze) engine.u.uFog.value.x *= room.haze; // 遠くから写すので、かすみをうすくする
  engine.u.uGoboShift.value.set(...(q.get("shift") ?? "8,0").split(",").map(Number));
  engine.u.uCanopy.value.set(...(light.canopy ?? [0, 0]));
  const room0 = room.focus ?? { radius: 7.6, depth: 40 };
  // 動画：film=episode1 なら、だい1わの場面（時間はサーバーが timeline.ts から計算する）。なければ、動きの試し映像
  const film = q.get("film"), beats = film && filmBeats(await fetch(`/film/${film}/${dino}.json`).then((r) => r.json()));
  const make = q.has("clip") && (film ? (m) => filmOf(film, dino)(m, beats) : { ...CLIPS, ...SEA_CLIPS }[dino]);
  // ティラノの試し映像は clip.js、ほかの恐竜は clips.js、だい1わの場面は films.js
  let food, sea;
  const clip = make
    ? { fps: 30, focus: (p) => ({ ...room0, ...(p.radius && { radius: p.radius }), center: V(...p.focus) }), ...make(trex) }
    : { fps: FPS, seconds: SECONDS, pose: (t) => clipPose(trex, t), apply: applyPose, camera: clipCamera, focus: (p) => ({ center: V(p.x - 0.8, 1.9, 0), radius: 7.8, depth: 40 }) };
  if (forest) {
    status("森を作っています…");
    await new Promise((r) => setTimeout(r, 0));
    if (make) food = buildWorld(engine, tex, { seed: num("seed", 5), views: clipViews(clip), feet: clip.prints, press: 0, wide: room.wide, tall: room.tall, food: clip.food, clear: clip.clear, eyes: clip.cuts ? clipEyes(clip) : [], plain: clip.plain, lane: clip.lane }).userData.food;
    else if (q.has("clip")) buildWorld(engine, tex, { seed: num("seed", 5), views: [CLIP_VIEW], feet: STEPS.filter((s) => s.t > -1).map((s) => [s.x + restBall(trex, "R")[0], s.tag === "R" ? 0.42 : -0.42]) });
    else {
      // 森は、写すカメラに合わせて生える。world で書けば、描く写真を減らしても同じ森になる
      const shots = (q.get("world") ?? q.get("views") ?? "hero").split(",").map((n) => n.split("@")[0]);
      buildWorld(engine, tex, { seed: num("seed", 5), views: [...new Set(shots)].map((n) => shotView(SHOTS[n])), feet: photoFeet(trex), press: 4, wide: room.wide, tall: room.tall });
    }
  } else if (ocean) sea = buildOcean(engine, tex, { ...clip.ocean, ...(q.has("rock") && { rockDetail: num("rock") }) });
  else engine.scene.add(plainFloor(engine));
  engine.updateCube(V(3.8, 4, 0), cubeMaterial(engine));

  if (q.has("clip")) return renderClip(engine, trex, canvas, clip, { forest, food, sea, name: film ? `v3-${film}-${dino}` : make ? `v3-${dino}` : "v3" });
  let pose = { jaw: num("jaw", trex.quad ? 0 : 0.13) };
  if (trex.swim) pose.turn = {};
  else if (trex.fly) {
    trex.group.position.y = forest ? room.up : 0;
    pose = q.get("pose") === "rest" ? {} : glidePose(forest ? num("look", 1) : 0);
    pose.jaw = num("jaw", 0);
  } else if (forest || (trex.quad && q.get("pose") !== "rest")) pose = { ...(trex.quad ? walkPose : photoPose)(trex, forest ? num("look", 1) : 0), ...pose };
  else if (q.get("pose") !== "rest") {
    const R = restBall(trex, "R"), L = restBall(trex, "L");
    pose.legs = { R: { ball: [R[0] + 0.42, R[1]], met: 0.05 }, L: { ball: [L[0] - 0.42, L[1] + 0.02], met: -0.22, toe: 0.02 } };
    pose.hips = { y: -0.03 };
  }
  (trex.fly || trex.swim ? applyFly : applyPose)(trex, pose);

  const names = (q.get("views") ?? "side,front34,front,rear34,head,head34").split(",");
  const W = num("w", 960), H = num("h", 540), cols = Math.min(num("cols", 2), names.length), rows = Math.ceil(names.length / cols);
  engine.renderer.setSize(W * cols, H * rows, false);
  engine.resize(W, H);
  const t0 = performance.now();
  for (let i = 0; i < names.length; i++) {
    // 「hero@95@32」のように書くと、太陽の方角と高さを変えて描く
    const [name, az, el, sx, sz] = names[i].split("@"); // 4つ目と5つ目は、木もれ日の模様をずらす量
    if (sz) engine.u.uGoboShift.value.set(Number(sx), Number(sz));
    const view = { ...(SHOTS[name] ?? VIEWS[name]) };
    if (az) engine.setLight({ ...light, sunDir: sunAt(Number(az), Number(el)) });
    for (const k of ["pos", "target"]) if (q.has(k)) view[k] = q.get(k).split(",").map(Number);
    for (const k of ["fov", "focus", "aperture"]) if (q.has(k)) view[k] = num(k);
    const near = /^(head|mouth|foot|arm|eye|portrait)/.test(names[i]);
    engine.focus = near ? { center: V(...view.target), radius: 2.4, depth: 30 } : (forest && room.focus) || { center: V(-1.0, 1.9, 0), radius: 7.6, depth: 40 };
    await engine.render(view, { passes: spp, sunSize: 0.03, onProgress: (a, b) => status(`${names[i]} ${a}/${b}`) });
    engine.output(forest ? FOREST_LOOK() : STUDIO_LOOK(), [W * (i % cols), H * (rows - 1 - Math.floor(i / cols)), W, H]);
  }
  await save(canvas, q.get("save") ?? "v3-sheet");
  status(`できました（${((performance.now() - t0) / 1000).toFixed(1)} 秒）`);
}
main().catch((e) => {
  console.error(e);
  status(`エラー: ${e.message}`);
});
