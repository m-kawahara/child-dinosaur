// 短い動画の音を作る：森の空気、足音、ほえ声。
// ほえ声のもとは、動画で使っているティラノサウルスの声（public/cries/trex.wav）。
// 使い方: node experiments/realistic-trex/v3/sound.mjs → out/realistic-trex-v3/clip.wav
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ROAR_AT, SECONDS, STEPS } from "./clip.js";
import { readWav, soundTrack } from "./sound-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const track = soundTrack(SECONDS);

track.roar(ROAR_AT, readWav(join(root, "public", "cries", "trex.wav")));
for (const s of STEPS) if (s.t >= 0) track.footstep(s.t, 0.55 + 0.45 * Math.min(1, s.t / 2.5));
track.forest();
const { peak, rms } = track.write(join(root, "out", "realistic-trex-v3", "clip.wav"));
console.log(`clip.wav ${SECONDS} 秒、いちばん大きい所 ${peak.toFixed(2)}\n${rms.join(" ")}`);
