// 恐竜ごとの動きと、その試し映像（ティラノは clip.js、だい1わの場面は films.js）。試し映像はどれも { seconds, prints, pose(t), camera(t) } を返す。
// pose(t) は { x, y, z, heading, pose, focus }。x・y・z は体を置く場所、focus は影を細かく計算する中心
import * as THREE from "three";
import { applyFly } from "./rig.js";
import { applyQuad, clamp, footAt, handheld, hold, LEGS, mix, planWalk, ss, TAU, thud, track, walkBody } from "./motion.js";

const add = (a = [], b = []) => [0, 1, 2].map((i) => (a[i] ?? 0) + (b[i] ?? 0));
/** ブラキオサウルスが、1秒にかむ回数 */
const CHEW_BEAT = 0.95;
const feetAt = (m, plan, t, hind, fore) => Object.fromEntries(Object.keys(LEGS).map((leg) => [leg, footAt(m, plan, leg, t, LEGS[leg].hind ? hind : fore)]));

// ============================================================
// トリケラトプス
// ============================================================
/**
 * 演技。scrape は前足で土をかく時刻、butts はつき上げが当たる時刻、aims は頭を下げてかまえている時間 [はじめ, 終わり, 下げる秒数, もどす秒数]。
 * look は頭をこちら（z の＋）へ向ける量、show はえりまきを見せる（あごを引く）量、jaw は口の開き、chew は口をもぐもぐさせる量。どれも時刻から決まる。close は顔のアップの時間
 */
export function trikePose(m, plan, { scrape = [], butts, aims, look, show = () => 0, jaw = () => 0, chew = () => 0, close = [0, 0] }) {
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
export const trikeJolt = (plan, butts) => {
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
// ステゴサウルス
// ============================================================
/**
 * 演技。bouts は、しっぽをふる時間 [{ from, to, up: ふりが大きくなる秒数, down: 静まる秒数, beat: 1往復の秒数, size: 大きさ }, ...]。
 * look は頭をこちら（z の＋）へ向ける量、jaw は口の開き。close は背中の板を大きく写す時間
 */
export function stegoPose(m, plan, { bouts, look: lookAt, jaw = () => 0, close = [0, 0] }) {
  return (t) => {
    const w = walkBody(plan, t, { bob: 0.028, sway: 0.05, roll: 0.022, yaw: 0.05, sink: 0.02, length: 1.7, tailWave: 0.05 });
    const breath = Math.sin(TAU * 0.4 * t), calm = 1 - w.k;
    const amps = bouts.map(({ from, to, up = 0.7, down = 1, size = 1 }) => size * ss(t, from, from + up) * (1 - ss(t, to - down, to)));
    const amp = amps.reduce((a, b) => a + b, 0);
    // 付け根から先へ、おくれてしなる
    const swing = (lag) => bouts.reduce((v, { from, beat = 1.25 }, i) => v + amps[i] * Math.sin((TAU * (t - from - lag)) / beat - 0.4) * ss(t - lag, from, from + 0.25), 0);
    const counter = swing(-0.06), look = lookAt(t, amp);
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
        jaw: 0.02 + 0.03 * calm * Math.max(0, Math.sin(TAU * 0.33 * t)) + 0.2 * jaw(t),
        tail: w.tail().map((r, i) => add(r, [
          0.012 * breath * calm + amp * (i === 0 ? 0.07 : 0.025) - 0.03 * Math.abs(swing(0.09 * i)) * (i > 2),
          (0.215 + 0.033 * i) * swing(0.075 * i) + (i === 0 ? -0.1 * counter : 0) + 0.05 * calm * (1 - amp) * Math.sin(TAU * 0.2 * t - i * 0.5) + 0.02,
          0.03 * swing(0.085 * i),
        ])),
        breath: calm * 0.012 * breath,
        feet: feetAt(m, plan, t, { lift: 0.2, heel: 0.42, flex: 0.35 }, { lift: 0.16, heel: 0.35, flex: 0.6 }),
      },
      ...(t >= close[0] && t < close[1] ? { focus: [plan.rootX(t) + 0.3, 2.3, 0], radius: 3.4 } : { focus: [plan.rootX(t) - 0.4, 1.6, 0] }),
    };
  };
}

