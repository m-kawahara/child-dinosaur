// だい2わの、リアルな取組：ティラノサウルス（東。画面の左）と、トリケラトプス（西。右）が、土俵で押し合う。
// 時間は src/data/timeline.ts の「場面」（face・charge・roar・comeback・finish・winner・friends）が決める。
// b は秒に直したもの：{ seconds, beats: { 場面: { from, to, voice: [はじめ, 終わり] } }, cries: なき声があるか }
// 組み合うとき、ティラノの鼻先は、トリケラの2本の角のあいだ（ひたい）に当てる。角は首の横を通るので、ささらない。
import * as THREE from "three";
import { trexMotion } from "./clip.js";
import { trikePose } from "./clips.js";
import { applyQuad, clamp, handheld, hold, LEGS, mix, planWalk, ss, TAU, thud, track } from "./motion.js";
import { applyPose, restBall } from "./rig.js";

/** 土俵。r は俵の輪の半径、mound は土を盛った台の半径、high は台の高さ */
export const RING = { r: 7, mound: 11.4, high: 0.42 };
/** 腰のまん中の場所（m。土俵のまん中が 0）：向き合うとき、組み合ったとき、ティラノがしりもちをつくとき */
const FACE_OFF = 5.85, LOCK = 4.25, OUT = -9.8;
const RUSH = 26 / 30, PLOP = 44 / 30, CRY = 10 / 30; // timeline.ts と bout.ts の、ぶつかる・しりもち・なき声の時刻と同じ

const onFrame = (t) => Math.round(t * 15) / 15;
const cryJaw = (s, long) => track([[s - 0.06, 0], [s + 0.16, 0.8], [s + 0.4 * long, 1], [s + 0.8 * long, 0.75], [s + long + 0.1, 0]]);

/**
 * すり足：体の場所 root(t) が前や後ろへ動くのに合わせて、足を1本ずつふみかえる。
 * feet は { 足: { at: いまの場所, stand: 体から見た、落ちつく場所 } }。返すのは、足ごとの [{ t0, t1, from, to }, ...]
 */
function shuffle(feet, root, from, to, { slack = 0.34, air = 0.36, quick = 0.24, together = 1 } = {}) {
  const steps = Object.fromEntries(Object.keys(feet).map((k) => [k, []])), now = Object.fromEntries(Object.entries(feet).map(([k, f]) => [k, { at: f.at, busy: 0 }]));
  for (let t = from; t < to; t += 1 / 60) {
    const speed = Math.abs(root(t + 0.2) - root(t)) / 0.2, T = mix(air, quick, clamp(speed / 2, 0, 1));
    const ready = Object.entries(feet).filter(([k]) => now[k].busy + 0.05 < t);
    if (Object.keys(feet).length - Object.entries(now).filter(([, f]) => f.busy <= t).length >= together) continue;
    // これから体がいく所を先読みして、いちばんずれている足を動かす
    const want = (k) => root(t + T + 0.16) + feet[k].stand;
    const [k] = ready.sort(([a], [c]) => Math.abs(want(c) - now[c].at) - Math.abs(want(a) - now[a].at))[0] ?? [];
    if (!k || Math.abs(want(k) - now[k].at) < slack) continue;
    steps[k].push({ t0: t, t1: t + T, from: now[k].at, to: want(k) });
    now[k] = { at: want(k), busy: t + T };
  }
  return steps;
}

/** 2本の映像の場所を、時刻 at でつなぐ */
const after = (at, a, c) => (t) => (t < at ? a(t) : c(t));

