// 恐竜ごとの短い動画（ティラノは clip.js）。どれも { seconds, prints, pose(t), camera(t) } を返す。
// pose(t) は { x, y, z, heading, pose, focus }。x・y・z は体を置く場所、focus は影を細かく計算する中心
import * as THREE from "three";
import { applyFly } from "./rig.js";
import { applyQuad, clamp, footAt, handheld, hold, LEGS, mix, planTrip, planWalk, ss, TAU, thud, track, walkBody } from "./motion.js";

const add = (a = [], b = []) => [0, 1, 2].map((i) => (a[i] ?? 0) + (b[i] ?? 0));
const feetAt = (m, plan, t, hind, fore) => Object.fromEntries(Object.keys(LEGS).map((leg) => [leg, footAt(m, plan, leg, t, LEGS[leg].hind ? hind : fore)]));

// ============================================================
// トリケラトプス
// ============================================================
/**
 * 演技。scrape は前足で土をかく時刻、butts はつき上げが当たる時刻、aims は頭を下げてかまえている時間 [はじめ, 終わり, 下げる秒数, もどす秒数]。
 * look は頭をこちら（z の＋）へ向ける量、show はえりまきを見せる（あごを引く）量、jaw は口の開き、chew は口をもぐもぐさせる量。どれも時刻から決まる。close は顔のアップの時間
 */