/** 動きの試し映像：歩いてきて止まり、トゲのついたしっぽを大きくふる */
function stegosaurus(m) {
  const plan = planWalk(m, { stride: 1.05, stance: 0.67, cycle: 1.6, slow: 2.4, stop: 3.5, x: 0.4, end: 0.2 });
  const pose = stegoPose(m, plan, { bouts: [{ from: 3.9, to: 8.0 }], look: (t, amp) => 0.5 + 0.3 * ss(t, 1, 3) - 0.5 * amp });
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
// ブラキオサウルス
// ============================================================
/**
 * 演技。reach は首を高くのばす量（1 で枝にとどく）、bite は葉をくわえる時刻、chew はかむ時間 [はじめ, 終わり]、
 * open はかむ前に口を開ける量、look は頭をこちらへ向ける量、jaw は鳴くときの口の開き。faces は顔を大きく写す時間（影を細かくする）
 */
export function brachioPose(m, plan, { reach: reachAt, bite: BITE, chew: CHEW, open: openAt, look: lookAt, jaw = () => 0, faces = [0, 0] }) {
  return (t) => {
    const w = walkBody(plan, t, { bob: 0.04, sway: 0.12, roll: 0.018, yaw: 0.03, sink: 0.03, length: 3.1, tailWave: 0.045 });
    const breath = Math.sin(TAU * 0.25 * t), calm = 1 - w.k;
    const reach = reachAt(t), open = openAt(t), look = lookAt(t);
    // くわえる前に少し身を引き、口を開けたまま前へ出てくわえる。引っぱって、ちぎれたいきおいで少しのけぞる
    const lunge = track([[BITE - 1.6, 0], [BITE - 0.85, -0.5], [BITE - 0.04, 0]])(t);
    const tug = track([[BITE + 0.12, 0], [BITE + 0.5, 0.55], [BITE + TEAR, 1], [BITE + TEAR + 0.2, 1.3], [BITE + TEAR + 0.9, 0]])(t);
    const rise = track([[BITE - 0.95, 0], [BITE - 0.45, 1], [BITE - 0.12, 0.85], [BITE + 0.14, 0]])(t); // 枝が口のまん中に入るように、鼻先を上げて近づく
    const strain = hold(t, BITE + 0.15, BITE + TEAR, 0.25, 0.08), nip = hold(t, BITE - 0.02, CHEW[0], 0.05, 0.4);
    const munch = hold(t, CHEW[0], CHEW[1], 0.3, 0.3), beat = TAU * CHEW_BEAT * (t - CHEW[0]);
    const drift = (lag) => Math.sin(TAU * 0.13 * t - lag); // 長い首は、いつもゆっくりゆれる
    const nod = (lag) => thud(plan.landings.fore, t, 0.9, 1.7, 0.1 + lag);
    return {
      x: plan.rootX(t),
      pose: {
        hips: { x: 0.12 * reach + lunge - 0.22 * tug, y: w.hips.y - 0.15 + 0.012 * breath * calm, z: w.hips.z, pitch: w.hips.pitch + 0.012 * reach, yaw: w.hips.yaw, roll: w.hips.roll },
        spine: [add(w.spine[0], [0.006 * reach, 0]), add(w.spine[1], [0.01 * reach, -0.02 * look])],
        neck: [
          [-0.7 * w.pitch - 0.16 + 0.17 * reach - 0.012 * tug - 0.012 * nod(0) + 0.008 * drift(0), -0.4 * w.chestTurn - 0.06 * look + 0.02 * drift(1)],
          [-0.09 + 0.1 * reach - 0.02 * tug - 0.014 * nod(0.12) + 0.008 * drift(0.6), -0.07 * look + 0.02 * drift(1.5)],
          [-0.05 - 0.02 * reach - 0.025 * tug - 0.012 * nod(0.24) + 0.01 * drift(1.2), -0.09 * look + 0.02 * drift(2)],
        ],
        head: [0.12 + 0.2 * reach - 0.07 * tug + 0.13 * rise + 0.02 * nod(0.3) + 0.02 * munch * Math.sin(beat - 0.6) + 0.1 * jaw(t), -0.16 * look + 0.1 * tug, 0.05 * look + 0.06 * strain * Math.sin(TAU * 1.7 * (t - BITE))],
        jaw: 0.46 * open + 0.045 * nip + munch * 0.17 * (0.5 + 0.5 * Math.sin(beat)) + 0.36 * jaw(t), grind: munch * 0.05 * Math.cos(beat),
        tail: w.tail().map((r, i) => add(r, [0.008 * breath * calm + 0.008, 0.045 * calm * Math.sin(TAU * 0.13 * t - i * 0.5) + 0.015])),
        breath: calm * 0.01 * breath,
        feet: feetAt(m, plan, t, { lift: 0.32, heel: 0.45, flex: 0.35, narrow: 0.94 }, { lift: 0.3, heel: 0.35, flex: 0.65, narrow: 0.94 }),
      },
      ...(t >= faces[0] && t < faces[1] ? { focus: [plan.rootX(t) + 7.2, 10.6, 0.2], radius: 3.4 } : { focus: [plan.rootX(t) - 0.4, 5.6, 0] }),
    };
  };
}
/** その時刻のポーズにして、頭の骨の場所と向きを返す */
const headAt = (m, pose, t) => {
  const p = pose(t);
  m.group.position.set(p.x, 0, 0);
  applyQuad(m, p.pose);
  m.group.updateMatrixWorld(true);
  return m.bones.head.matrixWorld.clone();
};
/** くわえた葉をかむ場所（頭の骨から見て）。上あごと下あごのあいだの、おくのほう */
const lips = (m) => new THREE.Vector3(...m.rest.jaw).lerp(new THREE.Vector3(...m.tail.head), 0.62).sub(new THREE.Vector3(...m.rest.head));
const gripAt = (m, pose, t) => lips(m).applyMatrix4(headAt(m, pose, t));
/** bite のときに、枝の先がある場所 */
export const biteTip = (m, pose, bite) => gripAt(m, pose, bite).toArray();
/** かみはじめてから、枝がちぎれるまでの秒数 */
const TEAR = 0.8;
/**
 * 枝の動き。くわえると、枝は口に引かれてしなり、ちぎれると、はね返ってゆれる。
 * ちぎれた小枝は口からたれさがり、かむたびに少しずつ口の中へ入っていく（gone 秒でなくなる）。葉も何まいか、ひらひら落ちる
 */
export function brachioBranch(m, pose, { bite: BITE, chew: CHEW, gone }) {
  const V = (...p) => new THREE.Vector3(...p), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), ONE = V(1, 1, 1), tear = BITE + TEAR;
  /** from を中心に回して、to へ動かす */
  const carry = (from, to, q, k = 1) => M4().compose(to, q, V(k, k, k)).multiply(M4().makeTranslation(-from.x, -from.y, -from.z));
  let S;
  const setup = (food) => {
    const root = V(...food.root), tip = V(...food.tip), rest = tip.clone().sub(root), out = rest.clone().negate().normalize();
    /** くわえているあいだの、枝の向きとのび（根もとと口をむすぶ） */
    const pulled = (t) => {
      const now = gripAt(m, pose, t).sub(root);
      return { q: Q().setFromUnitVectors(rest.clone().normalize(), now.clone().normalize()), k: now.length() / rest.length() };
    };
    const snap = pulled(tear), axis = V(snap.q.x, snap.q.y, snap.q.z).normalize(), angle = 2 * Math.acos(clamp(snap.q.w, -1, 1));
    // 小枝の向きは、頭から見て、ちぎれたときの向きから、前へたれさがる向きへ
    const head = Q().setFromRotationMatrix(headAt(m, pose, tear)), held = out.clone().applyQuaternion(snap.q).applyQuaternion(head.clone().invert());
    const droop = Q().setFromUnitVectors(held, V(0.62, -0.72, 0.3).normalize()), turn = head.clone().invert().multiply(snap.q);
    const first = (x) => Array.from({ length: x.count }, (_, i) => { const a = M4(); x.getMatrixAt(i, a); return a; });
    return { root, tip, out, pulled, snap, axis, angle, droop, turn, torn: carry(root, root, snap.q, snap.k).multiply(M4().makeTranslation(...tip.clone().addScaledVector(out, food.sprigLong))), leaves: first(food.sprig[0]), stem: first(food.sprig[1])[0] };
  };
  const beats = (t) => (t - CHEW[0]) * CHEW_BEAT;
  /** 口に入った割合。口をとじるたびに、一口ずつ進む */
  const eaten = (t) => {
    const b = Math.max(beats(t), 0), n = Math.max(Math.round(beats(gone)), 1);
    return Math.min((Math.floor(b) + ss(b % 1, 0.3, 0.8)) / n, 1);
  };
  return (food, t) => {
    S ??= setup(food);
    const late = t - tear, idle = 0.012 * Math.sin(TAU * 0.3 * t) * (1 - ss(t, BITE - 0.8, BITE) + ss(t, tear + 1, tear + 3));
    const sway = Q().setFromAxisAngle(V(S.out.z, 0, -S.out.x).normalize(), idle);
    let bough;
    if (t < BITE) bough = carry(S.root, S.root, sway);
    else if (late < 0) { const { q, k } = S.pulled(t); bough = carry(S.root, S.root, q, k); }
    else {
      const back = Math.exp(-1.9 * late) * Math.cos(TAU * 1.5 * late);
      bough = carry(S.root, S.root, Q().setFromAxisAngle(S.axis, S.angle * back).multiply(sway), 1 + (S.snap.k - 1) * Math.exp(-14 * late));
    }
    for (const x of food.bough) x.matrix.copy(bough);
    // ---- 小枝 ----
    const e = eaten(t), L = food.sprigLong;
    let sprig = bough;
    if (late >= 0) {
      const head = headAt(m, pose, t), grip = lips(m).applyMatrix4(head), hq = Q().setFromRotationMatrix(head);
      const fall = 1 - Math.exp(-4.5 * late) * Math.cos(TAU * 1.1 * late), shake = 0.05 * hold(t, CHEW[0], gone, 0.3, 0.3) * Math.sin(TAU * beats(t));
      const q = hq.multiply(Q().setFromAxisAngle(V(0, 0, 1), shake)).multiply(Q().slerpQuaternions(Q(), S.droop, clamp(fall, 0, 1))).multiply(S.turn);
      sprig = carry(S.tip, grip, q, S.snap.k);
    }
    for (const x of food.sprig) x.matrix.copy(sprig);
    const [leaves, stem] = food.sprig, A = M4(), p = V(), r = Q(), s = V();
    S.leaves.forEach((a, i) => {
      a.decompose(p, r, s);
      const left = food.sprigAt[i] - e * 1.05; // 口から出ている長さ。口に入った葉は消す
      leaves.setMatrixAt(i, A.compose(p.addScaledVector(S.out, -e * 1.05 * L), r, s.multiplyScalar(e > 0 ? Math.max(ss(left, -0.02, 0.2), 1e-4) : 1)));
    });
    S.stem.decompose(p, r, s);
    s.y *= Math.max(1 - e, 1e-4);
    stem.setMatrixAt(0, A.compose(p.copy(S.tip).addScaledVector(S.out, (L * (1 - e)) / 2), r, e < 1 ? s : s.multiplyScalar(1e-4)));
    leaves.instanceMatrix.needsUpdate = stem.instanceMatrix.needsUpdate = true;
    // ---- ちぎれたときに落ちる葉 ----
    const from = V().setFromMatrixPosition(S.torn);
    for (let i = 0; i < food.crumbs.count; i++) {
      const u = late - 0.05 * i, a = i * 2.4, w = 0.5 + 0.09 * (i % 4);
      p.set(0.22 * Math.sin(a) * (1 - Math.exp(-3 * u)) + 0.13 * Math.sin(TAU * w * u + a), -(0.75 + 0.1 * (i % 3)) * (u + (Math.exp(-2.5 * u) - 1) / 2.5), 0.22 * Math.cos(a) * (1 - Math.exp(-3 * u))).add(from);
      r.setFromEuler(new THREE.Euler(1.2 + 0.7 * Math.sin(TAU * w * u + a + 1), a + 1.3 * u, 0.6 * Math.cos(TAU * w * u + a)));
      food.crumbs.setMatrixAt(i, A.compose(p, r, u > 0 && u < 9 ? ONE.clone().multiplyScalar(0.13 + 0.03 * (i % 3)) : V(1e-4, 1e-4, 1e-4)));
    }
    food.crumbs.instanceMatrix.needsUpdate = true;
    headAt(m, pose, t); // 調べるために動かした体を、いまのポーズにもどす
  };
}

