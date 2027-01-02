// 海の中の景色：砂の海底、岩、ゆれる水面、ただよう小さなつぶ、魚の群れ。海のは虫類（sea-clips.js）の映像で使う。
import * as THREE from "three";
import { COMMON, plainVert } from "./shaders.js";

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** 水の中の光。太陽の光は水面で曲がるので、高い所からさす。どの光も、青緑にそまっている */
export const SEA_LIGHT = {
  sunDir: V(0.3, 0.88, 0.34), sunColor: V(6.9, 7.3, 7.2), zenith: V(0.36, 0.78, 0.95), horizon: V(0.06, 0.2, 0.3), glow: V(0.5, 0.9, 0.9), ground: V(0.24, 0.23, 0.18),
  fogColor: V(0, 0, 0), fog: [0.001, 0.1, 0], canopy: [0, 0],
};
export const SEA_LOOK = { exposure: 2.6, contrast: 1.72, saturation: 1.12, levels: [0.01, 0.86], bloom: 0.13, vignette: 0.34 };

const LIT = /* glsl */ `
float sun(vec3 p, vec3 N) { return lookup(uSunMap, uSunMat, p + N * uBias.x * 1.5) * canopy(p); }
`;
const sandFrag = /* glsl */ `
${COMMON}${LIT}
varying vec3 vW, vN;
uniform sampler2D uNoise;
void main() {
  vec4 n = texture(uNoise, vW.xz * 0.045), f = texture(uNoise, vW.xz * 0.9), g = texture(uNoise, vW.xz * 3.1);
  // 波がつくった、砂のすじ
  float w = vW.x * 5.2 + vW.z * 1.6 + 9.0 * (n.g - 0.5) + 2.0 * (texture(uNoise, vW.xz * 0.16).b - 0.5), near = exp(-0.05 * length(vW - uCam));
  float amp = smoothstep(0.35, 0.6, texture(uNoise, vW.xz * 0.02 + 0.3).g) * 0.24 * near;
  vec3 N = normalize(vN + vec3(cos(w) * amp * 1.0, 0.0, cos(w) * amp * 0.3) + 0.3 * near * vec3(f.r - 0.5, 0.0, f.b - 0.5) + 0.25 * near * vec3(g.r - 0.5, 0.0, g.b - 0.5)), V = normalize(uCam - vW);
  vec3 albedo = mix(vec3(0.23, 0.19, 0.13), vec3(0.36, 0.31, 0.23), 0.5 + 0.5 * sin(w) * amp * 4.0) * (0.72 + 0.5 * n.b) * (0.8 + 0.4 * g.g);
  vec3 c = albedo / PI * uSunColor * sun(vW, N) * max(dot(N, uSunDir), 0.0);
  c += envLight(vW) * lookup(uEnvMap, uEnvMat, vW + N * uBias.y) * max(dot(N, uEnvDir), 0.0) * albedo / PI;
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;
const rockFrag = /* glsl */ `
${COMMON}${LIT}
varying vec3 vW, vN;
uniform sampler2D uNoise;
void main() {
  vec3 N = normalize(vN);
  vec4 a = texture(uNoise, vW.xz * 0.31 + vW.y * 0.17), b = texture(uNoise, vW.xy * 1.1 + vW.z * 0.6);
  N = normalize(N + 0.7 * vec3(a.r - 0.5, a.g - 0.5, a.b - 0.5) + 0.7 * vec3(b.r - 0.5, b.g - 0.5, b.b - 0.5));
  vec3 albedo = mix(vec3(0.1, 0.095, 0.085), vec3(0.22, 0.2, 0.17), a.g) * (0.6 + 0.8 * b.g);
  albedo = mix(albedo, vec3(0.1, 0.13, 0.05), 0.75 * smoothstep(0.2, 0.9, N.y) * smoothstep(0.42, 0.6, a.b)); // 上の面に生えた藻
  albedo = mix(albedo, vec3(0.36, 0.2, 0.2), 0.6 * smoothstep(0.58, 0.66, b.b) * smoothstep(0.45, 0.6, a.g));
  vec3 c = albedo / PI * uSunColor * sun(vW, N) * max(dot(N, uSunDir), 0.0);
  c += envLight(vW) * lookup(uEnvMap, uEnvMat, vW + N * uBias.y * 1.5) * max(dot(N, uEnvDir), 0.0) * albedo / PI;
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;
/** 下から見た水面：真上の丸いはんいだけ空が見えて、ななめからは海の中が映る */
const surfaceFrag = /* glsl */ `
${COMMON}
varying vec3 vW;
uniform sampler2D uNoise;
void main() {
  vec3 d = normalize(vW - uCam);
  float t = uWater.y;
  vec4 a = texture(uNoise, vW.xz * 0.021 + vec2(0.006, 0.003) * t), b = texture(uNoise, vW.xz * 0.073 - vec2(0.008, 0.011) * t), e = texture(uNoise, vW.xz * 0.23 + vec2(0.016, -0.012) * t);
  vec4 k = texture(uNoise, vW.xz * 0.61 + vec2(-0.03, 0.022) * t);
  vec3 N = normalize(vec3((a.g - 0.5) * 0.3 + (b.g - 0.5) * 0.42 + (e.g - 0.5) * 0.5 + (k.g - 0.5) * 0.3, -1.0, (a.b - 0.5) * 0.3 + (b.b - 0.5) * 0.42 + (e.b - 0.5) * 0.5 + (k.b - 0.5) * 0.3));
  vec3 r = refract(d, N, 1.33);
  vec3 c = waterColor(reflect(d, N)) * 1.1;
  if (dot(r, r) > 0.1) {
    float F = pow(1.0 - max(dot(r, -N), 0.0), 4.0), s = max(dot(r, normalize(vec3(uSunMean.x * 1.5, uSunMean.y, uSunMean.z * 1.5))), 0.0);
    c = mix(vec3(0.85, 1.25, 1.35) * (0.9 + 0.5 * s * s) + vec3(9.0) * pow(s, 90.0) + vec3(2.0) * pow(s, 12.0), c, F);
  }
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;
const fishFrag = /* glsl */ `
${COMMON}${LIT}
varying vec3 vW, vN, vL;
varying vec4 vTint;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  if (dot(N, V) < 0.0) N = -N;
  // 背中は青黒く、わき腹は銀色、おなかは白い
  float y = vL.y / 0.16;
  vec3 albedo = mix(vec3(0.62, 0.66, 0.66), vec3(0.06, 0.1, 0.13), smoothstep(0.05, 0.6, y)) * vTint.rgb;
  albedo *= 1.0 - 0.9 * smoothstep(0.035, 0.022, length(vec2(vL.x - 0.36, vL.y - 0.025)));
  float s = sun(vW, N);
  vec3 c = albedo / PI * uSunColor * s * max(dot(N, uSunDir), 0.0) + uSunColor * s * max(dot(N, uSunDir), 0.0) * ggx(N, V, uSunDir, 0.3, 0.35);
  c += envLight(vW) * max(dot(N, uEnvDir), 0.0) * albedo / PI + 0.35 * waterColor(reflect(-V, N)) * smoothstep(0.5, 0.0, y);
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;
const speckFrag = /* glsl */ `
${COMMON}
varying vec3 vW;
varying vec4 vTint;
void main() {
  vec3 c = vTint.rgb * (uSunColor * canopy(vW) * 0.16 + uSkyIrr * 0.2);
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

const bump = (x, z) => 0.5 * Math.sin(x * 0.11 + 1.3 * Math.sin(z * 0.083)) + 0.35 * Math.sin(z * 0.17 + x * 0.07 + 2) + 0.15 * Math.sin(x * 0.41 - z * 0.33);
/** 細かい頂点を足さずに、色だけ白くした頂点の色をつける（plainVert が使う） */
const white = (g) => g.setAttribute("aColor", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4));

/** 魚：つりがね形の体に、しっぽと背びれをつけた、長さ 1 の形（x が前） */
function fishGeometry() {
  const pos = [], idx = [], R = 16, S = 10;
  for (let i = 0; i <= R; i++) for (let j = 0; j < S; j++) {
    const t = i / R, x = 0.5 - 0.84 * t, h = 0.155 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.035)) ** 0.75 + 0.008, a = (j / S) * TAU;
    pos.push(x, h * Math.cos(a), 0.42 * h * Math.sin(a));
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) {
    const a = i * S + j, b = i * S + ((j + 1) % S);
    idx.push(a, b, a + S, b, b + S, a + S);
  }
  const flat = (...P) => {
    const k = pos.length / 3;
    for (const [x, y] of P) pos.push(x, y, 0);
    for (let i = 1; i < P.length - 1; i++) idx.push(k, k + i, k + i + 1);
  };
  flat([-0.28, 0.03], [-0.52, 0.19], [-0.43, 0]);
  flat([-0.28, -0.03], [-0.43, 0], [-0.52, -0.19]);
  flat([0.12, 0.13], [-0.1, 0.235], [-0.16, 0.12]);
  flat([-0.02, -0.14], [-0.16, -0.2], [-0.17, -0.1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  white(g);
  return g;
}

/**
 * 海を作る。surface は水面の高さ、center はつぶを散らす中心、schools は魚の群れ { at(t): [x, y, z], heading(t), n, size, spread }、
 * keep は岩を置かない所 [x, z, 半径]、rockDetail は岩の細かさ（小さくすると、GPU のない機械で速い）。返すのは、時刻を進める関数
 */
export function buildOcean(engine, tex, { seed = 3, surface = 15, center = [0, 5, 0], specks = 2600, room = 12, schools = [], keep = [], absorb = [0.085, 0.03, 0.023], rocks = 46, rockDetail = 13 } = {}) {
  const { u, scene } = engine, r = rng(seed);
  u.uWater.value.set(surface, 0, 0.9, 3.2);
  u.uAbsorb.value.set(...absorb);
  u.uDeep.value.set(0.0025, 0.021, 0.046);
  u.uShallow.value.set(0.03, 0.165, 0.25);
  const mat = (fragmentShader, extra = {}) => new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader, uniforms: { ...u, uNoise: { value: tex.noise } }, ...extra });
  const add = (mesh, shade = true) => {
    mesh.frustumCulled = false;
    scene.add(mesh);
    if (shade) engine.caster(mesh);
    return mesh;
  };
  // 海底：遠くほど粗い、丸い板
  const height = (x, z) => 0.55 * bump(x, z) - 0.3;
  const sand = new THREE.CircleGeometry(1, 128, 0, TAU);
  {
    const RINGS = 150, SEG = 160, pos = [], idx = [];
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++) {
      const q = 130 * (i / RINGS) ** 1.8, a = (j / SEG) * TAU, x = center[0] + q * Math.cos(a), z = center[2] + q * Math.sin(a);
      pos.push(x, height(x, z), z);
      if (i < RINGS && j < SEG) idx.push(i * (SEG + 1) + j, i * (SEG + 1) + j + 1, (i + 1) * (SEG + 1) + j, i * (SEG + 1) + j + 1, (i + 1) * (SEG + 1) + j + 1, (i + 1) * (SEG + 1) + j);
    }
    sand.setIndex(idx);
    sand.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    sand.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    sand.computeVertexNormals();
    white(sand);
  }
  add(new THREE.Mesh(sand, mat(sandFrag)), false);
  // 岩：でこぼこにした玉を、かたまりで置く
  const tints = (n, f) => new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => f(Math.floor(i / 4), i % 4)), 4);
  for (let k = 0; k < 3; k++) {
    const g = new THREE.IcosahedronGeometry(1, rockDetail), p = g.attributes.position, s = k * 7.3;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = Math.sin(v.x * 2.3 + s) * Math.sin(v.y * 2.9 + 1 + s) * Math.sin(v.z * 2.6 + 2), m = Math.sin(v.x * 6.1 + 2 * v.y + s) * Math.sin(v.z * 7 + 3 * v.x), o = Math.sin(v.x * 15 + 5 * v.z + s) * Math.sin(v.y * 17 + 4 * v.x);
      v.multiplyScalar(1 + 0.42 * n + 0.13 * m + 0.035 * o);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    white(g);
    const list = [];
    for (let i = 0; list.length < rocks / 3 && i < 900; i++) {
      const a = r() * TAU, q = 5 + 48 * r() ** 0.8, x = center[0] + q * Math.cos(a), z = center[2] + q * Math.sin(a), big = 0.35 + 1.7 * r() ** 3 + q * 0.016;
      if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + big)) continue;
      for (let c = 0; c < 3; c++) {
        const b = big * (c ? 0.25 + 0.3 * r() : 1), t = r() * TAU, e = c ? big * 1.05 : 0, X = x + e * Math.cos(t), Z = z + e * Math.sin(t);
        list.push(new THREE.Matrix4().compose(V(X, height(X, Z) + 0.1 * b, Z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 * r(), TAU * r(), 0.5 * r())), V(b * (0.9 + 0.5 * r()), b * (0.5 + 0.4 * r()), b)));
      }
    }
    const m = new THREE.InstancedMesh(g, mat(rockFrag), list.length);
    list.forEach((q, i) => m.setMatrixAt(i, q));
    g.setAttribute("aTint", tints(list.length, () => 1));
    add(m);
  }
  // 水面
  const top = new THREE.PlaneGeometry(700, 700).rotateX(Math.PI / 2).translate(center[0], surface, center[2]);
  white(top);
  add(new THREE.Mesh(top, mat(surfaceFrag, { side: THREE.DoubleSide })), false);
  // ただよう小さなつぶ
  const dust = new THREE.OctahedronGeometry(1, 0);
  white(dust);
  const spots = Array.from({ length: specks }, () => ({ p: [0, 1, 2].map((i) => center[i] + (i === 1 ? 0.7 : 1) * room * (2 * r() - 1)), s: 0.0022 + 0.006 * r() ** 4, a: r() * TAU }));
  const motes = new THREE.InstancedMesh(dust, mat(speckFrag), specks);
  dust.setAttribute("aTint", tints(specks, (i) => 0.25 + 0.5 * ((i * 0.618) % 1)));
  add(motes, false);
  // 魚
  const groups = schools.map((s) => {
    const g = fishGeometry(), m = new THREE.InstancedMesh(g, mat(fishFrag, { side: THREE.DoubleSide }), s.n);
    g.setAttribute("aTint", tints(s.n, (i) => 0.75 + 0.4 * ((i * 0.618) % 1)));
    add(m);
    const gauss = () => (r() + r() + r() - 1.5) / 0.9;
    return { ...s, m, fish: Array.from({ length: s.n }, () => ({ o: s.spread.map((w) => w * gauss()), a: r() * TAU, k: 0.75 + 0.5 * r() })) };
  });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  return (t) => {
    u.uWater.value.y = t;
    spots.forEach(({ p, s, a }, i) => motes.setMatrixAt(i, M.makeScale(s, s, s).setPosition(p[0] + 0.05 * Math.sin(0.5 * t + a), p[1] + 0.04 * Math.sin(0.37 * t + 2 * a) - 0.01 * t, p[2] + 0.05 * Math.cos(0.43 * t + a))));
    motes.instanceMatrix.needsUpdate = true;
    for (const { m, fish, at, heading, size } of groups) {
      const [x, y, z] = at(t), h = heading(t), c = Math.cos(h), s = Math.sin(h);
      fish.forEach(({ o, a, k }, i) => {
        const X = o[0] + 0.12 * Math.sin(0.9 * t + a), Z = o[2] + 0.12 * Math.sin(0.7 * t + 2 * a);
        E.set(0, h + 0.13 * Math.sin(9 * k * t + a) + 0.12 * Math.sin(a * 3), 0.08 * Math.sin(0.8 * t + a), "YXZ");
        m.setMatrixAt(i, M.compose(V(x + X * c + Z * s, y + o[1] + 0.08 * Math.sin(0.6 * t + a), z - X * s + Z * c), Q.setFromEuler(E), V(size * k, size * k, size * k)));
      });
      m.instanceMatrix.needsUpdate = true;
    }
  };
}
