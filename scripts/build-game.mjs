// 声当てゲームを、1つの HTML ファイル out/game.html にまとめる（ネットがなくても遊べる）。
// 使い方: `npm run game`
//   先に `npm run dinos` と `npm run cries` をしておく。ffmpeg が要る。
//   絵（public/game/sprites/）がないときだけ、恐竜の絵を描く（数分）。描き直すときは `npm run game -- --fresh`
//   ブラウザは Remotion が用意する。自分で指定するときは環境変数 CHROMIUM=/path/to/chrome、GPU がないときは GL=swangle
// ゲームの中身は game/index.html。鳴いているときの絵は src/scenes/GameSprite.tsx。
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SPRITES = join(ROOT, "public", "game", "sprites");
const WORK = join(ROOT, "out", "game-work");
// src/scenes/GameSprite.tsx の SPRITE_DINOS・SPRITE_FRAMES と同じ
const DINOS = ["trex", "triceratops", "brachiosaurus", "stegosaurus", "pteranodon"];
const FRAMES = 14;
/** ゲームに入れるときの1コマの大きさ */
const CELL = 440;

/** スマホの小さなスピーカーは低い音が出ないので、低い声の恐竜は、まんなかの高さを持ち上げる */
const PHONE_EQ = {
  brachiosaurus: "highpass=f=70,equalizer=f=750:t=o:w=2:g=10,alimiter=limit=0.8:level=0",
  triceratops: "equalizer=f=900:t=o:w=2:g=4,alimiter=limit=0.8:level=0",
};

const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"], maxBuffer: 1 << 28 });
const need = (path, how) => {
  if (!existsSync(join(ROOT, path))) {
    console.error(`${path} がありません。先に ${how} を実行してください。`);
    process.exit(1);
  }
};
need("public/cries/cries.json", "npm run cries");
for (const d of DINOS) need(`public/models/${d}.bin`, "npm run dinos");

if (process.argv.includes("--fresh")) rmSync(SPRITES, { recursive: true, force: true });
const pngs = () => (existsSync(SPRITES) ? readdirSync(SPRITES).filter((f) => f.endsWith(".png")).sort() : []);
if (pngs().length !== DINOS.length * FRAMES) {
  console.log(`恐竜の絵を ${DINOS.length * FRAMES} まい描いています（数分かかります）`);
  rmSync(SPRITES, { recursive: true, force: true });
  const args = ["remotion", "render", "GameSprite", SPRITES, "--sequence", "--image-format=png", `--gl=${process.env.GL ?? "angle"}`, "--log=error"];
  if (process.env.CHROMIUM) args.push(`--browser-executable=${process.env.CHROMIUM}`);
  run("npx", args);
}

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
const files = pngs().map((f) => join(SPRITES, f));
const dataUri = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const cries = JSON.parse(readFileSync(join(ROOT, "public", "cries", "cries.json"), "utf8"));

/** 全部のコマで、透明でない所をかこむ四角 */
const boundsOf = (frames) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  for (const f of frames) {
    const png = readFileSync(f);
    const w = png.readUInt32BE(16);
    const alpha = execFileSync("ffmpeg", ["-v", "error", "-i", f, "-vf", "alphaextract", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 28 });
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i] < 8) continue;
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};

const assets = {};
DINOS.forEach((name, d) => {
  const frames = files.slice(d * FRAMES, (d + 1) * FRAMES);
  const b = boundsOf(frames);
  // 正方形のコマに、下をそろえて（飛ぶ恐竜は、まんなかに）入れ、7 コマずつ 2 段にならべる
  const list = join(WORK, `${name}.txt`);
  writeFileSync(list, frames.map((f) => `file '${f}'\nduration 1\n`).join(""));
  const sheet = join(WORK, `${name}.webp`);
  const vf = [
    `crop=${b.w}:${b.h}:${b.x}:${b.y}`,
    `scale=${CELL - 8}:${CELL - 8}:force_original_aspect_ratio=decrease:flags=lanczos`,
    `pad=${CELL}:${CELL}:(ow-iw)/2:${name === "pteranodon" ? "(oh-ih)/2" : "oh-ih-4"}:color=black@0`,
    `tile=${FRAMES / 2}x2:color=black@0`,
  ].join(",");
  run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `format=rgba,${vf}`, "-frames:v", "1", "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "82", sheet]);
  const mp3 = join(WORK, `${name}.mp3`);
  run("ffmpeg", ["-v", "error", "-y", "-i", join(ROOT, "public", "cries", `${name}.wav`), "-af", PHONE_EQ[name] ?? "anull", "-ac", "1", "-b:a", "96k", mp3]);
  assets[name] = { sheet: dataUri(sheet, "image/webp"), cry: dataUri(mp3, "audio/mpeg"), seconds: cries[name].seconds };
  console.log(`${name.padEnd(14)} 絵 ${(assets[name].sheet.length / 1024).toFixed(0)}KB  声 ${(assets[name].cry.length / 1024).toFixed(0)}KB`);
});

const template = readFileSync(join(ROOT, "game", "index.html"), "utf8");
const MARK = "/*ASSETS*/{}";
if (!template.includes(MARK)) throw new Error(`game/index.html に ${MARK} がありません`);
const html = template.replace(MARK, () => JSON.stringify(assets));
writeFileSync(join(ROOT, "out", "game.html"), html);
console.log(`out/game.html を書きました（${(html.length / 1024 / 1024).toFixed(1)}MB）`);