/** 動きの試し映像：ゆっくり歩いてきて止まり、首をのばして高い枝の葉を食べる */
function brachiosaurus(m) {
  const plan = planWalk(m, { stride: 1.9, stance: 0.71, cycle: 3.0, slow: 2.6, stop: 4.2, x: 0, end: 0.2 });
  const BITE = 6.35, CHEW = [8.0, 12];
  const pose = brachioPose(m, plan, {
    bite: BITE, chew: CHEW,
    // 歩きながら先に首を高く上げておき、枝のうしろから口を近づける（枝の中を通らないように）
    reach: track([[1.6, 0], [4.3, 1.22], [5.2, 1.16], [BITE - 0.6, 1.01], [BITE, 1], [BITE + 0.8, 0.94], [BITE + 1.6, 0.82], [11, 0.74]]),
    open: track([[BITE - 1.1, 0], [BITE - 0.45, 1], [BITE - 0.08, 0.95], [BITE + 0.12, 0]]),
    look: (t) => 0.4 * ss(t, 1, 3.8) - 0.3 * ss(t, 3.6, 5.2) + 0.55 * ss(t, 8, 10),
  });
  const land = [...plan.landings.hind, ...plan.landings.fore];
  const walk = handheld([
    { t: 0, pos: [20.5, 1.5, 19.5], target: [-0.6, 5.6, 0], fov: 33 },
    { t: 5.1, pos: [20.0, 1.6, 18.4], target: [2.6, 6.2, 0], fov: 33 },
  ], { shake: 1.5, jolt: (t) => 0.02 * thud(land, t, 5, 6) });
  const tip = biteTip(m, pose, BITE);
  // 食べるところは、顔の高さから大きく写す
  const face = handheld([
    { t: 5.1, pos: [15.2, 10.0, 10.2], target: [8.2, 10.75, 0.1], fov: 19 },
    { t: 10.5, pos: [14.6, 10.1, 9.9], target: [8.0, 10.75, 0.25], fov: 14.5 },
  ], { shake: 0.8 });
  return { seconds: 12, cuts: [0, 5.1], prints: plan.prints, pose, camera: (t) => (t < 5.1 ? walk : face)(t), apply: applyQuad, plan, food: { trunk: [tip[0] + 2.9, tip[2] - 3.9], tip }, props: brachioBranch(m, pose, { bite: BITE, chew: CHEW, gone: 11.2 }) };
}

