// だい1わの、恐竜がみんなそろう映像：オープニング・エンディング・サムネイル。広い野原に、5ひきをいっしょに置く。
// 時間は src/data/timeline.ts が決める。b は秒に直したもの：
// { seconds, voice: [はじめ, 終わり], arrive: みんなが止まる, acts: { 恐竜: 自分の動きをして鳴きはじめる時刻 }, cries: なき声があるか }
// 返すのは films.js の場面と同じ形で、pose と apply の代わりに actors（[{ m, pose(t), apply }, ...]）を持つ。
import * as THREE from "three";
import { trexMotion } from "./clip.js";
import { brachioPose, flightPath, flyPose, stegoPose, trikePose } from "./clips.js";
import { applyQuad, handheld, hold, planWalk, ss, TAU, thud, track } from "./motion.js";
import { applyFly, applyPose, restBall } from "./rig.js";
import { isSea, SEA_GROUPS } from "./sea-films.js";
import { bout, RING } from "./sumo.js";

const NEVER = 1e4; // 起こらない動きの時刻
const cryJaw = (s, long) => track([[s - 0.06, 0], [s + 0.16, 0.8], [s + 0.4 * long, 1], [s + 0.8 * long, 0.75], [s + long + 0.1, 0]]);

/** 体の座標（前が x、右が z）で作った動きを、野原の spot（[x, z, 向き]。向きは 0 で画面の右、＋で奥へ回る）に置く */
const place = ([x0, z0, yaw]) => {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (x, z = 0) => [x0 + c * x + s * z, z0 - s * x + c * z];
  return { at, put: (p) => { const [x, z] = at(p.x, p.z ?? 0); return { ...p, x, z, heading: yaw + (p.heading ?? 0) }; } };
};

/**
 * 歩く恐竜を1ぴき作る。kind ごとに、歩き方は本編の場面と同じ。stop は止まる時刻（0 より前なら、はじめから立っている）。
 * act は鳴きながら自分の動きをする時刻、look は頭をこちらへ向ける量
 */
const WALKS = {
  triceratops: { stride: 1.3, stance: 0.66, cycle: 1.4 },
  stegosaurus: { stride: 1.05, stance: 0.67, cycle: 1.55 },
  brachiosaurus: { stride: 1.9, stance: 0.71, cycle: 2.9 },
};
function walker(kind, m, spot, { stop, act = NEVER, look, to, reach }) {
  const spotted = place(spot), lead = [spotted.at(-26), spotted.at(5)].flat();
  if (kind === "trex") {
    const { steps, pose } = trexMotion({ walk: { slow: stop - 1.1, stop, end: 0.56, x: 0 }, from: -3, to, look, roars: act < NEVER ? [{ inhale: act - 0.49, open: act - 0.04, close: act + 1.51 }] : [] });
    return {
      m, apply: applyPose, pose: (t) => spotted.put(pose(m, t)), lane: [...lead, 2.1],
      landings: steps.map((s) => s.t), gain: 0.85, prints: steps.map((s) => spotted.at(s.x + restBall(m, s.tag)[0], s.tag === "R" ? 0.42 : -0.42)),
    };
  }
  const plan = planWalk(m, { ...WALKS[kind], slow: stop - 1.3, stop, x: 0 }), { fore, hind } = plan.landings;
  let pose;
  if (kind === "triceratops") {
    const last = plan.steps.RF[plan.steps.RF.length - 1];
    if (act < NEVER) plan.steps.RF.push({ t0: act - 0.5, t1: act - 0.1, from: last.to, to: last.to + 0.34 }); // ふんばる
    pose = trikePose(m, plan, { butts: act < NEVER ? [act + 0.25] : [], aims: act < NEVER ? [[act - 0.8, act + 1.5, 0.7, 0.9]] : [], look, jaw: cryJaw(act + 0.25, 1.35) });
  } else if (kind === "stegosaurus") pose = stegoPose(m, plan, { bouts: act < NEVER ? [{ from: act - 0.1, to: act + 3, up: 0.6, down: 0.9 }] : [], look, jaw: cryJaw(act, 0.7) });
  else pose = brachioPose(m, plan, { bite: NEVER, chew: [NEVER, NEVER + 1], open: () => 0, reach, look, jaw: cryJaw(act, 2) });
  return { m, apply: applyQuad, pose: (t) => spotted.put(pose(t)), lane: [...lead, kind === "brachiosaurus" ? 3 : 1.9], landings: [...fore, ...hind], gain: { triceratops: 0.4, stegosaurus: 0.3, brachiosaurus: 0.7 }[kind], prints: plan.prints.map(([x, z]) => spotted.at(x, z)) };
}

