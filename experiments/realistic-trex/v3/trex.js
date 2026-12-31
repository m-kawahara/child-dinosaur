// できあがったモデル（model.bin / model.json。ほかの恐竜は <名前>.bin / <名前>.json）を読んで、骨・歯・目をつける。
import * as THREE from "three";
import { clothFrag, eyeFrag, plainVert, skinFrag, skinVert, toothFrag } from "./shaders.js";

/** 骨組み。rest は骨の付け根、tail は先の、もとの場所 */
export function makeSkeleton(meta) {
  const bones = {}, rest = {}, tail = {};
  const list = meta.bones.map((b) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bones[b.name] = bone;
    rest[b.name] = b.head;
    tail[b.name] = b.tail;
    return bone;
  });
  meta.bones.forEach((b, i) => {
    if (b.parent < 0) return list[i].position.set(...b.head);
    const p = meta.bones[b.parent].head;
    list[i].position.set(b.head[0] - p[0], b.head[1] - p[1], b.head[2] - p[2]);
    list[b.parent].add(list[i]);
  });
  const restPos = Object.fromEntries(meta.bones.map((b, i) => [b.name, list[i].position.clone()]));
  return { bones, rest, tail, list, restPos };
}

export async function loadTrex(engine, tex, base, name = "model") {
  const [meta, buf] = await Promise.all([fetch(`${base}${name}.json`).then((r) => r.json()), fetch(`${base}${name}.bin`).then((r) => r.arrayBuffer())]);
  const n = meta.vertexCount, o = meta.offsets;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(buf, o.position, n * 3), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Int16Array(buf, o.normal, n * 4), 4, true));
  g.setAttribute("aColor", new THREE.BufferAttribute(new Uint8Array(buf, o.color, n * 4), 4, true));
  g.setAttribute("aAux", new THREE.BufferAttribute(new Uint8Array(buf, o.aux, n * 4), 4, true));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(buf, o.skinIndex, n * 4), 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(buf, o.skinWeight, n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, o.index, meta.indexCount), 1));
  // 法線の4つ目の数は、膜のうすさ（つばさのある恐竜だけ）
  const w = g.attributes.normal.array, thin = Float32Array.from({ length: n }, (_, i) => w[i * 4 + 3] / 32767);
  const defines = thin.some((t) => t > 0) ? { THIN: 1 } : {};
  if (defines.THIN) g.setAttribute("aThin", new THREE.BufferAttribute(thin, 1));

  const { bones, rest, tail, list, restPos } = makeSkeleton(meta);

  const group = new THREE.Group();
  const uniforms = { ...engine.u, uPebble: { value: tex.pebble }, uWrinkle: { value: tex.wrinkle }, uNoise: { value: tex.noise }, uRelief: { value: new THREE.Vector4(0.42, 0.5, 0.5, 0) }, uSheen: { value: meta.sheen ?? 1 } };
  // 深いしわや薄いまぶたで裏返った小さな三角形が、穴（空が透けた白い点）に見えないように、両面を描く
  const side = THREE.DoubleSide;
  const body = new THREE.SkinnedMesh(g, new THREE.ShaderMaterial({ vertexShader: skinVert, fragmentShader: skinFrag, uniforms, side, defines }));
  body.add(list[meta.bones.findIndex((b) => b.parent < 0)]);
  body.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(list));
  body.frustumCulled = false;
  group.add(body);
  engine.caster(body);

  // 歯：骨ごとに1つのメッシュにまとめる
  const toothMat = new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: toothFrag, uniforms: engine.u, side: THREE.DoubleSide });
  for (const bone of ["head", "jaw"]) {
    const teeth = meta.teeth.filter((t) => t.bone === bone);
    if (!teeth.length) continue;
    const mesh = new THREE.Mesh(teethGeometry(teeth), toothMat);
    mesh.position.set(...rest[bone].map((x) => -x));
    bones[bone].add(mesh);
    engine.caster(mesh);
  }
  // 目
  const { inner, outer } = meta.eyes[0].iris ?? { inner: [0.2, 0.088, 0.022], outer: [0.07, 0.028, 0.01] };
  const eyeMat = new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: eyeFrag, uniforms: { ...engine.u, uNoise: { value: tex.noise }, uIrisIn: { value: new THREE.Vector3(...inner) }, uIrisOut: { value: new THREE.Vector3(...outer) }, uSlit: { value: meta.eyes[0].slit ? 1 : 0 } } });
  const eyes = meta.eyes.map((e) => {
    const z = new THREE.Vector3(...e.axis).normalize();
    const y = new THREE.Vector3(...e.up).addScaledVector(z, -z.dot(new THREE.Vector3(...e.up))).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    const m = new THREE.Mesh(new THREE.SphereGeometry(e.radius, 64, 48), eyeMat);
    m.position.set(...e.center.map((c, i) => c - rest.head[i]));
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    m.userData.rest = m.quaternion.clone();
    bones.head.add(m);
    engine.caster(m);
    return m;
  });
  engine.scene.add(group);
  return { group, bones, rest, tail, restPos, eyes, gape: meta.gape, meta, body };
}

