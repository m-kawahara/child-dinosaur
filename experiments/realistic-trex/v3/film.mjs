// だい1わなどの、リアルな場面の時間を計算する。ナレーション（npm run voice）となき声（npm run cries）の長さを使う。
// 声がまだないときは、本編と同じように、文字数から見積もった長さになる。
import { readFile } from "node:fs/promises";
import { buildTimeline, clipFilesOf } from "../../../src/data/timeline.ts";

export const FPS = 30;
const pub = new URL("../../../public/", import.meta.url);
const json = (path) => readFile(new URL(path, pub), "utf8").then(JSON.parse, () => ({}));

/** その回の、その恐竜の場面の時間（src/data/types.ts の SceneTiming）。リアルな映像を使わない場面なら undefined */
export async function sceneTiming(episodeId, dinoId) {
  const episode = (await import(`../../../src/data/${episodeId}.ts`))[episodeId];
  const { scenes } = buildTimeline(episode, await json(`voice/${episodeId}/durations.json`), FPS, await json("cries/cries.json"), clipFilesOf(episode));
  const scene = scenes.find((s) => s.key === dinoId);
  return scene?.film && scene;
}
