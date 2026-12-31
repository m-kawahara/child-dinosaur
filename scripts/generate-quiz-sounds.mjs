// クイズ動画の BGM と効果音を合成して public/quiz/ に書き出す（素材サイトを使わないので、YouTube にそのまま出せる）。
// 使い方: `npm run quiz:sounds`（数秒）
import { mkdirSync, writeFileSync } from "node:fs";
import { SR, wavBytes } from "./cries/synth.mjs";

const OUT = new URL("../public/quiz/", import.meta.url);
mkdirSync(OUT, { recursive: true });

const TAU = Math.PI * 2;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
let seed = 7;
const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648);
const track = (seconds) => new Float32Array(Math.ceil(seconds * SR));
/** at 秒から length 秒、f(t) を足す。wrap なら、はみ出したぶんを頭に回す（くり返す曲用） */
const add = (out, at, length, f, wrap = false) => {
  const s = Math.round(at * SR);
  for (let i = 0; i < length * SR; i++) {
    const j = s + i;
    if (j < out.length) out[j] += f(i / SR);
    else if (wrap) out[j % out.length] += f(i / SR);
  }
};
const marimba = (f) => (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 5) + 0.3 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 16)) * Math.min(1, t * 400);
const bell = (f) => (t) => (Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 3) + 0.2 * Math.sin(TAU * f * 3.01 * t) * Math.exp(-t * 6)) * Math.exp(-t * 3.2) * Math.min(1, t * 500);
const bass = (f) => (t) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t)) * Math.exp(-t * 4) * Math.min(1, t * 200);
const brass = (f, len) => (t) => {
  let v = 0;
  for (let h = 1; h <= 7; h++) v += Math.sin(TAU * f * h * t + 0.02 * Math.sin(TAU * 5.5 * t) * h) / h ** 1.3;
  return v * Math.min(1, t * 40) * Math.min(1, Math.max(0, (len - t) * 12));
};
/** ざらっとした短い音（シェイカー・ドラム） */
const hit = (decay, tone = 0) => {
  let low = 0;
  return (t) => {
    const n = noise();
    low += (n - low) * (tone || 1);
    return (tone ? low : n - low * 0.5) * Math.exp(-t * decay);
  };
};
const save = (name, out, peak) => {
  let max = 0;
  for (const x of out) max = Math.max(max, Math.abs(x));
  writeFileSync(new URL(`${name}.wav`, OUT), wavBytes(out.map((x) => (x / max) * peak)));
  console.log(`${name.padEnd(8)} ${(out.length / SR).toFixed(2)}s`);
};

// BGM：とことこ歩くような、はねたマリンバ（16小節をくり返す）
{
  const beat = 60 / 112;
  const bgm = track(beat * 64);
  const chords = [[48, 0, 4, 7], [45, 0, 3, 7], [41, 0, 4, 7], [43, 0, 4, 7], [48, 0, 4, 7], [40, 0, 3, 7], [41, 0, 4, 7], [43, 0, 4, 10]];
  // 小節ごとのメロディー（8分音符で8つ。0 は休み）
  const melody = [
    [76, 0, 79, 76, 72, 0, 74, 0], [76, 0, 72, 0, 69, 0, 0, 0], [77, 0, 81, 77, 72, 0, 74, 0], [74, 76, 74, 71, 67, 0, 0, 0],
    [76, 0, 79, 76, 84, 0, 79, 0], [83, 0, 79, 0, 76, 0, 0, 0], [81, 0, 77, 0, 79, 0, 76, 0], [74, 0, 71, 74, 72, 0, 0, 0],
  ];
  const at = (bar, eighth) => (bar * 4 + Math.floor(eighth / 2) + (eighth % 2 ? 0.62 : 0)) * beat;
  for (let bar = 0; bar < 16; bar++) {
    const [root, ...tones] = chords[bar % 8];
    for (const [e, n] of [[0, root], [4, root + 7]]) add(bgm, at(bar, e), 0.8, (t) => 0.55 * bass(hz(n))(t), true);
    for (const e of [2, 6]) for (const n of tones) add(bgm, at(bar, e), 0.5, (t) => 0.13 * marimba(hz(root + 12 + n))(t), true);
    melody[bar % 8].forEach((n, e) => n && add(bgm, at(bar, e), 0.9, (t) => 0.4 * marimba(hz(n + (bar >= 8 && e % 4 === 0 ? 0 : 0)))(t) + (bar >= 8 ? 0.1 * bell(hz(n + 12))(t) : 0), true));
    for (let e = 0; e < 8; e++) { const s = hit(e % 2 ? 60 : 90); add(bgm, at(bar, e), 0.1, (t) => (e % 2 ? 0.07 : 0.04) * s(t), true); }
  }
  save("bgm", bgm, 0.6);
}

