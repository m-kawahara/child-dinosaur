// 「だい1わ」のリアルな恐竜の映像（public/film/episode1/）から、クイズのカードに使う絵を切り出して public/quiz/cards/ に置く。
// 使い方: `npm run quiz:cards`
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** 何フレーム目の、どこを切るか（4:3。x, y, 横） */
const CARDS = {
  trex: [238, 170, 60, 1320],
  triceratops: [221, 500, 50, 1300],
  brachiosaurus: [240, 330, 15, 1360],
  stegosaurus: [208, 290, 40, 1370],
  pteranodon: [81, 470, 130, 1040],
};
const out = join(ROOT, "public", "quiz", "cards");
mkdirSync(out, { recursive: true });
for (const [kind, [frame, x, y, w]] of Object.entries(CARDS)) {
  const h = Math.round((w * 3) / 4 / 2) * 2;
  const film = join(ROOT, "public", "film", "episode1", `${kind}.mp4`);
  execFileSync("npx", ["remotion", "ffmpeg", "-y", "-v", "error", "-ss", String(frame / 30), "-i", film, "-frames:v", "1", "-vf", `crop=${w}:${h}:${x}:${y},scale=960:720`, "-q:v", "2", join(out, `${kind}.jpg`)], { cwd: ROOT, stdio: "inherit" });
}
