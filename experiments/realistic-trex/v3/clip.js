// 短い動画の動き：森の中を歩いてきて、止まって、ほえる。時間 t は秒。
// 歩き方のもとは、動画で使っている src/three/trexRig.ts（足の運び・ずしんとしたゆれ・頭を動かさない首）。
// 本物の大きさ（全長およそ 12m）に合わせて、歩幅は大きく、足の運びはゆっくりにしてある。
import { restBall } from "./rig.js";

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const ss = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const FPS = 30;
export const SECONDS = 6.8;

// stride は足が地面についているあいだに体が進む距離、cycle は左右1歩ずつの秒数
const GAIT = { stride: 2.0, lift: 0.46, stance: 0.62, cycle: 1.9 };
const WALK = { slow: 2.45, stop: 3.4, end: 0.56, x: 0.5 }; // 遅くなりはじめる・止まる時刻、止まったときの足の運びの位置と場所
const BODY = { bob: 0.06, surge: 0.04, pitch: 0.016, thud: 0.026, crouch: 0.05, sway: 0.07, roll: 0.022, yaw: 0.05 };
const ROAR = { inhale: 3.75, open: 4.2, close: 5.75 };
/** 声が出はじめる時刻（音を合わせるため） */
export const ROAR_AT = ROAR.open + 0.04;

/**
 * ティラノの動き。歩き方とほえ方はいつも同じで、時間だけを変えられる。
 * walk … WALK と同じ形。go を書くと、その時刻にまた歩きだす（ramp 秒かけて速くなる）。from から to までの足音を数える
 * roars … ほえる時刻 [{ inhale, open, close }, ...]、look … こちらを向く量、gape … 口を開けて歯を見せる量（どちらも時刻から決まる）
 */