// ============================================================
// プテラノドン
// ============================================================
/** ふつうに羽ばたくときの、1秒の回数 */
export const FLAP = 1.02;
/** とぶ道。speed は進む速さ（m/秒）、heading は向き、climb は上がる速さ。mid の時刻に place を通る。from から to までを先に計算しておく */
export function flightPath({ speed, heading, climb, mid, place, from = 0, to }) {
  const STEP = 1 / 120, path = [[0, 0, 0]];
  for (let i = 0; i < (to - from) / STEP; i++) {
    const s = from + i * STEP, a = heading(s), [x, y, z] = path[i];
    path.push([x + speed * STEP * Math.cos(a), y + climb(s) * STEP, z - speed * STEP * Math.sin(a)]);
  }
  const raw = (t) => {
    const f = clamp((t - from) / STEP, 0, path.length - 1.001), i = Math.floor(f);
    return path[i].map((v, c) => mix(v, path[i + 1][c], f - i));
  };
  const zero = raw(mid);
  return (t) => raw(t).map((v, c) => v - zero[c] + place[c]);
}
/**
 * 演技。at・heading・climb はとぶ道、power は羽ばたく量（1 で羽ばたく、0 で風に乗る）、bank は体のかたむき、
 * look は首を内がわ（＋）へ向ける量、jaw は口の開き、tuck はつばさをすぼめる量（急降下）、flap は1秒の羽ばたきの回数
 */