export function bout(m, b) {
  const { trex, triceratops: trike } = m.cast;
  const { face, charge, roar, comeback, finish, winner, friends } = b.beats;
  const HIT = charge.from + RUSH, SHOVE = roar.from + 1.75, EDGE = SHOVE + 1.7, BACK = comeback.from + 0.45, TURN = Math.min(comeback.to - 0.3, BACK + 4.2), PUSH = finish.from + 0.1, SIT = finish.from + PLOP, RISE = friends.from + 0.5, MEET = friends.from + 4.3;
  const cryAt = roar.from + CRY;
  const lock = (t) => ss(t, HIT - 0.1, HIT + 0.05) * (1 - ss(t, PUSH + 0.25, PUSH + 0.7)); // 組み合っているあいだ 1
  /** 組み合った2ひきの、まん中の場所。力くらべで、行ったり来たりする */
  const sway = (t) => 0.3 * Math.sin((TAU * (t - HIT)) / 2.7) * hold(t, HIT + 0.2, roar.from + 0.1, 0.6, 0.5) + 0.12 * Math.sin((TAU * (t - EDGE)) / 1.5) * hold(t, EDGE, BACK + 0.2, 0.4, 0.4);
  const push = track([[HIT, 0], [SHOVE, 0], [EDGE, 1.75], [BACK, 1.75], [BACK + 0.45 * (TURN - BACK), -0.2], [TURN, -2.2], [PUSH, -2.2]]);
  const middle = (t) => push(t) + sway(t);
  const rush = track([[charge.from + 0.1, FACE_OFF], [charge.from + 0.35, FACE_OFF + 0.12], [HIT, LOCK]]);
  // 体の場所（世界の x）。トリケラは左を向くので、あとで裏返す
  const eastX = (t) => (t < HIT ? -rush(t) : t < PUSH ? middle(t) - LOCK - 0.7 * hold(t, cryAt - 0.5, SHOVE + 0.1, 0.5, 0.5) : track([[PUSH, -2.2 - LOCK], [PUSH + 0.35, -7.3], [SIT, OUT], [RISE + 1.3, OUT], [MEET - 0.3, -7.4]])(t));
  const westX = (t) => (t < HIT ? rush(t) : t < PUSH ? middle(t) + LOCK : track([[PUSH, LOCK - 2.2], [PUSH + 0.45, 1.5], [SIT, 1.7], [SIT + 1.8, 2.3], [RISE + 1.6, 2.3], [MEET, 1.7]])(t));

  // ---- 足の運び：歩いて土俵に上がる → 向き合う → すり足 ----
  const E_STOP = 3.5, W_STOP = 3.8, END = b.seconds + 0.5;
  const east = trexMotion({
    walk: { slow: E_STOP - 1.1, stop: E_STOP, end: 0.56, x: -FACE_OFF }, from: -3, to: E_STOP,
    roars: [{ inhale: cryAt - 0.45, open: cryAt, close: cryAt + 1.4 }], look: (t) => 0.25 * ss(t, winner.from + 0.8, winner.from + 1.8) * (1 - ss(t, RISE, RISE + 1)),
    gape: (t) => 0.12 * lock(t) + 0.3 * hold(t, PUSH + 0.1, SIT + 1.2, 0.2, 0.8) + 0.1 * hold(t, SIT + 1, RISE, 1, 0.5) * (1 + Math.sin(TAU * 0.75 * t)),
  });
  const eastSteps = shuffle({ R: { at: -FACE_OFF - 0.8, stand: -0.75 }, L: { at: -FACE_OFF + 0.8, stand: 0.65 } }, eastX, charge.from, END, { slack: 0.38 });
  const west = planWalk(trike, { stride: 1.3, stance: 0.66, cycle: 1.4, slow: W_STOP - 1.3, stop: W_STOP, x: -FACE_OFF }), walkX = west.rootX;
  const at = (leg) => west.steps[leg][west.steps[leg].length - 1].to, stand = { LH: -0.22, RH: 0.16, LF: 0.2, RF: -0.12 };
  const westSteps = shuffle(Object.fromEntries(Object.keys(LEGS).map((k) => [k, { at: at(k), stand: stand[k] }])), (t) => -westX(t), charge.from, END, { slack: 0.3, air: 0.34, together: 2 });
  for (const [k, list] of Object.entries(westSteps)) west.steps[k].push(...list);
  west.rootX = after(charge.from, walkX, (t) => -westX(t));
  const landed = (steps) => Object.values(steps).flatMap((s) => s.map((q) => q.t1));
  const eastLand = [...east.steps.map((s) => s.t), ...landed(eastSteps)], westLand = [...west.landings.hind, ...west.landings.fore, ...landed(westSteps)];

  // ---- ティラノサウルス ----
  /** すり足のときの足先。体から見た場所と、かかとの上がり */
  const eastFoot = (tag, t, root) => {
    const list = eastSteps[tag], rest = restBall(trex, tag);
    const q = list.findLast((s) => t >= s.t0), base = tag === "R" ? -FACE_OFF - 0.8 : -FACE_OFF + 0.8;
    const k = q ? clamp((t - q.t0) / (q.t1 - q.t0), 0, 1) : 1, x = (q ? mix(q.from, q.to, ss(k, 0.02, 0.96)) : base) - root, up = Math.sin(Math.PI * k);
    return { x: rest[0] + x, y: rest[1] + 0.2 * up, met: -0.42 * ss(-x, 0.1, 1.1) - 0.3 * up, toe: -0.3 * up };
  };
  const eastPose = (t) => {
    const p = east.pose(trex, t), { pose } = p, x = t < charge.from ? p.x : eastX(t);
    const ready = hold(t, face.from + 0.62 * (face.to - face.from), HIT, 0.9, 0.3); // 腰を落として、かまえる
    const L = lock(t), howl = hold(t, cryAt - 0.35, cryAt + 1.55, 0.35, 0.4), drive = L * hold(t, SHOVE - 0.2, EDGE + 0.3, 0.4, 0.8);
    const slip = L * ss(t, BACK, BACK + 0.8); // 押し返されて、上体が起きてくる
    const tip = hold(t, PUSH + 0.1, SIT + 0.1, 0.35, 0.35), sit = ss(t, SIT - 0.62, SIT) * (1 - ss(t, RISE, RISE + 1.3)), rock = thud([SIT], t, 1.5, 3.2);
    const bow = hold(t, MEET, END + 2, 0.7, 0.3), strain = L * (1 - howl) * Math.sin(TAU * 6.2 * t) * 0.006, jolt = thud([HIT], t, 3.2, 6);
    const grip = L * (1 - howl);
    const { hips } = pose;
    hips.y += -0.3 * ready - 0.4 * L - 0.12 * drive + 0.14 * slip - 1.72 * sit - 0.05 * rock - 0.06 * jolt - 0.12 * bow;
    hips.x += -0.12 * ready + 0.12 * drive - 0.5 * howl - 0.25 * slip - 0.1 * jolt;
    const lean = -0.05 * ready - 0.1 * grip - 0.05 * drive + 0.07 * slip + 0.1 * tip + 0.36 * sit + 0.03 * rock + strain - 0.07 * bow + 0.05 * howl;
    hips.pitch += lean;
    pose.spine[0][0] += 0.05 * sit - 0.02 * grip;
    pose.spine[1][0] += 0.04 * sit - 0.03 * grip + strain;
    // 首：ひたいを押すときは低く前へ。すわったときは、頭が水平になるようにもどす
    pose.neck[0][0] += -0.06 * ready - 0.12 * grip + 0.03 * slip + 0.12 * tip - 0.06 * sit - 0.06 * bow;
    pose.neck[1][0] += -0.04 * ready - 0.06 * grip + 0.03 * slip + 0.1 * tip - 0.1 * sit - 0.08 * bow;
    pose.neck[2][0] += 0.03 * grip + 0.05 * tip - 0.12 * sit - 0.08 * bow;
    pose.head[0] += 0.05 * ready + 0.13 * grip - 0.06 * slip + 0.12 * tip - 0.16 * sit + 0.06 * rock - 0.1 * bow;
    pose.neck[0][1] += 0.03 * L * Math.sin(TAU * 0.6 * t);
    // しっぽ：押すときは持ち上げて釣り合いをとり、すわると地面にねかせる
    const bend = [-0.62, -0.02, 0.06, 0.1, 0.05, 0.02];
    pose.tail.forEach((r, i) => {
      r[0] += -(i === 0) * lean * (1 - sit) + sit * bend[i] - 0.03 * grip + 0.05 * tip * (i > 0);
      r[1] += 0.05 * (L + tip) * Math.sin(TAU * 0.55 * t - i * 0.6) + 0.09 * sit * Math.sin(TAU * 0.25 * t - i * 0.7) * (i > 1);
    });
    for (const [tag, s] of [["R", 0], ["L", 1]]) {
      const a = pose.arms[tag], wave = Math.sin(TAU * 1.9 * t + 2 * s);
      a[0] += 0.25 * grip + 0.5 * tip * (1 + 0.5 * wave) + 0.12 * sit;
      a[1] = (a[1] ?? 0) + 0.2 * grip + 0.3 * tip * wave;
    }
    if (t >= charge.from) for (const tag of ["R", "L"]) {
      const f = eastFoot(tag, t, x), ahead = tag === "R" ? 2.6 : 2.85; // すわると、足は前へなげ出す
      pose.legs[tag] = { ...pose.legs[tag], ball: [mix(f.x, ahead, sit), mix(f.y, 0.3, sit)], met: mix(f.met, 0.5, sit), toe: mix(f.toe, 0.45, sit), yaw: (pose.legs[tag].yaw ?? 0) + (tag === "R" ? -0.42 : 0.42) * sit }; // ももは、まわしの外がわへ開く
    }
    return { x, z: 0, pose, focus: [mix(x + 4.2, 0, ss(Math.abs(x), 12, 8)), 1.9, 0], radius: 11.5 };
  };

  // ---- トリケラトプス ----
  const cheer = winner.from + CRY, butts = [PUSH + 0.12];
  const base = trikePose(trike, west, {
    scrape: [face.from + 0.6 * (face.to - face.from), face.from + 0.6 * (face.to - face.from) + 0.7], butts,
    aims: [[face.from + 0.55 * (face.to - face.from), PUSH + 0.9, 1, 0.9]],
    look: (t) => -0.35 * hold(t, winner.from + 0.3, friends.from + 1, 0.8, 1), jaw: cryJaw(cheer, 1.35), show: (t) => 0.5 * hold(t, cheer + 1.4, friends.from + 0.8, 0.6, 0.8),
  });
  const westPose = (t) => {
    const p = base(t), { pose } = p, L = lock(t), jolt = thud([HIT], t, 3.2, 6);
    const brace = L * hold(t, SHOVE, BACK, 0.5, 0.5), drive = L * hold(t, BACK, PUSH + 0.5, 0.5, 0.3), call = hold(t, cheer - 0.1, cheer + 1.7, 0.4, 0.5), bow = hold(t, MEET, END + 2, 0.7, 0.3);
    const strain = L * Math.sin(TAU * 5.4 * t + 1) * 0.005;
    pose.hips.y += -0.1 * L - 0.1 * brace - 0.05 * drive - 0.04 * jolt;
    pose.hips.x += -0.12 * brace + 0.1 * drive - 0.08 * jolt;
    pose.hips.pitch += 0.03 * brace - 0.03 * drive + strain + 0.03 * call;
    // 組み合うときは、角が相手の首の横を通る高さに、頭を保つ
    pose.neck[0][0] += 0.05 * L + 0.05 * call - 0.07 * bow;
    pose.neck[1][0] += 0.05 * L + 0.05 * call - 0.07 * bow;
    pose.neck[2][0] += 0.04 * L + 0.05 * call - 0.06 * bow + strain;
    pose.head[0] += 0.02 * L + 0.14 * call - 0.08 * bow;
    pose.neck[0][1] += 0.03 * L * Math.sin(TAU * 0.6 * t + 0.4);
    return { x: -p.x, z: 0, heading: Math.PI, pose };
  };

  // ---- カメラ ----
  const land = [...eastLand, ...westLand], shock = [HIT, SIT];
  const jolt = (t) => 0.006 * thud(land, t, 7, 8) + 0.045 * thud(shock, t, 6, 5);
  const STARE = onFrame(mix(face.from, face.to, 0.6)), HOWL = onFrame(roar.from), BRINK = onFrame(SHOVE + 0.1), DRIVE = onFrame(comeback.from), FALL = onFrame(finish.from), WIN = onFrame(winner.from), PEACE = onFrame(friends.from), CLASH = onFrame(charge.from);
  const shots = [
    // 土俵ぜんたい。両がわから、のっし、のっしと上がってくる
    [0, [{ t: 0, pos: [-3, 6.2, 23.5], target: [0, 1.7, 0], fov: 36 }, { t: STARE, pos: [-0.5, 3.4, 19.5], target: [0, 2.0, 0], fov: 36 }]],
    // みあって、みあって
    [STARE, [{ t: STARE, pos: [1.6, 1.3, 13.5], target: [0, 2.35, 0], fov: 32 }, { t: CLASH, pos: [1.2, 1.2, 12.2], target: [0, 2.25, 0], fov: 32 }]],
    // のこった！
    [CLASH, [{ t: CLASH, pos: [-2.5, 1.3, 15.5], target: [0, 2.1, 0], fov: 37 }, { t: HOWL, pos: [2.5, 1.2, 12.4], target: [0, 2.2, 0], fov: 36 }]],
    // トリケラの肩ごしに、ほえるティラノ
    [HOWL, [{ t: HOWL, pos: [5.6, 2.3, 8.6], target: [-0.3, 2.9, 0], fov: 34 }, { t: BRINK, pos: [5.2, 2.2, 8.0], target: [-0.2, 2.9, 0], fov: 32 }]],
    // 俵ぎわで、こらえる
    [BRINK, [{ t: BRINK, pos: [9.4, 1.5, 10.5], target: [3.4, 1.8, 0], fov: 40 }, { t: DRIVE, pos: [10.4, 1.3, 8.6], target: [4.0, 1.8, 0], fov: 40 }]],
    // 押し返す
    [DRIVE, [{ t: DRIVE, pos: [1.6, 1.2, 14], target: [1.4, 2.1, 0], fov: 36 }, { t: FALL, pos: [-3.2, 1.2, 13.6], target: [-2.4, 2.1, 0], fov: 36 }]],
    // ぽてん
    [FALL, [{ t: FALL, pos: [-4.4, 2.0, 16.5], target: [-4.6, 2.0, 0], fov: 40 }, { t: WIN, pos: [-6.4, 1.7, 12.5], target: [-6.6, 1.8, 0], fov: 40 }]],
    // 勝ったトリケラを、足もとから
    [WIN, [{ t: WIN, pos: [-2.8, 0.8, 9.4], target: [1.1, 3.05, 0], fov: 38 }, { t: PEACE, pos: [-3.0, 0.9, 8.6], target: [1.3, 3.05, 0], fov: 38 }]],
    // なかなおり
    [PEACE, [{ t: PEACE, pos: [-1.5, 2.4, 19], target: [-3.6, 2.1, 0], fov: 38 }, { t: b.seconds, pos: [-2.9, 1.9, 14.5], target: [-2.9, 2.1, 0], fov: 38 }]],
  ].map(([t, keys]) => [t, handheld(keys, { jolt, aperture: 0.03 })]);
  const cuts = shots.map(([t]) => t);
  return {
    seconds: b.seconds, cuts, cutView: { front: [], logs: [] }, camera: (t) => shots.findLast(([s]) => t >= s)[1](t),
    actors: [{ m: trex, pose: eastPose, apply: applyPose }, { m: trike, pose: westPose, apply: applyQuad }],
    prints: [], plain: { flat: 20, grove: [98, 160], trees: 330, volcano: [-135, -290, 98, 200], ring: RING, lanes: [[-13, 0, 13, 0, 7], [-9, 14, 9, 14, 9]] },
    focus: (p) => ({ center: new THREE.Vector3((p.x + 1.5) * 0.35, 1.9, 0), radius: 13, depth: 60 }),
    sounds: { steps: [[eastLand, 0.55], [westLand, 0.4], [[HIT, SIT], 1.25]], roars: b.cries ? [cryAt] : [], scrape: [0, 0.7].map((d) => mix(face.from, face.to, 0.6) + d), whoosh: [[charge.from + 0.5, 0.6], [PUSH + 0.15, 0.8]] },
  };
}