function trikePose(m, plan, { scrape = [], butts, aims, look, show = () => 0, jaw = () => 0, chew = () => 0, close = [0, 0] }) {
  return (t) => {
    const w = walkBody(plan, t, { bob: 0.032, sway: 0.06, roll: 0.022, yaw: 0.045, sink: 0.026, length: 2.1 });
    const breath = Math.sin(TAU * 0.4 * t), calm = 1 - w.k;
    const feet = feetAt(m, plan, t, { lift: 0.24, heel: 0.42, flex: 0.35 }, { lift: 0.24, heel: 0.35, flex: 0.6 });
    // 前足で土をかく：持ち上げて前へ出し、地面をこすりながら引く
    let paw = 0;
    for (const s of scrape) {
      const u = (t - s) / 0.62;
      if (u <= 0 || u >= 1) continue;
      const up = Math.sin(Math.PI * clamp(u / 0.5, 0, 1)), pull = ss(u, 0.42, 0.86);
      paw = Math.sin(Math.PI * u);
      feet.RF.p[0] += u < 0.42 ? 0.34 * ss(u, 0, 0.42) : mix(0.34, -0.2, pull) + 0.2 * ss(u, 0.86, 1);
      feet.RF.p[1] += 0.26 * up + 0.012 * hold(u, 0.45, 0.98, 0.05, 0.1);
      feet.RF.pitch -= 0.75 * up + 0.25 * hold(u, 0.45, 1, 0.1, 0.2);
      feet.RF.toe -= 0.3 * up;
    }
    // つの：頭を下げてためる → 体ごと前へ出て、つき上げる → もどる
    const aim = aims.reduce((v, [a, b, up, down]) => v + hold(t, a, b, up, down), 0);
    let back = 0, push = 0, lift = 0, hook = 0;
    butts.forEach((s, i) => {
      back += track([[s - 0.55, 0], [s - 0.12, 1], [s + 0.12, 0]])(t);
      push += track([[s - 0.12, 0], [s + 0.2, 1], [s + 0.34, 0.92], [s + 0.85, 0]])(t);
      lift += track([[s, 0], [s + 0.3, 1], [s + 0.45, 0.85], [s + 0.95, 0]])(t);
      hook += (i % 2 ? -1 : 1) * track([[s, 0], [s + 0.28, 1], [s + 0.9, 0]])(t);
    });
    const hit = thud(butts.map((s) => s + 0.2), t, 4.2, 7);
    const face = look(t) - 0.35 * aim, tuck = show(t);
    const down = aim * (0.88 - 0.8 * lift) + 0.08 * back;
    const lean = paw * -0.05, munch = chew(t), beat = TAU * 1.3 * t;
    return {
      x: plan.rootX(t),
      pose: {
        hips: { x: -0.17 * back + 0.36 * push, y: w.hips.y - 0.02 - 0.05 * back - 0.03 * push + 0.006 * breath * calm, z: w.hips.z + lean, pitch: w.hips.pitch - 0.035 * back - 0.01 * down + 0.05 * lift, yaw: w.hips.yaw, roll: w.hips.roll + 0.3 * lean },
        spine: [add(w.spine[0], [-0.012 * down + 0.02 * lift, -0.03 * face + 0.02 * hook]), add(w.spine[1], [-0.015 * down + 0.03 * lift, -0.04 * face + 0.03 * hook])],
        neck: [
          [-0.6 * w.pitch - 0.05 * w.drop * 0.4 - 0.13 * down + 0.05 * lift + 0.03 * tuck, -0.5 * w.chestTurn - 0.06 * face + 0.05 * hook],
          [-0.03 * w.drop - 0.13 * down + 0.05 * lift + 0.01 * tuck, -0.07 * face + 0.06 * hook],
          [-0.12 * down + 0.05 * lift - 0.05 * tuck, -0.07 * face + 0.05 * hook],
        ],
        head: [0.03 - 0.4 * w.pitch + 0.02 * w.drop - 0.2 * down + 0.1 * lift + 0.02 * hit - 0.3 * tuck + 0.006 * breath * calm, -0.09 * face + 0.08 * hook, 0.05 * face - 0.12 * hook],
        jaw: 0.01 + 0.02 * back + 0.22 * jaw(t) + munch * 0.07 * (0.5 + 0.5 * Math.sin(beat)), grind: munch * 0.035 * Math.cos(beat),
        tail: w.tail().map((r, i) => add(r, [0.012 * breath * calm + 0.03 * back - 0.025 * push * (i < 3), 0.05 * calm * Math.sin(TAU * 0.22 * t - i * 0.5) + 0.03 * hook + 0.02])),
        breath: calm * (0.012 * breath + 0.02 * back),
        feet,
      },
      // 影を細かく計算する所。顔のアップ（close の時間）では、頭のまわりだけ
      ...(t >= close[0] && t < close[1] ? { focus: [plan.rootX(t) + 2.9, 2.3, 0.1], radius: 3 } : { focus: [plan.rootX(t) + 0.2, 1.6, 0] }),
    };
  };
}
/** 足がついたときと、つき上げたときの、カメラのゆれ */
const trikeJolt = (plan, butts) => {
  const land = [...plan.landings.hind, ...plan.landings.fore], hits = butts.map((s) => s + 0.2);
  return (t) => 0.01 * thud(land, t, 7, 8) + 0.02 * thud(hits, t, 6, 6);
};

/** 動きの試し映像：歩いてきて止まり、前足で地面をかいて、2回つき上げる */
function triceratops(m) {
  const plan = planWalk(m, { stride: 1.3, stance: 0.66, cycle: 1.65, slow: 2.3, stop: 3.5, x: 0.2, end: 0.2 });
  const butts = [5.75, 6.85], last = plan.steps.RF[plan.steps.RF.length - 1];
  plan.steps.RF.push({ t0: 5.24, t1: 5.6, from: last.to, to: last.to + 0.42 }); // かいたあと、その足を前へふみ出してふんばる
  const pose = trikePose(m, plan, { scrape: [3.95, 4.6], butts, aims: [[3.7, 8.4, 0.9, 1.1]], look: (t) => 0.35 + 0.4 * ss(t, 1.2, 3.2) });
  const camera = handheld([
    { t: 0, pos: [10.2, 0.95, 8.8], target: [-1.2, 1.7, 0], fov: 27 },
    { t: 3.6, pos: [9.6, 1.0, 7.9], target: [1.0, 1.7, 0], fov: 27 },
    { t: 5.4, pos: [8.9, 0.95, 7.4], target: [1.9, 1.6, 0.1], fov: 26 },
    { t: 8.5, pos: [8.6, 1.05, 7.2], target: [1.8, 1.65, 0.1], fov: 26 },
  ], { jolt: trikeJolt(plan, butts) });
  return { seconds: 8.4, prints: plan.prints, pose, camera, apply: applyQuad, plan };
}

