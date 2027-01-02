// だい3わ（海の中）の場面。b は films.js の filmBeats が作る時間（秒）。返すのは films.js・group.js の場面と同じ形で、
// ocean（ocean.js の buildOcean にわたす海）と carry（カメラがいっしょに泳ぐ場面で、1コマのあいだに動く量）がつく。
// sounds は make-film.mjs がつける音：swish 水をおす音 [時刻, 大きさ, 長さ]、growl うなり声 [時刻, 大きさ, { hz, sec }]、bubbles あわ [時刻, 数, 高さ]
import * as THREE from "three";
import { flightPath } from "./clips.js";
import { handheld, hold, mix, ss, TAU, track } from "./motion.js";
import { applyFly } from "./rig.js";
import { mosaPose, plesioPose } from "./sea-clips.js";

const BODY = 3.2; // 体の中心の高さ（at の y に足す）
const cut = (...shots) => (t) => shots.findLast(([from]) => t >= from)[1](t);
/** 切りかえる時刻を、24コマ/秒でも30コマ/秒でもコマの頭になるように合わせる */
const onFrame = (t) => Math.round(t * 6) / 6;
const flat = (v) => (typeof v === "function" ? v : Array.isArray(v) ? track(v) : () => v);

/** いっしょに泳ぐカメラ。keys は [時刻, カメラの場所, ねらう所, 広さ]。場所は体の中心から [前, 上, 手前（右）] */
const ride = (at, heading, keys, { shake = 0.5, aperture = 0.02 } = {}) => {
  const hand = handheld(keys.map(([t, pos, target, fov]) => ({ t, pos, target, fov })), { shake, aperture });
  return (t) => {
    const c = hand(t), p = at(t), h = heading(t), C = Math.cos(h), S = Math.sin(h);
    const put = ([f, u, s]) => [p[0] + f * C + s * S, p[1] + BODY + u, p[2] - f * S + s * C];
    return { ...c, pos: put(c.pos), target: put(c.target) };
  };
};
/** その場で待っているカメラ。eyes は [時刻, 場所]、lead はねらう所を体の中心から前へずらす長さ、rise は上へずらす長さ */
const watch = (at, heading, { eyes, lead = 0, rise = 0, fov, shake = 0.8, aperture = 0.03 }) => {
  const hand = handheld(eyes.map(([t, pos]) => ({ t, pos, target: [0, 0, 0], fov: 1 })), { shake, aperture }), [L, R, F] = [lead, rise, fov].map(flat);
  return (t) => {
    const c = hand(t), p = at(t), h = heading(t);
    return { ...c, target: [p[0] + L(t) * Math.cos(h) + c.target[0], p[1] + BODY + R(t) + c.target[1], p[2] - L(t) * Math.sin(h) + c.target[2]], fov: F(t) };
  };
};
/** 1ぴきの泳ぎ。mid の時刻に place を通る。数字・[[時刻, 値], ...]・関数のどれでも書ける */
const POSES = { mosasaurus: [mosaPose, { beat: 0.52, power: 1, bank: 0.03, bend: 0, look: 0, jaw: 0.04 }], plesiosaurus: [plesioPose, { beat: 0.5, power: 1, bank: 0.06, look: 0, nod: -1.1, jaw: 0.03 }] };
const swim = (kind, { from, to, mid = from, place, speed, heading = 0, climb = 0, ...acting }) => {
  const [make, base] = POSES[kind], { beat, ...rest } = { ...base, ...acting }, h = flat(heading), c = flat(climb);
  const at = flightPath({ speed, heading: h, climb: c, mid, place, from: from - 1, to: to + 1 });
  return { at, heading: h, pose: make({ at, heading: h, climb: c, beat: (t) => TAU * beat * t + 0.6, ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, flat(v)])) }) };
};
/** カットをつないで、1ぴきの場面にする。shots は [[はじまり, { at, pose, camera, rides }], ...] */
const scene = (b, shots, { ocean, sounds }) => ({
  seconds: b.seconds, cuts: shots.map(([t]) => t), prints: [], apply: applyFly, ocean, sounds,
  pose: cut(...shots.map(([t, s]) => [t, s.pose])), camera: cut(...shots.map(([t, s]) => [t, s.camera])),
  carry: cut(...shots.map(([t, s]) => [t, s.rides ? (u) => s.at(u) : () => undefined])),
});
/** カットごとに場所をかえる魚の群れ。list は [[はじまり, 場所, 向き, 速さ], ...]（場所は、はじまりの時刻のもの） */
const school = (n, size, spread, list) => ({
  n, size, spread, at: cut(...list.map(([t0, [x, y, z], h, v]) => [t0, (t) => [x + v * (t - t0) * Math.cos(h), y, z - v * (t - t0) * Math.sin(h)]])), heading: cut(...list.map(([t0, , h]) => [t0, () => h])),
});
const beats = (from, to, step, gain, sec) => Array.from({ length: Math.max(0, Math.floor((to - from) / step)) }, (_, i) => [from + i * step, gain, sec]);

