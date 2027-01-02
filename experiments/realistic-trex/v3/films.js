// だい1わの場面：出てくる → 見せ場 → 顔のアップ（ナレーション）→ 見せ場 → 去る
// 時間は src/data/timeline.ts が決める（ナレーションの長さで変わる）。b は秒に直したもの：
// { seconds, stop: 止まる, acts: [{ from, cry, hits }, ...], voice: [はじめ, 終わり], go: 去りはじめる }
// どの場面も { seconds, cuts, cutView, prints, pose(t), camera(t), apply, sounds } を返す。
// sounds は make-film.mjs がつける音：steps 足音 [[時刻の並び, 大きさ], ...]、scrape 土をかく時刻、whoosh 風を切る音 [時刻, 大きさ]、flaps 羽ばたき、roars ほえ声
import { trexMotion } from "./clip.js";
import { biteTip, brachioBranch, brachioPose, chase, clearPath, FLAP, flightPath, flyBy, flyPose, stegoPose, trikeJolt, trikePose } from "./clips.js";
import { groupOf } from "./group.js";
import { applyQuad, handheld, hold, mix, planTrip, ss, TAU, thud, track } from "./motion.js";
import { applyFly, applyPose, restBall } from "./rig.js";
import { SEA_DINOS } from "./sea-films.js";

/** timeline.ts の場面の時間（フレーム）を、上の b（秒）に直す。group は、みんながそろう場面（group.js の b になる） */
export const filmBeats = ({ duration, voiceStart, voiceFrames, film, group, beats, cries }, fps = 30) => ({
  seconds: duration / fps, voice: [voiceStart / fps, (voiceStart + voiceFrames) / fps],
  ...(film && {
    stop: film.enter / fps, go: film.exitStart / fps,
    acts: film.acts.map(({ from, cry, hits }) => ({ from: from / fps, cry: (from + cry) / fps, hits: hits.map((h) => (from + h) / fps) })),
  }),
  // 取組（sumo.js）：場面ごとの時間
  ...(beats && { cries, beats: Object.fromEntries(beats.map((q) => [q.beat, { from: q.from / fps, to: (q.from + q.duration) / fps, voice: [q.voiceStart / fps, (q.voiceStart + q.voiceFrames) / fps] }])) }),
  ...(group && { arrive: group.arrive / fps, cries: group.cries, acts: Object.fromEntries(group.acts.map(({ id, from }) => [id, from / fps])) }),
});
/** その時刻のカメラ（や動き）に切りかえる */
const cut = (...shots) => (t) => shots.findLast(([from]) => t >= from)[1](t);
/** 切りかえる時刻を、コマの頭（試し描きの fps=15 でも）に合わせる。1コマの中で2つの絵が混ざらないように */
const onFrame = (t) => Math.round(t * 15) / 15;
const footsteps = (plan, fore, hind) => [[plan.landings.fore, fore], [plan.landings.hind, hind]];
/** 鳴くときの口の開き。cry は声が始まる時刻、long は声の長さ（秒） */
const cryJaw = (cries, long = 1.6) => (t) => cries.reduce((v, s) => v + track([[s - 0.06, 0], [s + 0.16, 0.8], [s + 0.4 * long, 1], [s + 0.8 * long, 0.75], [s + long + 0.1, 0]])(t), 0);

