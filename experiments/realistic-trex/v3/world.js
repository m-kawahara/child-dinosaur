// 背景：白亜紀の終わりごろの、森の空き地。草原はまだないので、シダ・コケ・落ち葉・針葉樹・木生シダで作る。
import * as THREE from "three";
import { COMMON, plainVert } from "./shaders.js";

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

// ---------- 葉の絵 ----------
const canvasTexture = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.premultiplyAlpha = true; // 葉のふちが黒くにじまないように、シェーダーで割りもどす
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
};
const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
const blade = (x, x0, y0, a, len, w, fill) => {
  // 先のとがった細長い葉
  const c = Math.cos(a), s = Math.sin(a);
  const p = (u, v) => [x0 + u * c - v * s, y0 + u * s + v * c];
  x.fillStyle = fill;
  x.beginPath();
  x.moveTo(...p(0, 0));
  x.quadraticCurveTo(...p(len * 0.4, w), ...p(len, 0));
  x.quadraticCurveTo(...p(len * 0.4, -w), ...p(0, 0));
  x.fill();
};

/** シダの葉（下が付け根、上が先）。小さな葉どうしに、すき間がある */
const fernTexture = (seed) =>
  canvasTexture(1024, 2048, (x, W, H) => {
    const r = rng(seed);
    const n = 30, gap = (H * 0.93) / n;
    for (let i = 0; i < n; i++) {
      const t = 0.06 + (0.93 * i) / n, y = H * (1 - t);
      const len = W * 0.485 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)), 0.75) * (0.88 + 0.16 * r());
      for (const s of [-1, 1]) {
        const a = -(0.22 + 0.55 * t + 0.1 * (r() - 0.5)), dir = s > 0 ? a : Math.PI - a;
        const hue = 76 + 16 * r(), lum = 17 + 8 * t + 5 * r(), big = gap * 0.6;
        for (let d = 6; d < len; d += Math.max(5, big * 0.42 * Math.pow(1 - d / len, 0.45))) {
          const u = d / len, px = W / 2 + Math.cos(dir) * d, py = y + Math.sin(dir) * d;
          const l = big * Math.pow(1 - u, 0.5) * (0.85 + 0.3 * r()) + 3;
          for (const q of [-1, 1]) blade(x, px, py, dir + q * 1.12, l, l * 0.24, hsl(hue + 6 * r(), 32 + 10 * r(), lum + 7 * r()));
        }
        x.strokeStyle = hsl(66, 24, 27);
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(W / 2, y);
        x.lineTo(W / 2 + Math.cos(dir) * len * 0.95, y + Math.sin(dir) * len * 0.95);
        x.stroke();
      }
    }
    x.strokeStyle = hsl(46, 30, 22);
    x.lineCap = "round";
    for (let i = 0; i < 40; i++) {
      x.lineWidth = mix(15, 3, i / 40);
      x.beginPath();
      x.moveTo(W / 2, H * (1 - i / 40));
      x.lineTo(W / 2, H * (1 - (i + 1) / 40));
      x.stroke();
    }
  });

/** 針葉樹の枝（下が付け根）。たれた小枝に、短い葉がびっしりつく */
const sprayTexture = (seed) =>
  canvasTexture(512, 1024, (x, W, H) => {
    const r = rng(seed);
    const twig = (x0, y0, a, len, depth) => {
      const n = Math.max(6, Math.floor(len / 5));
      let px = x0, py = y0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        a += 0.05 * (r() - 0.5);
        const nx = px + (Math.cos(a) * len) / n, ny = py + (Math.sin(a) * len) / n;
        x.strokeStyle = hsl(28, 24, 17);
        x.lineWidth = Math.max(1, (depth === 0 ? 8 : 3) * (1 - t));
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(nx, ny);
        x.stroke();
        for (const s of [-1, 1]) {
          const l = (13 + 9 * r()) * (1 - 0.55 * t);
          blade(x, px, py, a + s * (0.7 + 0.35 * r()), l, 2.4, hsl(84 + 26 * r(), 20 + 13 * r(), 11 + 14 * r()));
        }
        if (depth === 0 && i % 3 === 1 && t > 0.06) for (const s of [-1, 1]) twig(nx, ny, a + s * (0.72 + 0.2 * r()), W * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t)), 0.7) * (0.65 + 0.45 * r()), 1);
        px = nx;
        py = ny;
      }
    };
    twig(W / 2, H * 0.995, -Math.PI / 2, H * 0.94, 0);
  });

/** 広い葉のしげみ */
const bushTexture = (seed) =>
  canvasTexture(512, 512, (x, W, H) => {
    const r = rng(seed);
    for (let i = 0; i < 230; i++) {
      const t = i / 230;
      const a = r() * TAU, d = Math.sqrt(r()) * W * 0.4;
      const px = W / 2 + Math.cos(a) * d, py = H / 2 + Math.sin(a) * d;
      const l = 32 + 30 * r();
      const dir = a + (r() - 0.5) * 1.6;
      blade(x, px, py, dir, l, l * 0.3, hsl(70 + 34 * r(), 22 + 14 * r(), 10 + 16 * t + 7 * r()));
      x.strokeStyle = hsl(80, 22, 30);
      x.lineWidth = 1;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + Math.cos(dir) * l * 0.85, py + Math.sin(dir) * l * 0.85);
      x.stroke();
    }
  });

/** 落ち葉：2x2 に4種類 */
const litterTexture = (seed) =>
  canvasTexture(512, 512, (x) => {
    const r = rng(seed);
    const cell = (i) => [128 + 256 * (i % 2), 128 + 256 * Math.floor(i / 2)];
    // かれた広い葉 2種
    for (const i of [0, 1]) {
      const [cx, cy] = cell(i);
      const h = 24 + 12 * i, l = 26 + 7 * i;
      for (let k = 0; k < 3; k++) blade(x, cx - 105 + 8 * k, cy + 12 * (k - 1) * i, 0.1 * (k - 1), 205, 78 - 10 * i, hsl(h, 38, l + 3 * k));
      x.strokeStyle = hsl(h, 28, l - 10);
      x.lineWidth = 4;
      x.beginPath();
      x.moveTo(cx - 118, cy);
      x.lineTo(cx + 96, cy);
      x.stroke();
      x.lineWidth = 2;
      for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx - 80 + k * 24, cy);
        x.lineTo(cx - 52 + k * 24, cy + s * (38 - Math.abs(k - 3) * 6));
        x.stroke();
      }
    }
    // 小枝
    {
      const [cx, cy] = cell(2);
      x.strokeStyle = hsl(26, 24, 21);
      x.lineCap = "round";
      let px = cx - 115, py = cy + 10;
      for (let k = 0; k < 12; k++) {
        const nx = px + 19, ny = py + 12 * (r() - 0.5);
        x.lineWidth = 9 - 0.5 * k;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(nx, ny);
        x.stroke();
        if (k % 4 === 2) {
          x.lineWidth = 4;
          x.beginPath();
          x.moveTo(nx, ny);
          x.lineTo(nx + 34, ny + (r() > 0.5 ? 1 : -1) * 34);
          x.stroke();
        }
        px = nx;
        py = ny;
      }
    }
    // 針葉の小枝（かれて赤茶）
    {
      const [cx, cy] = cell(3);
      for (let k = 0; k < 44; k++) for (const s of [-1, 1]) blade(x, cx - 110 + k * 5, cy, s * (0.75 + 0.2 * r()), 40 * (1 - k / 60) + 8, 3.4, hsl(20 + 12 * r(), 40, 23 + 12 * r()));
    }
  });