// ============================================================
// プレシオサウルス：長い首と、4まいのひれ。魚の群れに首をのばして、パクッ
// ============================================================
function plesiosaurus(m, b) {
  const [one, two] = b.acts, [v0, v1] = b.voice, end = b.seconds, kind = "plesiosaurus", SNAP = two.hits[0];
  const NECK = onFrame(mix(v0, v1, 0.19)), FINS = onFrame(mix(v0, v1, 0.42)), HUNT = onFrame(two.from - 0.3), LEAVE = onFrame(b.go);
  // 1：青い海のむこうから、こちらへ泳いできて、ちらっとこちらを見る
  const s1 = swim(kind, { from: 0, to: NECK, mid: one.cry, place: [0, 1.4, 0], speed: 1.15, heading: [[0, -1.0], [one.cry, -0.7], [NECK, -0.35]], climb: [[0, -0.25], [NECK, 0.05]], bank: [[0, 0.05], [one.cry, 0.2], [NECK, 0.1]], look: (t) => -0.55 * hold(t, one.from - 0.9, NECK + 1, 1.1, 1), jaw: (t) => 0.03 + 0.3 * hold(t, one.cry - 0.1, one.cry + 1.0, 0.25, 0.4) });
  s1.camera = watch(s1.at, s1.heading, { eyes: [[0, [2.6, 4.1, 5.0]], [NECK, [3.0, 4.3, 5.0]]], lead: [[0, 0.3], [one.cry, 0.6], [NECK, 0.5]], rise: 0.05, fov: [[0, 30], [one.cry, 37], [NECK, 44]], aperture: 0.014 });
  // 2：首のつけねから頭まで、長い首にそって見ていく
  const s2 = swim(kind, { from: NECK, to: FINS, place: [0, 1.6, 0], speed: 0.9, heading: -0.1, nod: -0.9, look: (t) => -0.35 * ss(t, NECK + 1.2, FINS), power: 0.8 });
  s2.camera = ride(s2.at, s2.heading, [[NECK, [0.5, 0.35, 2.3], [0.35, 0.0, 0], 30], [NECK + 0.5, [0.6, 0.35, 2.3], [0.45, 0.02, 0], 30], [FINS - 0.4, [2.35, 0.55, 1.7], [1.5, 0.34, 0.05], 27], [FINS, [2.45, 0.55, 1.65], [1.55, 0.34, 0.05], 27]], { shake: 0.25, aperture: 0.008 });
  s2.rides = true;
  // 3：下から見上げると、4まいのひれが、鳥のつばさみたい。光のほうへ上がっていく
  const s3 = swim(kind, { from: FINS, to: HUNT, place: [0, 2.6, 0], speed: 1.0, heading: 0.1, climb: [[FINS, 0.05], [HUNT, 0.25]], beat: 0.62, bank: [[FINS, 0], [HUNT, 0.2]], power: 1.15 });
  s3.camera = ride(s3.at, s3.heading, [[FINS, [1.9, -1.9, 1.9], [0.45, 0.25, 0], 56], [mix(FINS, HUNT, 0.5), [0.9, -1.5, 2.9], [0.2, 0, 0], 44], [HUNT, [-1.9, 0.9, 2.9], [0.25, 0, 0], 42]], { shake: 0.5, aperture: 0.01 });
  s3.rides = true;
  // 4：魚の群れに近づいて、首をさっとのばす
  const lunge = (t) => ss(t, SNAP - 0.35, SNAP) * (1 - ss(t, SNAP + 0.3, SNAP + 1.1));
  const s4 = swim(kind, { from: HUNT, to: LEAVE, mid: SNAP, place: [0, 1.5, 0], speed: 1.5, heading: -0.12, nod: (t) => -1.5 + 1.6 * lunge(t), look: (t) => 0.5 * hold(t, HUNT - 1, SNAP, 0.5, 0.3) - 0.5 * lunge(t), jaw: (t) => 0.03 + 0.85 * hold(t, SNAP - 0.5, SNAP + 0.06, 0.35, 0.09) + 0.16 * hold(t, SNAP + 0.35, SNAP + 0.75, 0.15, 0.15), power: (t) => 1 - 0.7 * hold(t, SNAP - 0.5, SNAP + 0.9, 0.3, 0.4) });
  s4.camera = ride(s4.at, s4.heading, [[HUNT, [1.6, 0.45, 4.2], [0.75, 0.15, 0], 36], [SNAP, [2.1, 0.4, 3.0], [1.25, 0.25, 0], 35], [LEAVE, [2.1, 0.4, 3.1], [1.15, 0.22, 0], 35]], { shake: 0.5, aperture: 0.01 });
  s4.rides = true;
  // 5：青い海のむこうへ帰っていく
  const s5 = swim(kind, { from: LEAVE, to: end, place: [0.6, 1.6, 0.6], speed: 1.7, heading: [[LEAVE, 0.75], [end, 1.1]], climb: 0.3, bank: [[LEAVE, -0.25], [end, -0.1]] });
  s5.camera = watch(s5.at, s5.heading, { eyes: [[LEAVE, [-1.4, 4.5, 3.6]], [end, [-1.2, 4.5, 3.4]]], lead: 0.3, rise: 0.1, fov: 34, aperture: 0.012 });
  return scene(b, [[0, s1], [NECK, s2], [FINS, s3], [HUNT, s4], [LEAVE, s5]], {
    ocean: {
      seed: 8, surface: 9.5, center: [0.6, 4, 0.4], room: 6, specks: 1900, keep: [[3, 4.6, 2.4], [0, 0, 3]],
      schools: [
        school(90, 0.16, [1.5, 0.42, 0.7], [[0, [-6, 5.6, -4.6], 0.1, 0.5], [NECK, [-3, 5.4, -3.6], 0.1, 0.5], [FINS, [-2, 7.6, -2.6], 0.2, 0.7], [HUNT, [0.1, 5.2, -0.35], -0.12, 0.95], [LEAVE, [3, 5.4, -5], 0.9, 0.9]]),
        school(34, 0.13, [1.0, 0.25, 0.5], [[0, [2.5, 2.6, -2.6], 0.25, 0.3], [NECK, [2, 3.4, -3.2], 0.25, 0.3], [HUNT, [3, 2.4, -3], 0.2, 0.3]]),
      ],
    },
    sounds: { swish: [...beats(0.4, HUNT, 2, 0.9, 1.3), [SNAP - 0.35, 2.2, 0.6], ...beats(LEAVE, end - 0.8, 1, 1.2)], growl: [[one.cry, 0.16, { hz: 150, sec: 1.1 }]], bubbles: [[one.cry + 0.1, 7, 520], [SNAP, 12, 620]] },
  });
}

