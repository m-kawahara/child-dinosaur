// できあがったモデル（model.bin / model.json。ほかの恐竜は <名前>.bin / <名前>.json）を読んで、骨・歯・目をつける。
import * as THREE from "three";
import { eyeFrag, plainVert, skinFrag, skinVert, toothFrag } from "./shaders.js";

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