export function trexMotion({ walk: WALK, roars, look: lookAt, gape = () => 0, from = -2, to = WALK.stop }) {
  const again = (t) => (WALK.go === undefined || t <= WALK.go ? 0 : 1);
  /** 足の運び（1 で左右1歩ずつ）。はじめは同じ速さ、だんだん遅くなって止まる */
  const phase = (t) => {
    const v = 1 / GAIT.cycle, d = WALK.stop - WALK.slow;
    if (t <= WALK.slow) return WALK.end - v * (WALK.slow - t) - (v * d) / 2;
    if (again(t)) {
      const s = Math.min(1, (t - WALK.go) / WALK.ramp);
      return WALK.end + v * (WALK.ramp * (s ** 3 - s ** 4 / 2) + Math.max(0, t - WALK.go - WALK.ramp));
    }
    const s = Math.min(1, (t - WALK.slow) / d);
    return WALK.end - v * d * (0.5 - (s - s ** 3 + s ** 4 / 2));
  };
  const rootX = (t) => WALK.x - (GAIT.stride / GAIT.stance) * (WALK.end - phase(t));

  /** 足がついた時刻と、その場所（世界の座標） */
  const steps = (() => {
    const list = [];
    for (let t = from; t < to; t += 1 / 240) {
      for (const [tag, off] of [["R", 0], ["L", 0.5]]) if (Math.floor(phase(t + 1 / 240) + off) > Math.floor(phase(t) + off)) list.push({ t, tag, x: rootX(t) + GAIT.stride / 2 });
    }
    return list;
  })();
  /** 足がつくたびの、ずしんというゆれ（freq は1秒の回数、decay は静まる速さ、lag は遅れ） */
  const thud = (t, freq, decay, lag = 0) => {
    let v = 0;
    for (const s of steps) {
      const d = t - s.t - lag;
      if (d > 0 && d < 3) v += Math.exp(-decay * d) * Math.sin(TAU * freq * d);
    }
    return v;
  };

  const footPath = (q) => {
    const { stride, lift, stance } = GAIT;
    if (q < stance) {
      const s = q / stance;
      return { dx: stride / 2 - stride * s, dy: 0, met: 0.08 * Math.sin(Math.PI * ss(s, 0, 0.35)) - 0.4 * ss(s, 0.55, 1), toe: 0 };
    }
    const s = (q - stance) / (1 - stance);
    const fwd = s < 0.85 ? 1.05 * ss(s, 0, 0.85) : 1.05 - 0.05 * ss(s, 0.85, 1);
    return {
      dx: -stride / 2 + stride * fwd,
      dy: lift * Math.sin(Math.PI * (1 - (1 - s) ** 1.6)) * (0.25 + 0.75 * ss(s, 0, 0.3)) * ss(s, 0, 0.1),
      met: mix(-0.4, 0, ss(s, 0.1, 0.95)) - 0.42 * Math.sin(Math.PI * ss(s, 0, 0.8)),
      toe: -0.7 * Math.sin(Math.PI * ss(s, 0, 0.75)) + 0.14 * Math.sin(Math.PI * ss(s, 0.7, 1)),
    };
  };

  /** 動画の中のポーズ。x は世界の中で体を置く場所 */
  const pose = (trex, t) => {
    const ph = phase(t), u = (((2 * ph) % 1) + 1) % 1, cyc = TAU * ph;
    const k = again(t) ? ss(t, WALK.go, WALK.go + WALK.ramp) : 1 - ss(t, WALK.slow + 0.1, WALK.stop); // 歩いているあいだ 1、止まると 0
    const calm = again(t) ? 1 - k : ss(t, WALK.slow, WALK.stop);
    const breath = Math.sin(TAU * 0.33 * t);
    let inhale = 0, roar = 0, hold = 0;
    for (const r of roars) {
      inhale += ss(t, r.inhale, r.inhale + 0.4) * (1 - ss(t, r.open - 0.05, r.open + 0.2));
      roar += ss(t, r.open, r.open + 0.28) * (1 - ss(t, r.close - 0.25, r.close + 0.55));
      hold += ss(t, r.open + 0.05, r.open + 0.25) * (1 - ss(t, r.close - 0.3, r.close));
    }
    const shake = hold * (0.75 + 0.25 * Math.sin(TAU * 1.1 * t));
    const look = lookAt(t);

    // 腰
    const lift = -k * BODY.bob * Math.cos(TAU * (u - 0.12)) - BODY.thud * thud(t, 2.7, 7);
    const pitch = k * BODY.pitch * Math.sin(TAU * (u - 0.05)) - 0.4 * BODY.thud * thud(t, 2.3, 6, 0.02);
    const swayZ = k * BODY.sway * Math.cos(cyc - TAU * 0.31), roll = k * BODY.roll * Math.cos(cyc - TAU * 0.27), yaw = k * BODY.yaw * Math.cos(cyc);
    const hips = {
      x: k * BODY.surge * Math.sin(TAU * (u - 0.12)) - 0.1 * inhale + 0.14 * roar,
      y: -BODY.crouch + lift + 0.012 * breath * calm + 0.02 * inhale - 0.06 * roar,
      z: swayZ, pitch: pitch + 0.02 + 0.035 * inhale - 0.055 * roar, yaw, roll,
    };

    // 足：体のゆれを打ち消して、足先は地面から動かない
    const legs = {};
    for (const [tag, off, side] of [["R", 0, 1], ["L", 0.5, -1]]) {
      const f = footPath((((ph + off) % 1) + 1) % 1), [bx, by] = restBall(trex, tag);
      let { toe } = f;
      if (by + f.dy + 0.57 * Math.sin(toe - 0.17) < 0.04) toe = 0.17 + Math.asin(Math.max(-1, (0.04 - by - f.dy) / 0.57)); // 指先が地面にもぐらないように
      legs[tag] = { ball: [bx + f.dx - side * 0.4 * Math.sin(yaw), by + f.dy], met: f.met, toe, side: swayZ / 2.9 - roll, yaw: -yaw };
    }

    // 首と頭：体の上下を首で打ち消して、頭は静か。重いので、足がつくと少し遅れて沈む
    const drop = lift + 3.5 * pitch, sag = -0.02 * thud(t, 2.1, 5, 0.06);
    const n1 = (-0.55 * drop) / 1.6 + sag - 0.1 + 0.05 * inhale - 0.03 * roar;
    const n2 = -0.4 * sag - 0.1 + 0.07 * inhale + 0.07 * roar;
    const n3 = -0.03 + 0.05 * inhale + 0.05 * roar;
    const tr = (f, a) => shake * a * Math.sin(TAU * f * t); // ほえるときの、ぶるぶる
    const jaw = 0.05 + 0.03 * Math.max(0, breath) + 0.08 * inhale + 0.64 * roar + tr(7.3, 0.022) + gape(t);

    return {
      x: rootX(t),
      pose: {
        hips, legs, jaw,
        spine: [
          [0.004 * breath + 0.012 * inhale - 0.02 * roar, -0.4 * yaw - 0.03 * look],
          [0.006 * breath + 0.02 * inhale - 0.02 * roar, -0.4 * yaw - 0.05 * look],
        ],
        neck: [
          [n1 + tr(5.1, 0.006), -0.08 * look - 0.1 * yaw],
          [n2 + tr(6.3, 0.008), -0.1 * look],
          [n3, -0.09 * look + tr(4.3, 0.012)],
        ],
        head: [0.03 - 0.6 * (pitch + sag) - 0.1 * inhale + 0.17 * roar + tr(8.1, 0.012), -0.12 * look + tr(4.9, 0.02), 0.05 * look + 0.05 * roar + tr(5.7, 0.02)],
        // しっぽ：腰から先へ、遅れて波うつ。ほえるときは持ち上げて釣り合いをとる
        tail: Array.from({ length: 6 }, (_, i) => [
          -(i === 0 ? pitch : 0) - 0.012 * (i + 1) * thud(t, 1.8, 4.5, 0.06 * (i + 1)) + roar * (i === 0 ? 0.07 : 0.02) + 0.004 * (i + 1) * breath * calm + (i > 1 ? 0.015 : 0),
          0.05 * k * Math.sin(cyc - 0.6 - i * 0.55) + 0.045 * calm * Math.sin(TAU * 0.17 * t - i * 0.5) + 0.02,
        ]),
        arms: {
          R: [0.05 + 0.07 * thud(t, 2.5, 5, 0.04) + 0.2 * roar, 0.1 * roar + 0.04 * thud(t, 2.5, 5, 0.06), 0.15 * roar],
          L: [-0.02 + 0.07 * thud(t, 2.5, 5, 0.05) + 0.17 * roar, 0.1 * roar, 0.12 * roar],
        },
        // 息をすうと、胸とのどがふくらむ
        swell: { chest: 0.008 * breath + 0.03 * inhale - 0.01 * roar, throat: 0.03 * inhale + 0.035 * hold + tr(11, 0.008) },
      },
    };
  };
  return { phase, rootX, steps, thud, pose };
}