// ============================================================
// ステゴサウルス：歩いてきて止まり、トゲのついたしっぽを大きくふる
// ============================================================
function stegosaurus(m) {
  const plan = planWalk(m, { stride: 1.05, stance: 0.67, cycle: 1.6, slow: 2.4, stop: 3.5, x: 0.4, end: 0.2 });
  const T0 = 3.9, BEAT = 1.25; // ふりはじめる時刻と、1往復の秒数
  const pose = (t) => {
    const w = walkBody(plan, t, { bob: 0.028, sway: 0.05, roll: 0.022, yaw: 0.05, sink: 0.02, length: 1.7, tailWave: 0.05 });
    const breath = Math.sin(TAU * 0.4 * t), calm = 1 - w.k;
    const amp = ss(t, T0, T0 + 0.7) * (1 - ss(t, 7.0, 8.0));
    // 付け根から先へ、おくれてしなる
    const swing = (lag) => amp * Math.sin((TAU * (t - T0 - lag)) / BEAT - 0.4) * ss(t - lag, T0, T0 + 0.25);
    const root = swing(0), counter = swing(-0.06), look = 0.5 + 0.3 * ss(t, 1, 3) - 0.5 * amp;
    return {
      x: plan.rootX(t),
      pose: {
        hips: { y: w.hips.y - 0.015 - 0.03 * amp + 0.005 * breath * calm, z: w.hips.z - 0.09 * counter, pitch: w.hips.pitch - 0.012 * amp, yaw: w.hips.yaw + 0.13 * counter, roll: w.hips.roll + 0.05 * counter },
        spine: [add(w.spine[0], [0, -0.07 * counter - 0.02 * look, -0.025 * counter]), add(w.spine[1], [0, -0.06 * counter - 0.03 * look, -0.025 * counter])],
        neck: [
          [-0.6 * w.pitch + 0.03 * amp - 0.02 * w.drop, -0.5 * w.chestTurn - 0.07 * look - 0.03 * counter],
          [-0.02 * w.drop + 0.03 * amp, -0.08 * look - 0.05 * swing(0.1)],
          [-0.02 * w.drop + 0.02 * amp, -0.08 * look - 0.05 * swing(0.16)],
        ],
        head: [-0.03 + 0.03 * w.drop + 0.012 * breath * calm, -0.1 * look - 0.04 * swing(0.2), 0.04 * look],
        jaw: 0.02 + 0.03 * calm * Math.max(0, Math.sin(TAU * 0.33 * t)),
        tail: w.tail().map((r, i) => add(r, [
          0.012 * breath * calm + amp * (i === 0 ? 0.07 : 0.025) - 0.03 * Math.abs(swing(0.09 * i)) * (i > 2),
          (0.215 + 0.033 * i) * swing(0.075 * i) + (i === 0 ? -0.1 * counter : 0) + 0.05 * calm * (1 - amp) * Math.sin(TAU * 0.2 * t - i * 0.5) + 0.02,
          0.03 * swing(0.085 * i),
        ])),
        breath: calm * 0.012 * breath,
        feet: feetAt(m, plan, t, { lift: 0.2, heel: 0.42, flex: 0.35 }, { lift: 0.16, heel: 0.35, flex: 0.6 }),
      },
      focus: [plan.rootX(t) - 0.4, 1.6, 0],
    };
  };
  const land = [...plan.landings.hind, ...plan.landings.fore];
  const jolt = (t) => 0.008 * thud(land, t, 7, 8);
  const walk = handheld([
    { t: 0, pos: [9.4, 1.05, 9.8], target: [-1.6, 1.55, 0], fov: 25 },
    { t: 3.8, pos: [8.2, 1.1, 10.2], target: [0.7, 1.6, 0], fov: 25 },
  ], { jolt });
  // しっぽは、うしろななめから写す
  const tail = handheld([
    { t: 3.8, pos: [-9.6, 1.6, 8.6], target: [-1.5, 1.6, 0.2], fov: 27 },
    { t: 8.2, pos: [-9.0, 1.45, 8.3], target: [-1.6, 1.6, 0.2], fov: 26 },
  ], { jolt });
  return { seconds: 8.2, cuts: [0, 3.8], prints: plan.prints, pose, camera: (t) => (t < 3.8 ? walk : tail)(t), apply: applyQuad, plan };
}

