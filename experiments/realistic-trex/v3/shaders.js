// 描くためのシェーダー。1回の描画では「太陽1方向＋空か地面の照り返し1方向」だけを影つきで当て、
// 向きを少しずつ変えて何百回も重ねる（engine.js）。やわらかい影・空の光・照り返し・ピンぼけが、まとめて本物らしくなる。

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
#define PI 3.14159265
uniform vec3 uCam;
uniform vec3 uSunDir;      // 今回の太陽の向き（ぶれあり）
uniform vec3 uSunMean;     // 太陽のまん中
uniform vec3 uSunColor;
uniform vec3 uEnvDir;      // 今回の空（上向き）か照り返し（下向き）の向き
uniform vec3 uEnvColor;
uniform sampler2DShadow uSunMap;
uniform sampler2DShadow uEnvMap;
uniform mat4 uSunMat;
uniform mat4 uEnvMat;
uniform vec2 uBias;
uniform vec3 uGroundAlbedo;
uniform vec3 uSkyIrr;      // 空ぜんたいから地面にとどく光
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec4 uFog;         // 濃さ, 高さでの減り方, 太陽の光のすじの強さ, 乱数
uniform vec3 uFogColor;
uniform samplerCube uCube; // まわりの景色（ぬれた所と目の映りこみ）
uniform sampler2D uGobo;   // 木もれ日の模様（ただの雑音）
uniform float uGap;        // 空き地の木もれ日の、すき間の少なさ（大きいほど暗い）
uniform vec2 uGoboShift;   // 木もれ日の模様をずらす量
uniform vec2 uCanopy;      // こずえの影の強さ：空き地のまん中, 林の中（0 なら影なし）
uniform vec2 uOpen;        // 空き地の広さ：ここまで日なた, ここから林の中
uniform vec2 uSoft;        // 重ねる回数が少ないとき、影の輪郭が線に見えないようにぼかす広さ：空の影（m）, 照り返し（角度）
uniform vec4 uWater;       // 海の中：水面の高さ（0 なら陸の上）, 秒, 水面のゆれの光の強さ, 光のすじの強さ
uniform vec3 uAbsorb;      // 水が光をすう強さ（赤・緑・青、1 m あたり）
uniform vec3 uDeep;        // 水の色：下を見たとき
uniform vec3 uShallow;     // 水の色：上を見たとき
/** 水面の波が集めた、あみの目のような光（平均はおよそ 1） */
float caustic(vec2 x, float t) {
  vec2 p = mod(x * 6.28318, 6.28318) - 250.0, i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float a = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(a - i.x) + sin(a + i.y), sin(a - i.y) + cos(a + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + a) / 0.005), p.y / (cos(i.y + a) / 0.005)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}
vec2 waterUv(vec3 p) { return p.xz - uSunDir.xz * ((p.y - uWater.x) / uSunDir.y); }
/** 水の中を見たときの、水そのものの明るさ */
vec3 waterColor(vec3 d) {
  float s = max(dot(d, uSunMean), 0.0);
  return mix(uDeep, uShallow, smoothstep(-0.55, 0.95, d.y)) * (1.0 + 0.9 * pow(s, 4.0)) + uShallow * 0.8 * pow(s, 24.0);
}
/** こずえのすき間からさす光のまだら。林の中は暗く、空き地はほとんど日なた */
float canopy(vec3 p) {
  if (uWater.x > 0.0) return mix(1.0, 0.35 + 1.5 * min(caustic(waterUv(p) * 0.21, uWater.y * 0.6), 3.0), uWater.z); // 海の中では、ゆれる水面の光
  if (uCanopy.y <= 0.0) return 1.0;
  vec2 q = p.xz - uSunDir.xz * ((p.y - 16.0) / uSunDir.y) + uGoboShift;
  float n = texture(uGobo, q * 0.021).g * 0.6 + texture(uGobo, q * 0.083 + 0.4).b * 0.4;
  float k = smoothstep(uOpen.x, uOpen.y, length(p.xz - vec2(0.6, 0.0)));
  float lit = smoothstep(-0.018, 0.018, n - mix(uGap, 0.54, k));
  return 1.0 - mix(uCanopy.x, uCanopy.y, k) * (1.0 - lit);
}

vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.5));
  float s = max(dot(d, uSunMean), 0.0);
  return c + uGlow * (0.22 * pow(s, 5.0) + 0.5 * pow(s, 32.0) + 1.2 * pow(s, 300.0));
}
float lookup(sampler2DShadow map, mat4 m, vec3 p) {
  vec4 q = m * vec4(p, 1.0);
  vec3 c = q.xyz * 0.5 + 0.5;
  if (any(lessThan(c.xy, vec2(0.0))) || any(greaterThan(c.xy, vec2(1.0))) || c.z > 1.0) return 1.0;
  return texture(map, c);
}
/** 画素ごと・重ねるごとにちがう、かたよりのない乱数 */
float pixelNoise() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFog.w); }
/** 空の影。面に沿ってまわりも調べて、輪郭をぼかす（面から少し浮かせて、自分のしわを影と間違えないようにする） */
float envShadow(vec3 p, vec3 n) {
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))), b = cross(n, t);
  float h = pixelNoise(), s = 0.0;
  for (int i = 0; i < 4; i++) {
    float r = uSoft.x * sqrt((float(i) + fract(h * 7.13)) * 0.25), a = 6.2832 * h + float(i) * 2.39996;
    s += lookup(uEnvMap, uEnvMat, p + n * (uBias.y + 0.2 * r) + (t * cos(a) + b * sin(a)) * r);
  }
  return s * 0.25;
}
float ggx(vec3 N, vec3 V, vec3 L, float rough, float f0) {
  vec3 H = normalize(V + L);
  float nl = max(dot(N, L), 0.0), nv = max(dot(N, V), 0.12), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  float a = rough * rough, a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * d * d);
  float k = a * 0.5;
  float G = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0);
  float F = f0 + (max(1.0 - rough, f0) - f0) * pow(1.0 - vh, 5.0); // ざらざらな面は、斜めから見ても光りすぎない
  return D * G * F;
}
/** 今回の空・照り返しの明るさ（照り返しは、地面のその場所に日が当たっているかを見る） */
vec3 envLight(vec3 p) {
  if (uEnvDir.y > 0.0) return uEnvColor;
  float D = max(p.y, 0.0) / -uEnvDir.y, R = min(D * uSoft.y, 1.6), h = pixelNoise(), sun = 0.0;
  vec3 g = p + uEnvDir * D;
  for (int i = 0; i < 4; i++) {
    float r = R * sqrt((float(i) + fract(h * 5.37)) * 0.25), a = 6.2832 * h + float(i) * 2.39996;
    sun += 0.25 * lookup(uSunMap, uSunMat, g + vec3(r * cos(a), 0.03, r * sin(a)));
  }
  return uEnvColor * uGroundAlbedo / PI * (uSunColor * max(uSunMean.y, 0.0) * sun + uSkyIrr * 0.75);
}
/** 空気のかすみと、霧に差しこむ光 */
vec3 haze(vec3 c, vec3 p) {
  vec3 d = p - uCam;
  float D = length(d);
  d /= D;
  if (uWater.x > 0.0) {
    // 水は赤い光から先にすう。光のすじは、見ている向きのとちゅうの1点で、水面の模様をしらべる（重ねると、なめらかになる）
    vec3 T = exp(-uAbsorb * D);
    vec3 q = uCam + d * min(-log(1.0 - uFog.w * 0.95) / 0.075, D);
    float vis = lookup(uSunMap, uSunMat, q), m = max(dot(d, uSunMean), 0.0);
    vec2 w = waterUv(q);
    float ray = smoothstep(0.46, 0.66, texture(uGobo, w * 0.045 + vec2(0.004, 0.002) * uWater.y).g * 0.65 + texture(uGobo, w * 0.13 - vec2(0.006, 0.003) * uWater.y).b * 0.35);
    vec3 glow = waterColor(d) * mix(0.78, 1.0, vis) + uShallow * uWater.w * ray * vis * (0.25 + 1.5 * m * m) * smoothstep(-8.0, uWater.x, q.y);
    return c * T + (1.0 - T) * glow;
  }
  float y = max(0.5 * (p.y + uCam.y), 0.0);
  float b = uFog.x * exp(-y * uFog.y);
  float T = exp(-b * D);
  float t = -log(1.0 - uFog.w * (1.0 - T) + 1e-6) / b;
  vec3 q = uCam + d * min(t, D);
  float vis = lookup(uSunMap, uSunMat, q) * canopy(q);
  float m = dot(d, uSunMean);
  float phase = 0.35 + 1.9 * pow(max(m, 0.0), 6.0);
  return c * T + (1.0 - T) * (uFogColor + uSunColor * uFog.z * phase * vis);
}
`;

const SKIN_VERT_PARS = /* glsl */ `
#include <skinning_pars_vertex>
mat4 boneMix() {
#ifdef USE_SKINNING
  return bindMatrixInverse * (skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)
    + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w)) * bindMatrix;