// ---------- 材質 ----------
/** 林の中は、空の光もとどきにくい */
const GLOOM = /* glsl */ `
uniform sampler2D uNoise;
float gloom(vec3 p) { return mix(1.0, 0.3 + 0.5 * clamp(p.y / 16.0, 0.0, 1.0), smoothstep(8.0, 20.0, length(p.xz) * 7.0 / uOpen.x)); }
`;
const leafFrag = /* glsl */ `
${COMMON}
${GLOOM}
varying vec3 vW, vN;
varying vec2 vUv;
varying vec4 vTint;
uniform sampler2D uAlpha;
uniform float uTrans;
void main() {
  vec4 t = texture(uAlpha, vUv, -1.6);
  if (t.a < 0.45) discard;
  vec3 albedo = pow(t.rgb / t.a, vec3(2.2)) * vTint.rgb;
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), V = normalize(uCam - vW);
  vec3 through = albedo * vec3(1.25, 1.3, 0.55) * uTrans; // 葉をすかして通る光
  float sh = lookup(uSunMap, uSunMat, vW + N * uBias.x * 0.5), se = lookup(uEnvMap, uEnvMat, vW + N * uBias.y * 0.5);
  sh *= canopy(vW);
  float a = dot(N, uSunDir), b = dot(N, uEnvDir);
  vec3 c = uSunColor * sh / PI * (albedo * max(a, 0.0) + through * max(-a, 0.0));
  c += envLight(vW) * gloom(vW) * se / PI * (albedo * max(b, 0.0) + through * max(-b, 0.0));
  c += uSunColor * sh * max(a, 0.0) * ggx(N, V, uSunDir, 0.55, 0.03) * vTint.a * 0.5;
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

/** 地面の高さ。恐竜の足もとは平らで、離れるほどゆるく波うつ */
const bump = (x, z) => 0.5 * Math.sin(x * 0.31 + 1.3 * Math.sin(z * 0.23)) + 0.3 * Math.sin(z * 0.47 + x * 0.19 + 2) + 0.2 * Math.sin(x * 0.93 - z * 0.71);
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lattice = (i, j) => {
  const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
const value = (x, z) => {
  const i = Math.floor(x), j = Math.floor(z), u = step(0, 1, x - i), v = step(0, 1, z - j);
  return mix(mix(lattice(i, j), lattice(i + 1, j), u), mix(lattice(i, j + 1), lattice(i + 1, j + 1), u), v) - 0.5;
};
/** 土のかたまり（足の下は、ふまれて平ら） */
const clods = (x, z, feet) => {
  let k = 1;
  for (const [fx, fz] of feet) k = Math.min(k, step(0.35, 0.75, Math.hypot((x - fx - 0.05) * 0.8, (z - fz) * 1.1)));
  let rim = 0;
  for (const [fx, fz] of feet) rim += 0.02 * Math.exp(-(((Math.hypot((x - fx - 0.05) * 0.8, (z - fz) * 1.1) - 0.62) / 0.12) ** 2));
  const a = value(x * 1.7, z * 1.7), b = value(x * 4.3 + 7, z * 4.3), c = value(x * 10.7, z * 10.7 + 3), d = value(x * 23, z * 23);
  return rim + (0.6 + 0.4 * k) * k * (0.075 * a + 0.05 * Math.max(b, -0.15) + 0.026 * Math.max(c, -0.1) + 0.012 * d) - 0.012;
};
let FEET = [], WIDE = 1, FLAT = 1.6, RING; // RING は土俵（sumo.js の RING）
export const groundHeight = (x, z) => {
  if (RING) {
    // 土俵：台の上はかためた土でほとんど平ら。まわりの地面は、台の高さだけ低い
    const d = Math.hypot(x, z);
    if (d < RING.mound) return 0.006 * value(x * 2.1, z * 2.1) + 0.004 * value(x * 9, z * 9);
    const k = step(RING.mound, RING.mound + 0.55, d);
    return (1 - k) * 0.004 + k * (natural(x, z) - RING.high);
  }
  return natural(x, z);
};
const natural = (x, z) => {
  const r = Math.hypot((x - 0.4) * 0.8, z);
  const k = step(0, 1, (r - FLAT) / WIDE / 5);
  return bump(x, z) * 0.1 * k + Math.max(0, r - 30 * WIDE) * 0.012 + (r < 26 * WIDE ? clods(x, z, FEET) : 0);
};

const groundFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vN;
uniform sampler2D uPebble;
uniform sampler2D uWrinkle;
uniform vec4 uFeet[4];
uniform vec2 uRing; // 土俵の、俵の輪の半径と台の半径（0 なら土俵なし）
${GLOOM}
void main() {
  vec2 p = vW.xz;
  vec4 n1 = texture(uNoise, p * 0.043), n2 = texture(uNoise, p * 0.27 + 0.3), n3 = texture(uNoise, p * 1.3 + 0.7, -1.0);
  vec4 clod = texture(uPebble, p / 1.9 + 0.11 * (n2.rg - 0.5), -1.0), grit = texture(uPebble, p / 0.47 + 0.4 + 0.2 * (n3.rg - 0.5), -1.0), crack = texture(uWrinkle, p / 1.7, -1.0);
  float moss = smoothstep(0.52, 0.62, n1.g * 0.5 + n2.b * 0.34 + n3.a * 0.16);
  float damp = smoothstep(0.56, 0.42, n1.b * 0.55 + n2.g * 0.45);
  // 足のまわりの土は、ふみかためられて暗い
  float foot = 0.0;
  for (int i = 0; i < 4; i++) foot = max(foot, uFeet[i].w * smoothstep(0.62, 0.22, length((p - uFeet[i].xy) * vec2(0.78, 1.15))));
  vec2 g = (clod.rg - 0.5) * 4.0 * 0.3 * (1.0 - 0.6 * moss) + (grit.rg - 0.5) * 4.0 * 0.38 + (crack.rg - 0.5) * 4.0 * 0.26 * (1.0 - moss) + (n3.rg - 0.5) * 0.9;
  vec3 N = normalize(normalize(vN) - vec3(g.x, 0.0, g.y));
  vec3 V = normalize(uCam - vW);
  vec3 soil = mix(vec3(0.085, 0.058, 0.037), vec3(0.18, 0.135, 0.09), clamp(n2.r * 0.55 + n3.g * 0.75 - 0.15, 0.0, 1.0));
  soil *= (0.5 + 0.62 * clod.b) * (0.6 + 0.55 * grit.b) * (0.7 + 0.6 * grit.a);
  soil *= mix(1.0, 0.55, damp);
  vec3 green = mix(vec3(0.035, 0.05, 0.012), vec3(0.09, 0.115, 0.026), n3.b) * (0.45 + 0.85 * grit.b) * (0.7 + 0.6 * grit.a);
  vec3 albedo = mix(soil, green, moss * 0.8);
  albedo *= 1.0 - 0.45 * foot;
  float rough = mix(mix(0.92, 0.7, damp), 0.95, moss);
  if (uRing.y > 0.0) {
    // 土俵の土：明るい黄土色。輪の中は砂をまいて、はいてある。まん中に、しきり線を2本
    float d = length(p), on = smoothstep(uRing.y + 0.5, uRing.y + 0.15, d + 0.25 * (n3.r - 0.5));
    vec3 clay = mix(vec3(0.125, 0.082, 0.045), vec3(0.2, 0.138, 0.08), clamp(n2.r * 0.6 + n3.g * 0.6 - 0.1, 0.0, 1.0)) * (0.8 + 0.3 * grit.b);
    float inside = smoothstep(uRing.x + 0.05, uRing.x - 0.05, d);
    clay *= 1.0 + 0.16 * inside - 0.25 * smoothstep(0.42, 0.12, abs(d - uRing.x));
    float ln = smoothstep(0.02, -0.02, max(abs(abs(p.x) - 1.1) - 0.11, abs(p.y) - 1.5)) * smoothstep(0.25, 0.5, n3.b + 0.35 * grit.b);
    clay = mix(clay, vec3(0.5, 0.49, 0.45), 0.9 * ln);
    float rake = sin(d * 42.0 + 2.0 * n2.g) * inside * (1.0 - ln);
    albedo = mix(albedo, clay * (1.0 + 0.07 * rake), on);
    N = normalize(mix(N, normalize(normalize(vN) - 0.3 * vec3(g.x, 0.0, g.y)), on));
    rough = mix(rough, 0.95, on);
  }
  float sh = lookup(uSunMap, uSunMat, vW + vec3(0.0, uBias.x, 0.0)) * canopy(vW), se = envShadow(vW, vec3(0.0, 1.0, 0.0));
  float nl = max(dot(N, uSunDir), 0.0), ne = max(dot(N, uEnvDir), 0.0);
  vec3 c = uSunColor * sh * nl * (albedo / PI + ggx(N, V, uSunDir, rough, 0.03));
  if (uEnvDir.y > 0.0) c += uEnvColor * gloom(vW) * se * ne * (albedo / PI + ggx(N, V, uEnvDir, max(rough, 0.6), 0.03));
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

const stoneFrag = /* glsl */ `
${COMMON}
${GLOOM}
varying vec3 vW, vN, vL;
varying vec4 vTint;
uniform sampler2D uPebble;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  vec3 w = abs(N); w /= w.x + w.y + w.z;
  float s = abs(vTint.w);
  bool bark = vTint.w < 0.0;
  vec3 q = vW * s * (bark ? vec3(1.0, 0.14, 1.0) : vec3(1.0));
  vec4 a = texture(uNoise, q.zy) * w.x + texture(uNoise, q.xz) * w.y + texture(uNoise, q.xy) * w.z;
  vec4 b = texture(uPebble, q.zy * 0.9) * w.x + texture(uPebble, q.xz * 0.9) * w.y + texture(uPebble, q.xy * 0.9) * w.z;
  N = normalize(N + 0.5 * vec3(a.r - 0.5, a.g - 0.5, a.b - 0.5) + 0.35 * vec3(b.r - 0.5, 0.0, b.g - 0.5));
  vec3 albedo = vTint.rgb * (0.5 + 0.95 * a.a) * (0.75 + 0.35 * b.b);
  if (bark) albedo *= (0.25 + 0.95 * smoothstep(0.1, 0.75, b.b)) * (0.6 + 0.8 * a.b);
  float moss = smoothstep(0.35, 0.75, N.y) * smoothstep(0.45, 0.58, a.g);
  albedo = mix(albedo, vec3(0.07, 0.095, 0.022), moss * 0.75);
  float sh = lookup(uSunMap, uSunMat, vW + N * uBias.x) * canopy(vW), se = lookup(uEnvMap, uEnvMat, vW + N * uBias.y);
  vec3 c = uSunColor * sh * max(dot(N, uSunDir), 0.0) * (albedo / PI + ggx(N, V, uSunDir, 0.75, 0.03));
  c += envLight(vW) * gloom(vW) * se * max(dot(N, uEnvDir), 0.0) * albedo / PI;
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

