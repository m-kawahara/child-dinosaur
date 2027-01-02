// だい1わの、リアルな場面の映像をまとめる：足音と森の音を作り、描き終わったコマと合わせる。
// 使い方: node experiments/realistic-trex/v3/make-film.mjs episode1 triceratops → public/film/episode1/triceratops.mp4
//         オープニングとエンディングは、恐竜の名前の代わりに opening・ending、サムネイルの絵は thumbnail（→ thumbnail.jpg）
//         試し描き（fps=15）のときは、うしろに 15 をつける
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as THREE from "three";
import { encode, root } from "./encode-lib.mjs";
import { FPS, sceneTiming } from "./film.mjs";
import { filmBeats, filmOf } from "./films.js";
import { castOf } from "./group.js";
import { low, make, readWav, soundTrack } from "./sound-lib.mjs";
import { makeSkeleton } from "./trex.js";

const [episode, dino, fps = FPS] = process.argv.slice(2);
const timing = episode && dino && (await sceneTiming(episode, dino));
if (!timing) {
  console.error("使い方: node experiments/realistic-trex/v3/make-film.mjs episode1 triceratops");
  process.exit(1);
}
if (dino === "thumbnail") {
  const out = join("public", "film", episode, "thumbnail.jpg");
  await mkdir(join(root, "public", "film", episode), { recursive: true });
  await copyFile(join(root, "out", "realistic-trex-v3", "frames", `v3-${episode}-thumbnail-f0000.jpg`), join(root, out));
  console.log(out);
  process.exit(0);
}
/** 音の時刻を計算するための、骨組みだけの体 */
const load = async (kind) => {
  const meta = JSON.parse(await readFile(join(root, "out", "realistic-trex-v3", `${kind === "trex" ? "model" : kind}.json`), "utf8"));
  const skeleton = { ...makeSkeleton(meta), gape: meta.gape, eyes: [], group: new THREE.Group() };
  skeleton.group.add(skeleton.list[0]);
  return skeleton;
};
const kinds = castOf(dino, episode), loaded = await Promise.all(kinds.map(load));
loaded[0].cast = Object.fromEntries(kinds.map((k, i) => [k, loaded[i]]));
const film = filmOf(episode, dino)(loaded[0], filmBeats(timing)), { steps = [], scrape = [], whoosh = [], flaps = [], roars = [], swish = [], growl = [], bubbles = [] } = film.sounds;

const track = soundTrack(film.seconds);
for (const [times, gain] of steps) for (const t of times) if (t >= 0 && t < film.seconds) track.footstep(t, gain);
// 前足で土をかく音：ザッ
for (const s of scrape) {
  track.add(s + 0.26, low(make(0.36, (t) => track.noise() * Math.sin(Math.PI * Math.min(1, t / 0.36)) ** 1.5 * (0.7 + 0.3 * Math.sin(150 * t))), 2600), 0.34);
}
// 頭やしっぽをふる、風を切る音
const gust = (at, seconds, hz, gain) => track.add(at, low(low(make(seconds, (t) => track.noise() * Math.sin(Math.PI * Math.min(1, t / seconds)) ** 2), hz), 1.55 * hz), gain);
for (const [t, gain] of whoosh) gust(t - 0.02, 0.42, 900, gain);
// つばさで空気をおす音：ふわっ、と低い
for (const [t, gain] of flaps) gust(t - 0.2, 0.5, 380, 2.2 * gain);
// ほえる声（ティラノだけ。ほかの恐竜のなき声は、FilmScene.tsx が重ねる）
if (roars.length > 0) {
  const cry = readWav(join(root, "public", "cries", "trex.wav"));
  for (const t of roars) track.roar(t, cry);
}
// 海の中（だい3わ）：ひれや しっぽが水をおす音、うなり声、あわ
for (const [t, gain, sec] of swish) track.swish(t, gain, sec);
for (const [t, gain, voice] of growl) track.growl(t, gain, voice);
for (const [t, n, hz] of bubbles) for (let k = 0; k < n; k++) track.bubble(t + 0.1 * k, hz * (1 + 0.16 * ((k * 7) % 9)), 0.06);
if (film.ocean) track.sea();
else track.forest();
const wav = `out/realistic-trex-v3/${episode}-${dino}.wav`, { peak } = track.write(join(root, wav));
console.log(`${wav} ${film.seconds.toFixed(1)} 秒、いちばん大きい所 ${peak.toFixed(2)}`);
encode({ frames: `v3-${episode}-${dino}-f`, total: Math.round(film.seconds * Number(fps)), fps: Number(fps), wav, out: `public/film/${episode}/${dino}.mp4` });