// ============================================================
// ティラノサウルス：ほえる
// ============================================================
function trex(m, b) {
  const [one, two] = b.acts, [v0, v1] = b.voice, cries = b.acts.map((a) => a.cry);
  const FACE = onFrame(mix(v0, v1, 0.18)), KING = onFrame(mix(v0, v1, 0.68)), LEAVE = onFrame(b.go + 2.1);
  // 歩き方とほえ方は、短い動画（clip.js）と同じ。時間だけを場面に合わせる
  const { steps, pose, rootX, thud: jolts } = trexMotion({
    walk: { slow: b.stop - 0.95, stop: b.stop, end: 0.56, x: 0.5, go: b.go, ramp: 1.6 }, from: -3, to: b.seconds,
    roars: cries.map((s) => ({ inhale: s - 0.49, open: s - 0.04, close: s + 1.51 })),
    look: (t) => 0.15 + 0.5 * ss(t, b.stop - 2.3, b.stop - 0.6) + 0.35 * ss(t, one.from - 0.3, one.cry) + 0.25 * hold(t, FACE - 0.8, KING + 0.6, 0.9, 0.9) - 0.6 * ss(t, b.go - 0.1, b.go + 1.5) + 0.05 * Math.sin(TAU * 0.15 * t),
    // 顔のアップでは、口を少し開けて歯を見せる
    gape: (t) => 0.2 * hold(t, FACE + 0.35, KING - 0.1, 0.9, 0.8) * (1 + 0.12 * Math.sin(TAU * 0.33 * t)),
  });
  const land = steps.map((s) => s.t), jolt = (t) => 0.02 * jolts(t, 7, 8) + cries.reduce((v, s) => v + 0.008 * hold(t, s, s + 1.4, 0.2, 0.4) * Math.sin(TAU * 9.7 * t), 0);
  const camera = cut(
    // 1：低い所で待っていると、森のおくから歩いてきて、ほえる
    [0, handheld([
      { t: 0, pos: [11.6, 1.05, 10.4], target: [-1.6, 2.2, 0], fov: 30 },
      { t: b.stop, pos: [10.4, 1.12, 8.4], target: [1.4, 2.45, 0], fov: 29 },
      { t: FACE, pos: [9.4, 1.25, 6.9], target: [2.7, 2.7, 0.2], fov: 28 },
    ], { jolt })],
    // 2：大きな口と、するどい歯
    [FACE, handheld([
      { t: FACE, pos: [11.6, 2.9, 7.4], target: [4.45, 3.28, 0.35], fov: 15 },
      { t: KING, pos: [10.9, 2.7, 7.9], target: [4.65, 3.23, 0.4], fov: 12 },
    ], { shake: 0.6, aperture: 0.05 })],
    // 3：足もとから見上げる、王さまのすがた。もういちど、ほえる
    [KING, handheld([
      { t: KING, pos: [9.6, 0.55, 4.6], target: [2.0, 2.65, 0.1], fov: 36.5 },
      { t: two.cry + 1.6, pos: [8.9, 0.6, 4.9], target: [2.3, 2.75, 0.15], fov: 36.5 },
      { t: LEAVE, pos: [8.9, 0.65, 5.2], target: [3.0, 2.6, 0.1], fov: 36.5 },
    ], { jolt })],
    // 4：森のおくへ帰っていく、うしろすがた
    [LEAVE, handheld([
      { t: LEAVE, pos: [-9.6, 1.5, 6.2], target: [2.6, 2.2, 0], fov: 30 },
      { t: b.seconds, pos: [-9.0, 1.6, 5.8], target: [7.0, 2.3, 0], fov: 28 },
    ], { jolt })],
  );
  return {
    seconds: b.seconds, cuts: [0, FACE, KING, LEAVE], cutView: [{ trees: 84 }, { trees: 22, front: [], logs: [] }, { trees: 30, front: [], logs: [] }, { trees: 60, logs: [] }], lane: [-18, 18],
    prints: steps.filter((s) => s.x > -14).map((s) => [s.x + restBall(m, s.tag)[0], s.tag === "R" ? 0.42 : -0.42]),
    pose: (t) => {
      const p = pose(m, t);
      return { ...p, ...(t >= FACE && t < KING ? { focus: [p.x + 3.9, 3.25, 0.2], radius: 2.9 } : { focus: [p.x - 0.8, 1.9, 0], radius: 7.8 }) };
    },
    camera, apply: applyPose, steps: land, rootX,
    sounds: { steps: [[land, 0.85]], roars: cries },
  };
}

