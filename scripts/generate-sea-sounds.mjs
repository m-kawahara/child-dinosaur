// だい3わ（海の中）の BGM と効果音を合成して public/sea/ に書き出す（素材サイトを使わないので、YouTube にそのまま出せる）。
// 使い方: `npm run sea:sounds`（数秒）
import { mkdirSync, writeFileSync } from "node:fs";
import { SR, wavBytes } from "./cries/synth.mjs";
import { add, bass, bell, hz, marimba, TAU, track } from "./music-lib.mjs";

const OUT = new URL("../public/sea/", import.meta.url);
mkdirSync(OUT, { recursive: true });
const save = (name, out, peak) => {
  const max = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  writeFileSync(new URL(`${name}.wav`, OUT), wavBytes(out.map((x) => (x / max) * peak)));
  console.log(`${name.padEnd(5)} ${(out.length / SR).toFixed(2)}s`);
};
/** ゆっくりふくらんで消える、やわらかい和音 */
const pad = (f, len) => (t) => (Math.sin(TAU * f * t + 0.5 * Math.sin(TAU * 0.4 * t)) + 0.5 * Math.sin(TAU * f * 1.004 * t) + 0.18 * Math.sin(TAU * 2 * f * t)) * Math.sin((Math.PI * t) / len) ** 0.8;

// BGM：波にゆれるような3拍子。やわらかい和音と、ぽろぽろ上がる音、水のしずくのようなメロディー（16小節をくり返す）
{
  const beat = 60 / 104, bar = 3 * beat, bgm = track(bar * 16);
  const chords = [[41, 0, 4, 7, 11], [45, 0, 3, 7, 10], [46, 0, 4, 7, 11], [48, 0, 4, 7, 10], [41, 0, 4, 7, 11], [50, 0, 3, 7, 10], [43, 0, 3, 7, 10], [48, 0, 4, 7, 10]];
  // 小節ごとのメロディー（3拍。0 は休み）
  const melody = [[81, 0, 84], [79, 0, 76], [77, 0, 74], [76, 79, 0], [81, 0, 84], [86, 0, 81], [82, 81, 79], [76, 0, 0], [84, 0, 88], [86, 84, 81], [82, 0, 86], [84, 0, 79], [81, 0, 77], [81, 84, 86], [82, 0, 79], [77, 0, 0]];
  for (let b = 0; b < 16; b++) {
    const [root, ...tones] = chords[b % 8], at = b * bar;
    add(bgm, at, 1.2, (t) => 0.5 * bass(hz(root))(t), true);
    for (const n of tones) { const p = pad(hz(root + 12 + n), bar * 1.25); add(bgm, at, bar * 1.25, (t) => 0.055 * p(t), true); }
    [0, 1, 2, 3, 2, 1].forEach((k, i) => add(bgm, at + (i * beat) / 2, 0.7, (t) => 0.15 * marimba(hz(root + 24 + tones[k]))(t), true));
    melody[b].forEach((n, i) => n && add(bgm, at + i * beat, 1.6, (t) => 0.24 * bell(hz(n))(t) + 0.08 * bell(hz(n))(Math.max(0, t - 0.3)), true));
  }
  save("bgm", bgm, 0.6);
}
// 題名：下から上へ、きらきらっ
{
  const kira = track(2);
  [77, 81, 84, 88, 89, 93, 96].forEach((n, i) => add(kira, i * 0.07, 1.3, (t) => bell(hz(n))(t)));
  save("kira", kira, 0.5);
}
// 名前：あわがはじける「ぽこっ」
{
  const pop = track(0.3);
  for (const [at, f, g] of [[0, 360, 1], [0.07, 560, 0.6]]) add(pop, at, 0.22, (t) => g * Math.sin(TAU * f * (t + 2.8 * t * t)) * Math.exp(-20 * t) * Math.min(1, t * 400));
  save("pop", pop, 0.55);
}