// ============================================================
// モササウルス：大きな口と、ずらりとならんだ歯。正面からせまってくる
// ============================================================
function mosasaurus(m, b) {
  const [one, two] = b.acts, [v0, v1] = b.voice, end = b.seconds, kind = "mosasaurus", BITE = two.hits[0];
  const TEETH = onFrame(mix(v0, v1, 0.18)), TAIL = onFrame(mix(v0, v1, 0.46)), KING = onFrame(mix(v0, v1, 0.77)), RUSH = onFrame(two.from - 0.3), LEAVE = onFrame(b.go);
  // 1：暗い海のおくから、大きなかげがあらわれて、うなる
  const s1 = swim(kind, { from: 0, to: TEETH, mid: one.cry, place: [0, 3.0, 0], speed: 2.5, heading: [[0, -0.95], [one.cry, -0.72], [TEETH, -0.3]], climb: [[0, -0.2], [TEETH, 0.1]], bank: [[0, 0.03], [one.cry, 0.14], [TEETH, 0.1]], look: (t) => -0.3 * hold(t, one.from - 1, TEETH + 1, 1, 1), bend: [[0, 0], [one.cry, 0.3], [TEETH, 0.4]], jaw: (t) => 0.05 + 0.75 * hold(t, one.cry - 0.2, one.cry + 2.0, 0.5, 0.6) });
  s1.camera = watch(s1.at, s1.heading, { eyes: [[0, [7.2, 4.6, 11.6]], [TEETH, [8.6, 5.0, 12.0]]], lead: [[0, 0], [one.cry, 1.3], [TEETH, 1.2]], rise: 0.1, fov: [[0, 30], [one.cry, 36], [TEETH, 46]], shake: 1, aperture: 0.03 });
  // 2：大きな口にそって、するどい歯を見ていく
  const s2 = swim(kind, { from: TEETH, to: TAIL, place: [0, 3.2, 0], speed: 1.6, heading: -0.1, look: -0.1, power: 0.7, jaw: (t) => 0.1 + 0.5 * hold(t, TEETH + 0.3, TAIL + 1, 1.1, 1) + 0.03 * Math.sin(TAU * 0.3 * t) });
  s2.camera = ride(s2.at, s2.heading, [[TEETH, [3.3, 0.35, 3.9], [3.5, 0.05, 0.2], 27], [TAIL, [6.6, -0.05, 2.9], [4.0, -0.15, 0.1], 29]], { shake: 0.4, aperture: 0.014 });
  s2.rides = true;
  // 3：うしろから、大きくゆれるしっぽ
  const s3 = swim(kind, { from: TAIL, to: KING, place: [0, 3.6, 0], speed: 2.6, heading: 0.1, beat: 0.6, power: 1.2 });
  s3.camera = ride(s3.at, s3.heading, [[TAIL, [-10.2, 0.9, 3.0], [-4.4, -0.2, 0], 46], [KING, [-7.4, 1.9, 5.6], [-1.2, 0, 0], 50]], { shake: 0.7, aperture: 0.02 });
  s3.rides = true;
  // 4：海の底から見上げる、王さまのすがた
  const s4 = swim(kind, { from: KING, to: RUSH, mid: mix(KING, RUSH, 0.5), place: [0, 5.6, 0], speed: 2.6, heading: -0.25, bank: 0.1 });
  s4.camera = watch(s4.at, s4.heading, { eyes: [[KING, [3.0, 1.9, 7.4]], [RUSH, [3.6, 1.9, 7.0]]], lead: -0.6, rise: -0.2, fov: 62, shake: 0.9, aperture: 0.015 });
  // 5：正面から、口を開けてせまってくる
  const s5 = swim(kind, { from: RUSH, to: LEAVE, mid: BITE, place: [0, 3.0, 0], speed: 4.6, heading: [[RUSH, -1.5], [BITE - 0.5, -1.5], [LEAVE, -1.2]], climb: [[RUSH, -0.2], [BITE, 0.1], [LEAVE, 0.8]], beat: 0.85, power: 1.1, bank: [[BITE - 0.4, 0], [LEAVE, 0.3]], jaw: (t) => 0.06 + 0.94 * hold(t, two.cry - 0.1, BITE + 0.1, 0.9, 0.14) });
  s5.camera = watch(s5.at, s5.heading, { eyes: [[RUSH, [-0.8, 5.3, 6.5]], [LEAVE, [-1.0, 5.0, 7.0]]], lead: 3.4, rise: [[RUSH, 0], [BITE, 0], [LEAVE, 0.1]], fov: [[RUSH, 20], [BITE - 0.8, 31], [BITE, 46], [LEAVE, 62]], shake: 1.4, aperture: 0.015 });
  // 6：しっぽを大きく振って、暗い海へ帰っていく
  const s6 = swim(kind, { from: LEAVE, to: end, place: [2.5, 3.4, 0], speed: 3.6, heading: [[LEAVE, 0.7], [end, 1.05]], climb: 0.1, beat: 0.7, power: 1.2, bank: -0.12 });
  s6.camera = watch(s6.at, s6.heading, { eyes: [[LEAVE, [-5.5, 7.4, 8.5]], [end, [-5.2, 7.5, 8.2]]], lead: 0, rise: 0.2, fov: 40, aperture: 0.02 });
  return scene(b, [[0, s1], [TEETH, s2], [TAIL, s3], [KING, s4], [RUSH, s5], [LEAVE, s6]], {
    ocean: {
      surface: 15, center: [1, 5.5, 2], room: 11, keep: [[8, 11, 5], [0, 0, 4], [3, 7, 4], [-0.7, 9, 4]],
      schools: [
        school(130, 0.34, [3.2, 0.9, 1.5], [[0, [-2, 8.2, -9], -0.3, 0.9], [TEETH, [-4, 8.5, -9], 0.2, 0.9], [TAIL, [9, 8.4, -5], 0.15, 1.5], [KING, [-5, 11, -5], 0.1, 1], [RUSH, [-6, 8.4, -5], -0.5, 1.4], [LEAVE, [9, 8.4, -11], 0.9, 1.6]]),
        school(46, 0.3, [1.9, 0.5, 0.9], [[0, [7, 3.2, 2], 0.3, 0.7], [TEETH, [9, 4, -8], 0.2, 0.5], [KING, [4, 9, -4], 0.2, 0.8], [RUSH, [6, 4, -3], 0.3, 0.9]]),
      ],
    },
    sounds: { swish: [...beats(0.3, RUSH, 0.96, 1.4), ...beats(RUSH, end - 0.6, 0.6, 1.7)], growl: [[one.cry, 0.5, { hz: 46, sec: 2.2 }], [two.cry, 0.55, { hz: 52, sec: 1.9 }]], bubbles: [[one.cry + 0.1, 16, 300], [BITE, 22, 340]] },
  });
}