// ============================================================
// トリケラトプス：頭つき
function triceratops(m, b) {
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
      { t: b.stop, pos: [9.8, 1.1, 8.6], target: [0.95, 2.2, 0], fov: 29.5 },
      { t: FACE, pos: [9.5, 1.1, 8.3], target: [1.05, 2.2, 0], fov: 29.5 },
    ], { jolt })],
    // 2：顔のアップ。つのを見せてから、えりまきへ
    [FACE, handheld([
      { t: FACE, pos: [9.3, 1.95, 8.5], target: [3.6, 2.58, 0.1], fov: 19.5 },
      { t: FRILL, pos: [8.4, 2.1, 9.2], target: [3.5, 2.55, 0.1], fov: 20 },
      { t: BACK, pos: [6.6, 2.6, 9.8], target: [3.2, 2.72, 0.1], fov: 20 },
    ], { shake: 0.7, aperture: 0.05 })],
    // 3：低い所から、頭つき
    [BACK, handheld([
      { t: BACK, pos: [9.4, 0.85, 6.6], target: [1.95, 2.45, 0.1], fov: 34 },
      { t: two.hits[1] + 0.6, pos: [9.0, 0.9, 6.3], target: [2.05, 2.6, 0.1], fov: 34 },
      { t: LEAVE, pos: [9.0, 0.95, 6.6], target: [3.7, 2.35, 0.1], fov: 34 },
    ], { jolt })],
    // 4：森のおくへ帰っていく、うしろすがた
    [LEAVE, handheld([
      { t: LEAVE, pos: [-7.6, 1.5, 4.9], target: [3.2, 1.75, 0], fov: 27 },
      { t: b.seconds, pos: [-7.2, 1.6, 4.6], target: [6.0, 1.8, 0], fov: 26 },
    ], { jolt })],
  );
  return { seconds: b.seconds, cuts: [0, FACE, BACK, LEAVE], cutView: [{ trees: 84 }, { trees: 22, front: [], logs: [] }, { trees: 26, front: [], logs: [] }, { trees: 60, logs: [] }], lane: [-15, 16], prints: plan.prints, pose, camera, apply: applyQuad, plan, sounds: { steps: footsteps(plan, 0.34, 0.42), scrape, whoosh: butts.map((t) => [t, 0.6]) } };
}

