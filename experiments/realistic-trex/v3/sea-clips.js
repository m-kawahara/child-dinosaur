// 海のは虫類の泳ぎと、その映像。どれも { seconds, pose(t), camera(t), ocean } を返す（ocean は ocean.js の buildOcean にわたす）。
import { flightPath } from "./clips.js";
import { handheld, hold, TAU, track } from "./motion.js";
import { applyFly } from "./rig.js";

/** 泳ぐ体を追いかけるカメラ。eyes は [時刻, 場所]、lead はねらう所を体の中心から前へずらす長さ、fov は写す広さ */
const follow = ({ at, heading, eyes, lead, rise, fov, shake, aperture }) => {
  const hand = handheld(eyes.map(([t, pos]) => ({ t, pos, target: [0, 0, 0], fov: 1 })), { shake, aperture });
  return (t) => {
    const c = hand(t), near = [-0.5, -0.3, -0.1, 0.1, 0.3].map((d) => at(t + d)), h = heading(t), k = lead(t), y = rise(t);
    const mid = [0, 1, 2].map((i) => near.reduce((a, q) => a + q[i], 0) / near.length);
    return { ...c, target: [mid[0] + k * Math.cos(h) + c.target[0], mid[1] + 3.2 + y + c.target[1], mid[2] - k * Math.sin(h) + c.target[2]], fov: fov(t) };
  };
};
const SIDES = [["R", 1], ["L", -1]];

/**
 * モササウルス：しっぽを左右に振って進む。波は胸から尾びれへ、だんだん大きくなりながら伝わる。手足のひれは、かじとり。
 * beat はしっぽを振る位相、power は振る大きさ、bank はかたむき、bend は曲がる向きへの体の反り、look は首を向ける量、jaw は口の開き
 */
export function mosaPose({ at, heading, climb, beat, power, bank, bend, look, jaw }) {
  const wave = [["spine2", 0.012, -0.4], ["spine1", 0.018, 0], ["hips", 0, 0], ["tail1", 0.1, 0.75], ["tail2", 0.15, 1.2], ["tail3", 0.19, 1.7], ["tail4", 0.22, 2.2], ["tail5", 0.25, 2.75], ["tail6", 0.27, 3.35]];
  return (t) => {
    const w = beat(t), p = power(t), b = bend(t), l = look(t), [x, y, z] = at(t), turn = {};
    for (const [n, a, lag] of wave) turn[n] = [0, p * a * Math.sin(w - lag) + (n.startsWith("tail") ? -0.55 : 0.5) * b * 0.16];
    turn.hips = [0.07 * climb(t), 0.035 * p * Math.sin(w + 0.5), bank(t)];
    // 頭は、体のゆれを打ち消して、まっすぐ前を見る
    const calm = -0.022 * p * Math.sin(w + 0.3);
    for (const [n, k] of [["neck1", 0.28], ["neck2", 0.28], ["neck3", 0.24], ["head", 0.3]]) turn[n] = [0.1 * k * jaw(t), calm * k + k * l, -0.12 * bank(t)];
    for (const [tag, s] of SIDES) {
      const ease = 0.07 * Math.sin(0.5 * w + 0.8 * s), steer = 0.5 * bank(t) * s;
      turn[`fore.${tag}`] = [0.1 * ease - 0.3 * steer, s * 0.12, s * (0.12 + ease + 0.3 * steer)];
      turn[`foreTip.${tag}`] = [0, 0, s * (0.06 + 0.8 * 0.07 * Math.sin(0.5 * w + 0.8 * s - 0.7))];
      turn[`hind.${tag}`] = [0, s * 0.08, s * (0.1 + 0.07 * Math.sin(0.5 * w - 1.2 + s))];
      turn[`hindTip.${tag}`] = [0, 0, s * 0.06 * Math.sin(0.5 * w - 2 + s)];
    }
    return { x, y, z, heading: heading(t), pose: { turn, jaw: jaw(t) }, focus: [x - 1.1 * Math.cos(heading(t)), y + 3.1, z + 1.1 * Math.sin(heading(t))], radius: 7.4 };
  };
}
function mosasaurus() {
  const MID = 4.4, UP = 3.3;
  const heading = track([[0, -0.12], [3, -0.24], [6, -0.62], [9, -0.95]]), climb = track([[0, -0.3], [3, -0.12], [5, 0.1], [9, 0.35]]);
  const at = flightPath({ speed: 2.5, heading, climb, mid: MID, place: [0, UP, 0], to: 9.5 });
  const bank = track([[0, 0.04], [2.5, 0.05], [5, 0.24], [9, 0.3]]);
  const pose = mosaPose({
    at, heading, climb, bank, beat: (t) => TAU * 0.52 * t + 0.6, power: () => 1, bend: track([[0, 0], [3, 0.1], [6, -0.7], [9, -0.8]]),
    look: (t) => -0.3 * hold(t, 2.4, 7.4, 1.4, 1.2), jaw: (t) => 0.05 + 0.44 * hold(t, 2.9, 5.3, 0.75, 0.7),
  });
  const camera = follow({
    at, heading, eyes: [[0, [3.4, 5.0, 12.6]], [4.4, [4.6, 5.1, 12.0]], [8.5, [6.4, 5.4, 11.4]]], lead: track([[0, 0.2], [4, 0.6], [6, 1.6], [8.5, 1.0]]), rise: track([[0, -0.3], [4, -0.35], [8.5, 0.1]]),
    fov: track([[0, 33], [4.4, 34], [8.5, 38]]), shake: 1.1, aperture: 0.035,
  });
  const school = (x0, y, z0, h, v) => ({ at: (t) => [x0 + v * t * Math.cos(h), y, z0 - v * t * Math.sin(h)], heading: () => h });
  return {
    seconds: 8, prints: [], pose, camera, apply: applyFly,
    ocean: { surface: 15, center: [2, 5.5, 1], room: 11, keep: [[8.8, 8.2, 5]], schools: [{ ...school(-9, 8.4, -13, 0.15, 0.9), n: 130, size: 0.34, spread: [3.4, 0.9, 1.5] }, { ...school(3, 3.4, -9, 0.3, 0.7), n: 46, size: 0.3, spread: [1.9, 0.5, 0.9] }] },
  };
}

