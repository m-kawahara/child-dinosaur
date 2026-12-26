// 短い動画の音を作る：森の空気、足音、ほえ声。
// ほえ声のもとは、動画で使っているティラノサウルスの声（public/cries/trex.wav）。低くして重ね、体の大きさを出す。
// 使い方: node experiments/realistic-trex/v3/sound.mjs → out/realistic-trex-v3/clip.wav
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ROAR_AT, SECONDS, STEPS } from "./clip.js";
import { low, make, readWav, soundTrack } from "./sound-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const track = soundTrack(SECONDS);

// ---- ほえ声 ----
const { rate, samples: cry } = readWav(join(root, "public", "cries", "trex.wav"));
/** 速さを変えて読む（遅くすると、低く長くなる） */
const pitched = (speed) => make((cry.length / rate / speed) * 0.98, (t) => {
  const p = t * rate * speed, i = Math.floor(p);
  return (cry[i] ?? 0) + ((cry[i + 1] ?? 0) - (cry[i] ?? 0)) * (p - i);
});
track.add(ROAR_AT, pitched(0.8), 0.62);
track.add(ROAR_AT + 0.02, low(pitched(0.56), 900), 0.75);
// 森にひびいて返ってくる声
for (const [d, g] of [[0.19, 0.12], [0.34, 0.09], [0.53, 0.06], [0.78, 0.035]]) track.add(ROAR_AT + d, low(pitched(0.8), 1500), g);

for (const s of STEPS) if (s.t >= 0) track.footstep(s.t, 0.55 + 0.45 * Math.min(1, s.t / 2.5));
track.forest();
const { peak, rms } = track.write(join(root, "out", "realistic-trex-v3", "clip.wav"));
console.log(`clip.wav ${SECONDS} 秒、いちばん大きい所 ${peak.toFixed(2)}\n${rms.join(" ")}`);
