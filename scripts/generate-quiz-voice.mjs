// クイズ動画の司会の声を VOICEVOX で作る。
// 使い方: VOICEVOX を起動してから `npm run quiz:voice`（別の回は `npm run quiz:voice -- --quiz quiz2`）
//   できるのは public/voice/<回>/*.wav と voices.json（声の長さと、口の形の移り変わり）
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { lineKeys } from "../src/quiz/timeline.ts";
import { QUIZZES } from "../src/quiz/quizzes.ts";

const { values } = parseArgs({
  options: { quiz: { type: "string", default: QUIZZES[0].id }, host: { type: "string", default: "http://127.0.0.1:50021" } },
});
const quiz = QUIZZES.find((q) => q.id === values.quiz);
if (!quiz) throw new Error(`クイズ "${values.quiz}" がありません（${QUIZZES.map((q) => q.id).join(", ")}）`);
const { speaker, speed } = quiz.voice;

const post = async (path, body) => {
  const res = await fetch(`${values.host}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => {
    console.error(`VOICEVOX（${values.host}）につながりません。VOICEVOX アプリを起動してください。`);
    process.exit(1);
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res;
};

const PRE = 0.06;
const POST = 0.16;
/** 読みの長さから、口の形の折れ線を作る。ん・っ・無声の母音では閉じる */
const mouthOf = (query) => {
  let t = PRE;
  const out = [[0, ""]];
  const push = (v) => out.at(-1)[1] !== v && out.push([Number(t.toFixed(3)), v]);
  for (const p of query.accent_phrases) {
    for (const m of [...p.moras, ...(p.pause_mora ? [p.pause_mora] : [])]) {
      // ま行・ば行・ぱ行は、くちびるを閉じてから
      if (/^(m|b|p)/.test(m.consonant ?? "")) push("");
      t += m.consonant_length ?? 0;
      push("aiueo".includes(m.vowel) ? m.vowel : "");
      t += m.vowel_length;
    }
  }
  push("");
  return out.map(([s, v]) => [Number((s / query.speedScale).toFixed(3)), v]);
};

const outDir = new URL(`../public/voice/${quiz.id}/`, import.meta.url);
await mkdir(outDir, { recursive: true });
const indexFile = new URL("voices.json", outDir);
/** 前に作った声。せりふも話者も同じなら、作り直さない */
const before = JSON.parse(await readFile(indexFile, "utf8").catch(() => "{}"));
const voices = {};
for (const [key, line] of lineKeys(quiz)) {
  const source = `${speaker}/${speed}/${line.say}`;
  if (before[key]?.source === source && existsSync(new URL(`${key}.wav`, outDir))) {
    voices[key] = before[key];
    continue;
  }
  const kana = line.say.startsWith("kana:") ? line.say.slice(5) : undefined;
  const query = await (await post(`/audio_query?${new URLSearchParams({ text: kana ?? line.say, speaker })}`)).json();
  if (kana) query.accent_phrases = await (await post(`/accent_phrases?${new URLSearchParams({ text: kana, speaker, is_kana: "true" })}`)).json();
  Object.assign(query, { speedScale: speed, prePhonemeLength: PRE, postPhonemeLength: POST, intonationScale: 1.15 });
  const wav = Buffer.from(await (await post(`/synthesis?speaker=${speaker}`, query)).arrayBuffer());
  await writeFile(new URL(`${key}.wav`, outDir), wav);
  // VOICEVOX の WAV は 16bit で、ヘッダーは 44 バイト
  const seconds = Number(((wav.length - 44) / wav.readUInt32LE(28)).toFixed(3));
  voices[key] = { seconds, mouth: mouthOf(query), source };
  console.log(`${key.padEnd(14)} ${seconds.toFixed(2)}s  ${kana ?? query.kana}`);
}
await writeFile(indexFile, JSON.stringify(voices));
