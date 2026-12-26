// 4本足の恐竜と、つばさのある恐竜を動かすための共通の部品：足の運びの計画、足の関節の逆算、体のゆれ、カメラ。
// ティラノの動き（clip.js・rig.js）は基準なので、ここには混ぜない。
import * as THREE from "three";

export const TAU = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** a から b までで 0→1 になる、なめらかな段 */
export const ss = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** a で始まり b で終わる山。両はしは in・out 秒かけて立ち上がり、もどる */
export const hold = (t, a, b, up = 0.3, down = 0.3) => ss(t, a, a + up) * (1 - ss(t, b - down, b));
/** [時刻, 値] の点を、なめらかに通る（はしでは止まる） */
export const track = (keys) => (t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t > t1) continue;
    const slope = (j) => {
      if (j <= 0 || j >= keys.length - 1) return 0;
      const l = (keys[j][1] - keys[j - 1][1]) / (keys[j][0] - keys[j - 1][0]), r = (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r); // 行きすぎない傾き
    };
    const h = t1 - t0, s = (t - t0) / h, m0 = slope(i) * h, m1 = slope(i + 1) * h;
    return a * (2 * s ** 3 - 3 * s ** 2 + 1) + m0 * (s ** 3 - 2 * s ** 2 + s) + b * (3 * s ** 2 - 2 * s ** 3) + m1 * (s ** 3 - s ** 2);
  }
  return keys[keys.length - 1][1];
};

// ============================================================
// 足の運び：歩いてきて止まる。足がつく場所を先に決めて、そこから動かさない
// ============================================================
export const LEGS = {
  // 名前: [骨, 左右, 足の運びのずれ]。左うしろ → 左まえ → 右うしろ → 右まえ の順につく
  LH: { bones: ["thigh", "shin", "foot", "toe"], tag: "L", off: 0, hind: true },
  LF: { bones: ["upperArm", "forearm", "hand", "finger"], tag: "L", off: 0.75 },
  RH: { bones: ["thigh", "shin", "foot", "toe"], tag: "R", off: 0.5, hind: true },
  RF: { bones: ["upperArm", "forearm", "hand", "finger"], tag: "R", off: 0.25 },
};
const restOf = (t, leg, i) => t.rest[`${LEGS[leg].bones[i]}.${LEGS[leg].tag}`];

/**
 * 歩いてきて止まるまでの計画。stride は足がついているあいだに体が進む距離、stance はついている時間の割合、cycle は4本が1歩ずつ出る秒数。
 * slow から遅くなって stop で止まり、体は x に着く。end は止まったときの足の運びの位置
 */
export function planWalk(t, { stride, stance, cycle, slow, stop, x, end = 0.1, stand = 0.26 }) {
  const v = 1 / cycle, d = stop - slow;
  const phase = (s) => {
    if (s <= slow) return end - v * (slow - s) - (v * d) / 2;
    const k = Math.min(1, (s - slow) / d);
    return end - v * d * (0.5 - (k - k ** 3 + k ** 4 / 2));
  };
  const at = (ph) => x - (stride / stance) * (end - ph); // 足の運びの位置 → 体の場所
  const timeOf = (ph) => {
    let a = -30, b = stop;
    for (let i = 0; i < 50; i++) {
      const m = (a + b) / 2;
      if (phase(m) < ph) a = m;
      else b = m;
    }
    return b;
  };
  const steps = {}, settle = [];
  for (const [leg, { off }] of Object.entries(LEGS)) {
    const list = [], swing = (1 - stance) * cycle;
    for (let n = Math.floor(phase(-3) + off); n - off <= end; n++) {
      const land = n - off, from = at(land - 1) + stride / 2, lift = land - 1 + stance;
      if (land > end) break;
      const to = Math.min(at(land) + stride / 2, x + stand * stride);
      list.push({ t0: timeOf(lift), t1: timeOf(land), from: Math.min(from, x + stand * stride), to });
    }
    // 止まる直前に足を上げていたら、最後までふみ出す
    const last = list[list.length - 1], lift = Math.floor(end + off) - off + stance;
    if (lift < end) {
      const t0 = timeOf(lift);
      list.push({ t0, t1: t0 + swing * 1.15, from: last.to, to: x + stand * stride * 0.7 });
    } else if (last.to < x - stand * stride) settle.push([leg, last.to]);
    steps[leg] = list;
  }
  // うしろに残りすぎた足は、止まってから1本ずつそろえる
  settle.sort((a, b) => a[1] - b[1]).forEach(([leg, from], i) => {
    const t0 = stop - 0.25 * d + i * 0.55 * (1 - stance) * cycle * 1.2;
    steps[leg].push({ t0, t1: t0 + (1 - stance) * cycle * 1.1, from, to: x - 0.12 * stride });
  });
  const landings = (hind) => Object.entries(steps).filter(([l]) => Boolean(LEGS[l].hind) === hind).flatMap(([, s]) => s.map((q) => q.t1));
  return {
    phase, stride, stance, cycle, steps, stop, slow,
    rootX: (s) => at(phase(s)),
    /** 歩いているあいだ 1、止まると 0 */
    going: (s) => 1 - ss(s, slow + 0.15 * d, stop + 0.1),
    landings: { hind: landings(true), fore: landings(false) },
    /** 足がつく場所 [x, z]（森の地面を平らにする） */
    prints: Object.entries(steps).flatMap(([leg, s]) => s.map((q) => [q.to + restOf(t, leg, 3)[0], restOf(t, leg, 3)[2]])),
  };
}