/** みんなをまとめて、場面の形にする。clear は、顔が草でかくれないように、草を生やさない帯 [x0, z0, x1, z1, 半分の幅] */
function together(m, b, walkers, flyer, { camera, center, radius, plain, front = [], clear = [], roars = [], sounds }) {
  const all = Object.values(walkers);
  return {
    seconds: b.seconds, cuts: [0], cutView: { front, logs: [] }, camera,
    actors: [...all, ...(flyer ? [flyer] : [])], prints: all.flatMap((a) => a.prints).filter(([x, z]) => Math.hypot(x, z) < 26),
    plain: { lanes: [...all.map((a) => a.lane), ...clear], ...plain }, focus: () => ({ center: new THREE.Vector3(...center), radius, depth: 60 }),
    sounds: { steps: all.map((a) => [a.landings, 0.6 * a.gain]), roars, ...sounds },
  };
}
const PLAIN = { flat: 20, grove: [98, 160], trees: 330, volcano: [-135, -290, 98, 200] };

// ============================================================
// オープニング：朝の野原に、みんなが歩いて集まってくる。題名は画面の上の半分に出るので、体は下の半分に
// ============================================================
function opening(m, b) {
  const { cast } = m, A = b.arrive, to = b.seconds;
  const look = (a, k, s) => (t) => 0.2 + k * ss(t, a - 2.6, a + 0.3) + 0.06 * Math.sin(TAU * 0.15 * t + s);
  const walkers = {
    trex: walker("trex", cast.trex, [-8.2, 3.2, -0.3], { stop: A, to, look: look(A, 0.6, 0) }),
    triceratops: walker("triceratops", cast.triceratops, [-0.5, 5.4, -0.32], { stop: A - 0.5, to, look: look(A, 0.5, 1) }),
    stegosaurus: walker("stegosaurus", cast.stegosaurus, [9.7, 2.6, -0.34], { stop: A - 0.2, to, look: look(A, 0.5, 2) }),
    brachiosaurus: walker("brachiosaurus", cast.brachiosaurus, [11.9, -12, -0.16], { stop: A + 0.3, to, look: look(A, 0.5, 3), reach: track([[0, 0.1], [A - 1, 0.25], [A + 1.5, 0.75]]) }),
  };
  // プテラノドンは、題名の右の空を、遠くからこちらへ飛んでくる
  const heading = track([[-1, -2.02], [to + 1, -2.1]]), climb = track([[-1, -2.9], [to + 1, -2.3]]);
  const at = flightPath({ speed: 6.4, heading, climb, mid: to, place: [13.4, 11.6, 0], from: -1, to: to + 1 });
  const fly = flyPose({ at, heading, climb: (t) => 0.4 * climb(t), power: (t) => 1 - hold(t, 2.4, 5.2, 0.7, 0.7) - hold(t, A + 0.4, to + 2, 0.7, 0.6), bank: (t) => 0.12 * Math.sin(TAU * 0.19 * t), look: () => 0 });
  const land = Object.values(walkers).flatMap((a) => a.landings), jolt = (t) => 0.004 * thud(land, t, 7, 8);
  const camera = handheld([
    { t: 0, pos: [-3.5, 1.5, 26.5], target: [-1.2, 7.3, 0], fov: 40 },
    { t: to, pos: [0.6, 1.8, 25.4], target: [0.4, 7.4, 0], fov: 40 },
  ], { jolt, aperture: 0.03 });
  return together(m, b, walkers, { m: cast.pteranodon, pose: fly, apply: applyFly }, { camera, center: [0.5, 4.5, -2], radius: 21, plain: PLAIN, front: [[-0.62, 6, 0.8], [0.7, 6.5, 0.9]] });
}

