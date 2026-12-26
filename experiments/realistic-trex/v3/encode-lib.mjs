// 描き終わったコマ（JPEG）と音（WAV）を、1本の動画にまとめる。
// ffmpeg は、Remotion に入っているものを使う（別に入れなくてよい）。
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
// 写真（JPEG）の色を、動画の色の決まりに直す。accurate_rnd がないと、端数の切り捨てで少し暗くなる
const color = "scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp";

/** frames はコマの名前のはじめ（v3-f なら v3-f0000.jpg から）。wav と out は、プロジェクトのいちばん上からの場所 */
export function encode({ frames, total, fps, wav, out }) {
  const dir = "out/realistic-trex-v3/frames";
  const missing = Array.from({ length: total }, (_, i) => i).filter((i) => !existsSync(join(root, dir, `${frames}${String(i).padStart(4, "0")}.jpg`)));
  if (missing.length) {
    console.error(`コマが足りません（${missing.length} 枚）：${missing.slice(0, 10).join(", ")}…`);
    process.exit(1);
  }
  mkdirSync(dirname(join(root, out)), { recursive: true });
  const args = [
    "-y", "-v", "error", "-framerate", String(fps), "-start_number", "0", "-i", `${dir}/${frames}%04d.jpg`, "-i", wav, "-frames:v", String(total),
    "-vf", color, "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out,
  ];
  execFileSync(process.execPath, [join(root, "node_modules", "@remotion", "cli", "remotion-cli.js"), "ffmpeg", ...args], { cwd: root, stdio: "inherit" });
  console.log(out);
}