/**
 * 歩いてきて止まり、しばらくして、また歩いて去るまでの計画。数の意味は planWalk と同じ。
 * 体は stop 秒に x で止まり（止まるまでに brake 秒）、go 秒に歩きだす（速くなるまでに ramp 秒）。
 * extra は止まっているあいだの足のふみかえ [[足, 上げる時刻, つく時刻, x からのずれ m], ...]
 */
export function planTrip(t, { stride, stance, cycle, x, stop, brake = 1.5, go, ramp = 1.5, first = "LH", extra = [], stand = { LH: -0.1, LF: 0.12, RH: 0.12, RF: -0.06 } }) {
  const v = 1 / cycle, speed = (stride / stance) * v, air = (1 - stance) * cycle;
  // なめらかに 0→1 になる速さで進む長さ（k は 0〜1）
  const run = (k) => k ** 3 - k ** 4 / 2;
  const rootX = (s) => {
    if (s < stop) {
      const k = clamp((stop - s) / brake, 0, 1);
      return x - speed * (brake * run(k) + Math.max(0, stop - brake - s));
    }
    const k = clamp((s - go) / ramp, 0, 1);
    return x + speed * (ramp * run(k) + Math.max(0, s - go - ramp));
  };
  // 足の運びは、歩いているあいだ同じ速さで進める。去るときは first の足から上げる
  const again = go + 0.04 + air + LEGS[first].off * cycle;
  const phase = (s) => (s < (stop + go) / 2 ? v * (s - stop) : v * (s - again));
  const steps = {}, long = 0.5 * stance * cycle;
  for (const [leg, { off }] of Object.entries(LEGS)) {
    const list = [], land = (n, ref) => ref + (n - off) * cycle, place = (at) => rootX(at + long);
    let last = place(land(-9, stop));
    for (let n = -8; land(n, stop) - air < stop - 0.12; n++) {
      const t1 = land(n, stop), to = Math.min(place(t1), x + stand[leg] * stride + 0.1 * stride);
      list.push({ t0: t1 - air, t1, from: last, to });
      last = to;
    }
    steps[leg] = list;
  }
  // 止まったあと、うしろに残った足を1本ずつそろえる
  Object.entries(steps)
    .map(([leg, list]) => [leg, list[list.length - 1]])
    .filter(([leg, q]) => Math.abs(q.to - (x + stand[leg] * stride)) > 0.13 * stride)
    .sort((a, b) => a[1].to - b[1].to)
    .forEach(([leg, q], i) => {
      const t0 = Math.max(stop - 0.1 + 0.42 * i, q.t1 + 0.12);
      steps[leg].push({ t0, t1: t0 + 1.05 * air, from: q.to, to: x + stand[leg] * stride });
    });
  for (const [leg, t0, t1, dx] of extra) steps[leg].push({ t0, t1, from: steps[leg][steps[leg].length - 1].to, to: x + dx });
  for (const [leg, { off }] of Object.entries(LEGS)) {
    let last = steps[leg][steps[leg].length - 1].to;
    for (let n = -2; n < 14; n++) {
      const t1 = again + (n - off) * cycle, t0 = t1 - air;
      if (t0 < go) continue;
      const to = rootX(t1 + long);
      steps[leg].push({ t0, t1, from: last, to });
      last = to;
    }
  }
  const landings = (hind) => Object.entries(steps).filter(([l]) => Boolean(LEGS[l].hind) === hind).flatMap(([, s]) => s.map((q) => q.t1));
  return {
    phase, stride, stance, cycle, steps, stop, go, rootX, speed,
    going: (s) => (s < stop ? 1 - ss(s, stop - 0.85 * brake, stop + 0.1) : ss(s, go, go + ramp)),
    landings: { hind: landings(true), fore: landings(false) },
    prints: Object.entries(steps).flatMap(([leg, s]) => s.map((q) => [q.to + restOf(t, leg, 3)[0], restOf(t, leg, 3)[2]])),
  };
}

