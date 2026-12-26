// ポーズをつける。足は、足先の位置を決めてから、ひざと足首の角度を逆算する。
const TAU = Math.PI * 2;
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const wrap = (x) => x - TAU * Math.round(x / TAU);

/** 骨の付け根のいまの位置（横から見た 2D）と、親までの回転の合計 */
function jointNow(t, name) {
  const chain = [];
  for (let b = t.bones[name]; b?.isBone; b = b.parent) chain.unshift(b);
  let x = 0, y = 0, a = 0;
  chain.forEach((b, i) => {
    const px = b.position.x * Math.cos(a) - b.position.y * Math.sin(a);
    const py = b.position.x * Math.sin(a) + b.position.y * Math.cos(a);
    x += px;
    y += py;
    if (i < chain.length - 1) a += b.rotation.z;
  });
  return { p: [x, y], a };
}

/**
 * 足を1本曲げる（names は骨の名前、bend は中の関節が前へ出る 1 か、後ろへ出る -1）。ball は指の付け根の位置 [x, y]（体の座標）、met / toe は足の甲と指の角度の、もとの形からの差。
 * splay は足先を外へ向ける角度、side は足ぜんたいを横へ開く角度、yaw は足ぜんたいを左右へ向ける角度
 */
const HIND = ["thigh", "shin", "foot", "toe"];
function solveLeg(t, tag, { ball, met = 0, toe = 0, splay = 0, side = 0, yaw = 0 }, names = HIND, bend = 1) {
  const [n1, n2, n3, n4] = names.map((n) => `${n}.${tag}`);
  const hip = t.rest[n1], knee = t.rest[n2], ankle = t.rest[n3], bl = t.rest[n4];
  const LF = len(hip, knee), LT = len(knee, ankle), LM = len(ankle, bl);
  const j = jointNow(t, n1);
  const metA = ang(bl, ankle) + met;
  const an = [ball[0] + LM * Math.cos(metA), ball[1] + LM * Math.sin(metA)];
  const d = Math.min(Math.max(len(j.p, an), Math.abs(LF - LT) + 1e-3), LF + LT - 2e-3);
  const k = bend * Math.acos((LF * LF + d * d - LT * LT) / (2 * LF * d));
  const base = ang(j.p, an);
  const kn = [j.p[0] + LF * Math.cos(base + k), j.p[1] + LF * Math.sin(base + k)];
  const an2 = [j.p[0] + d * Math.cos(base), j.p[1] + d * Math.sin(base)];
  const upper = wrap(ang(j.p, kn) - ang(hip, knee)), lower = wrap(ang(kn, an2) - ang(knee, ankle));
  const foot = wrap(ang(an, ball) - ang(ankle, bl)), toes = wrap(toe);
  t.bones[n1].rotation.set(side, yaw, upper - j.a);
  t.bones[n2].rotation.set(0, 0, lower - upper);
  t.bones[n3].rotation.set(-side, splay, foot - lower);
  t.bones[n4].rotation.set(0, 0, toes - foot);
}

/** 空をとぶポーズ。turn は骨ごとの角度 [z（上下）, y（左右）, x（ひねり・はばたき）] */
export function applyFly(t, { at = [0, 0, 0], jaw = 0, turn = {} } = {}) {
  for (const [name, bone] of Object.entries(t.bones)) {
    const [z = 0, y = 0, x = 0] = turn[name] ?? [];
    bone.rotation.set(x, y, z);
  }
  t.bones.hips.position.copy(t.restPos.hips).add({ x: at[0], y: at[1], z: at[2] });
  t.bones.jaw.rotation.z = t.gape - jaw;
}

export const restBall = (t, tag) => [...t.rest[`toe.${tag}`]];
const FORE = ["upperArm", "forearm", "hand", "finger"];
export const restPalm = (t, tag) => [...t.rest[`finger.${tag}`]];

/** ポーズ。角度はラジアンで、もとの形からの差 */
export function applyPose(t, p = {}) {
  const b = t.bones;
  const set = (name, z = 0, y = 0, x = 0) => b[name].rotation.set(x, y, z);
  const h = p.hips ?? {};
  b.hips.position.copy(t.restPos.hips);
  b.hips.position.x += h.x ?? 0;
  b.hips.position.y += h.y ?? 0;
  b.hips.position.z += h.z ?? 0;
  set("hips", h.pitch ?? 0, h.yaw ?? 0, h.roll ?? 0);
  (p.spine ?? [[], []]).forEach((r, i) => set(`spine${i + 1}`, ...r));
  (p.neck ?? [[], [], []]).forEach((r, i) => set(`neck${i + 1}`, ...r));
  set("head", ...(p.head ?? []));
  b.jaw.rotation.set(0, 0, t.gape - (p.jaw ?? 0.1));
  (p.tail ?? Array(6).fill([])).forEach((r, i) => set(`tail${i + 1}`, ...r));
  for (const tag of ["R", "L"]) {
    const l = p.legs?.[tag] ?? {};
    solveLeg(t, tag, { ...l, ball: l.ball ?? restBall(t, tag) });
    // 4本足の恐竜の前足は、ひじが後ろへ曲がる足として動かす
    if (b[`finger.${tag}`]) {
      const f = p.fore?.[tag] ?? {};
      solveLeg(t, tag, { ...f, ball: f.ball ?? restPalm(t, tag) }, FORE, -1);
      continue;
    }
    const a = p.arms?.[tag] ?? [];
    set(`upperArm.${tag}`, a[0] ?? 0, a[3] ?? 0, 0);
    set(`forearm.${tag}`, a[1] ?? 0);
    set(`hand.${tag}`, a[2] ?? 0);
  }
  // 息で、胸とのどがふくらむ（子の骨には大きさを伝えない）
  const { chest = 0, throat = 0 } = p.swell ?? {};
  b.spine2.scale.set(1, 1 + chest, 1 + 1.3 * chest);
  b.neck1.scale.set(1, 1 / (1 + chest), 1 / (1 + 1.3 * chest));
  b.neck3.scale.set(1, 1 + throat, 1 + throat);
  b.head.scale.set(1, 1 / (1 + throat), 1 / (1 + throat));
  // 目の向き（左右・上下）
  const look = p.eyes ?? [0, 0];
  t.eyes.forEach((e, i) => {
    e.quaternion.copy(e.userData.rest);
    e.rotateY((i ? -1 : 1) * look[0]);
    e.rotateX(look[1]);
  });
}