export function flyPose({ at, heading, climb, power, bank: bankAt, look: lookAt, jaw = () => 0, tuck = () => 0, flap = FLAP }) {
  const stroke = (w) => 0.86 * Math.cos(w) + 0.14 * Math.cos(2 * w - 0.6); // 1 でいちばん上、-1 でいちばん下
  return (t) => {
    const w = TAU * flap * t + 0.8, f = power(t), g = 1 - f, [x, y, z] = at(t);
    const fold = f * Math.max(0, -Math.sin(w - 0.25)) ** 1.3 + tuck(t); // 上げるときは、ひじと手首を曲げて小さくする
    const float = (k, s) => g * (0.022 * Math.sin(TAU * 0.55 * t + s) + 0.012 * Math.sin(TAU * 1.3 * t + 2 * s)) * k; // 風に乗っているときの、小さなゆれ
    const up = (lag, amp) => f * amp * stroke(w - lag);
    const bank = bankAt(t);
    const lift = -0.035 * f * Math.sin(w - 0.4), nose = 0.05 + 0.045 * f * Math.sin(w + 0.5) + 0.05 * climb(t) + 0.03 * g;
    const turn = {
      hips: [nose, 0, bank], spine1: [0.02 * f * Math.sin(w), 0, 0], spine2: [0.02 * f * Math.sin(w - 0.3), 0, 0],
    };
    // 首と頭は、体のゆれを打ち消して前を見る。曲がるときは内がわを向く
    const calm = -(nose - 0.05) * 0.8, look = lookAt(t);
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
    return { x, y, z, heading: heading(t), pose: { at: [0, 1.6 * lift, 0], turn, jaw: jaw(t) }, focus: [x, y + 3.25, z] };
  };
}