/** 2ひきがいっしょに出る場面にする。mosa と plesio は swim の結果 */
const pair = (m, b, mosa, plesio, { camera, carry, center, radius = 10, ocean, sounds = {} }) => ({
  seconds: b.seconds, cuts: [0], prints: [], camera, carry, ocean, sounds,
  actors: [{ m: m.cast.mosasaurus, pose: mosa.pose, apply: applyFly }, { m: m.cast.plesiosaurus, pose: plesio.pose, apply: applyFly }],
  focus: () => ({ center: new THREE.Vector3(...center), radius, depth: 50 }),
});

// ============================================================
// オープニング：明るい水面から、海の底へもぐっていく。題名は画面の上の半分に出るので、体は下の半分に
// ============================================================
function opening(m, b) {
  const to = b.seconds;
  const plesio = swim("plesiosaurus", { from: 0, to, mid: 5.2, place: [0.4, 0.6, 3.6], speed: 1.25, heading: [[0, -0.12], [to, 0.12]], climb: 0.04, look: (t) => -0.45 * hold(t, 4, 8, 1, 1.2) });
  const mosa = swim("mosasaurus", { from: 0, to, mid: 8.4, place: [0.5, 1.6, -5.5], speed: 2.3, heading: [[0, Math.PI + 0.22], [to, Math.PI + 0.02]], climb: -0.03, jaw: (t) => 0.05 + 0.4 * hold(t, 8, 10.4, 0.7, 0.7) });
  const camera = handheld([
    { t: 0, pos: [0, 13.2, 15], target: [0, 15.2, 0], fov: 46 },
    { t: 1.0, pos: [0, 12.2, 15], target: [0, 13.2, 0], fov: 46 },
    { t: 4.6, pos: [0, 4.9, 13.4], target: [0, 6.0, 0], fov: 40 },
    { t: to, pos: [0.2, 4.4, 12.0], target: [0, 5.9, 0], fov: 39 },
  ], { shake: 0.9, aperture: 0.02 });
  return pair(m, b, mosa, plesio, {
    camera, center: [0, 4, -1], radius: 11,
    ocean: { surface: 15, center: [0, 6, 4], room: 11, keep: [[0, 8, 6], [0, 2, 4]], schools: [school(120, 0.24, [2.6, 0.7, 1.2], [[0, [-7, 6.4, -1], 0.05, 1.3]]), school(60, 0.2, [1.5, 0.4, 0.8], [[0, [6, 2.0, 4], Math.PI - 0.1, 0.7]])] },
    sounds: { swish: [[0.1, 2.6, 2.2], ...beats(3, to - 1, 1.3, 0.9, 1.2)], growl: [[8.2, 0.22, { hz: 44, sec: 2.2 }]], bubbles: [[0.2, 26, 420], [1.6, 14, 360], [8.4, 10, 300]] },
  });
}