/** まわしの場所（体の前後 x）・はば・色 */
const MAWASHI = {
  trex: { x: 1.32, half: 0.34, color: [0.018, 0.05, 0.3] },
  triceratops: { x: 1.12, half: 0.34, color: [0.4, 0.37, 0.31] },
};
/**
 * まわし：胴の形を測って、少し浮かせた帯をまく。背中に結び目、下にさがり（ひも）をつける。
 * 重みは、いちばん近い肌からもらうので、体が曲がってもいっしょに動く
 */
export function addMawashi(engine, tex, m, kind) {
  const { x: X, half, color } = MAWASHI[kind], src = m.body.geometry.attributes, names = m.meta.bones.map((b) => b.name);
  const limb = names.map((n) => /thigh|shin|foot|toe|Arm|arm|hand|finger/.test(n)), P = src.position.array, SI = src.skinIndex.array, SW = src.skinWeight.array;
  const COLS = 10, SEG = 120, TAU = Math.PI * 2, near = [];
  for (let i = 0; i < src.position.count; i++) {
    if (Math.abs(P[i * 3] - X) > half + 0.1) continue;
    let w = 0;
    for (let k = 0; k < 4; k++) if (limb[SI[i * 4 + k]]) w += SW[i * 4 + k];
    if (w < 128) near.push(i);
  }
  let top = -9, bottom = 9;
  for (const i of near) [top, bottom] = [Math.max(top, P[i * 3 + 1]), Math.min(bottom, P[i * 3 + 1])];
  const cy = (top + bottom) / 2;
  // 向きごとの、胴の太さ（いちばん外の肌）
  const rings = Array.from({ length: COLS + 1 }, (_, c) => {
    const x = X + half * ((2 * c) / COLS - 1), best = Array.from({ length: SEG }, () => ({ d: 0, i: -1 }));
    for (const i of near) {
      if (Math.abs(P[i * 3] - x) > 0.07) continue;
      const y = P[i * 3 + 1] - cy, z = P[i * 3 + 2], d = Math.hypot(y, z), s = Math.floor(((Math.atan2(y, z) / TAU + 1) % 1) * SEG);
      if (d > best[s].d) best[s] = { d, i };
    }
    for (let s = 0; s < SEG; s++) for (let k = 1; best[s].i < 0 && k < SEG; k++) for (const o of [s + k, s - k + SEG]) if (best[o % SEG].i >= 0 && best[s].i < 0) best[s] = { ...best[o % SEG] };
    return best.map((q, s) => ({ x, i: q.i, d: [-3, -2, -1, 0, 1, 2, 3].reduce((v, k) => v + best[(s + k + SEG) % SEG].d, 0) / 7 }));
  });
  const pos = [], uv = [], si = [], sw = [], idx = [];
  const put = (x, y, z, u, v, i) => {
    pos.push(x, y, z);
    uv.push(u, v);
    for (let k = 0; k < 4; k++) {
      si.push(SI[i * 4 + k]);
      sw.push(SW[i * 4 + k] / 255);
    }
    return pos.length / 3 - 1;
  };
  const grid = (rows, cols, at) => {
    const start = pos.length / 3;
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) at(r, c);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const p = start + r * (cols + 1) + c, q = p + cols + 1;
      idx.push(p, q, p + 1, p + 1, q, q + 1);
    }
  };
  const skinAt = (c, s) => rings[c][((s % SEG) + SEG) % SEG];
  grid(COLS, SEG, (c, s) => {
    const q = skinAt(c, s), a = ((s + 0.5) / SEG) * TAU, edge = Math.min(c, COLS - c), d = q.d + (edge === 0 ? -0.03 : edge === 1 ? 0.05 : 0.065);
    put(q.x, cy + d * Math.sin(a), d * Math.cos(a), c / COLS, (s / SEG) * 9, q.i);
  });
  // 結び目：背中の上の、ふっくらした布のたば
  const back = skinAt(COLS / 2, SEG / 4), ball = (x0, y0, z0, rx, ry, rz) => grid(12, 20, (r, c) => {
    const a = (r / 12) * Math.PI, b = (c / 20) * TAU, sq = (v) => Math.sign(v) * Math.abs(v) ** 0.7;
    put(x0 + rx * sq(Math.sin(a) * Math.cos(b)), y0 + ry * sq(Math.cos(a)), z0 + rz * sq(Math.sin(a) * Math.sin(b)), 0.5 + 0.4 * Math.cos(b), (r / 12) * 0.5, back.i);
  });
  ball(X, cy + back.d + 0.1, 0, 0.17, 0.13, 0.17);
  ball(X - 0.27, cy + back.d + 0.1, 0, 0.17, 0.09, 0.26);
  ball(X + 0.25, cy + back.d + 0.09, 0, 0.15, 0.08, 0.2);
  // さがり：帯の下のほうから、まっすぐたれるひも
  for (let k = 0; k < 15; k++) {
    const s = Math.round(SEG * (0.59 + 0.32 * ((k + 0.5) / 15))), q = skinAt(COLS / 2, s), a = ((s + 0.5) / SEG) * TAU, d = q.d + 0.07, y0 = cy + d * Math.sin(a), z0 = d * Math.cos(a);
    grid(8, 8, (r, c) => {
      const b = (c / 8) * TAU, rad = 0.024 * (r === 8 ? 0.2 : 1);
      put(X + 0.08 * Math.sin(k * 2.4) + rad * Math.cos(b), y0 + 0.05 - (0.46 * r) / 8, z0 + rad * Math.sin(b), 0.5, 0.1 * r, q.i);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(g, new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: clothFrag, side: THREE.DoubleSide, uniforms: { ...engine.u, uNoise: { value: tex.noise }, uDye: { value: new THREE.Vector3(...color) } } }));
  m.group.add(mesh);
  mesh.bind(m.body.skeleton, m.body.bindMatrix);
  mesh.frustumCulled = false;
  engine.caster(mesh);
}

