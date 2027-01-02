// 何百回も重ねて描くエンジン。1回ごとに、太陽の向き・空の向き・レンズの位置・画素の中の位置を少しずつ変える。
import * as THREE from "three";
import { blurFrag, COMMON, copyFrag, depthFrag, depthVert, finishFrag, quadVert, skyVert } from "./shaders.js";

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const halton = (i, b) => {
  let f = 1, r = 0;
  for (i += 1; i > 0; i = Math.floor(i / b)) {
    f /= b;
    r += f * (i % b);
  }
  return r;
};
const disk = (a, b) => {
  const r = Math.sqrt(a), t = b * Math.PI * 2;
  return [r * Math.cos(t), r * Math.sin(t)];
};
/** 画面の裏にかくれていても止まらない「ひと休み」 */
const breathe = () =>
  new Promise((resolve) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      resolve();
    };
    c.port2.postMessage(0);
  });

export class Engine {
  constructor(canvas, shadowSize = 2048) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }));
    r.autoClear = false;
    r.setPixelRatio(1);
    const gl = r.getContext();
    if (!gl.getExtension("EXT_color_buffer_float") || !gl.getExtension("EXT_float_blend")) throw new Error("このGPUでは描けません（EXT_float_blend がない）");
    this.scene = new THREE.Scene();
    this.depthScene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = this.depthScene.matrixWorldAutoUpdate = false;
    this.shadowSize = shadowSize;
    const shadow = () => {
      const d = new THREE.DepthTexture(shadowSize, shadowSize, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(shadowSize, shadowSize, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    };
    this.sunRT = shadow();
    this.envRT = shadow();
    this.cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.u = {
      uCam: { value: v3() }, uSunDir: { value: v3(0, 1, 0) }, uSunMean: { value: v3(0, 1, 0) }, uSunColor: { value: v3() },
      uEnvDir: { value: v3(0, 1, 0) }, uEnvColor: { value: v3() },
      uSunMap: { value: this.sunRT.depthTexture }, uEnvMap: { value: this.envRT.depthTexture },
      uSunMat: { value: new THREE.Matrix4() }, uEnvMat: { value: new THREE.Matrix4() }, uBias: { value: new THREE.Vector2() },
      uGroundAlbedo: { value: v3(0.2, 0.17, 0.13) }, uSkyIrr: { value: v3() },
      uZenith: { value: v3() }, uHorizon: { value: v3() }, uGlow: { value: v3() },
      uFog: { value: new THREE.Vector4(0.001, 0.1, 0, 0.5) }, uFogColor: { value: v3() }, uCube: { value: this.cube.texture }, uGobo: { value: null }, uCanopy: { value: new THREE.Vector2() }, uCloud: { value: 0 }, uOpen: { value: new THREE.Vector2(7, 15) }, uGap: { value: 0.45 }, uGoboShift: { value: new THREE.Vector2() }, uSoft: { value: new THREE.Vector2() },
      uWater: { value: new THREE.Vector4() }, uAbsorb: { value: v3() }, uDeep: { value: v3() }, uShallow: { value: v3() },
      uClay: { value: 0 },
    };
    this.lightCam = new THREE.OrthographicCamera();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
    this.camera.matrixAutoUpdate = true;

    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    tri.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quadCam = new THREE.Camera();
    const quad = (fragmentShader, uniforms, extra = {}) => {
      const s = new THREE.Scene();
      const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra }));
      m.frustumCulled = false;
      s.add(m);
      return { s, u: uniforms };
    };
    const add = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
    this.addQuad = quad(copyFrag, { uTex: { value: null }, uScale: { value: 1 }, uMax: { value: 30 } }, add);
    this.copyQuad = quad(copyFrag, { uTex: { value: null }, uScale: { value: 1 }, uMax: { value: 1e9 } });
    this.blurQuad = quad(blurFrag, { uTex: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } });
    this.finish = quad(finishFrag, {
      uTex: { value: null }, uBloom: { value: null }, uExposure: { value: 1 }, uBloomAmt: { value: 0.12 }, uVignette: { value: 0.22 }, uGrain: { value: 0.012 }, uSat: { value: 1.22 }, uContrast: { value: 1.18 }, uLevels: { value: new THREE.Vector2(0, 1) }, uRes: { value: new THREE.Vector2() },
    });
    // 空
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      vertexShader: skyVert, side: THREE.BackSide, depthWrite: false, uniforms: this.u,
      fragmentShader: `${COMMON}
      varying vec3 vDir;
      uniform float uCloud; // うすい雲の多さ（0 なら雲なし）
      void main() {
        vec3 d = normalize(vDir), c = skyColor(d);
        if (uCloud > 0.0) {
          vec2 p = d.xz / (max(d.y, 0.0) + 0.16) * vec2(0.055, 0.085) + 0.31;
          p += 0.03 * texture(uGobo, p * 2.1).rg;
          float n = 0.55 * texture(uGobo, p).g + 0.28 * texture(uGobo, p * 2.7 + 0.4).g + 0.17 * texture(uGobo, p * 6.3 + 0.7).b;
          float k = uCloud * smoothstep(0.44, 0.68, n) * smoothstep(0.0, 0.12, d.y);
          c = mix(c, uHorizon * 1.12 + uGlow * 0.25 * pow(max(dot(d, uSunMean), 0.0), 3.0), k);
        }
        gl_FragColor = vec4(haze(c, uCam + d * 180.0), 1.0);
      }`,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);
    this.focus = { center: v3(-0.5, 1.9, 0), radius: 8.5, depth: 40 };
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    for (const t of [this.pass, this.sum, this.avg, this.b1, this.b2]) t?.dispose();
    const rt = (W, H, type, depthBuffer) => new THREE.WebGLRenderTarget(W, H, { type, depthBuffer, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.pass = rt(w, h, THREE.HalfFloatType, true);
    this.sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.avg = rt(w, h, THREE.HalfFloatType, false);
    this.b1 = rt(w >> 2, h >> 2, THREE.HalfFloatType, false);
    this.b2 = rt(w >> 2, h >> 2, THREE.HalfFloatType, false);
  }

  /** 影を落とすもの（形と骨を共有する、影だけのメッシュを作る） */
  caster(mesh, { alpha } = {}) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: depthVert, fragmentShader: depthFrag, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 2,
      defines: alpha ? { ALPHA: 1 } : {}, uniforms: alpha ? { uAlpha: { value: alpha } } : {},
    });
    let twin;
    if (mesh.isSkinnedMesh) {
      twin = new THREE.SkinnedMesh(mesh.geometry, mat);
      twin.bind(mesh.skeleton, mesh.bindMatrix);
    } else if (mesh.isInstancedMesh) {
      twin = new THREE.InstancedMesh(mesh.geometry, mat, mesh.count);
      twin.instanceMatrix = mesh.instanceMatrix;
    } else twin = new THREE.Mesh(mesh.geometry, mat);
    twin.frustumCulled = false;
    twin.matrixAutoUpdate = false;
    twin.userData.source = mesh;
    this.depthScene.add(twin);
    return twin;
  }

  setLight(l) {
    this.light = l;
    const { u } = this;
    u.uSunMean.value.copy(l.sunDir).normalize();
    u.uSunColor.value.copy(l.sunColor);
    u.uZenith.value.copy(l.zenith);
    u.uHorizon.value.copy(l.horizon);
    u.uGlow.value.copy(l.glow);
    u.uGroundAlbedo.value.copy(l.ground);
    u.uFogColor.value.copy(l.fogColor);
    // 空ぜんたいから上向きの面にとどく光（数えて求める）
    const irr = v3();
    const N = 512;
    for (let i = 0; i < N; i++) {
      const y = Math.sqrt((i + 0.5) / N), r = Math.sqrt(1 - y * y), a = i * 2.399963;
      irr.add(this.sky(v3(r * Math.cos(a), y, r * Math.sin(a))));
    }
    u.uSkyIrr.value.copy(irr.multiplyScalar(Math.PI / N));
  }
  /** シェーダーの skyColor と同じ式 */
  sky(d) {
    const l = this.light;
    const c = l.horizon.clone().lerp(l.zenith, Math.pow(Math.max(d.y, 0), 0.5));
    const s = Math.max(d.dot(this.u.uSunMean.value), 0);
    return c.addScaledVector(l.glow, 0.22 * s ** 5 + 0.5 * s ** 32 + 1.2 * s ** 300);
  }

  lightView(dir, matrix) {
    const { center, radius, depth } = this.focus;
    const c = this.lightCam;
    c.left = c.bottom = -radius;
    c.right = c.top = radius;
    c.near = 0;
    c.far = depth * 2;
    c.position.copy(center).addScaledVector(dir, depth);
    c.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.98) c.up.set(1, 0, 0);
    c.lookAt(center);
    c.updateMatrixWorld(true);
    c.updateProjectionMatrix();
    matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    return c;
  }

  /** まわりの景色を、映りこみ用に描いておく */
  updateCube(position, material) {
    const s = new THREE.Scene();
    const m = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), material);
    s.add(m);
    const cam = new THREE.CubeCamera(0.1, 20, this.cube);
    cam.update(this.renderer, s);
    m.geometry.dispose();
  }

  /**
   * 1枚描く。view は { pos, target, fov, focus: ピントの距離, aperture: レンズの半径, up }。
   * onStep で、重ねるたびに動きを進められる（動きのぶれ）
   */
  async render(view, { passes = 64, sunSize = 0.02, onProgress, onStep, seed = 0, syncEvery = 4 } = {}) {
    const { renderer: r, u, camera: cam, scene, depthScene } = this;
    const gl = r.getContext();
    cam.fov = view.fov;
    cam.aspect = this.w / this.h;
    cam.near = 0.1;
    cam.far = 400;
    cam.updateProjectionMatrix();
    const P = cam.projectionMatrix.clone();
    const eye = v3(...view.pos), target = v3(...view.target);
    const zAxis = eye.clone().sub(target).normalize();
    const right = v3(0, 1, 0).cross(zAxis).normalize();
    if (view.roll) right.applyAxisAngle(zAxis, view.roll);
    const up = zAxis.clone().cross(right);
    const focus = view.focus ?? eye.distanceTo(target);
    const sunT = v3(0, 1, 0).cross(u.uSunMean.value).normalize(), sunB = u.uSunMean.value.clone().cross(sunT);
    const order = Array.from({ length: passes }, (_, i) => i);
    let rs = 12345 + seed;
    for (let i = passes - 1; i > 0; i--) {
      rs = (Math.imul(rs, 1103515245) + 12345) & 0x7fffffff;
      const j = rs % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const texel = (2 * this.focus.radius) / this.shadowSize;
    u.uBias.value.set(texel * 1.1, texel * 1.3);
    // 重ねる回数が少ないほど、光の向きのあいだが広くあくので、そのぶん広くぼかす
    const gap = Math.sqrt((4 * Math.PI) / passes);
    u.uSoft.value.set(Math.min(0.25 * gap, 0.16), 0.5 * gap);
    r.setRenderTarget(this.sum);
    r.setClearColor(0, 0);
    r.clear();
    const refresh = () => {
      scene.updateMatrixWorld(true);
      for (const t of depthScene.children) {
        const from = t.userData.source;
        if (!from) continue;
        t.matrixWorld.copy(from.matrixWorld);
        if (t.isSkinnedMesh) t.bindMatrixInverse.copy(from.bindMatrixInverse); // 体が動いたぶんを、二重に足さない
      }
    };
    refresh();
    const step = v3(0, 0, 0);
    for (let i = 0; i < passes; i++) {
      if (onStep) {
        const moved = onStep((i + 0.5) / passes); // カメラがいっしょに動くなら、コマの頭から動いた量
        if (moved) step.set(...moved);
        refresh();
      }
      // 太陽
      const [sx, sy] = disk(halton(i + seed, 2), halton(i + seed, 3));
      const sun = u.uSunDir.value.copy(u.uSunMean.value).addScaledVector(sunT, sx * sunSize).addScaledVector(sunB, sy * sunSize).normalize();
      // 空か地面の1方向（球の上に、まんべんなく）
      const k = order[i];
      const y = 1 - (2 * k + 1) / passes, rr = Math.sqrt(1 - y * y), a = k * 2.39996323 + seed;
      const dir = u.uEnvDir.value.set(rr * Math.cos(a), Math.abs(y) < 0.01 ? 0.01 : y, rr * Math.sin(a)).normalize();
      if (dir.y > 0) u.uEnvColor.value.copy(this.sky(dir)).multiplyScalar(4 * Math.PI);
      else u.uEnvColor.value.setScalar(4 * Math.PI);
      for (const [rt, d, m] of [[this.sunRT, sun, u.uSunMat.value], [this.envRT, dir, u.uEnvMat.value]]) {
        const c = this.lightView(d, m);
        r.setRenderTarget(rt);
        r.clear();
        r.render(depthScene, c);
      }
      // カメラ：レンズの中の位置と、画素の中の位置
      const [lx, ly] = disk(halton(i + seed, 5), halton(i + seed, 7)).map((q) => q * (view.aperture ?? 0));
      const jx = halton(i + seed, 11) + halton(i + seed, 13) - 1, jy = halton(i + seed, 17) + halton(i + seed, 19) - 1;
      cam.position.copy(eye).add(step).addScaledVector(right, lx).addScaledVector(up, ly);
      cam.matrix.makeBasis(right, up, zAxis).setPosition(cam.position);
      cam.matrixAutoUpdate = false;
      cam.updateMatrixWorld(true);
      const e = cam.projectionMatrix.copy(P).elements;
      e[8] -= (lx * P.elements[0]) / focus + (jx * 1.0) / this.w * 1.5;
      e[9] -= (ly * P.elements[5]) / focus + (jy * 1.0) / this.h * 1.5;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      u.uCam.value.copy(cam.position);
      u.uFog.value.w = (i * 0.61803399 + 0.31) % 1;

      r.setRenderTarget(this.pass);
      r.clear();
      r.render(scene, cam);
      this.addQuad.u.uTex.value = this.pass.texture;
      r.setRenderTarget(this.sum);
      r.render(this.addQuad.s, this.quadCam);
      if (i % syncEvery === syncEvery - 1 || i === passes - 1) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); // GPU が追いつくまで待つ
        onProgress?.(i + 1, passes);
        await breathe();
      }
    }
    this.passes = passes;
  }

  /** 重ねた結果を仕上げて、target（なければ画面）に描く。area は [x, y, w, h]（画面の中の一部に描くとき） */
  output(look = {}, area) {
    const { renderer: r } = this;
    this.copyQuad.u.uTex.value = this.sum.texture;
    this.copyQuad.u.uScale.value = 1 / this.passes;
    r.setRenderTarget(this.avg);
    r.render(this.copyQuad.s, this.quadCam);
    const blur = (from, to, x, y, cut) => {
      this.blurQuad.u.uTex.value = from.texture;
      this.blurQuad.u.uStep.value.set(x / this.w, y / this.h);
      this.blurQuad.u.uCut.value = cut;
      r.setRenderTarget(to);
      r.render(this.blurQuad.s, this.quadCam);
    };
    const s = this.h / 1080;
    blur(this.avg, this.b1, 3 * s, 0, look.bloomCut ?? 0.4);
    blur(this.b1, this.b2, 0, 3 * s, 0);
    blur(this.b2, this.b1, 8 * s, 0, 0);
    blur(this.b1, this.b2, 0, 8 * s, 0);
    const f = this.finish.u;
    f.uTex.value = this.avg.texture;
    f.uBloom.value = this.b2.texture;
    f.uExposure.value = look.exposure ?? 1;
    f.uBloomAmt.value = look.bloom ?? 0.15;
    f.uVignette.value = look.vignette ?? 0.22;
    f.uGrain.value = look.grain ?? 0.012;
    f.uSat.value = look.saturation ?? 1.22;
    f.uContrast.value = look.contrast ?? 1.18;
    f.uLevels.value.set(...(look.levels ?? [0, 1]));
    f.uRes.value.set(this.w, this.h);
    r.setRenderTarget(null);
    if (area) {
      r.setViewport(...area);
      r.setScissor(...area);
      r.setScissorTest(true);
    } else r.setViewport(0, 0, this.w, this.h);
    r.render(this.finish.s, this.quadCam);
    r.setScissorTest(false);
  }
}