// ============================================================
// ブラキオサウルス：首をのばして、高い枝の葉を食べる
// ============================================================
function brachiosaurus(m, b) {
  const [one, two] = b.acts, [v0, v1] = b.voice, cries = b.acts.map((a) => a.cry);
  const BITE = mix(v0, v1, 0.68), CHEW = [BITE + 1.7, two.cry - 0.35];
  const NECK = mix(v0, v1, 0.26), PAN = onFrame(mix(v0, v1, 0.1)), FACE = onFrame(BITE - 1.35), CALL = onFrame(two.cry - 0.3), LEAVE = onFrame(b.go + 1.9);
  const plan = planTrip(m, { stride: 1.9, stance: 0.71, cycle: 2.9, x: 0, stop: b.stop - 0.1, brake: 1.8, go: b.go + 0.3, ramp: 1.8 });
  const up = NECK + 0.2;
  const pose = brachioPose(m, plan, {
    bite: BITE, chew: CHEW, faces: [FACE, CALL], jaw: cryJaw(cries, 2),
    // 鳴くときに少し首を上げ、「ながーい くび」で高くのばし、枝のうしろから口を近づける。去るときは、枝の下を通れるように下げる
    reach: track([[one.from - 0.5, 0], [one.cry + 0.5, 0.5], [one.cry + 2, 0.42], [up, 0.36], [BITE - 1.9, 1.2], [BITE - 1.3, 1.14], [BITE - 0.6, 1.01], [BITE, 1], [BITE + 0.8, 0.94], [BITE + 1.6, 0.82], [CHEW[1], 0.74], [two.cry + 0.5, 0.98], [two.cry + 1.9, 0.9], [b.go + 1.9, -0.25]]),
    open: track([[BITE - 1.1, 0], [BITE - 0.45, 1], [BITE - 0.08, 0.95], [BITE + 0.12, 0]]),
    look: (t) => 0.35 * ss(t, 1.5, b.stop - 0.5) + 0.35 * hold(t, one.from - 0.2, NECK + 0.6, 0.8, 1.2) - 0.25 * ss(t, NECK, BITE - 0.8) + 0.55 * ss(t, BITE + 0.95, BITE + 3) - 0.35 * ss(t, b.go - 0.5, b.go + 1.5),
  });
  const chew = { bite: BITE, chew: CHEW, gone: Math.min(CHEW[0] + 3.2, CHEW[1] - 0.3) }, tip = biteTip(m, pose, BITE);
  const land = [...plan.landings.hind, ...plan.landings.fore], jolt = (t) => 0.02 * thud(land, t, 5, 6);
  const camera = cut(
    // 1：木のあいだから、ゆっくり出てくる
    [0, handheld([
      { t: 0, pos: [21.5, 1.5, 20.0], target: [-1.6, 5.7, 0], fov: 34 },
      { t: b.stop, pos: [20.4, 1.6, 18.6], target: [1.6, 6.2, 0], fov: 33 },
      { t: PAN, pos: [20.0, 1.7, 18.0], target: [2.2, 6.4, 0], fov: 32.5 },
    ], { shake: 1.5, jolt })],
    // 2：ながい首にそって、下から上へ、ゆっくり
    [PAN, handheld([
      { t: PAN, pos: [14.6, 2.2, 12.8], target: [3.4, 5.2, 0.2], fov: 27 },
      { t: PAN + 0.3, pos: [14.6, 2.25, 12.8], target: [3.5, 5.3, 0.2], fov: 27 },
      { t: FACE, pos: [14.4, 2.6, 12.6], target: [6.9, 10.6, 0.2], fov: 29 },
    ], { shake: 1.2 })],
    // 3：顔の高さから、葉をむしゃむしゃ
    [FACE, handheld([
      { t: FACE, pos: [15.4, 10.0, 10.4], target: [tip[0] + 0.1, tip[1] - 0.05, tip[2]], fov: 11.5 },
      { t: CALL, pos: [14.6, 10.1, 9.9], target: [tip[0] - 0.5, tip[1] - 0.15, tip[2] + 0.1], fov: 9 },
    ], { shake: 0.8 })],
    // 4：高く首を上げて鳴き、歩きだす
    [CALL, handheld([
      { t: CALL, pos: [17.5, 1.3, 19.6], target: [3.2, 6.5, 0], fov: 34 },
      { t: LEAVE, pos: [17.9, 1.4, 19.0], target: [3.6, 6.2, 0], fov: 34 },
    ], { shake: 1.4, jolt })],
    // 5：森のおくへ帰っていく、うしろすがた
    [LEAVE, handheld([
      { t: LEAVE, pos: [-18.5, 2.0, 13.5], target: [2.6, 5.0, 0], fov: 33 },
      { t: b.seconds, pos: [-17.8, 2.1, 13.0], target: [4.6, 5.1, 0], fov: 32 },
    ], { shake: 1.4, jolt })],
  );
  return {
    seconds: b.seconds, cuts: [0, PAN, FACE, CALL, LEAVE], cutView: [{ trees: 84, logs: [] }, { trees: 30, front: [], logs: [] }, { trees: 30, front: [], logs: [] }, { trees: 50, front: [], logs: [] }, { trees: 60, front: [], logs: [] }], lane: [-22, 24],
    prints: plan.prints, pose, camera, apply: applyQuad, plan,
    food: { trunk: [tip[0] + 2.9, tip[2] - 3.9], tip }, props: brachioBranch(m, pose, chew),
    sounds: { steps: footsteps(plan, 0.6, 0.7) },
  };
}