function teethGeometry(teeth) {
  const RINGS = 12, SEG = 14;
  const pos = [], nrm = [], col = [], idx = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const t of teeth) {
    const base = new THREE.Vector3(...t.base), dir = new THREE.Vector3(...t.dir), bend = new THREE.Vector3(...t.bend);
    bend.addScaledVector(dir, -bend.dot(dir)).normalize();
    const side = new THREE.Vector3().crossVectors(dir, bend);
    const at = (r, s, out) => {
      const k = r / RINGS;
      const rad = t.radius * Math.pow(Math.max(1 - Math.pow(k, 1.75), 0), 0.72) * (k < 0.12 ? 0.9 + 0.8 * k : 1);
      const ang = (s / SEG) * Math.PI * 2;
      return out.copy(base).addScaledVector(dir, t.length * k).addScaledVector(bend, t.length * 0.24 * k * k + rad * 1.12 * Math.cos(ang)).addScaledVector(side, rad * 0.86 * Math.sin(ang));
    };
    const start = pos.length / 3;
    for (let r = 0; r <= RINGS; r++)
      for (let s = 0; s < SEG; s++) {
        const p = at(r, s, new THREE.Vector3());
        const rr = Math.min(r, RINGS - 0.5);
        at(rr, s + 0.5, a).sub(at(rr, s - 0.5, b));
        const u = a.clone();
        at(rr + 0.4, s, a).sub(at(rr - 0.4, s, b));
        const n = u.cross(a).normalize();
        const out = p.clone().sub(base).addScaledVector(dir, -p.clone().sub(base).dot(dir)).addScaledVector(bend, -t.length * 0.24 * (r / RINGS) ** 2);
        if (n.dot(out) < 0 || r === RINGS) (r === RINGS ? n.copy(dir) : n.negate());
        pos.push(p.x, p.y, p.z);
        nrm.push(n.x, n.y, n.z);
        const k = r / RINGS;
        // 根もとは黄ばんで茶色く、先は象げ色。1本ごとに少しちがう
        const w = 0.86 + 0.2 * (t.tone ?? 0.5);
        const c = [(0.56 + 0.28 * k) * w, (0.44 + 0.33 * k) * w, (0.29 + 0.36 * k) * w];
        col.push(...c, 0.8);
      }
    for (let r = 0; r < RINGS; r++)
      for (let s = 0; s < SEG; s++) {
        const p = start + r * SEG + s, q = start + r * SEG + ((s + 1) % SEG);
        idx.push(p, q, p + SEG, q, q + SEG, p + SEG);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