// ============================================================
// ブラキオサウルス：ゆっくり歩いてきて止まり、首をのばして高い枝の葉を食べる
// ============================================================
function brachiosaurus(m) {
  const plan = planWalk(m, { stride: 1.9, stance: 0.71, cycle: 3.0, slow: 2.6, stop: 4.2, x: 0, end: 0.2 });
  const BITE = 6.35, CHEW = [7.3, 11];
  const pose = (t) => {
    const w = walkBody(plan, t, { bob: 0.04, sway: 0.12, roll: 0.018, yaw: 0.03, sink: 0.03, length: 3.1, tailWave: 0.045 });
    const breath = Math.sin(TAU * 0.25 * t), calm = 1 - w.k;
    // 歩きながら先に首を高く上げておき、枝のうしろから口を近づける（枝の中を通らないように）
    const reach = track([[1.6, 0], [4.3, 1.22], [5.5, 1.2], [BITE, 1], [6.75, 0.86], [7.1, 0.8], [11, 0.74]])(t);
    const tug = track([[BITE, 0], [6.62, 1], [6.8, 0.25], [7.1, 0]])(t);
    const munch = hold(t, CHEW[0], CHEW[1], 0.3, 0.3), beat = TAU * 1.05 * (t - CHEW[0]);
    const open = track([[5.4, 0], [6.1, 1], [BITE, 0.05], [6.5, 0]])(t);
    const look = 0.4 * ss(t, 1, 3.8) - 0.3 * ss(t, 3.6, 5.2) + 0.55 * ss(t, 7.3, 9.4);
    const drift = (lag) => Math.sin(TAU * 0.13 * t - lag); // 長い首は、いつもゆっくりゆれる
    const nod = (lag) => thud(plan.landings.fore, t, 0.9, 1.7, 0.1 + lag);
    return {
      x: plan.rootX(t),
      pose: {
        hips: { x: 0.12 * reach, y: w.hips.y - 0.15 + 0.012 * breath * calm, z: w.hips.z, pitch: w.hips.pitch + 0.012 * reach, yaw: w.hips.yaw, roll: w.hips.roll },
        spine: [add(w.spine[0], [0.006 * reach, 0]), add(w.spine[1], [0.01 * reach, -0.02 * look])],
        neck: [
          [-0.7 * w.pitch - 0.16 + 0.17 * reach - 0.02 * tug - 0.012 * nod(0) + 0.008 * drift(0), -0.4 * w.chestTurn - 0.06 * look + 0.02 * drift(1)],
          [-0.09 + 0.1 * reach - 0.03 * tug - 0.014 * nod(0.12) + 0.008 * drift(0.6), -0.07 * look + 0.02 * drift(1.5)],
          [-0.05 - 0.02 * reach - 0.03 * tug - 0.012 * nod(0.24) + 0.01 * drift(1.2), -0.09 * look + 0.02 * drift(2)],
        ],
        head: [0.12 + 0.2 * reach - 0.1 * tug + 0.02 * nod(0.3) + 0.02 * munch * Math.sin(beat - 0.6), -0.16 * look + 0.1 * tug, 0.05 * look + 0.07 * tug * Math.sin(TAU * 5 * t)],
        jaw: 0.34 * open + munch * 0.1 * (0.5 + 0.5 * Math.sin(beat)), grind: munch * 0.05 * Math.cos(beat),
        tail: w.tail().map((r, i) => add(r, [0.008 * breath * calm + 0.008, 0.045 * calm * Math.sin(TAU * 0.13 * t - i * 0.5) + 0.015])),
        breath: calm * 0.01 * breath,
        feet: feetAt(m, plan, t, { lift: 0.32, heel: 0.45, flex: 0.35, narrow: 0.94 }, { lift: 0.3, heel: 0.35, flex: 0.65, narrow: 0.94 }),
      },
      focus: [plan.rootX(t) - 0.4, 5.6, 0],
    };
  };
  const land = [...plan.landings.hind, ...plan.landings.fore];
  const walk = handheld([
    { t: 0, pos: [20.5, 1.5, 19.5], target: [-0.6, 5.6, 0], fov: 33 },
    { t: 5.1, pos: [20.0, 1.6, 18.4], target: [2.6, 6.2, 0], fov: 33 },
  ], { shake: 1.5, jolt: (t) => 0.02 * thud(land, t, 5, 6) });
  // 食べるところは、顔の高さから大きく写す
  const face = handheld([
    { t: 5.1, pos: [15.2, 10.0, 10.2], target: [8.2, 10.75, 0.1], fov: 19 },
    { t: 10.5, pos: [14.6, 10.1, 9.9], target: [8.0, 10.75, 0.25], fov: 14.5 },
  ], { shake: 0.8 });
  // 枝：口でくわえて引くとたわみ、ちぎれるとはね返る。ちぎれた葉は口についてきて、かむたびに短くなる
  const M4 = () => new THREE.Matrix4(), TEAR = 6.64;
  const about = ([x, y, z], q, k = 1) => M4().makeTranslation(x, y, z).multiply(M4().compose(new THREE.Vector3(), q, new THREE.Vector3(k, k, k))).multiply(M4().makeTranslation(-x, -y, -z));
  const bend = (food, t) => {
    const a = t < TEAR ? 0.13 * track([[BITE, 0], [TEAR, 1]])(t) : 0.13 * Math.exp(-2.2 * (t - TEAR)) * Math.cos(TAU * 1.25 * (t - TEAR));
    return about(food.root, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a + 0.012 * Math.sin(TAU * 0.3 * t)));
  };
  const place = (t) => {
    const p = pose(t);
    m.group.position.set(p.x, 0, 0);
    applyQuad(m, p.pose);
    m.group.updateMatrixWorld(true);
    return m.bones.head.matrixWorld.clone();
  };
  let grip;
  const props = (food, t) => {
    for (const x of food.bough) x.matrix.copy(bend(food, t));
    if (!grip) {
      grip = place(BITE).invert().multiply(bend(food, BITE));
      place(t);
    }
    const eaten = track([[CHEW[0], 1], [10.3, 0.3]])(t);
    const s = t < BITE ? bend(food, t) : place(t).multiply(grip).multiply(about(food.tip, new THREE.Quaternion(), eaten));
    for (const x of food.sprig) x.matrix.copy(s);
  };
  return { seconds: 10.5, cuts: [0, 5.1], prints: plan.prints, pose, camera: (t) => (t < 5.1 ? walk : face)(t), apply: applyQuad, plan, food: { trunk: [11.1, -1.3], tip: [8.42, 11.12, 0.2] }, props };
}