#else
  return mat4(1.0);
#endif
}
`;

export const depthVert = /* glsl */ `
${SKIN_VERT_PARS}
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 p = boneMix() * vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`;
export const depthFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
#ifdef ALPHA
uniform sampler2D uAlpha;
#endif
void main() {
#ifdef ALPHA
  if (texture(uAlpha, vUv).a < 0.45) discard;
#endif
  gl_FragColor = vec4(1.0);
}`;

// ---------- 恐竜の肌 ----------
export const skinVert = /* glsl */ `
${SKIN_VERT_PARS}
attribute vec4 aColor;
attribute vec4 aAux;
varying vec3 vW, vRest, vRestN, vTx, vTy, vTz;
varying vec4 vColor, vAux;
#ifdef THIN
attribute float aThin;
varying float vThin;
#endif
void main() {
#ifdef THIN
  vThin = aThin;
#endif
  mat4 b = modelMatrix * boneMix();
  vec4 w = b * vec4(position, 1.0);
  vW = w.xyz;
  vRest = position;
  vRestN = normal;
  vTx = b[0].xyz; vTy = b[1].xyz; vTz = b[2].xyz;
  vColor = aColor;
  vAux = aAux;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const skinFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vRest, vRestN, vTx, vTy, vTz;
varying vec4 vColor, vAux;
#ifdef THIN
varying float vThin; // うすさ：0 は体、1 に近いほど光がすける膜
#endif
uniform sampler2D uPebble;
uniform sampler2D uWrinkle;
uniform sampler2D uNoise;
uniform float uClay;
uniform float uSheen; // 皮ふのてかり（黒い体が、日なたで白っぽくならないように弱められる）
uniform vec4 uRelief; // ウロコ細, ウロコ粗, しわ, 予備

vec4 tri(sampler2D t, vec3 p, vec3 w, out vec3 g) {
  vec4 x = texture(t, p.zy + 0.37), y = texture(t, p.xz + 0.11), z = texture(t, p.xy);
  vec2 sx = (x.rg - 0.5) * 4.0, sy = (y.rg - 0.5) * 4.0, sz = (z.rg - 0.5) * 4.0;
  g = w.x * vec3(0.0, sx.y, sx.x) + w.y * vec3(sy.x, 0.0, sy.y) + w.z * vec3(sz.x, sz.y, 0.0);
  return x * w.x + y * w.y + z * w.z;
}
void main() {
  vec3 Nr = normalize(vRestN);
  vec3 bw = pow(abs(Nr), vec3(6.0));
  bw /= bw.x + bw.y + bw.z;
  float cavity = vAux.x, ao = vAux.y, scaleAmt = vAux.z, wrinkleAmt = vAux.w, wet = vColor.a;

  // 細かい凹凸：小さなウロコ・大きなウロコ・しわ
  vec3 g1, g2, g3;
  vec4 fine = tri(uPebble, vRest / 0.37, bw, g1);
  vec4 coarse = tri(uPebble, vRest / 0.78 + 0.23, bw, g2);
  vec4 wr = tri(uWrinkle, vRest / 0.62, bw, g3);
  float patchy = smoothstep(0.42, 0.62, texture(uNoise, vRest.xy * 0.35 + vRest.z * 0.21).g);
  float headish = 1.0 - wrinkleAmt;
  float big = clamp(patchy * 0.65 + headish * 0.35, 0.0, 1.0);
  vec3 G = scaleAmt * (g1 * uRelief.x * (1.0 - 0.55 * big) + g2 * uRelief.y * big) + g3 * uRelief.z * wrinkleAmt;
  vec3 nr = normalize(Nr - (G - dot(G, Nr) * Nr));
  mat3 M = mat3(vTx, vTy, vTz);
  vec3 N = normalize(M * nr), Ng = normalize(M * Nr);

  vec3 albedo = pow(vColor.rgb, vec3(2.2));
  float groove = mix(fine.b, coarse.b, big * 0.6);
  float id = mix(fine.a, coarse.a, big);
  albedo *= mix(1.0, (0.62 + 0.52 * groove) * (0.84 + 0.32 * id), scaleAmt);
  albedo *= mix(1.0, 0.62 + 0.5 * wr.b, wrinkleAmt);
  // みぞは暗く、出っぱりは少し明るい（すれて、ほこりがつく）
  albedo *= mix(0.42, 1.0, smoothstep(0.0, 0.5, cavity)) * (1.0 + 0.22 * smoothstep(0.55, 0.9, cavity));
  // 足もとの土よごれ
  float mud = smoothstep(0.75, 0.05, vRest.y + 0.5 * (texture(uNoise, vRest.xy * 0.8 + vRest.z * 0.6).b - 0.5)) * scaleAmt;
  albedo = mix(albedo, vec3(0.13, 0.095, 0.062), 0.62 * mud);
  if (uClay > 0.5) { albedo = vec3(0.42); wet = 0.0; }

  float rough = mix(0.66, 0.5, scaleAmt * groove * 0.7);
  rough = mix(rough, 0.86, 0.7 * mud);
  rough = mix(rough, 0.36, wet);
  vec3 V = normalize(uCam - vW);
#ifdef THIN
  if (vThin > 0.0 && dot(Ng, V) < 0.0) { N = -N; Ng = -Ng; } // 膜は1枚なので、見ている側を表にする
#endif
  if (dot(N, V) < 0.06) N = normalize(N + V * (0.06 - dot(N, V)));

  // 太陽
  float sh = lookup(uSunMap, uSunMat, vW + Ng * uBias.x) * canopy(vW);
  float nl = dot(N, uSunDir);
  // 皮ふの中で光が少し広がる：影のふちが赤みをおびる
  vec3 soft = vec3(0.30, 0.13, 0.08) * (smoothstep(-0.35, 0.45, nl) - max(nl, 0.0)) * smoothstep(-0.25, 0.2, dot(Ng, uSunDir));
  vec3 c = albedo / PI * uSunColor * sh * (max(nl, 0.0) + max(soft, 0.0));
  c += uSunColor * sh * max(nl, 0.0) * ggx(N, V, uSunDir, rough, 0.04) * uSheen;

#ifdef THIN
  // 膜の向こうがわに当たった光が、赤くすける
  vec3 through = pow(albedo, vec3(0.6)) * vec3(1.0, 0.5, 0.29) * 0.36 * vThin;
  if (vThin > 0.0) {
    float back = lookup(uSunMap, uSunMat, vW + uSunDir * uBias.x * 1.5) * canopy(vW);
    c += through / PI * uSunColor * back * max(-dot(N, uSunDir), 0.0);
    c += through / PI * envLight(vW) * max(-dot(N, uEnvDir), 0.0) * lookup(uEnvMap, uEnvMat, vW + uEnvDir * uBias.y * 1.5);
  }
#endif

  // 空・照り返し
  float ne = max(dot(N, uEnvDir), 0.0), se = ne > 0.0 ? envShadow(vW, Ng) : 0.0;
  if (se > 0.0) c += envLight(vW) * se * ne * (albedo / PI + ggx(N, V, uEnvDir, max(rough, 0.42), 0.04) * uSheen);
  // 体どうしの照り返し（くぼみの中が真っ黒にならないように）
  c += albedo * albedo * (1.0 - ao) * uSkyIrr * 0.12;
  // ぬれた所の映りこみ
  if (wet > 0.01) {
    vec3 R = reflect(-V, N);
    float F = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    c += wet * F * ao * ao * mix(1.0, 0.3, smoothstep(0.6, 0.8, wet)) * textureLod(uCube, R, 2.0).rgb;
    c += wet * uSunColor * sh * max(nl, 0.0) * ggx(N, V, uSunDir, 0.16, 0.04) * 0.6;
  }
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

// ---------- 歯・目・地面など ----------
export const plainVert = /* glsl */ `
${SKIN_VERT_PARS}
attribute vec4 aColor;
varying vec3 vW, vN, vL;
varying vec4 vColor;
varying vec2 vUv;
#ifdef USE_INSTANCING
attribute vec4 aTint;
varying vec4 vTint;
#endif
void main() {
  mat4 b = modelMatrix * boneMix();
#ifdef USE_INSTANCING
  b = b * instanceMatrix;
  vTint = aTint;
#endif
  vec4 w = b * vec4(position, 1.0);
  vW = w.xyz;
  vN = mat3(b) * (normal / vec3(dot(b[0].xyz, b[0].xyz), dot(b[1].xyz, b[1].xyz), dot(b[2].xyz, b[2].xyz)));
  vL = position;
  vColor = aColor;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** まわしの布：たてにおりたたんだすじと、こまかい織り目。uv は、はばの向きと、まわりの向き */
export const clothFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vN;
varying vec2 vUv;
uniform sampler2D uNoise;
uniform vec3 uDye;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  if (dot(N, V) < 0.0) N = -N;
  vec4 n = texture(uNoise, vUv * vec2(0.9, 0.35)), f = texture(uNoise, vUv * vec2(5.0, 6.0));
  float fold = abs(fract(vUv.x * 4.0 + 0.12 * (n.g - 0.5)) - 0.5) * 2.0; // 4つ折りの、折り目
  N = normalize(N + 0.35 * vec3(n.r - 0.5, n.g - 0.5, n.b - 0.5) + 0.12 * vec3(f.r - 0.5, f.g - 0.5, f.b - 0.5));
  vec3 albedo = uDye * (0.72 + 0.4 * n.b) * (0.85 + 0.3 * f.g) * (0.5 + 0.5 * smoothstep(0.02, 0.2, fold));
  float sh = lookup(uSunMap, uSunMat, vW + N * uBias.x * 1.5), se = lookup(uEnvMap, uEnvMat, vW + N * uBias.y * 1.5);
  vec3 c = uSunColor * sh * max(dot(N, uSunDir), 0.0) * (albedo / PI + ggx(N, V, uSunDir, 0.55, 0.04));
  c += envLight(vW) * se * max(dot(N, uEnvDir), 0.0) * (albedo / PI + ggx(N, V, uEnvDir, 0.7, 0.04));
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

export const toothFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vN;
varying vec4 vColor;
uniform float uClay;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  vec3 albedo = pow(vColor.rgb, vec3(2.2));
  if (uClay > 0.5) albedo = vec3(0.55);
  float sh = lookup(uSunMap, uSunMat, vW + N * uBias.x) * canopy(vW), se = lookup(uEnvMap, uEnvMat, vW + N * uBias.y);
  float nl = max(dot(N, uSunDir), 0.0), ne = max(dot(N, uEnvDir), 0.0);
  float wrap = smoothstep(-0.4, 0.6, dot(N, uSunDir)) * 0.25;
  vec3 c = uSunColor * sh * (albedo / PI * (nl + wrap) + nl * ggx(N, V, uSunDir, 0.28, 0.045));
  c += envLight(vW) * se * ne * albedo / PI;
  float F = 0.045 + 0.955 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  c += F * vColor.a * textureLod(uCube, reflect(-V, N), 2.5).rgb;
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

export const eyeFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vN, vL;
uniform sampler2D uNoise;
uniform vec3 uIrisIn, uIrisOut; // 虹彩の色（ひとみのまわり・外がわ）
uniform float uSlit; // 0：まるいひとみ、1：たてに細いひとみ
void main() {
  // vL は目の中の座標（z が外向き、y が上）。角膜の下の虹彩を、少し奥にあるように描く
  vec3 l = normalize(vL);
  float r = acos(clamp(l.z, -1.0, 1.0));
  float a = atan(l.y, l.x);
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  float iris = 0.74, pupil = 0.33;
  // 細いひとみのふちまでの距離（まん中がいちばん太く、上下の先がとがる）
  float slit = abs(l.x) - 0.12 * max(1.0 - l.y * l.y / 0.4, 0.0);
  float t = clamp(mix((r - pupil) / (iris - pupil), max(slit * 1.5, (r - 0.12) / (iris - 0.12) * 0.9), uSlit), 0.0, 1.0);
  t = mix(t, max(t, smoothstep(iris - 0.12, iris, r)), uSlit);
  float fib = texture(uNoise, vec2(a / 6.2832 * 2.0, r * 0.35)).a * 0.6 + texture(uNoise, vec2(a / 6.2832 * 6.0, r * 0.2)).a * 0.4;
  vec3 col = mix(uIrisIn, uIrisOut, smoothstep(0.15, 1.0, t));
  col = mix(col, uIrisIn * vec3(1.5, 1.93, 2.05), smoothstep(0.35, 0.05, t) * 0.7);
  col *= 0.3 + 1.4 * fib;
  col *= smoothstep(1.0, 0.86, t);
  col *= mix(smoothstep(pupil - 0.02, pupil + 0.03, r), smoothstep(-0.015, 0.025, slit), uSlit);
  vec3 sclera = vec3(0.09, 0.055, 0.04) * (0.7 + 0.5 * fib);
  vec3 albedo = mix(col, sclera, smoothstep(iris - 0.01, iris + 0.05, r));
  float sh = lookup(uSunMap, uSunMat, vW + N * uBias.x), se = lookup(uEnvMap, uEnvMat, vW + N * uBias.y);
  float nl = max(dot(N, uSunDir), 0.0), ne = max(dot(N, uEnvDir), 0.0);
  vec3 c = albedo / PI * (uSunColor * sh * (0.25 + 0.75 * nl) + envLight(vW) * se * (0.3 + 0.7 * ne));
  c += uSunColor * sh * nl * ggx(N, V, uSunDir, 0.1, 0.03) * 0.35;
  float F = 0.028 + 0.972 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  c += F * textureLod(uCube, R, 1.0).rgb * mix(0.35, 1.0, smoothstep(-0.1, 0.5, R.y));
  c *= mix(1.0, 0.35, smoothstep(0.1, 0.42, l.y)); // 上まぶたの影
  // 木のすき間の明るい空が、小さく映りこむ（目に光が入ると、生きて見える）
  vec3 K = normalize(V + vec3(0.25 * V.z, 0.62, -0.25 * V.x));
  c += uHorizon * 1.3 * smoothstep(0.9972, 0.9986, dot(N, K));
  gl_FragColor = vec4(haze(c, vW), 1.0);
}`;

export const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

export const quadVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const copyFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uScale;
uniform float uMax; // 1回ぶんの、まぶしすぎる点をおさえる上限（合計にはかけない）
void main() { gl_FragColor = vec4(min(texture(uTex, vUv).rgb, vec3(uMax)) * uScale, 1.0); }`;
export const blurFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uCut;
void main() {
  vec3 s = vec3(0.0);
  float w = 0.0;
  for (int i = -12; i <= 12; i++) {
    float g = exp(-float(i * i) / 50.0);
    vec3 c = texture(uTex, vUv + uStep * float(i)).rgb;
    s += g * max(c - uCut, 0.0);
    w += g;
  }
  gl_FragColor = vec4(s / w, 1.0);
}`;
/** 仕上げ：明るさ、にじみ、フィルムのような色の出かた、周辺の暗さ、粒 */
export const finishFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex, uBloom;
uniform float uExposure, uBloomAmt, uVignette, uGrain, uSat, uContrast;
uniform vec2 uLevels; // 黒にする明るさ, 白にする明るさ
uniform vec2 uRes;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// AgX（明るい所が、写真のように自然に白くなる）
vec3 agx(vec3 v) {
  const mat3 A = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 B = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  v = A * v;
  v = clamp((log2(max(v, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0.0, 1.0);
  vec3 x2 = v * v, x4 = x2 * x2;
  v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + 0.4298 * x2 + 0.1191 * v - 0.00232;
  // 少しコントラストと色を足す
  float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = pow(max(v, 0.0), vec3(uContrast));
  l = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = l + (v - l) * uSat;
  v = B * v;
  return clamp((v - uLevels.x) / (uLevels.y - uLevels.x), 0.0, 1.0);
}
void main() {
  vec3 c = texture(uTex, vUv).rgb + texture(uBloom, vUv).rgb * uBloomAmt;
  vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  c *= uExposure * (1.0 - uVignette * smoothstep(0.35, 1.15, length(q)));
  c = agx(c);
  c += (hash(vUv * uRes) + hash(vUv * uRes + 91.7) - 1.0) * uGrain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