// ============================================================
// 大きさくらべ：同じ遠さにならんで泳ぐ（カメラからの遠さが同じなので、見えている大きさのちがいは本当の大きさのちがい）
// ============================================================
function meet(m, b) {
  const to = b.seconds, speed = 1.9;
  const plesio = swim("plesiosaurus", { from: 0, to, place: [0, 6.0, 0], speed, beat: 0.62, look: (t) => 0.4 * hold(t, 2.4, 5.5, 0.9, 1) - 0.4 * hold(t, 6.5, 10, 1, 1) });
  const mosa = swim("mosasaurus", { from: 0, to, place: [0, 2.9, 0], speed, jaw: (t) => 0.05 + 0.35 * hold(t, 7.6, 9.6, 0.6, 0.6) });
  // モササウルスは、左からおくれて入ってきて、ならぶ
  const late = (t) => -15 * (1 - ss(t, -0.6, 2.6)), own = mosa.pose;
  mosa.pose = (t) => { const p = own(t); return { ...p, x: p.x + late(t) }; };
  const camera = ride(plesio.at, plesio.heading, [[0, [0.2, -1.2, 15.4], [-0.9, -1.5, 0], 32], [to, [-0.9, -1.2, 14.8], [-0.9, -1.5, 0], 32]], { shake: 0.6, aperture: 0.015 });
  return pair(m, b, mosa, plesio, {
    camera, carry: (t) => plesio.at(t), center: [speed * to * 0.5, 7, 0], radius: 17,
    ocean: { surface: 16, center: [speed * to * 0.5, 6, 5], room: 14, specks: 3200, keep: [[2, 11, 6], [10, 11, 6], [18, 11, 6]], schools: [school(110, 0.3, [3, 0.8, 1.3], [[0, [8, 5.2, -6], 0.05, 1.1]])] },
    sounds: { swish: beats(0.4, to - 1, 0.96, 1.2), growl: [[7.8, 0.2, { hz: 46, sec: 1.8 }]], bubbles: [[7.9, 10, 320]] },
  });
}