// ============================================================
// プテラノドン：羽ばたいて近づき、つばさを広げたまま大きく曲がって、また羽ばたいて遠ざかる
// ============================================================
function pteranodon() {
  const SPEED = 8.5, MID = 4.2, FLAP = 1.02, UP = 26; // 進む速さ（m/秒）・カメラの前を通る時刻・1秒の羽ばたきの回数・飛ぶ高さ
  const heading = track([[0, -0.62], [2.4, -0.45], [6.2, 0.75], [9, 1.15]]);
  const climb = track([[0, -0.9], [2.6, -0.5], [4.2, 0.1], [6.0, 0.5], [9, 1.2]]);
  // 向きと速さから、通り道を先に計算しておく
  const STEP = 1 / 120, path = [[0, 0, 0]];
  for (let i = 0; i < 9.5 / STEP; i++) {
    const a = heading(i * STEP), [x, y, z] = path[i];
    path.push([x + SPEED * STEP * Math.cos(a), y + climb(i * STEP) * STEP, z - SPEED * STEP * Math.sin(a)]);
  }
  const raw = (t) => {
    const f = clamp(t / STEP, 0, path.length - 1.001), i = Math.floor(f);
    return path[i].map((v, c) => mix(v, path[i + 1][c], f - i));
  };
  const zero = raw(MID), at = (t) => raw(t).map((v, c) => v - zero[c] + [0, UP, 0][c]);
  const power = (t) => 1 - hold(t, 2.35, 6.1, 0.7, 0.6); // 羽ばたくとき 1、風に乗るとき 0
  const stroke = (w) => 0.86 * Math.cos(w) + 0.14 * Math.cos(2 * w - 0.6); // 1 でいちばん上、-1 でいちばん下
  const pose = (t) => {
    const w = TAU * FLAP * t + 0.8, f = power(t), g = 1 - f, [x, y, z] = at(t);
    const fold = f * Math.max(0, -Math.sin(w - 0.25)) ** 1.3; // 上げるときは、ひじと手首を曲げて小さくする
    const float = (k, s) => g * (0.022 * Math.sin(TAU * 0.55 * t + s) + 0.012 * Math.sin(TAU * 1.3 * t + 2 * s)) * k; // 風に乗っているときの、小さなゆれ
    const up = (lag, amp) => f * amp * stroke(w - lag);
    const bank = -0.36 * hold(t, 2.2, 6.6, 1.3, 1.4) - 0.1;
    const lift = -0.035 * f * Math.sin(w - 0.4), nose = 0.05 + 0.045 * f * Math.sin(w + 0.5) + 0.05 * climb(t) + 0.03 * g;
    const turn = {
      hips: [nose, 0, bank], spine1: [0.02 * f * Math.sin(w), 0, 0], spine2: [0.02 * f * Math.sin(w - 0.3), 0, 0],
    };
    // 首と頭は、体のゆれを打ち消して前を見る。曲がるときは内がわを向く
    const calm = -(nose - 0.05) * 0.8, look = 0.12 * hold(t, 2.0, 6.2, 0.9, 1.0) - 0.3 * hold(t, 3.1, 5.3, 0.7, 0.8);
    turn.neck1 = [0.3 * calm - 0.03, 0.8 * look, -0.12 * bank];
    turn.neck2 = [0.3 * calm - 0.05, 0.8 * look, -0.15 * bank];
    turn.neck3 = [0.25 * calm - 0.07, 0.8 * look, -0.2 * bank];
    turn.head = [0.15 * calm - 0.12, 0.9 * look, -0.3 * bank];
    for (const [tag, s] of [["R", 1], ["L", -1]]) {
      const rise = (a) => -s * a, sweep = (a) => -s * a; // 上げる向きと、うしろへ引く向き
      turn[`upperArm.${tag}`] = [0, sweep(0.16 * fold), rise(0.1 * f + up(0, 0.5) + float(1, s) - 0.03 * g)];
      turn[`forearm.${tag}`] = [0, sweep(-0.3 * fold), rise(up(0.45, 0.12))];
      turn[`hand.${tag}`] = [0, sweep(0.42 * fold), rise(up(0.8, 0.13) - 0.1 * fold)];
      turn[`wing1.${tag}`] = [0, sweep(0.12 * fold), rise(up(1.15, 0.17) + 0.05 * g + float(1.4, s + 0.5))];
      turn[`wing2.${tag}`] = [0, 0, rise(up(1.45, 0.13) + 0.06 * g + float(1.6, s + 0.9))];
      turn[`wing3.${tag}`] = [0, 0, rise(up(1.75, 0.1) + 0.05 * g + float(1.8, s + 1.3))];
      turn[`thigh.${tag}`] = [0.05 * f * Math.sin(w - 0.7) + 0.02 * Math.sin(TAU * 0.4 * t + s), 0, 0];
      turn[`shin.${tag}`] = [0.04 * f * Math.sin(w - 1.1), 0, 0];
      turn[`foot.${tag}`] = [0.12 + 0.08 * f * Math.sin(w - 1.5), 0, 0];
    }
    return { x, y, z, heading: heading(t), pose: { at: [0, 1.6 * lift, 0], turn, jaw: 0.1 * hold(t, 4.6, 5.5, 0.15, 0.25) }, focus: [x, y + 3.25, z] };
  };
  const eye = [5.2, UP - 0.4, 13.6], size = track([[0, 0.42], [2.6, 0.62], [4.4, 0.74], [6.4, 0.55], [8.6, 0.36]]);
  const shakeCam = handheld([{ t: 0, pos: eye, target: [0, 0, 0], fov: 1 }, { t: 9, pos: [6.0, UP - 0.2, 13.2], target: [0, 0, 0], fov: 1 }], { shake: 1.2, aperture: 0.05 });
  const camera = (t) => {
    // 少しおくれて追いかけ、画面の中で決まった大きさに写るように、写す広さを変える
    const near = [-0.24, -0.16, -0.08, 0, 0.08].map((d) => at(t + d)), c = shakeCam(t);
    const p = [0, 1, 2].map((i) => near.reduce((a, q) => a + q[i], 0) / near.length);
    const target = [p[0] + c.target[0] * 2, p[1] + 3.2 + c.target[1] * 2, p[2] + c.target[2] * 2], d = Math.hypot(...target.map((v, i) => v - c.pos[i]));
    return { ...c, target, fov: (2 * Math.atan(6.2 / size(t) / 2 / d / (16 / 9)) * 180) / Math.PI };
  };
  return { seconds: 8.6, cuts: [0, 2.9, 5.6], cutView: { trees: 46 }, clear: { eye: [5.5, 13.4], path: Array.from({ length: 30 }, (_, i) => { const p = at(i * 0.3); return [p[0], p[2]]; }) }, prints: [], pose, camera, apply: (m, p) => applyFly(m, p) };
}

