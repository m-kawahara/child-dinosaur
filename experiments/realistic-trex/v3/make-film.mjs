// だい1わの、リアルな場面の映像をまとめる：足音と森の音を作り、描き終わったコマと合わせる。
// 使い方: node experiments/realistic-trex/v3/make-film.mjs episode1 triceratops → public/film/episode1/triceratops.mp4
//         試し描き（fps=15）のときは、うしろに 15 をつける
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { filmBeats, FILMS } from "./clips.js";
import { encode, root } from "./encode-lib.mjs";
import { FPS, sceneTiming } from "./film.mjs";
import { low, make, soundTrack } from "./sound-lib.mjs";
import { makeSkeleton } from "./trex.js";

const [episode, dino, fps = FPS] = process.argv.slice(2);
const timing = episode && dino && (await sceneTiming(episode, dino));
if (!timing) {
  console.error("使い方: node experiments/realistic-trex/v3/make-film.mjs episode1 triceratops");
  process.exit(1);
}
const meta = JSON.parse(await readFile(join(root, "out", "realistic-trex-v3", `${dino}.json`), "utf8"));
const beats = filmBeats(timing), film = FILMS[dino]({ ...makeSkeleton(meta), gape: meta.gape, eyes: [] }, beats);

const track = soundTrack(film.seconds);
const { hind, fore } = film.plan.landings;
for (const [times, gain] of [[fore, 0.34], [hind, 0.42]]) for (const t of times) if (t >= 0 && t < film.seconds) track.footstep(t, gain);
// 前足で土をかく音：ザッ
for (const s of film.scrape ?? []) {
  track.add(s + 0.26, low(make(0.36, (t) => track.noise() * Math.sin(Math.PI * Math.min(1, t / 0.36)) ** 1.5 * (0.7 + 0.3 * Math.sin(150 * t))), 2600), 0.34);
}
// 頭をつき上げる、風を切る音
for (const h of beats.acts.flatMap((a) => a.hits)) {
  track.add(h - 0.02, low(low(make(0.42, (t) => track.noise() * Math.sin(Math.PI * Math.min(1, t / 0.42)) ** 2), 900), 1400), 0.6);
}
track.forest();
const wav = `out/realistic-trex-v3/${episode}-${dino}.wav`, { peak } = track.write(join(root, wav));
console.log(`${wav} ${film.seconds.toFixed(1)} 秒、いちばん大きい所 ${peak.toFixed(2)}`);
encode({ frames: `v3-${episode}-${dino}-f`, total: Math.round(film.seconds * Number(fps)), fps: Number(fps), wav, out: `public/film/${episode}/${dino}.mp4` });