// ============================================================
// エンディング：2ひきがならんで、こちらへ泳いでくる。1ぴきずつ鳴いて「またね」。体は下の半分に
// ============================================================
function ending(m, b) {
  const to = b.seconds, P = b.acts.plesiosaurus, M = b.acts.mosasaurus, speed = 1.5;
  const mosa = swim("mosasaurus", { from: 0, to, place: [0, 2.6, 0], speed, heading: -0.55, climb: 0.08, look: (t) => -0.25 - 0.1 * hold(t, M - 0.5, to + 1, 0.8, 1), bend: 0.2, jaw: (t) => 0.05 + 0.75 * hold(t, M - 0.1, M + 1.9, 0.45, 0.6) });
  const plesio = swim("plesiosaurus", { from: 0, to, place: [4.9, 2.0, 5.8], speed, heading: -0.5, climb: 0.08, look: (t) => -0.35 - 0.25 * hold(t, P - 0.6, P + 1.6, 0.5, 0.6), jaw: (t) => 0.03 + 0.6 * hold(t, P, P + 1.0, 0.2, 0.4) });
  const camera = ride(mosa.at, mosa.heading, [[0, [10.6, 0.5, 9.4], [3.6, 1.7, 0.6], 38], [to, [11.8, 0.3, 10.6], [3.4, 2.2, 0.6], 39]], { shake: 0.7, aperture: 0.015 });
  return pair(m, b, mosa, plesio, {
    camera, carry: (t) => mosa.at(t), center: [speed * to * 0.42, 5.5, 5], radius: 16,
    ocean: { surface: 13.5, center: [8, 6, 9], room: 13, specks: 3000, keep: [[9, 12, 6], [14, 16, 7], [4, 4, 5], [18, 20, 6]], schools: [school(120, 0.26, [2.8, 0.7, 1.2], [[0, [0, 7.4, -6], -0.35, 1.3]]), school(50, 0.2, [1.5, 0.4, 0.8], [[0, [11, 3.2, 3], -0.4, 1.0]])] },
    sounds: { swish: beats(0.4, to - 1, 0.96, 1.1), growl: [[P, 0.24, { hz: 150, sec: 1.1 }], [M, 0.5, { hz: 46, sec: 2.2 }]], bubbles: [[P + 0.1, 8, 520], [M + 0.1, 18, 300]] },
  });
}

