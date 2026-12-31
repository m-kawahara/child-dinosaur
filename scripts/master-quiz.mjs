// クイズ動画の音の大きさを、YouTube の目安（-14 LUFS）にそろえる。絵はそのままコピーする。
// 使い方: node scripts/master-quiz.mjs out/quiz1-raw.mp4 out/quiz1.mp4（`npm run quiz` の最後に動く）
import { spawnSync } from "node:child_process";

const [input, output] = process.argv.slice(2);
const TARGET = "loudnorm=I=-14:TP=-1.5:LRA=11";
const ffmpeg = (args) => {
  const r = spawnSync("npx", ["remotion", "ffmpeg", "-hide_banner", "-y", "-i", input, ...args], { encoding: "utf8", shell: process.platform === "win32" });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
  return r.stdout + r.stderr;
};
// 1回目で大きさをはかり、2回目でそろえる
const log = ffmpeg(["-vn", "-af", `${TARGET}:print_format=json`, "-f", "null", "-"]);
const m = JSON.parse(log.slice(log.lastIndexOf("{"), log.lastIndexOf("}") + 1));
ffmpeg(["-c:v", "copy", "-af", `${TARGET}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`, "-ar", "48000", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", output]);
console.log(`${output}（音の大きさ ${m.input_i} → -14 LUFS）`);
