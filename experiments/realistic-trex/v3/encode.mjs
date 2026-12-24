// 描き終わったコマ（out/realistic-trex-v3/frames）と音（clip.wav）を、1本の動画にまとめる。
// 使い方: node experiments/realistic-trex/v3/encode.mjs → out/realistic-trex-v3.mp4
// ffmpeg は、Remotion に入っているものを使う（別に入れなくてよい）。
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FPS, SECONDS } from "./clip.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dir = "out/realistic-trex-v3";
const total = Math.round(FPS * SECONDS);
const missing = Array.from({ length: total }, (_, i) => i).filter((i) => !existsSync(join(root, dir, "frames", `v3-f${String(i).padStart(4, "0")}.jpg`)));
if (missing.length) {
  console.error(`コマが足りません（${missing.length} 枚）：${missing.slice(0, 10).join(", ")}…`);
  process.exit(1);
}
// 写真（JPEG）の色を、動画の色の決まりに直す。accurate_rnd がないと、端数の切り捨てで少し暗くなる
const color = "scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp";
const args = [
  "-y", "-v", "error", "-framerate", String(FPS), "-start_number", "0", "-i", `${dir}/frames/v3-f%04d.jpg`, "-i", `${dir}/clip.wav`, "-frames:v", String(total),
  "-vf", color, "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "out/realistic-trex-v3.mp4",
];
execFileSync(process.execPath, [join(root, "node_modules", "@remotion", "cli", "remotion-cli.js"), "ffmpeg", ...args], { cwd: root, stdio: "inherit" });
console.log("out/realistic-trex-v3.mp4");
