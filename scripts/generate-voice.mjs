// VOICEVOX でナレーション音声を作る。
// 使い方: VOICEVOX アプリを起動してから `npm run voice`
//   回を選ぶ:     `npm run voice -- --episode episode2`（省略すると episode1。npm run voice:2 も同じ）
//   話者と速さは src/data/<回>.ts の voice に書く（あとで同じ声で作り直せるように）
//   話者の一覧:   `npm run voice -- --list`
//   ためしに別の声で聞く: `npm run voice -- --speaker 8`（<回>.ts は変わらない）
//   1つだけ作る:  `npm run voice -- --only trex-real`（ほかの声はそのまま残る）
//   できるのは public/voice/<回>/*.wav と durations.json
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

const { BOUT_BEATS, boutVoiceKey, realVoiceKey } = await import("../src/data/timeline.ts");

const { values: args } = parseArgs({ options: { episode: { type: "string", default: "episode1" } }, strict: false });
const episodeId = String(args.episode);
const episode = (await import(`../src/data/${episodeId}.ts`))[episodeId];

const { values } = parseArgs({
  options: {
    episode: { type: "string" },
    speaker: { type: "string", default: String(episode.voice.speaker) },
    speed: { type: "string", default: String(episode.voice.speed) },
    host: { type: "string", default: "http://127.0.0.1:50021" },
    list: { type: "boolean", default: false },
    only: { type: "string" },
  },
});

const api = async (path, init) => {
  const res = await fetch(`${values.host}${path}`, init).catch(() => {
    console.error(`VOICEVOX（${values.host}）につながりません。VOICEVOX アプリを起動してください。`);
    process.exit(1);
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res;
};

if (values.list) {
  const speakers = await (await api("/speakers")).json();
  for (const s of speakers) for (const st of s.styles) console.log(String(st.id).padStart(4), s.name, st.name);
  process.exit(0);
}

/** WAV の長さ（秒）を、ヘッダーの fmt / data チャンクから計算する */
const wavSeconds = (buf) => {
  let byteRate = 0;
  for (let p = 12; p + 8 <= buf.length; ) {
    const id = buf.toString("ascii", p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === "fmt ") byteRate = buf.readUInt32LE(p + 16);
    if (id === "data") return size / byteRate;
    p += 8 + size + (size % 2);
  }
  throw new Error("WAV の data チャンクが見つかりません");
};

const allLines = [
  ["opening", episode.opening.narration],
  ...episode.dinos.flatMap((d) => [[d.id, d.narration], ...(d.real ? [[realVoiceKey(d.id), d.real.narration]] : [])]),
  ...(episode.bout ? BOUT_BEATS.map((beat) => [boutVoiceKey(beat), episode.bout.lines[beat]]) : []),
  ...(episode.meet ? [["meet", episode.meet.narration]] : []),
  ["ending", episode.ending.narration],
];
const lines = values.only ? allLines.filter(([key]) => key === values.only) : allLines;

const outDir = new URL(`../public/voice/${episodeId}/`, import.meta.url);
const durationsFile = new URL("durations.json", outDir);
await mkdir(outDir, { recursive: true });
// --only のときは、ほかの声の長さを残す
const durations = values.only ? JSON.parse(await readFile(durationsFile, "utf8").catch(() => "{}")) : {};

for (const [key, text] of lines) {
  const q = new URLSearchParams({ text, speaker: values.speaker });
  const query = await (await api(`/audio_query?${q}`, { method: "POST" })).json();
  query.speedScale = Number(values.speed);
  query.prePhonemeLength = 0.2;
  query.postPhonemeLength = 0.3;
  const wav = Buffer.from(
    await (
      await api(`/synthesis?speaker=${values.speaker}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      })
    ).arrayBuffer(),
  );
  await writeFile(new URL(`${key}.wav`, outDir), wav);
  durations[key] = Number(wavSeconds(wav).toFixed(3));
  console.log(`${key.padEnd(14)} ${durations[key]}s  ${text}`);
}

if (lines.length > 0) {
  await writeFile(durationsFile, JSON.stringify(durations, null, 2) + "\n");
  console.log(`public/voice/${episodeId}/durations.json を書きました`);
} else {
  console.error(`--only には ${allLines.map(([key]) => key).join(" / ")} のどれかを書いてください。`);
  process.exitCode = 1;
}