// ============================================================
// ステゴサウルス：トゲのついたしっぽを、ぶんぶんふる
// ============================================================
function stegosaurus(m, b) {
  const [one, two] = b.acts, [v0, v1] = b.voice, cries = b.acts.map((a) => a.cry);
  const PLATES = onFrame(mix(v0, v1, 0.24)), TAIL = onFrame(mix(v0, v1, 0.63)), LEAVE = onFrame(b.go + 1.2);
  const plan = planTrip(m, { stride: 1.05, stance: 0.67, cycle: 1.55, x: 0.4, stop: b.stop - 0.1, go: b.go });
  // しっぽをふる：見せ場で1回ずつ大きく、「しっぽの トゲを」では、ゆっくり小さく
  const bouts = [
    { from: one.from, to: one.from + 2.9, up: 0.6, down: 0.9 },
    { from: TAIL + 0.1, to: two.from + 0.3, up: 0.8, down: 0.9, beat: 1.7, size: 0.5 },
    { from: two.from, to: b.go + 0.2, up: 0.6, down: 0.9 },
  ];
  const pose = stegoPose(m, plan, {
    bouts, close: [PLATES, TAIL], jaw: cryJaw(cries, 0.7),
    look: (t, amp) => 0.45 + 0.35 * ss(t, 1.5, b.stop - 0.5) - 0.45 * amp - 0.3 * ss(t, b.go, b.go + 1.5) + 0.06 * Math.sin(TAU * 0.16 * t),
  });
  const land = [...plan.landings.hind, ...plan.landings.fore], jolt = (t) => 0.008 * thud(land, t, 7, 8);
  const camera = cut(
    // 1：歩いてきて、まずは1回、しっぽをふる
    [0, handheld([
      { t: 0, pos: [9.6, 1.05, 10.0], target: [-1.8, 1.75, 0], fov: 26 },
      { t: b.stop, pos: [7.6, 1.15, 11.0], target: [0.1, 1.8, 0], fov: 27 },
      { t: PLATES, pos: [6.6, 1.2, 11.3], target: [-0.2, 1.8, 0], fov: 27.5 },
    ], { jolt })],
    // 2：せなかの板を、前からうしろへ
    [PLATES, handheld([
      { t: PLATES, pos: [4.6, 2.3, 7.6], target: [1.9, 2.0, 0], fov: 22 },
      { t: TAIL, pos: [0.4, 2.5, 8.2], target: [-0.8, 2.35, 0], fov: 22 },
    ], { shake: 0.8, aperture: 0.05 })],
    // 3：うしろななめから、しっぽのトゲ
    [TAIL, handheld([
      { t: TAIL, pos: [-8.6, 1.5, 7.2], target: [-2.4, 1.7, 0.2], fov: 24 },
      { t: two.from - 0.2, pos: [-9.2, 1.5, 8.2], target: [-1.7, 1.75, 0.2], fov: 27 },
      { t: LEAVE, pos: [-9.0, 1.45, 8.4], target: [-1.4, 1.75, 0.2], fov: 27 },
    ], { jolt })],
    // 4：前を通りすぎて、帰っていく
    [LEAVE, handheld([
      { t: LEAVE, pos: [8.6, 0.95, 8.2], target: [1.8, 1.7, 0], fov: 32 },
      { t: b.seconds, pos: [9.0, 1.0, 8.4], target: [4.6, 1.75, 0], fov: 31 },
    ], { jolt })],
  );
  // しっぽの先が、いちばん速くまん中を通るとき
  const whoosh = bouts.flatMap(({ from, to, beat = 1.25, size = 1 }) => Array.from({ length: 12 }, (_, n) => from + 0.42 + beat * (0.064 + n / 2)).filter((t) => t > from + 0.6 && t < to - 0.3).map((t) => [t, 0.5 * size]));
  return {
    seconds: b.seconds, cuts: [0, PLATES, TAIL, LEAVE], cutView: [{ trees: 84 }, { trees: 26, front: [], logs: [] }, { trees: 50, front: [], logs: [] }, { trees: 50, front: [], logs: [] }], lane: [-15, 16],
    prints: plan.prints, pose, camera, apply: applyQuad, plan, sounds: { steps: footsteps(plan, 0.26, 0.32), whoosh },
  };
}