// ============================================================
// エンディング：夕日の野原に、みんなならんで「またね」。1ぴきずつ、自分の動きをして鳴く
// ============================================================
function ending(m, b) {
  const { cast } = m, to = b.seconds, S = b.acts, still = { stop: -4, to };
  /** 体のゆれ（s はずらす量）と、こちらを向く量 k */
  const look = (k, s) => (t) => k * (1 + 0.12 * Math.sin(TAU * 0.13 * t + s));
  const walkers = {
    trex: walker("trex", cast.trex, [-8.0, 2.2, -0.42], { ...still, act: S.trex, look: look(0.7, 0) }),
    triceratops: walker("triceratops", cast.triceratops, [-0.6, 5.2, -0.62], { ...still, act: S.triceratops, look: look(0.45, 1) }),
    stegosaurus: walker("stegosaurus", cast.stegosaurus, [10.6, 3.6, Math.PI + 0.5], { ...still, act: S.stegosaurus, look: look(-0.6, 2) }),
    brachiosaurus: walker("brachiosaurus", cast.brachiosaurus, [8.6, -11, -0.3], { ...still, act: S.brachiosaurus, look: look(0.7, 3), reach: track([[S.brachiosaurus - 0.7, 0.3], [S.brachiosaurus + 0.5, 0.95], [S.brachiosaurus + 2.2, 0.9], [S.brachiosaurus + 4, 0.55]]) }),
  };
  // プテラノドンは、題名の左の空を、ゆっくり回る
  const heading = (t) => 0.9 - 1.05 * t, climb = (t) => 0.5 * Math.sin(0.9 * t);
  const at = flightPath({ speed: 4.4, heading, climb, mid: 0, place: [-21.2, 11, -12], from: -1, to: to + 1 });
  const fly = flyPose({ at, heading, climb, power: (t) => 0.5 + 0.5 * Math.sin(TAU * 0.16 * t), bank: () => 0.32, look: () => -0.12, jaw: (t) => 0.12 * hold(t, S.pteranodon, S.pteranodon + 0.8, 0.12, 0.25) });
  const camera = handheld([
    { t: 0, pos: [1.2, 1.7, 23.5], target: [0.6, 6.6, 0], fov: 40 },
    { t: to, pos: [-0.6, 2.2, 27.5], target: [0.2, 7.9, 0], fov: 40 },
  ], { aperture: 0.03 });
  return together(m, b, walkers, { m: cast.pteranodon, pose: fly, apply: applyFly }, {
    camera, center: [0.5, 4.5, -2], radius: 21, plain: PLAIN, front: [[-0.7, 6, 0.8], [0.62, 6.5, 0.9]], clear: [[8.6, 4.8, 5.8, 12, 1.1]],
    roars: b.cries ? [S.trex] : [], sounds: { whoosh: [[S.triceratops + 0.25, 0.4], [S.stegosaurus + 0.5, 0.3], [S.stegosaurus + 1.1, 0.35]] },
  });
}

// ============================================================
// サムネイル：手前で大きくほえるティラノサウルスと、うしろの4ひき。1枚だけの映像として描く
// ============================================================
function thumbnail(m, b) {
  const { cast } = m, still = { stop: -4, to: 1 }, look = (k) => () => k;
  const walkers = {
    trex: walker("trex", cast.trex, [-4.3, 5.2, -0.5], { ...still, act: -0.6, look: look(0.5) }),
    triceratops: walker("triceratops", cast.triceratops, [3.0, 1.0, -0.95], { ...still, look: look(0.5) }),
    stegosaurus: walker("stegosaurus", cast.stegosaurus, [-3.5, -8.5, -0.35], { ...still, look: look(0.6) }),
    brachiosaurus: walker("brachiosaurus", cast.brachiosaurus, [8.2, -14, -0.3], { ...still, look: look(0.7), reach: () => 0.3 }),
  };
  const heading = () => -2.3, at = (t) => [1.7 + t, 3.4, -7], climb = () => 0;
  const fly = flyPose({ at, heading, climb, power: () => 0, bank: () => -0.25, look: () => 0.1 });
  const camera = () => ({ pos: [0.4, 0.9, 17.5], target: [0.4, 5, 0], fov: 38, aperture: 0.03 });
  return together(m, b, walkers, { m: cast.pteranodon, pose: fly, apply: applyFly }, { camera, center: [1, 4.5, -2], radius: 19, plain: PLAIN, clear: [[-2, -7, -0.6, 8, 1.3]] });
}

// ============================================================
// だい2わ（おすもう）：まわしをつけた2ひきが、土俵の上にいる。題名は画面の上の半分に出るので、体は下の半分に
// ============================================================
const DOHYO = { ...PLAIN, ring: RING };
const AROUND = [[-13, 0, 13, 0, 7], [-9, 14, 9, 14, 9]]; // 土俵とカメラのあいだには、草を生やさない
const sumoPair = (m, trex, trike) => ({ trex: walker("trex", m.cast.trex, ...trex), triceratops: walker("triceratops", m.cast.triceratops, ...trike) });