/** ある時刻の足先。体の座標での位置 p と、足の甲・指の角度。lift は持ち上げる高さ、heel はけり出すときのかかとの上がり、flex は宙での曲がり */
export function footAt(t, plan, leg, s, { lift = 0.25, heel = 0.4, flex = 0.45, narrow = 0.96 } = {}) {
  const list = plan.steps[leg], rest = restOf(t, leg, 3), root = plan.rootX(s);
  let i = list.length - 1;
  while (i > 0 && s < list[i].t0) i--;
  const q = list[i], next = list[i + 1], put = (x, y, pitch, toe) => ({ p: [x + rest[0] - root, rest[1] + y, rest[2] * narrow], pitch, toe });
  const swing = clamp((s - q.t0) / (q.t1 - q.t0), 0, 1);
  if (s >= q.t0 && swing < 1) {
    const go = ss(swing, 0.02, 0.96), up = Math.sin(Math.PI * swing ** 0.85) * ss(swing, 0, 0.18) * (1 - 0.6 * ss(swing, 0.72, 1));
    const bend = Math.sin(Math.PI * ss(swing, 0, 0.85));
    const small = clamp((q.to - q.from) / plan.stride, 0.35, 1);
    return put(mix(q.from, q.to, go), lift * small * up, (-heel * (1 - ss(swing, 0.05, 0.8)) - flex * bend) * small, -0.35 * bend * small);
  }
  const x = s < q.t0 ? q.from : q.to;
  const off = next ? ss(s, next.t0 - 0.24 * plan.stance * plan.cycle, next.t0) : 0;
  return put(x, 0, -heel * off * (next ? clamp((next.to - next.from) / plan.stride, 0.35, 1) : 0), 0);
}

/** 足がつくたびに伝わる、ずしんというゆれ（freq は1秒の回数、decay は静まる速さ、lag は遅れ） */
export const thud = (times, t, freq, decay, lag = 0) => {
  let v = 0;
  for (const s of times) {
    const d = t - s - lag;
    if (d > 0 && d < 3) v += Math.exp(-decay * d) * Math.sin(TAU * freq * d);
  }
  return v;
};