// ============================================================
// プテラノドン：空をとぶ
// ============================================================
function pteranodon(m, b) {
  const [one, two] = b.acts, [v0, v1] = b.voice, UP = 26, HIT = two.hits[0];
  const SPREAD = onFrame(mix(v0, v1, 0.3)), GLIDE = onFrame(mix(v0, v1, 0.64)), DIVE = onFrame(two.from - 0.7), AWAY = onFrame(HIT + 0.3);
  /** 方角 az（度。太陽は 150）へ向かう heading */
  const toward = (az) => Math.atan2(-Math.sin(az / 180 * Math.PI), Math.cos(az / 180 * Math.PI));
  // 1：羽ばたいて近づき、大きく曲がりながら鳴く
  const first = flyBy(one.cry);
  // 2：「おおきな つばさを ひろげて」。太陽を正面にうけて、こちらへまっすぐ
  const spread = (() => {
    const heading = track([[SPREAD - 1, toward(118)], [GLIDE + 1, toward(130)]]), climb = () => -0.35;
    const at = flightPath({ speed: 5.5, heading, climb, mid: GLIDE, place: [0, UP + 1.5, 0], from: SPREAD - 1, to: GLIDE + 1 });
    const pose = flyPose({ at, heading, climb, power: () => 0, bank: (t) => 0.12 * Math.sin(TAU * 0.22 * (t - SPREAD) + 0.6), look: () => 0 });
    return { at, pose, camera: chase({ at, eyes: [[SPREAD, [-4.6, UP + 3.2, 11.4]], [GLIDE, [-4.4, UP + 3.4, 11.2]]], size: track([[SPREAD, 0.66], [GLIDE, 0.92]]), shake: 0.9 }) };
  })();
  // 3：「おそらを すいすい」。空を横切る
  const glide = (() => {
    const heading = track([[GLIDE - 1, toward(170)], [DIVE + 1, toward(196)]].map(([t, a]) => [t, a < 0 ? a + TAU : a])), climb = track([[GLIDE - 1, 0.2], [DIVE + 1, 0.9]]), mid = (GLIDE + DIVE) / 2;
    const at = flightPath({ speed: 7.5, heading, climb, mid, place: [-1, UP + 1, 0], from: GLIDE - 1, to: DIVE + 1 });
    const pose = flyPose({ at, heading, climb, power: (t) => 1 - hold(t, mid - 0.6, DIVE + 1, 0.7, 0.6), bank: (t) => 0.1 + 0.12 * Math.sin(TAU * 0.16 * (t - GLIDE)), look: () => 0.1 });
    return { at, pose, camera: chase({ at, eyes: [[GLIDE, [0.5, UP + 1.2, 15.5]], [DIVE, [-0.5, UP + 1.0, 15.2]]], size: track([[GLIDE, 0.82], [DIVE, 0.68]]) }) };
  })();
  // 4：つばさをすぼめて急降下し、カメラのすぐ上を通りすぎる
  const dive = (() => {
    const heading = track([[DIVE - 1, toward(168)], [AWAY + 1, toward(160)]]), climb = track([[DIVE - 1, -4.6], [DIVE + 0.4, -5], [HIT - 0.4, -1.2], [HIT + 0.2, 3], [AWAY + 1, 4]]);
    const at = flightPath({ speed: 12, heading, climb, mid: HIT, place: [0, UP, 0], from: DIVE - 1, to: AWAY + 1 });
    const pose = flyPose({ at, heading, climb, power: () => 0, bank: (t) => -0.1 - 0.3 * hold(t, DIVE, HIT + 0.3, 0.8, 0.5), look: () => 0, tuck: (t) => 0.8 * (1 - ss(t, HIT - 0.8, HIT - 0.1)), jaw: (t) => 0.12 * hold(t, two.cry, two.cry + 0.8, 0.12, 0.25) });
    // 通りすぎるまぎわは、追いつけない
    const late = (t) => at(t - 0.55 * ss(t, HIT - 0.9, HIT + 0.2));
    return { at, pose, camera: chase({ at: late, eyes: [[DIVE, [-1.4, UP + 1.9, 2.6]], [AWAY, [-1.4, UP + 1.9, 2.6]]], size: track([[DIVE, 0.4], [HIT - 0.7, 0.5], [HIT - 0.2, 1.1], [AWAY, 1.3]]), shake: 1.6 }) };
  })();
  // 5：羽ばたいて、空のむこうへ帰っていく
  const away = (() => {
    const heading = track([[AWAY - 1, toward(-40)], [AWAY + 3, toward(-24)], [b.seconds + 1, toward(-8)]]), climb = track([[AWAY - 1, 1.2], [b.seconds + 1, 2.4]]);
    const at = flightPath({ speed: 9.5, heading, climb, mid: AWAY, place: [-1, UP, -3], from: AWAY - 1, to: b.seconds + 1 });
    const pose = flyPose({ at, heading, climb, power: (t) => 1 - hold(t, AWAY + 2.6, AWAY + 4.4, 0.6, 0.6), bank: (t) => 0.22 * hold(t, AWAY - 1, AWAY + 4, 0.4, 2.2), look: () => 0 });
    const size = (t) => 0.62 * 11 / (11 + 9.5 * 0.8 * (t - AWAY)) + 0.02;
    return { at, pose, camera: chase({ at, eyes: [[AWAY, [-8.5, UP + 1.6, 5.6]], [b.seconds, [-8.0, UP + 2.0, 5.2]]], size }) };
  })();
  const shots = [[0, first], [SPREAD, spread], [GLIDE, glide], [DIVE, dive], [AWAY, away]];
  const cuts = shots.map(([t]) => t), ends = [...cuts.slice(1), b.seconds];
  return {
    seconds: b.seconds, cuts, cutView: { trees: 46 }, prints: [],
    clear: shots.map(([t, s], i) => { const c = s.camera((t + ends[i]) / 2).pos; return clearPath([c[0], c[2]], s.at, t - 0.3, ends[i] + 0.3); }),
    pose: cut(...shots.map(([t, s]) => [t, s.pose])), camera: cut(...shots.map(([t, s]) => [t, s.camera])), apply: (t, p) => applyFly(t, p),
    sounds: {
      whoosh: [[HIT, 1.1], [HIT + 0.12, 0.7]],
      // つばさを打ちおろすたび。遠ざかるにつれて小さく
      flaps: Array.from({ length: Math.ceil(b.seconds * FLAP) }, (_, n) => (n + 0.25 - 0.8 / TAU) / FLAP).filter((t) => t > 0.2 && t < b.seconds - 0.6 && !(t > 2.6 && t < 5.9) && !(t > SPREAD - 0.2 && t < GLIDE) && !(t > (GLIDE + DIVE) / 2 && t < AWAY) && !(t > AWAY + 2.8 && t < AWAY + 4.2)).map((t) => [t, t < AWAY ? 0.5 : 0.5 * Math.exp(-0.3 * (t - AWAY))]),
    },
  };
}

const DINOS = { ...SEA_DINOS, trex, triceratops, brachiosaurus, stegosaurus, pteranodon };
/** その回の、その場面を作る関数（恐竜1ぴきの場面か、みんながそろう映像） */
export const filmOf = (episode, part) => groupOf(episode, part) ?? DINOS[part];