// ============================================================
// サムネイル：口を開けてせまるモササウルスと、プレシオサウルス。1枚だけの映像として描く
// ============================================================
function thumbnail(m, b) {
  const mosa = swim("mosasaurus", { from: 0, to: 1, place: [0, 2.6, 0], speed: 0.5, heading: -0.95, look: -0.05, jaw: 0.95, bank: 0.12, bend: 0.5 });
  const plesio = swim("plesiosaurus", { from: 0, to: 1, place: [-1.2, 1.3, 5.0], speed: 0.3, heading: 0.15, nod: -0.6, look: -0.5, bank: 0.3 });
  const camera = () => ({ pos: [3.4, 4.3, 10.4], target: [0.9, 7.2, 0], fov: 41, aperture: 0.012 });
  return pair(m, b, mosa, plesio, { camera, center: [0, 5, 2], radius: 9, ocean: { surface: 14, center: [1, 5, 3], room: 9, keep: [[3, 9, 7]], schools: [school(120, 0.28, [3.5, 0.7, 1.2], [[0, [-4, 5.2, -5], 0.2, 0.5]])] } });
}

export const isSea = (episode) => episode === "episode3";
export const SEA_DINOS = { plesiosaurus, mosasaurus };
export const SEA_GROUPS = { opening, meet, ending, thumbnail };