// ============================================================
// 足の関節の逆算：体がどう傾いても、足先は決めた場所から動かない
// ============================================================
const V = (a) => new THREE.Vector3(...a);
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
/** 骨の、体の座標での場所と向き */
const frameOf = (bone) => {
  const chain = [], m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let b = bone; b?.isBone; b = b.parent) chain.unshift(b);
  for (const b of chain) {
    b.updateMatrix();
    m.multiply(b.matrix);
    q.multiply(b.quaternion);
  }
  return { m, q };
};
/** ベクトル a と、それに直角な p で決まる向き */
const basis = (a, p) => {
  const x = a.clone().normalize(), z = x.clone().cross(p).normalize(), y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
/** 足を1本、足先 p（指の付け根）に合わせる。返すのは、とどかなかった長さ（m） */
export function plantFoot(t, leg, { p, pitch = 0, toe = 0, yaw = 0 }) {
  const { bones, tag } = LEGS[leg], B = bones.map((n) => t.bones[`${n}.${tag}`]);
  const [h0, k0, a0, b0] = bones.map((n) => V(t.rest[`${n}.${tag}`]));
  const { m, q: parent } = frameOf(B[0].parent);
  const hip = B[0].position.clone().applyMatrix4(m);
  const turn = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  const thigh0 = k0.clone().sub(h0), shin0 = a0.clone().sub(k0), L1 = thigh0.length(), L2 = shin0.length();
  const footAtPitch = (a) => turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, a));
  const ankleOf = (q) => V(p).sub(b0.clone().sub(a0).applyQuaternion(q));
  const far = (a) => ankleOf(footAtPitch(a)).distanceTo(hip) - (L1 + L2) * 0.997;
  if (far(pitch) > 0) {
    // 足がのびきるときは、かかと（つま先）を少し上げて、とどかせる
    let a = pitch, c = pitch, best = pitch;
    for (let d = 0.03; d < 0.8 && far(c) > 0; d += 0.03) for (const m of [pitch - d, pitch + d]) {
      if (far(m) < far(best)) best = m;
      if (far(m) <= 0 && far(c) > 0) c = m;
    }
    if (far(c) > 0) pitch = best;
    else {
      for (let i = 0; i < 20; i++) {
        const m = (a + c) / 2;
        if (far(m) > 0) a = m;
        else c = m;
      }
      pitch = c;
    }
  }
  const foot = footAtPitch(pitch), toes = footAtPitch(toe);
  const ankle = ankleOf(foot);
  const line0 = a0.clone().sub(h0).normalize(), pole0 = thigh0.clone().addScaledVector(line0, -thigh0.dot(line0)).normalize();
  const D = ankle.clone().sub(hip), want = D.length(), d = clamp(want, Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.9975);
  const line = D.normalize(), pole = pole0.clone().applyQuaternion(turn);
  pole.addScaledVector(line, -pole.dot(line)).normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), k = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
  const thigh = line.clone().multiplyScalar(a).addScaledVector(pole, k), shin = line.clone().multiplyScalar(d).sub(thigh);
  const q1 = basis(thigh, pole).multiply(basis(thigh0, pole0).invert()), q2 = basis(shin, pole).multiply(basis(shin0, pole0).invert());
  B[0].quaternion.copy(parent.clone().invert().multiply(q1));
  B[1].quaternion.copy(q1.clone().invert().multiply(q2));
  B[2].quaternion.copy(q2.clone().invert().multiply(foot));
  B[3].quaternion.copy(foot.clone().invert().multiply(toes));
  return want - d;
}

/** 4本足のポーズをつける。hips・spine・neck・head・tail の角度は [上下, 左右, ひねり] */
export function applyQuad(t, p) {
  const b = t.bones, set = (name, [z = 0, y = 0, x = 0] = []) => b[name].rotation.set(x, y, z);
  const h = p.hips ?? {};
  b.hips.position.copy(t.restPos.hips).add({ x: h.x ?? 0, y: h.y ?? 0, z: h.z ?? 0 });
  set("hips", [h.pitch, h.yaw, h.roll]);
  [0, 1].forEach((i) => set(`spine${i + 1}`, p.spine?.[i]));
  [0, 1, 2].forEach((i) => set(`neck${i + 1}`, p.neck?.[i]));
  set("head", p.head);
  b.jaw.rotation.set(p.grind ?? 0, 0, t.gape - (p.jaw ?? 0));
  for (let i = 0; i < 6; i++) set(`tail${i + 1}`, p.tail?.[i]);
  // 息：あばらのあたりがふくらむ（先の骨には大きさを伝えない）
  const k = p.breath ?? 0;
  b.spine1.scale.set(1, 1 + 0.6 * k, 1 + k);
  b.spine2.scale.set(1, 1 / (1 + 0.6 * k), 1 / (1 + k));
  // かたの骨は、前足が前後に出るのに合わせて、体の横で少しすべる
  for (const leg of ["LF", "RF"]) {
    const name = `upperArm.${LEGS[leg].tag}`, reach = p.feet[leg].p[0] - restOf(t, leg, 3)[0], size = t.rest[name][1];
    b[name].position.copy(t.restPos[name]);
    b[name].position.x += 0.1 * size * Math.tanh((0.2 * reach) / (0.1 * size));
  }
  const short = Object.fromEntries(Object.keys(LEGS).map((leg) => [leg, plantFoot(t, leg, p.feet[leg])]));
  t.eyes.forEach((e, i) => {
    e.quaternion.copy(e.userData.rest);
    e.rotateY((i ? -1 : 1) * (p.eyes?.[0] ?? 0));
    e.rotateX(p.eyes?.[1] ?? 0);
  });
  return short;
}