/** 俵：わらのたばを、なわでしばったもの。uv は長さの向きと、まわりの向き */
const strawFrag = /* glsl */ `
${COMMON}
${GLOOM}
varying vec3 vW, vN;
varying vec2 vUv;
void main() {
  vec4 a = texture(uNoise, vec2(vUv.x * 0.22, vUv.y * 3.0)), b = texture(uNoise, vec2(vUv.x * 0.9 + 0.3, vUv.y * 9.0));
  float rope = smoothstep(0.055, 0.035, abs(fract(vUv.x / 0.42) - 0.5) * 0.42);
  vec3 N = normalize(normalize(vN) + 0.7 * vec3(a.r - 0.5, b.g - 0.5, b.r - 0.5)), V = normalize(uCam - vW);
  vec3 albedo = mix(vec3(0.2, 0.14, 0.06), vec3(0.4, 0.3, 0.14), clamp(0.6 * a.g + 0.8 * b.b - 0.2, 0.0, 1.0));
  albedo = mix(albedo, vec3(0.2, 0.135, 0.065) * (0.6 + 0.8 * b.r), rope) * (0.55 + 0.45 * smoothstep(-0.02, 0.12, vW.y));
  float sh = lookup(uSunMap, uSunMat, vW + N * uBias.x) * canopy(vW), se = lookup(uEnvMap, uEnvMat, vW + N * uBias.y);
  vec3 c = uSunColor * sh * max(dot(N, uSunDir), 0.0) * (albedo / PI + ggx(N, V, uSunDir, 0.7, 0.03));
  c += envLight(vW) * gloom(vW) * se * max(dot(N, uEnvDir), 0.0) * albedo / PI;
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;
/** 輪にならべた俵。1つずつ、少し曲がった筒で、はしはまるい。半分は土にうまっている */
const tawara = ({ r }) => {
  const N = 24, SEG = 26, SIDE = 18, thick = 0.17;
  return Array.from({ length: N }, (_, n) => {
    const long = ((TAU * r) / N) * 0.97, pos = [], uv = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const s = (i / SEG - 0.5) * long, a = (n / N) * TAU + s / r, end = Math.min(1, (long / 2 - Math.abs(s)) / 0.09), rad = thick * Math.sqrt(Math.max(0, 1 - (1 - end) ** 2)) * (1 - 0.06 * Math.exp(-(((((s + long / 2) / 0.42) % 1) - 0.5) ** 2) / 0.0144));
      for (let k = 0; k <= SIDE; k++) {
        const q = (k / SIDE) * TAU, d = r + rad * Math.cos(q);
        pos.push(d * Math.cos(a), 0.045 + rad * Math.sin(q), d * Math.sin(a));
        uv.push(s + long / 2 + n * 3.1, k / SIDE);
        if (i < SEG && k < SIDE) {
          const p = i * (SIDE + 1) + k;
          idx.push(p, p + 1, p + SIDE + 1, p + 1, p + SIDE + 2, p + SIDE + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
};

/** 遠くの火山：溶岩の流れたすじ。ふもとは森、空気でうすく青い */
const volcanoFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vN;
uniform sampler2D uNoise;
uniform vec4 uTop; // x, z, 高さ, すその広さ
void main() {
  vec2 d = vW.xz - uTop.xy;
  float h = vW.y / uTop.z, a = atan(d.y, d.x) / (2.0 * PI);
  float rill = texture(uNoise, vec2(a * 9.0, h * 0.35)).g * 0.6 + texture(uNoise, vec2(a * 23.0, h * 0.8 + 0.3)).b * 0.4;
  vec4 n = texture(uNoise, vW.xz * 0.012 + vW.y * 0.01);
  vec3 N = normalize(normalize(vN) + 0.9 * vec3(cos(a * 6.2832 + 1.57), 0.0, sin(a * 6.2832 + 1.57)) * (rill - 0.5));
  vec3 rock = mix(vec3(0.026, 0.022, 0.022), vec3(0.075, 0.055, 0.045), smoothstep(0.38, 0.62, rill));
  vec3 wood = vec3(0.035, 0.055, 0.025) * (0.7 + 0.6 * n.b);
  vec3 albedo = mix(wood, rock, smoothstep(0.24, 0.5, h + 0.35 * (n.g - 0.5) + 0.25 * (rill - 0.5)));
  vec3 c = albedo / PI * (uSunColor * max(dot(N, uSunMean), 0.0) + uSkyIrr * (0.6 + 0.4 * N.y));
  c = mix(c, uHorizon * vec3(0.62, 0.7, 0.82), 0.4);
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

// ---------- 部品の形 ----------
/** 弓なりにたれる葉。根もとが原点、y が上、+z の向きへのびる。長さ 1 */
const frondGeometry = (rise, droop, width, fold = 0.16) => {
  const N = 12;
  const pos = [], uv = [], idx = [];
  let y = 0, z = 0, a = rise;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    for (let k = -1; k <= 1; k++) {
      pos.push(k * width * 0.5, y + Math.abs(k) * fold * width * Math.cos(a), z - Math.abs(k) * fold * width * Math.sin(a));
      uv.push(0.5 + 0.5 * k, t);
    }
    if (i < N) for (let k = 0; k < 2; k++) {
      const p = i * 3 + k;
      idx.push(p, p + 1, p + 3, p + 1, p + 4, p + 3);
    }
    y += Math.sin(a) / N;
    z += Math.cos(a) / N;
    a -= (droop / N) * (0.4 + 1.2 * t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

/**
 * views … 写真をとるカメラの一覧。{ pos: [x, z], dir: 向き, half: 写る幅の半分の角度, near: ここより手前には大きなものを置かない距離,
 *          trees: 木の数, front: 手前にぼけて写る葉 [左右 -1〜1, 距離, 大きさ], logs: たおれた木 [左右, near からの距離, 長さ, 太さ, 向き] }
 * feet … 足あとの場所。はじめの press 個は、ふまれて土が暗くなる
 * wide … 大きくすると、大きな恐竜のために空き地を広げる。tall … 空から見えるように、木の先まで葉をつける
 * lane … 恐竜が歩く道（z = 0）の、x のはじめと終わり。ここには何も生やさない
 * clear … [{ eye, path }, ...]。カメラ eye と、とぶ道 path のあいだに木を生やさない
 * eyes … [{ x, z, view }, ...]。カメラが動いて通る所と、views の何番目か。レンズのすぐ前をシダがふさがないように、まわりのシダを取りのぞく
 *          （手前の葉 front は、そのカメラには写したいので、ほかのカメラのじゃまになるときだけ）
 * plain … 恐竜がみんなそろう、広い野原にする。{ flat: まん中の平らな所の半径, grove: 遠くの林 [はじめ, 終わり]（カメラからの距離）, trees: 木の数,
 *          lanes: 恐竜が歩く道 [[x0, z0, x1, z1, はば], ...], volcano: 火山 [x, z, 高さ, すその広さ] }
 */
export function buildWorld(engine, tex, { seed = 5, views = [], feet = [], press = 2, wide = 1, tall = false, food, clear = [], eyes = [], plain, lane = [-9 * wide, 9 * wide], thicket } = {}) {
  FEET = feet;
  WIDE = wide;
  FLAT = plain?.flat ?? 1.6 * wide;
  RING = plain?.ring;
  const onRing = (x, z) => RING && Math.hypot(x, z) < RING.mound + 0.7;
  const r = rng(seed);
  const group = new THREE.Group();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const instanced = (geometry, material, items, cast, alpha) => {
    const m = new THREE.InstancedMesh(geometry.clone(), material, items.length);
    const tint = new Float32Array(items.length * 4);
    items.forEach(({ p, e, s, c }, i) => {
      M.compose(P.set(...p), Q.setFromEuler(E.set(...e, "YXZ")), S.set(...s));
      m.setMatrixAt(i, M);
      tint.set(c, i * 4);
    });
    m.geometry.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 4));
    m.frustumCulled = false;
    group.add(m);
    if (cast) engine.caster(m, alpha ? { alpha } : {});
    return m;
  };
  const leafMat = (map, trans) => new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: leafFrag, side: THREE.DoubleSide, uniforms: { ...engine.u, uNoise: { value: tex.noise }, uAlpha: { value: map }, uTrans: { value: trans } } });

  // ---- 地面 ----
  {
    const RINGS = 420, SEG = 720, pos = [], idx = [];
    for (let i = 0; i <= RINGS; i++) {
      const rad = i < 330 ? 0.02 + 15 * wide * Math.pow(i / 330, 1.25) : 15 * wide + 0.02 + 180 * Math.pow((i - 330) / 90, 2.4);
      for (let k = 0; k < SEG; k++) {
        const x = 0.5 + rad * Math.cos((k / SEG) * TAU), z = rad * Math.sin((k / SEG) * TAU);
        pos.push(x, groundHeight(x, z), z);
        if (i < RINGS) {
          const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG);
          idx.push(a, b, a + SEG, b, b + SEG, a + SEG);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nr = g.attributes.normal;
    for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: plainVert, fragmentShader: groundFrag, side: THREE.DoubleSide,
      uniforms: { ...engine.u, uNoise: { value: tex.noise }, uPebble: { value: tex.pebble }, uWrinkle: { value: tex.wrinkle }, uRing: { value: new THREE.Vector2(RING?.r ?? 0, RING?.mound ?? 0) }, uFeet: { value: [0, 1, 2, 3].map((i) => new THREE.Vector4(...(feet[i] ?? [0, 0]), 0, feet[i] && i < press ? 1 : 0)) } },
    }));
    mesh.frustumCulled = false;
    group.add(mesh);
    group.userData.ground = mesh;
  }

  const green = (l = 1, warm = 0) => [l * (1 + 0.35 * warm), l * (1 + 0.05 * warm), l * (1 - 0.3 * warm), 0.35];
  const pick = (list) => list[Math.floor(r() * list.length)];
  /** どれかのカメラに写る場所を選ぶ。d0〜d1 はカメラからの距離（near からの足し算） */
  const spot = (d0, d1, wide = 1.15, power = 1) => {
    const v = pick(views);
    const d = v.near + d0 + (d1 - d0) * Math.pow(r(), power), t = v.dir + v.half * wide * (2 * r() - 1);
    return { x: v.pos[0] + d * Math.cos(t), z: v.pos[1] + d * Math.sin(t), d };
  };
  /** カメラと恐竜のあいだ、恐竜の通り道 */
  const inLane = (x, z, room) => plain.lanes.some(([x0, z0, x1, z1, w]) => {
    const dx = x1 - x0, dz = z1 - z0, k = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - x0 - k * dx, z - z0 - k * dz) < w + room;
  });
  const blocked = (x, z, room) => {
    if (plain) return inLane(x, z, room);
    if (Math.abs(z) < 2.2 * wide + room && x > lane[0] - room && x < lane[1] + room) return true;
    return views.some((v) => {
      const dx = x - v.pos[0], dz = z - v.pos[1], d = Math.hypot(dx, dz);
      let t = Math.atan2(dz, dx) - v.dir;
      t = Math.abs(t - TAU * Math.round(t / TAU));
      return d < 1.2 || (d < v.near && t < v.half + room / Math.max(d, 1));
    });
  };

  // ---- シダ ----
  const fern = [fernTexture(11), fernTexture(12)];
  const shapes = [frondGeometry(1.05, 1.5, 0.3), frondGeometry(1.25, 2.0, 0.28), frondGeometry(0.85, 1.35, 0.34), frondGeometry(1.35, 1.6, 0.27)];
  const fronds = shapes.map(() => []);
  const plant = (x, z, size, n, light = 1, own) => {
    const y = groundHeight(x, z) - 0.02, a0 = r() * TAU;
    // 取りのぞくシダも乱数は同じだけ使う（ほかの草や木の場所が変わらないように）
    const drop = eyes.some((e) => e.view !== own && Math.hypot(x - e.x, z - e.z) < 0.5 + 1.4 * size);
    for (let i = 0; i < n; i++) {
      const inner = r(), l = size * (0.62 + 0.55 * r());
      const old = r() < 0.12, list = fronds[Math.floor(r() * 4)];
      const frond = {
        p: [x + 0.05 * size * (r() - 0.5), y, z + 0.05 * size * (r() - 0.5)],
        e: [(old ? 0.35 : -0.42 * inner) + 0.12, a0 + (i / n) * TAU + 0.5 * (r() - 0.5), 0.35 * (r() - 0.5)], s: [l, l, l],
        c: old ? [1.7 * light, 0.95 * light, 0.75 * light, 0.2] : green(light * (0.6 + 0.6 * r()), 0.5 * r()),
      };
      if (!drop) list.push(frond);
    }
  };
  const clumpy = (x, z) => 0.5 + 0.5 * Math.sin(x * 0.55 + 2 * Math.sin(z * 0.37)) * Math.cos(z * 0.5 + 1.7);
  // 空き地：小さなシダがまばらに
  for (let i = 0; i < 520 * wide * wide; i++) {
    const q = r() * TAU, d = 1.8 + 11 * wide * Math.sqrt(r()), x = 0.5 + d * Math.cos(q), z = d * Math.sin(q);
    if (plain ? inLane(x, z, 0) : Math.abs(z) < 1.35 && x > -8 && x < 9) continue;
    if (r() > 0.1 + 0.55 * clumpy(x * 1.7, z * 1.7) ** 2 || onRing(x, z)) continue;
    plant(x, z, 0.16 + 0.32 * r() ** 2, 5 + Math.floor(5 * r()), 0.9);
  }
  // 林のふち：大きなシダのしげみ（野原では、遠くまで）
  for (let i = 0; i < (plain ? 1500 : 520); i++) {
    const { x, z } = plain ? spot(-12, plain.grove[0] - 20, 1.15, 1.3) : spot(-1.5, 34, 1.15, 1.5);
    if (blocked(x, z, 0.4) || r() > 0.25 + 0.75 * clumpy(x, z)) continue;
    plant(x, z, 0.55 + 0.75 * r(), 9 + Math.floor(8 * r()));
  }
  // 手前：画面のすみに、大きくぼけて写りこむ葉
  for (const [k, v] of views.entries()) for (const [side, d, size] of v.front ?? []) {
    const t = v.dir + v.half * side;
    plant(v.pos[0] + d * Math.cos(t), v.pos[1] + d * Math.sin(t), size, 14, 0.8, k);
  }

  // 恐竜がかくれるしげみ（クイズ動画の quiz-forest.js）。ゆらせるように、どのシダがそうかを覚えておく
  const loose = thicket && fronds.map((l) => l.length);
  for (const [x, z, size, n, light] of thicket ?? []) plant(x, z, size, n, light);
  if (loose) group.userData.thicket = loose.map((from, k) => ({ from, to: fronds[k].length }));

  const stone = () => new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: stoneFrag, uniforms: { ...engine.u, uNoise: { value: tex.noise }, uPebble: { value: tex.pebble } } });
  const trunkG = new THREE.CylinderGeometry(0.72, 1.12, 1, 14, 5);
  const trunks = [], spires = []; // spires は、先が細くとがった幹
  {
    // ---- 針葉樹の林 ----
    const cards = [], bushes = [], pointed = tall || Boolean(plain); // 木の先まで見えるときは、先をとがらせる
    const conifer = (x, z, dist, low, slim = 1) => {
      const y0 = groundHeight(x, z), H = 22 + 12 * r(), R = (2.4 + 1.8 * r()) * slim * (plain ? 1.25 : 1);
      const rad = 0.24 + 0.42 * r() ** 1.6, lx = 0.05 * (r() - 0.5), lz = 0.05 * (r() - 0.5), tone = 0.75 + 0.5 * r();
      (pointed ? spires : trunks).push({ p: [x, y0 + H * 0.5 - 0.4, z], e: [lx, r() * TAU, lz], s: [rad, H, rad], c: [0.12 * tone, 0.085 * tone, 0.062 * tone, -0.9] });
      const top = Math.min(H * 0.97, pointed ? 99 : 5 + dist * 0.36 * wide);
      const sparse = plain ? 1.45 : tall ? 1 + Math.max(0, dist - 40) / 70 : 1;
      for (let h = tall ? H * 0.45 : low; h < top; h += (0.42 + 0.3 * r()) * sparse * (pointed ? mix(1, 0.45, h / H) : 1)) {
        const L = (pointed ? R * 0.95 * Math.pow(1.02 - h / H, 0.62) + 0.3 : R * Math.min(1, Math.pow(1.25 - h / H, 0.75)) + 0.4) * (0.6 + 0.6 * r()) * Math.sqrt(sparse), a0 = r() * TAU;
        for (let i = 0; i < 5; i++) {
          const q = a0 + (i / 5) * TAU + 0.8 * (r() - 0.5), l = L * (0.6 + 0.6 * r());
          const e = [1.35 + 0.5 * r(), q, 1.4 * (r() - 0.5)];
          const p = [x + Math.sin(q) * rad * 0.7, y0 + h, z + Math.cos(q) * rad * 0.7];
          const shade = 0.55 + 0.6 * r();
          cards.push({ p, e, s: [l * 0.66, l, l], c: green(shade, 0.7 * r()) });
          cards.push({ p, e: [e[0] + 0.12, q + 0.1, e[2] + 1.45], s: [l * 0.55, l * 0.95, l], c: green(shade * 0.8, 0.7 * r()) });
        }
      }
    };
    const treeFern = (x, z, h, size) => {
      const y0 = groundHeight(x, z), rad = 0.1 + 0.025 * h;
      trunks.push({ p: [x, y0 + h / 2 - 0.1, z], e: [0.08 * (r() - 0.5), r() * TAU, 0.08 * (r() - 0.5)], s: [rad, h + 0.2, rad], c: [0.075, 0.055, 0.038, 1.6] });
      const a0 = r() * TAU;
      for (let i = 0; i < 24; i++) {
        const l = size * (0.8 + 0.4 * r());
        fronds[i % 4].push({ p: [x, y0 + h, z], e: [-0.7 * r() + 0.3, a0 + i * 2.39996, 0.3 * (r() - 0.5)], s: [l, l, l], c: i < 4 ? [1.5, 0.85, 0.6, 0.2] : green(0.6 + 0.6 * r(), 0.4 * r()) });
      }
    };
    const bushAt = (x, z, w, h, leaf = 1, light = 1) => {
      const y0 = groundHeight(x, z), n = Math.floor((26 * w * h) / (leaf * leaf)) + 20;
      for (let i = 0; i < n; i++) {
        const q = r() * TAU, k = Math.cbrt(r()), v = r();
        const rr = w * k * Math.sqrt(Math.max(0, 1 - (v * 0.95) ** 2.4)) * (0.8 + 0.3 * Math.sin(q * 3 + x));
        const l = leaf * (0.5 + 0.55 * r());
        bushes.push({ p: [x + rr * Math.cos(q), y0 + h * v + 0.1, z + rr * Math.sin(q)], e: [r() * 1.6 - 0.8, r() * TAU, r() * TAU], s: [l, l, l], c: green(light * mix(0.3, 1.0, v) * (0.65 + 0.6 * r()) * mix(0.55, 1, k), 0.6 * r()) });
      }
    };
    const spots = [];
    const hides = (x, z) => clear.some(({ eye, path }) => path.some(([px, pz]) => {
      const ax = px - eye[0], az = pz - eye[1], d = Math.hypot(ax, az), bx = x - eye[0], bz = z - eye[1];
      const along = (bx * ax + bz * az) / d;
      return along > 0 && along < d + 7 && Math.abs(bx * az - bz * ax) / d < 4.2;
    }));
    const gap = (x, z) => views.some((v) => {
      const dx = x - v.pos[0], dz = z - v.pos[1], t = Math.atan2(dz, dx) - v.dir;
      const side = (t - TAU * Math.round(t / TAU)) / v.half;
      return Math.hypot(dx, dz) > v.near + 14 && Math.abs(side - (v.gap ?? 0.2)) < 0.2 && r() < 0.85;
    });
    // 野原：遠くの林と、ぽつぽつ生えたしげみ・木生シダ
    for (let i = 0; plain && i < plain.trees; i++) {
      const { x, z, d } = spot(plain.grove[0], plain.grove[1], 1.2, 1.2);
      conifer(x, z, d, 1.5 + 3 * r());
    }
    for (let i = 0; plain && i < 330; i++) {
      const { x, z, d } = spot(8, plain.grove[0] + 8, 1.2, 0.8);
      if (blocked(x, z, 2)) continue;
      if (r() < 0.16) treeFern(x, z, 0.8 + 3 * r(), 1.4 + 1.1 * r());
      else bushAt(x, z, 0.8 + 2.2 * r(), 0.7 + 1.6 * r(), d > 60 ? 1.8 : 1);
    }
    for (let i = 0, n = 0; !plain && i < 9000 && n < views.reduce((s, v) => s + (v.trees ?? 64), 0); i++) {
      const { x, z, d } = spot(5, 66, 1.25, 1.1);
      if (gap(x, z) || hides(x, z) || blocked(x, z, 2.5) || Math.hypot(x, z) < 9 * wide || spots.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr)) continue;
      spots.push([x, z, 1.7 + 0.025 * d]);
      conifer(x, z, d, r() < 0.35 ? 2.6 + 2.5 * r() : 5 + 6 * r());
      n++;
    }
    for (let i = 0, n = 0; !plain && i < 2000 && n < views.reduce((s, v) => s + (v.trees ?? 64) * 0.55, 0); i++) {
      const { x, z } = spot(2, 40, 1.2, 1.3);
      if (blocked(x, z, 1.8) || Math.hypot(x, z) < 8.5 * wide) continue;
      if (r() < 0.2) treeFern(x, z, 0.8 + 2.6 * r(), 1.4 + 0.9 * r());
      else bushAt(x, z, 0.8 + 1.5 * r(), 0.8 + 1.9 * r());
      n++;
    }
    // 空からの眺め：遠くまで続く森
    if (tall) for (let i = 0; i < 420 * views.length; i++) {
      const { x, z, d } = spot(50, 190, 1.3, 0.8);
      if (!hides(x, z) && !spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 2.6)) conifer(x, z, d, 0);
    }
    // 恐竜が食べる枝：幹 trunk から tip へのびる枝（bough）と、口でちぎれる先の葉（sprig）。動かすのは main.js
    if (food) {
      const [tx, tz] = food.trunk, [mx, my, mz] = food.tip, y1 = my + 0.45, yaw = Math.atan2(mx - tx, mz - tz), long = Math.hypot(mx - tx, my - y1, mz - tz);
      conifer(tx, tz, 40, 6.5, 0.5);
      const at = (k) => [mix(tx, mx, k), mix(y1, my, k), mix(tz, mz, k)];
      const twig = (list, k, turn, l) => {
        for (const roll of [0, 1.35]) list.push({ p: at(k), e: [1.45 + 0.35 * r(), yaw + turn, roll + 0.5 * (r() - 0.5)], s: [l * 0.62, l, l], c: green(0.75 + 0.5 * r(), 0.5 * r()) });
      };
      const stem = (a, b, w) => ({ p: at((a + b) / 2), e: [Math.PI / 2 + Math.asin((y1 - my) / long), yaw, 0], s: [w, long * (b - a), w], c: [0.1, 0.07, 0.05, -0.9] });
      const TORN = 0.8, bough = [], sprig = [], sprigAt = [], crumbs = []; // TORN より先が、口でちぎれる
      for (let i = 0; i < 46; i++) twig(bough, 0.2 + 0.62 * (i / 46), (i % 2 ? 1 : -1) * (0.35 + 0.6 * r()), (0.8 + 0.5 * r()) * (1 - 0.5 * (i / 46)));
      // 口にくわえる葉は、横から見てもわかるように、いろいろな向きにたらす
      for (let i = 0; i < 30; i++) {
        // q は、口でくわえる先のほうが 0、ちぎれる所が 1。先のほうは、顔にかぶらないように葉を小さくする
        const q = 0.36 + 0.64 * r(), l = (0.34 + 0.22 * r()) * mix(0.5, 1.1, q);
        sprigAt.push(q);
        sprig.push({ p: at(mix(1, TORN, q)), e: [1.5 + 1.1 * r(), yaw + 2.6 * (r() - 0.5), 2.8 * (r() - 0.5)], s: [l * 0.62, l, l], c: green(1.25 + 0.6 * r(), 0.3 + 0.5 * r()) });
      }
      for (let i = 0; i < 9; i++) crumbs.push({ p: at(TORN), e: [0, 0, 0], s: [1e-4, 1e-4, 1e-4], c: green(1.3 + 0.5 * r(), 0.3 + 0.4 * r()) });
      group.userData.food = { bough, sprig, sprigAt, sprigLong: long * (1 - TORN), crumbs, stems: [stem(0, TORN + 0.01, 0.045), stem(TORN, 1, 0.022)], root: [tx, y1, tz], tip: food.tip };
    }
    // いちばん奥：かすんだ緑のかべ
    if (!plain) for (const v of views) for (let i = 0; i < 26; i++) {
      const side = 1.25 * ((2 * (i + r())) / 26 - 1), t = v.dir + v.half * side, d = v.near + 58 + 26 * r();
      if (Math.abs(side - (v.gap ?? 0.2)) < 0.16) continue;
      bushAt(v.pos[0] + d * Math.cos(t), v.pos[1] + d * Math.sin(t), 5 + 3 * r(), 11 + 12 * r(), 3.4, 0.9);
    }
    // 枝の札：根もとが下、先が上（y）になる四角。先のほうを少したらす
    const card = new THREE.PlaneGeometry(1, 1, 1, 4).translate(0, 0.5, 0);
    const cp = card.attributes.position;
    for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.16 * cp.getY(i) ** 2);
    card.computeVertexNormals();
    const spray = leafMat(sprayTexture(21), 0.5), eat = group.userData.food;
    instanced(card, spray, cards, false);
    if (eat) {
      ["bough", "sprig"].forEach((k, i) => {
        eat[k] = [instanced(card, spray, eat[k], true, spray.uniforms.uAlpha.value), instanced(trunkG, stone(), [eat.stems[i]], true)];
      });
      eat.crumbs = instanced(card, spray, eat.crumbs, false);
      for (const m of [...eat.bough, ...eat.sprig]) m.matrixAutoUpdate = false;
    }
    instanced(new THREE.PlaneGeometry(1, 1), leafMat(bushTexture(31), 0.5), bushes, false);
  }

  // ---- たおれた木と、落ちた枝 ----
  const logs = [];
  const lay = (x, z, len, rad, yaw, moss) => !onRing(x, z) && (rad > 0.1 ? logs : trunks).push({ p: [x, groundHeight(x, z) + rad * 0.72, z], e: [Math.PI / 2 + 0.03 * (r() - 0.5), yaw, 0], s: [rad, len, rad], c: [0.12 * moss, 0.09 * moss, 0.066 * moss, 1.1] });
  for (const v of views) for (const [side, d, len, rad, turn] of v.logs ?? []) {
    const t = v.dir + v.half * side, dd = v.near + d;
    lay(v.pos[0] + dd * Math.cos(t), v.pos[1] + dd * Math.sin(t), len, rad, turn, 1);
  }
  for (let i = 0; i < 90 * wide * wide; i++) {
    const q = r() * TAU, d = 2.2 + 10 * wide * Math.sqrt(r()), x = 0.5 + d * Math.cos(q), z = d * Math.sin(q);
    if (Math.abs(z) < 1.2 && x > -3 && x < 6) continue;
    lay(x, z, 0.35 + 1.5 * r() ** 2, 0.008 + 0.02 * r(), r() * TAU, 0.8 + 0.6 * r());
  }
  instanced(trunkG, stone(), trunks, true);
  if (spires.length) instanced(new THREE.CylinderGeometry(0.05, 1.12, 1, 12, 6), stone(), spires, true);
  if (logs.length) {
    const g = new THREE.CylinderGeometry(0.8, 1.1, 1, 40, 60), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), q = Math.atan2(p.getZ(i), p.getX(i)), R = Math.hypot(p.getX(i), p.getZ(i));
      const lump = 1 + 0.16 * Math.sin(q * 2 + y * 5) + 0.1 * Math.sin(q * 5 - y * 9 + 2) + 0.35 * value(q * 2.5 + 40, y * 9) + 0.22 * value(Math.cos(q) * 5 + 9, y * 30);
      p.setXYZ(i, Math.cos(q) * R * lump, y + (Math.abs(y) > 0.48 ? Math.sign(y) * 0.05 * (value(q * 3, 5) + value(q * 9, 2)) : 0), Math.sin(q) * R * lump + 0.5 * Math.sin(y * 3));
    }
    g.computeVertexNormals();
    instanced(g, stone(), logs, true);
  }

  // ---- 火山：遠くの空に、かすんで見える ----
  if (plain?.volcano) {
    const ss01 = (s) => step(0.08, 0.3, s), [vx, vz, H, R] = plain.volcano, N = 40, SEG = 160, pos = [], idx = [];
    for (let i = 0; i <= N; i++) for (let k = 0; k < SEG; k++) {
      const s = i / N, q = (k / SEG) * TAU, crater = 0.075;
      const ridge = 1 + 0.1 * Math.sin(q * 5 + 1.3) * s + 0.07 * Math.sin(q * 11 + 4 * s) * s + 0.3 * value(q * 6 + 30, s * 5) * s;
      const y = s < crater ? 0.92 + 0.5 * (s - crater) * -0.6 : Math.pow(Math.max(0, 1 - (s - crater) / (1 - crater)), 2.1) * (1 + 0.05 * value(Math.cos(q) * 5 + 9, s * 9) * ss01(s));
      pos.push(R * s * ridge * Math.cos(q), H * y, R * s * ridge * Math.sin(q));
      if (i < N) {
        const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG);
        idx.push(a, b, a + SEG, b, b + SEG, a + SEG);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nr = g.attributes.normal;
    for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: volcanoFrag, side: THREE.DoubleSide, uniforms: { ...engine.u, uNoise: { value: tex.noise }, uTop: { value: new THREE.Vector4(vx, vz, H, R) } } }));
    mesh.position.set(vx, -2, vz);
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ---- 石 ----
  const rockShape = (detail) => {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + 0.16 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) + 0.13 * Math.sin(v.z * 4.3 + v.x * 2) - 0.08 * Math.abs(Math.sin(v.y * 5 + v.z * 3));
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const rocks = [], pebbles = [];
  for (let i = 0; i < 34 * wide * wide; i++) {
    const q = r() * TAU, d = 3.5 + 13 * wide * r(), x = d * Math.cos(q), z = d * Math.sin(q), k = 0.06 + 0.32 * r() ** 2.6;
    if (blocked(x, z, -0.6) || onRing(x, z)) continue;
    rocks.push({ p: [x, groundHeight(x, z) + k * 0.1, z], e: [r() * 0.5, r() * TAU, r() * 0.5], s: [k * (1 + 0.7 * r()), k * (0.55 + 0.3 * r()), k * (0.9 + 0.5 * r())].map((v) => (plain ? 0.6 * v : v)), c: plain ? [0.1, 0.09, 0.075, 1.1] : [0.17, 0.158, 0.138, 1.1] });
  }
  for (let i = 0; i < 2600 * wide; i++) {
    const q = r() * TAU, d = 0.5 + 14 * wide * r() ** 0.75, x = 1 + d * Math.cos(q), z = d * Math.sin(q), k = 0.007 + 0.026 * r() ** 3, w = 0.55 + 0.6 * r();
    if (onRing(x, z)) continue;
    pebbles.push({ p: [x, groundHeight(x, z) + k * 0.1, z], e: [r() * 3, r() * TAU, r()], s: [k * (1 + r()), k * 0.7, k], c: [0.16 * w, 0.135 * w, 0.108 * w, 3] });
  }
  instanced(rockShape(5), stone(), rocks, true);
  instanced(rockShape(1), stone(), pebbles, true);

  // ---- 落ち葉と小枝：地面にぴったりでなく、少し浮いて重なる ----
  const litter = [[], [], [], []];
  for (let i = 0; i < 30000 * wide; i++) {
    const q = r() * TAU, d = 15 * wide * r() ** 0.66, x = 1 + d * Math.cos(q), z = 0.5 + d * Math.sin(q);
    const clump = 0.5 + 0.5 * Math.sin(x * 1.7 + Math.sin(z * 2.1)) * Math.sin(z * 1.4 + 0.6 * x);
    if (r() > 0.2 + 0.8 * clump || onRing(x, z)) continue;
    const t = r(), k = t < 0.28 ? 0 : t < 0.5 ? 1 : t < 0.7 ? 2 : 3;
    const l = k === 2 ? 0.1 + 0.2 * r() : k === 3 ? 0.08 + 0.1 * r() : 0.035 + 0.06 * r(), w = 0.35 + 0.6 * r();
    litter[k].push({ p: [x, groundHeight(x, z) + 0.003 + 0.012 * r(), z], e: [-Math.PI / 2 + 0.6 * (r() - 0.5), r() * TAU, 0.3 * (r() - 0.5)], s: [l, l, l], c: [w, w * (0.88 + 0.15 * r()), w * 0.86, 0.12] });
  }
  const map = litterTexture(41), mat = leafMat(map, 0.12);
  litter.forEach((items, k) => {
    const g = new THREE.PlaneGeometry(1, 1, 2, 2), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      p.setZ(i, k === 2 ? 0.02 : 0.25 * p.getX(i) ** 2 + 0.35 * p.getY(i) ** 2);
      uv.setXY(i, (uv.getX(i) + (k % 2)) / 2, (uv.getY(i) + (k < 2 ? 1 : 0)) / 2);
    }
    g.computeVertexNormals();
    instanced(g, mat, items, true, map);
  });
  const ferns = shapes.map((g, i) => instanced(g, leafMat(fern[i % 2], 0.5), fronds[i], true, fern[i % 2]));
  group.userData.thicket?.forEach((t, k) => (t.mesh = ferns[k]));
  if (RING) tawara(RING).forEach((g) => {
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: plainVert, fragmentShader: strawFrag, uniforms: { ...engine.u, uNoise: { value: tex.noise } } }));
    group.add(mesh);
    engine.caster(mesh);
  });
  engine.scene.add(group);
  return group;
}