/** 朝：東と西から土俵に上がって、こちらを向く */
function sumoOpening(m, b) {
  const to = b.seconds, A = Math.min(b.arrive, 4.2);
  // 止まったら、おたがいをちらっと見てから、こちらを向く
  const look = (k, s) => (t) => k * (0.25 + 0.75 * ss(t, A - 1.6, A + 0.3) - 0.8 * hold(t, A + 1.2, A + 3.2, 0.7, 0.8)) + 0.05 * Math.sin(TAU * 0.15 * t + s);
  const walkers = sumoPair(m, [[-5.5, 1.6, -0.36], { stop: A, to, look: look(0.75, 0) }], [[5.3, 2.0, Math.PI + 0.42], { stop: A - 0.2, to, look: look(-0.6, 1) }]);
  const land = Object.values(walkers).flatMap((a) => a.landings), jolt = (t) => 0.004 * thud(land, t, 7, 8);
  const camera = handheld([
    { t: 0, pos: [-2.4, 4.6, 26], target: [-0.3, 5.9, 0], fov: 38 },
    { t: to, pos: [0.4, 2.6, 21.5], target: [0, 5.6, 0], fov: 38 },
  ], { jolt, aperture: 0.03 });
  return together(m, b, walkers, undefined, { camera, center: [0, 2.4, 0], radius: 14, plain: DOHYO, clear: AROUND });
}

/** 夕方：なかよくならんで「またね」。1ぴきずつ、自分の動きをして鳴く */
function sumoEnding(m, b) {
  const to = b.seconds, S = b.acts, still = { stop: -4, to }, look = (k, s) => (t) => k * (1 + 0.12 * Math.sin(TAU * 0.13 * t + s));
  const walkers = sumoPair(m, [[-4.9, 0.6, -0.5], { ...still, act: S.trex, look: look(0.7, 0) }], [[4.9, 1.4, Math.PI + 0.58], { ...still, act: S.triceratops, look: look(-0.45, 1) }]);
  const camera = handheld([
    { t: 0, pos: [1.0, 1.9, 20.5], target: [0.2, 5.4, 0], fov: 38 },
    { t: to, pos: [-0.5, 3.4, 24], target: [0, 5.9, 0], fov: 38 },
  ], { aperture: 0.03 });
  return together(m, b, walkers, undefined, {
    camera, center: [0, 2.4, 0], radius: 14, plain: DOHYO, clear: AROUND,
    roars: b.cries ? [S.trex] : [], sounds: { whoosh: [[S.triceratops + 0.25, 0.4]] },
  });
}

/** サムネイル：「VS」をはさんで向き合う。東はほえて、西は角をかまえる */
function sumoThumbnail(m, b) {
  const still = { stop: -4, to: 1 };
  const walkers = sumoPair(m, [[-6.4, 1.2, -0.34], { ...still, act: -0.6, look: () => 0.3 }], [[6.3, 1.6, Math.PI + 0.42], { ...still, look: () => -0.35 }]);
  const camera = () => ({ pos: [0, 1.5, 16.5], target: [0, 4.6, 0], fov: 40, aperture: 0.03 });
  return together(m, b, walkers, undefined, { camera, center: [0, 2.4, 0], radius: 14, plain: DOHYO, clear: AROUND });
}

/** 何びきもいっしょに出る映像：だい1わのオープニング・エンディング・サムネイルと、だい2わの取組（sumo.js） */
export const GROUPS = { opening, ending, thumbnail, bout };
/** おすもうの回（だい2わ）では、みんなの映像が土俵の上になり、どの場面でもまわしをつける */
const SUMO = { opening: sumoOpening, ending: sumoEnding, thumbnail: sumoThumbnail };
export const isSumo = (episode) => episode === "episode2";
/** その回の、みんなの映像。なければ undefined（恐竜1ぴきの場面） */
export const groupOf = (episode, part) => (isSea(episode) ? SEA_GROUPS[part] : (isSumo(episode) && SUMO[part]) || GROUPS[part]);
/** その映像に出る恐竜 */
export const castOf = (part, episode) => (isSea(episode) ? (SEA_GROUPS[part] ? ["mosasaurus", "plesiosaurus"] : [part]) : part === "bout" || (isSumo(episode) && SUMO[part]) ? ["trex", "triceratops"] : GROUPS[part] ? ["trex", "triceratops", "brachiosaurus", "stegosaurus", "pteranodon"] : [part]);