/**
 * 歩いているときの、体のゆれ（止まると消える）。返す値を、演技の動きに足して使う。
 * 腰は体重のかかった足のほうへ寄り、骨盤は出ていく足のほうへ回る。肩は4分の1周期おくれる
 */
export function walkBody(plan, s, { bob = 0.03, sway = 0.05, roll = 0.02, yaw = 0.04, sink = 0.02, length = 1.6, tailWave = 0.05 } = {}) {
  const k = plan.going(s), ph = plan.phase(s) * TAU, mid = (plan.stance / 2) * TAU, { hind, fore } = plan.landings;
  const hipY = -k * bob * Math.cos(2 * (ph - mid) + Math.PI) - sink * thud(hind, s, 2.6, 7);
  const chestY = -k * bob * 1.1 * Math.cos(2 * (ph - TAU / 4 - mid) + Math.PI) - 1.15 * sink * thud(fore, s, 2.7, 7);
  const pitch = (chestY - hipY) / length;
  const hipZ = -k * sway * Math.cos(ph - mid), chestZ = -k * sway * 0.9 * Math.cos(ph - TAU / 4 - mid);
  const turn = -k * yaw * Math.cos(ph), chestTurn = -k * yaw * 0.8 * Math.cos(ph - TAU / 4) - (chestZ - hipZ) / length;
  const tilt = k * roll * Math.cos(ph - mid), chestTilt = k * roll * Math.cos(ph - TAU / 4 - mid);
  const drop = thud(fore, s, 2.1, 5, 0.07);
  return {
    k, hipY, chestY, pitch, turn, drop,
    hips: { y: hipY, z: hipZ, pitch, yaw: turn, roll: tilt },
    spine: [[0, (chestTurn - turn) / 2, (chestTilt - tilt) / 2], [0, (chestTurn - turn) / 2, (chestTilt - tilt) / 2]],
    chestTurn, chestTilt,
    /** しっぽ：腰から先へ、おくれて波うつ */
    tail: (n = 6) => Array.from({ length: n }, (_, i) => [
      (i === 0 ? -pitch : 0) - 0.4 * sink * (i + 1) * thud(hind, s, 1.8, 4.5, 0.07 * (i + 1)),
      (i === 0 ? -0.6 * turn : 0) + k * tailWave * Math.sin(ph - 0.5 - i * 0.55),
      0,
    ]),
  };
}

// ============================================================
// カメラ
// ============================================================
/** keys は { t, pos, target, fov } の並び。手で持ったような小さなゆれと、地面のゆれ（jolt）を足す */
export function handheld(keys, { shake = 1, jolt = () => 0, aperture = 0.06 } = {}) {
  const lane = (f) => track(keys.map((k) => [k.t, f(k)]));
  const pos = [0, 1, 2].map((i) => lane((k) => k.pos[i])), target = [0, 1, 2].map((i) => lane((k) => k.target[i])), fov = lane((k) => k.fov);
  return (t) => {
    const n = (s, f) => shake * (Math.sin(TAU * f * t + s) + 0.6 * Math.sin(TAU * f * 2.3 * t + s * 1.7) + 0.3 * Math.sin(TAU * f * 4.1 * t + s * 2.9));
    return {
      pos: pos.map((f, i) => f(t) + 0.012 * n(i * 2.1, 0.31)),
      target: target.map((f, i) => f(t) + 0.03 * n(1 + 2 * i, 0.25) + (i === 1 ? jolt(t) : 0)),
      fov: fov(t), roll: 0.004 * n(7, 0.19) + 0.2 * jolt(t), aperture,
    };
  };
}