// ============================================================
// だい1わの場面：出てくる → 見せ場 → 顔のアップ（ナレーション）→ 見せ場 → 去る
// 時間は src/data/timeline.ts が決める（ナレーションの長さで変わる）。b は秒に直したもの：
// { seconds, stop: 止まる, acts: [{ from, cry, hits }, ...], voice: [はじめ, 終わり], go: 去りはじめる }
// ============================================================
/** timeline.ts の場面の時間（フレーム）を、上の b（秒）に直す */
export const filmBeats = ({ duration, voiceStart, voiceFrames, film }, fps = 30) => ({
  seconds: duration / fps, stop: film.enter / fps, go: film.exitStart / fps, voice: [voiceStart / fps, (voiceStart + voiceFrames) / fps],
  acts: film.acts.map(({ from, cry, hits }) => ({ from: from / fps, cry: (from + cry) / fps, hits: hits.map((h) => (from + h) / fps) })),
});
const cut = (...shots) => (t) => shots.findLast(([from]) => t >= from)[1](t);

function triceratopsFilm(m, b) {
  const [one, two] = b.acts, butts = [...one.hits, ...two.hits], [v0, v1] = b.voice;
  const FACE = mix(v0, v1, 0.2), FRILL = mix(v0, v1, 0.54), BACK = v1 + 0.45, LEAVE = b.go + 2.1; // カメラを切りかえる時刻と、えりまきの話が始まる時刻
  const brace = (t, x) => ["RF", t - 0.6, t - 0.2, x]; // つき上げる前に、前足をふみ出してふんばる
  const plan = planTrip(m, { stride: 1.3, stance: 0.66, cycle: 1.4, x: 0, stop: b.stop - 0.1, go: b.go, extra: [brace(one.hits[0], 0.34), ["RF", FACE + 0.6, FACE + 1.1, 0.02], ["LF", FACE + 1.5, FACE + 2.0, 0.34], brace(two.hits[0], 0.42)] });
  const cries = b.acts.map((a) => a.cry), scrape = [two.from + 0.05, two.from + 0.72];
  const pose = trikePose(m, plan, {
    scrape, butts,
    aims: [[one.from - 0.35, one.hits[0] + 1.25, 0.6, 0.8], [two.from - 0.5, two.hits[1] + 1.2, 0.8, 0.9]],
    look: (t) => 0.3 + 0.45 * hold(t, b.stop - 2.6, b.go + 0.6, 1.8, 1.4) + 0.45 * hold(t, FRILL - 0.6, BACK + 0.4, 1.8, 0.9) - 0.3 * ss(t, b.go, b.go + 1.5) + 0.05 * Math.sin(TAU * 0.17 * t),
    show: (t) => 0.22 * hold(t, FRILL - 0.3, v1 + 0.3, 1.3, 1.0),
    close: [FACE, BACK],
    jaw: (t) => cries.reduce((v, s) => v + track([[s + 0.28, 0], [s + 0.45, 0.8], [s + 0.75, 1], [s + 1.25, 0.8], [s + 1.65, 0]])(t), 0),
    chew: (t) => hold(t, FACE - 0.3, FRILL + 0.4, 0.4, 0.5),
  });
  const jolt = trikeJolt(plan, butts);
  const camera = cut(
    // 1：暗い森のおくから、こちらへ歩いてくる
    [0, handheld([
      { t: 0, pos: [10.6, 1.05, 9.6], target: [-1.6, 2.0, 0], fov: 27 },
      { t: b.stop, pos: [9.8, 1.1, 8.6], target: [0.7, 2.05, 0], fov: 27 },
      { t: FACE, pos: [9.5, 1.1, 8.3], target: [0.8, 2.05, 0], fov: 26.5 },
    ], { jolt })],
    // 2：顔のアップ。つのを見せてから、えりまきへ
    [FACE, handheld([
      { t: FACE, pos: [9.3, 1.95, 8.5], target: [3.5, 2.62, 0.1], fov: 17 },
      { t: FRILL, pos: [8.4, 2.1, 9.2], target: [3.3, 2.68, 0.1], fov: 16 },
      { t: BACK, pos: [6.6, 2.6, 9.8], target: [2.95, 2.8, 0.1], fov: 16.5 },
    ], { shake: 0.7, aperture: 0.05 })],
    // 3：低い所から、頭つき
    [BACK, handheld([
      { t: BACK, pos: [9.4, 0.85, 6.6], target: [1.7, 2.25, 0.1], fov: 30 },
      { t: two.hits[1] + 0.6, pos: [9.0, 0.9, 6.3], target: [1.8, 2.3, 0.1], fov: 29.5 },
      { t: LEAVE, pos: [9.0, 0.95, 6.6], target: [2.6, 2.15, 0.1], fov: 30 },
    ], { jolt })],
    // 4：森のおくへ帰っていく、うしろすがた
    [LEAVE, handheld([
      { t: LEAVE, pos: [-7.6, 1.5, 4.9], target: [3.2, 1.75, 0], fov: 27 },
      { t: b.seconds, pos: [-7.2, 1.6, 4.6], target: [6.0, 1.8, 0], fov: 26 },
    ], { jolt })],
  );
  return { seconds: b.seconds, cuts: [0, FACE, BACK, LEAVE], cutView: [{ trees: 84 }, { trees: 22, front: [], logs: [] }, { trees: 26, front: [], logs: [] }, { trees: 60, logs: [] }], scrape, lane: [-15, 16], prints: plan.prints, pose, camera, apply: applyQuad, plan };
}

/** 動きの試し映像 */
export const CLIPS = { triceratops, stegosaurus, brachiosaurus, pteranodon };
/** だい1わの場面 */
export const FILMS = { triceratops: triceratopsFilm };