/**
 * プレシオサウルス：4まいのひれで、水の中を飛ぶように泳ぐ。前のひれが打ちおろしたあと、少しおくれて後ろのひれが続く。
 * power はひれを打つ大きさ（0 で、ひれを広げてすべるように進む）、look は首を向ける量、nod は首を上げる量
 */
export function plesioPose({ at, heading, climb, beat, power, bank, look, nod, jaw }) {
  return (t) => {
    const w = beat(t), p = power(t), [x, y, z] = at(t), l = look(t), n = nod(t), turn = {};
    const flap = (ph) => 0.85 * Math.cos(ph) + 0.15 * Math.cos(2 * ph - 0.5), LAG = 1.9; // LAG：前のひれから後ろのひれまでの、おくれ
    for (const [name, lag, k] of [["fore", 0, 1], ["hind", LAG, 0.85]]) for (const [tag, s] of SIDES) {
      const ph = w - lag, rise = 0.1 + p * k * 0.4 * flap(ph) + (1 - p) * 0.06 * Math.sin(0.9 * t + s);
      // 打ちおろすときは前のふちを下げ、上げるときは前のふちを上げて、いつも前へ進む力にする
      turn[`${name}.${tag}`] = [p * k * 0.34 * Math.sin(ph) * -1, s * p * 0.1 * Math.sin(ph), -s * rise];
      turn[`${name}Tip.${tag}`] = [p * k * 0.12 * Math.sin(ph - 0.6) * -1, 0, -s * p * k * 0.13 * flap(ph - 0.5)];
    }
    const heave = -0.02 * p * Math.sin(w - 0.4), pitch = 0.1 * climb(t) + 0.025 * p * Math.sin(w + 0.4);
    turn.hips = [pitch, 0, bank(t)];
    turn.spine1 = turn.spine2 = [0.006 * p * Math.sin(w), 0.02 * l];
    for (let i = 1; i <= 6; i++) turn[`neck${i}`] = [-pitch / 7 + n * (i < 4 ? 0.07 : -0.035) + 0.008 * Math.sin(0.8 * t - 0.5 * i), l * (0.08 + 0.014 * i) + 0.014 * Math.sin(0.62 * t - 0.6 * i), -0.07 * bank(t)];
    turn.head = [-pitch / 7 - 0.1 * n + 0.03, 0.16 * l, -0.2 * bank(t)];
    for (let i = 1; i <= 4; i++) turn[`tail${i}`] = [0.012 * Math.sin(w - 0.6 * i), 0.05 * Math.sin(0.5 * w - 0.7 * i) - 0.05 * bank(t)];
    return { x, y, z, heading: heading(t), pose: { at: [0, heave, 0], turn, jaw: jaw(t) }, focus: [x + 0.1, y + 3.25, z], radius: 2.5 };
  };
}
function plesiosaurus() {
  const MID = 4.2, UP = 1.0;
  const heading = track([[0, -0.05], [3, -0.2], [6, -0.55], [9, -0.85]]), climb = track([[0, -0.22], [3, -0.05], [6, 0.14], [9, 0.3]]);
  const at = flightPath({ speed: 1.05, heading, climb, mid: MID, place: [0, UP, 0], to: 9.5 });
  const pose = plesioPose({
    at, heading, climb, beat: (t) => TAU * 0.5 * t + 0.3, power: (t) => 1 - 0.8 * hold(t, 4.6, 6.8, 0.8, 0.8), bank: track([[0, 0.06], [3, 0.12], [6, 0.26], [9, 0.2]]),
    look: (t) => -0.6 * hold(t, 2.2, 7.6, 1.6, 1.6), nod: track([[0, -1.3], [3, -1.1], [5, -0.9], [9, -1.3]]), jaw: (t) => 0.03 + 0.2 * hold(t, 4.3, 5.5, 0.4, 0.5),
  });
  const camera = follow({
    at, heading, eyes: [[0, [1.1, 3.85, 4.0]], [4.2, [1.5, 3.9, 3.8]], [8.5, [2.1, 4.05, 3.6]]], lead: track([[0, 0.2], [4, 0.45], [6, 0.75], [8.5, 0.8]]), rise: track([[0, 0.02], [4, 0.0], [8.5, 0.05]]),
    fov: track([[0, 33], [4.2, 36], [8.5, 46]]), shake: 0.5, aperture: 0.014,
  });
  const school = (x0, y, z0, h, v) => ({ at: (t) => [x0 + v * t * Math.cos(h), y, z0 - v * t * Math.sin(h)], heading: () => h });
  return {
    seconds: 8, prints: [], pose, camera, apply: applyFly,
    ocean: { seed: 8, surface: 9.5, center: [0.6, 4, 0.4], room: 5.5, specks: 1800, keep: [[2.9, 3.9, 2.2], [0, 0, 1.5]], schools: [{ ...school(-4.5, 5.2, -4.6, 0.12, 0.45), n: 90, size: 0.16, spread: [1.7, 0.45, 0.8] }, { ...school(1.5, 2.2, -3.4, 0.25, 0.35), n: 30, size: 0.13, spread: [0.9, 0.25, 0.5] }] },
  };
}
export const SEA_CLIPS = { mosasaurus, plesiosaurus };