/** 動画の中の動き */
const CLIP = trexMotion({ walk: WALK, roars: [ROAR], look: (t) => 0.15 + 0.5 * ss(t, 1.4, 2.9) + 0.35 * ss(t, 3.2, 4.1) }); // だんだんこちらを向く
export const STEPS = CLIP.steps, clipPose = CLIP.pose;
const { thud } = CLIP;

/** カメラ：低い所から、手で持って追いかける。最後は、ほえる顔へゆっくり近づく */
const KEYS = [
  { t: 0, pos: [10.9, 1.05, 9.7], target: [-1.35, 2.15, 0], fov: 30 },
  { t: 3.5, pos: [10.2, 1.12, 8.0], target: [1.5, 2.4, 0], fov: 29 },
  { t: 6.8, pos: [9.2, 1.25, 6.5], target: [2.9, 2.72, 0.2], fov: 27 },
];
export function clipCamera(t) {
  // 3つの点をなめらかに通る
  const [a, b, c] = KEYS;
  const at = (f) => {
    const h1 = b.t - a.t, h2 = c.t - b.t, m = (f(c) - f(a)) / (h1 + h2);
    const first = t < b.t, h = first ? h1 : h2, s = Math.min(1, Math.max(0, (t - (first ? a.t : b.t)) / h));
    const p0 = f(first ? a : b), p1 = f(first ? b : c), m0 = first ? 0.6 * m : m, m1 = first ? m : 0.1 * m;
    return p0 * (2 * s ** 3 - 3 * s ** 2 + 1) + m0 * h * (s ** 3 - 2 * s ** 2 + s) + p1 * (3 * s ** 2 - 2 * s ** 3) + m1 * h * (s ** 3 - s ** 2);
  };
  // 手ぶれ、足音のゆれ、ほえ声のふるえ
  const n = (s, f) => Math.sin(TAU * f * t + s) + 0.6 * Math.sin(TAU * f * 2.3 * t + s * 1.7) + 0.3 * Math.sin(TAU * f * 4.1 * t + s * 2.9);
  const near = 0.5 + 0.5 * ss(t, 0, 3);
  const jolt = near * 0.02 * thud(t, 7, 8), roar = ss(t, ROAR.open, ROAR.open + 0.2) * (1 - ss(t, ROAR.close - 0.4, ROAR.close));
  const hum = (f, s) => 0.008 * roar * Math.sin(TAU * f * t + s);
  return {
    pos: [0, 1, 2].map((i) => at((q) => q.pos[i]) + 0.012 * n(i * 2.1, 0.31)),
    target: [at((q) => q.target[0]) + 0.03 * n(1, 0.27), at((q) => q.target[1]) + 0.028 * n(3, 0.23) + jolt + hum(9.7, 0), at((q) => q.target[2]) + 0.03 * n(5, 0.29) + hum(8.3, 1)],
    fov: at((q) => q.fov), roll: 0.004 * n(7, 0.19) + 0.004 * thud(t, 6, 8), aperture: 0.06,
  };
}
