// だい1わなどの、リアルな場面の時間を計算する。ナレーション（npm run voice）となき声（npm run cries）の長さを使う。
// 声がまだないときは、本編と同じように、文字数から見積もった長さになる。
import { readFile } from "node:fs/promises";
import { buildTimeline, clipFilesOf } from "../../../src/data/timeline.ts";

export const FPS = 30;
const pub = new URL("../../../public/", import.meta.url);
const json = (path) => readFile(new URL(path, pub), "utf8").then(JSON.parse, () => ({}));

/** その回の、その場面の時間（src/data/types.ts の SceneTiming）。dinoId は恐竜の名前か、opening・meet・ending・thumbnail。リアルな映像を使わない場面なら undefined */
export async function sceneTiming(episodeId, dinoId) {
  const episode = (await import(`../../../src/data/${episodeId}.ts`))[episodeId];
  if (dinoId === "thumbnail") return episode.thumbnail && { key: dinoId, from: 0, duration: 1, voiceStart: 0, voiceFrames: 0, hasVoice: false, group: { arrive: 0, acts: [], cries: false } };
  const cries = await json("cries/cries.json");
  const { scenes } = buildTimeline(episode, await json(`voice/${episodeId}/durations.json`), FPS, cries, clipFilesOf(episode));
  const scene = scenes.find((s) => s.key === dinoId);
  if (scene?.beats) return episode.bout.film && { ...scene, cries: Boolean(cries.trex) };
  return (scene?.film || scene?.group) && scene;
}