// 考える時間：1秒ごとに チッ・チッ、合間にポン、最後に「チーン」（5秒。src/quiz/timeline.ts の COUNT_SECONDS）
{
  const think = track(6.2);
  for (let s = 0; s < 5; s++) {
    add(think, s, 0.4, (t) => 0.8 * marimba(hz(84))(t));
    add(think, s + 0.5, 0.4, (t) => 0.55 * marimba(hz(79))(t));
    [60, 64, 67, 64].forEach((n, i) => add(think, s + i * 0.25, 0.4, (t) => 0.3 * marimba(hz(n + s * 2))(t)));
  }
  add(think, 5, 1.2, (t) => 1.1 * bell(hz(91))(t));
  save("think", think, 0.6);
}

// ドラムロール → ジャン
{
  const drum = track(2.6);
  for (let i = 0, t0 = 0; t0 < 1.45; i++, t0 += 0.038) { const s = hit(45, 0.35); add(drum, t0, 0.12, (t) => (0.35 + 0.5 * (t0 / 1.45)) * (s(t) + 0.5 * Math.sin(TAU * 180 * t) * Math.exp(-t * 40))); }
  const c = hit(3.2);
  add(drum, 1.47, 1.1, (t) => 0.7 * c(t) + 0.9 * Math.sin(TAU * 70 * t) * Math.exp(-t * 9));
  save("drum", drum, 0.65);
}

// ピンポンピンポーン
{
  const ok = track(1.8);
  [[0, 88], [0.13, 84], [0.3, 88], [0.43, 84]].forEach(([at, n]) => add(ok, at, 1.3, (t) => bell(hz(n))(t)));
  save("correct", ok, 0.6);
}

// だい○もん！ のファンファーレ
{
  const fan = track(1.5);
  [[0, 0.12, [67]], [0.14, 0.12, [67]], [0.28, 0.12, [67]], [0.42, 0.85, [67, 72, 76]]].forEach(([at, len, notes]) => notes.forEach((n) => add(fan, at, len, (t) => brass(hz(n), len)(t))));
  save("number", fan, 0.45);
}

// ポン（カードが出る）、シュッ（しげみが動く）、ガサガサ（しげみがゆれる）
{
  const pop = track(0.25);
  add(pop, 0, 0.25, (t) => Math.sin(TAU * (420 * t + 1400 * t * t)) * Math.exp(-t * 18));
  save("pop", pop, 0.55);
  const swish = track(0.45);
  let l = 0;
  add(swish, 0, 0.45, (t) => ((l += (noise() - l) * (0.08 + 0.5 * t)), l * Math.sin((Math.PI * t) / 0.45) ** 2));
  save("swish", swish, 0.45);
  const rustle = track(0.7);
  for (const at of [0, 0.13, 0.24, 0.4, 0.5]) { const s = hit(22); add(rustle, at, 0.2, (t) => s(t) * Math.min(1, t * 60)); }
  save("rustle", rustle, 0.3);
}
