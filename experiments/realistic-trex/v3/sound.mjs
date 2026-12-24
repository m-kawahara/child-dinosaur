// 短い動画の音を作る：森の空気、足音、ほえ声。
// ほえ声のもとは、動画で使っているティラノサウルスの声（public/cries/trex.wav）。低くして重ね、体の大きさを出す。
// 使い方: node experiments/realistic-trex/v3/sound.mjs → out/realistic-trex-v3/clip.wav
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ROAR_AT, SECONDS, STEPS } from "./clip.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const out = join(root, "out", "realistic-trex-v3");
const SR = 44100, N = Math.round(SR * SECONDS), TAU = Math.PI * 2;
let seed = 7;
const noise = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
  return seed / 2147483648;
};
const mixDown = new Float32Array(N);
const add = (at, samples, gain) => {
  const o = Math.round(at * SR);
  for (let i = 0; i < samples.length && o + i < N; i++) if (o + i >= 0) mixDown[o + i] += samples[i] * gain;
};
/** 1次の低い音だけ通すフィルター */
const low = (x, hz) => {
  const k = 1 - Math.exp((-TAU * hz) / SR), y = new Float32Array(x.length);
  for (let i = 0, v = 0; i < x.length; i++) y[i] = v += k * (x[i] - v);
  return y;
};
const make = (sec, f) => Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => f(i / SR, i));

// ---- ほえ声 ----
const wav = readFileSync(join(root, "public", "cries", "trex.wav"));
let at = 12, rate = SR, cry = new Float32Array(0);
while (at + 8 <= wav.length) {
  const id = wav.toString("ascii", at, at + 4), n = wav.readUInt32LE(at + 4);
  if (id === "fmt ") rate = wav.readUInt32LE(at + 12);
  if (id === "data") cry = Float32Array.from({ length: n >> 1 }, (_, i) => wav.readInt16LE(at + 8 + 2 * i) / 32768);
  at += 8 + n + (n & 1);
}
/** 速さを変えて読む（遅くすると、低く長くなる） */
const pitched = (speed) => make((cry.length / rate / speed) * 0.98, (t) => {
  const p = t * rate * speed, i = Math.floor(p);
  return (cry[i] ?? 0) + ((cry[i + 1] ?? 0) - (cry[i] ?? 0)) * (p - i);
});
add(ROAR_AT, pitched(0.8), 0.62);
add(ROAR_AT + 0.02, low(pitched(0.56), 900), 0.75);
// 森にひびいて返ってくる声
for (const [d, g] of [[0.19, 0.12], [0.34, 0.09], [0.53, 0.06], [0.78, 0.035]]) add(ROAR_AT + d, low(pitched(0.8), 1500), g);

// ---- 足音：低い「ずしん」と、小さいスピーカーでも聞こえる「どすっ」と、土と落ち葉をふむ音 ----
for (const s of STEPS) {
  if (s.t < 0) continue;
  const near = 0.55 + 0.45 * Math.min(1, s.t / 2.5);
  add(s.t, make(0.7, (t) => Math.sin(TAU * (34 * t + 1.6 * (1 - Math.exp(-14 * t)))) * Math.exp(-8 * t) * Math.min(1, t * 200)), 0.55 * near);
  add(s.t, make(0.4, (t) => Math.sin(TAU * (95 * t + 5 * (1 - Math.exp(-18 * t)))) * Math.exp(-12 * t) * Math.min(1, t * 250)), 0.34 * near);
  add(s.t + 0.01, low(make(0.4, (t) => noise() * Math.exp(-11 * t) * Math.min(1, t * 90)), 1500), 0.42 * near);
}

// ---- 森の空気：遠い風と、かすかな虫の声 ----
const wind = low(low(make(SECONDS, () => noise()), 420), 700);
const bug = (hz, rateHz, g, s) => make(SECONDS, (t) => g * Math.sin(TAU * hz * t) * Math.max(0, Math.sin(TAU * rateHz * t + s)) ** 6 * (0.6 + 0.4 * Math.sin(TAU * 0.13 * t + s)));
add(0, Float32Array.from(wind, (v, i) => v * (0.8 + 0.3 * Math.sin((TAU * 0.11 * i) / SR))), 0.22);
add(0, bug(4300, 7.1, 0.0035, 0), 1);
add(0, bug(5150, 5.3, 0.0025, 2), 1);

// ---- まとめて、大きすぎる所をなめらかに丸める ----
let peak = 0;
const pcm = Buffer.alloc(44 + N * 2);
for (let i = 0; i < N; i++) {
  const t = i / SR, fade = Math.min(1, t / 0.25, (SECONDS - t) / 0.5);
  const v = Math.tanh(1.15 * mixDown[i]) * 0.9 * Math.max(0, fade);
  peak = Math.max(peak, Math.abs(v));
  pcm.writeInt16LE(Math.round(v * 32767), 44 + 2 * i);
}
pcm.write("RIFF", 0);
pcm.writeUInt32LE(36 + N * 2, 4);
pcm.write("WAVEfmt ", 8);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(SR, 24);
pcm.writeUInt32LE(SR * 2, 28);
pcm.writeUInt16LE(2, 32);
pcm.writeUInt16LE(16, 34);
pcm.write("data", 36);
pcm.writeUInt32LE(N * 2, 40);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "clip.wav"), pcm);
// 0.2 秒ごとの大きさ（たしかめ用）
const rms = [];
for (let i = 0; i < N; i += SR / 5) {
  let e = 0;
  for (let k = i; k < i + SR / 5 && k < N; k++) e += (pcm.readInt16LE(44 + 2 * k) / 32768) ** 2;
  rms.push(Math.sqrt(e / (SR / 5)).toFixed(2));
}
console.log(`clip.wav ${SECONDS} 秒、いちばん大きい所 ${peak.toFixed(2)}\n${rms.join(" ")}`);