/** 少しおくれて追いかけ、画面の中で決まった大きさ（size。1 でつばさが画面の幅いっぱい）に写るように、写す広さを変えるカメラ。aim は、ねらう所のずれ */
export function chase({ at, eyes, size, aim = [0, 0, 0], shake = 1.2 }) {
  const hand = handheld(eyes.map(([t, pos]) => ({ t, pos, target: [0, 0, 0], fov: 1 })), { shake, aperture: 0.05 });
  return (t) => {
    const near = [-0.24, -0.16, -0.08, 0, 0.08].map((d) => at(t + d)), c = hand(t);
    const p = [0, 1, 2].map((i) => near.reduce((a, q) => a + q[i], 0) / near.length + aim[i]);
    const target = [p[0] + c.target[0] * 2, p[1] + 3.2 + c.target[1] * 2, p[2] + c.target[2] * 2], d = Math.hypot(...target.map((v, i) => v - c.pos[i]));
    return { ...c, target, fov: (2 * Math.atan(6.2 / size(t) / 2 / d / (16 / 9)) * 180) / Math.PI };
  };
}

/** 動きの試し映像と、場面の1つめのカメラ：羽ばたいて近づき、つばさを広げたまま大きく曲がって、また羽ばたいて遠ざかる。cry は鳴く時刻 */
export function flyBy(cry = 4.6) {
  const UP = 26, MID = 4.2; // 飛ぶ高さと、カメラの前を通る時刻
  const heading = track([[0, -0.62], [2.4, -0.45], [6.2, 0.75], [9, 1.15]]);
  const climb = track([[0, -0.9], [2.6, -0.5], [4.2, 0.1], [6.0, 0.5], [9, 1.2]]);
  const at = flightPath({ speed: 8.5, heading, climb, mid: MID, place: [0, UP, 0], to: 9.5 });
  const pose = flyPose({
    at, heading, climb,
    power: (t) => 1 - hold(t, 2.35, 6.1, 0.7, 0.6),
    bank: (t) => -0.36 * hold(t, 2.2, 6.6, 1.3, 1.4) - 0.1,
    look: (t) => 0.12 * hold(t, 2.0, 6.2, 0.9, 1.0) - 0.3 * hold(t, 3.1, 5.3, 0.7, 0.8),
    jaw: (t) => 0.1 * hold(t, cry, cry + 0.9, 0.15, 0.25),
  });
  const camera = chase({ at, eyes: [[0, [5.2, UP - 0.4, 13.6]], [9, [6.0, UP - 0.2, 13.2]]], size: track([[0, 0.42], [2.6, 0.62], [4.4, 0.74], [6.4, 0.55], [8.6, 0.36]]) });
  return { at, pose, camera };
}
/** カメラ eye と、from から to までのとぶ道のあいだに、木を生やさないための指定 */
export const clearPath = (eye, at, from, to) => ({ eye, path: Array.from({ length: Math.ceil((to - from) / 0.3 - 1e-6) }, (_, i) => { const p = at(from + i * 0.3); return [p[0], p[2]]; }) });
function pteranodon() {
  const { at, pose, camera } = flyBy();
  return { seconds: 8.6, cuts: [0, 2.9, 5.6], cutView: { trees: 46 }, clear: [clearPath([5.5, 13.4], at, 0, 9)], prints: [], pose, camera, apply: (m, p) => applyFly(m, p) };
}

/** 動きの試し映像 */
export const CLIPS = { triceratops, stegosaurus, brachiosaurus, pteranodon };
