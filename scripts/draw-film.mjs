// リアルな場面の映像を、はじめから終わりまで自動で作る。
//   npm run film                      だい1わの全部：コマを描く → 音をつけてまとめる → 文字と声を重ねて書き出す
//   npm run film -- --sample          場面ごとに 4 コマだけ描いて、全部でかかる時間を見積もる
//   npm run film -- --episode=episode2  だい2わ（おすもう）
//   npm run film -- --parts=trex      一部だけ（コンマで区切る。書き出しはしない）
// とちゅうで止めても、もう一度実行すると、描き終わったコマの続きから始める。
// できるもの：public/film/<回>/*.mp4・thumbnail.jpg、out/<回>-realistic.mp4、out/<回>-realistic-thumb.png
//
// ほかの指定
//   --episode=episode1  回
//   --w= --h= --fps= --spp=   大きさ・なめらかさ・重ねる回数（本番は 1920 1080 30 30）。変えると、はじめから描き直す
//   --fresh             描き終わったコマを使わない（experiments/ のプログラムを直したとき）
//   --no-voice          ナレーションがなくても進める（場面の長さは、文字数からの見積もりになる）
//   --browser=<場所>     使うブラウザ（書かなければ、入っている Chrome か Edge をさがす）
//   --cpu               GPU のない機械で、窓を出さずに描く（とても遅い）
import { execFileSync, spawn } from "node:child_process";
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sceneTiming } from "../experiments/realistic-trex/v3/film.mjs";
import { castOf } from "../experiments/realistic-trex/v3/group.js";
import { isSea } from "../experiments/realistic-trex/v3/sea-films.js";
import { BOUT_BEATS, boutVoiceKey } from "../src/data/timeline.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const V3 = join(root, "experiments", "realistic-trex", "v3"), OUT = join(root, "out", "realistic-trex-v3"), FRAMES = join(OUT, "frames");
const PORT = 5179; // 手で動かす serve.mjs（5178）とぶつからないように
const CHUNK = 240; // 1回ページを開いて描くコマの数
const SAMPLE = 4;

const args = Object.fromEntries(process.argv.slice(2).map((a) => /^--([\w-]+)(?:=(.*))?$/.exec(a)?.slice(1) ?? [a, true]).map(([k, v]) => [k, v ?? true]));
const known = ["episode", "parts", "sample", "w", "h", "fps", "spp", "fresh", "no-voice", "browser", "cpu"], unknown = Object.keys(args).filter((k) => !known.includes(k));
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (unknown.length) stop(`わからない指定です：${unknown.join(" ")}（使い方は scripts/draw-film.mjs のはじめ）`);
const EPISODE = args.episode ?? "episode1", size = { w: Number(args.w ?? 1920), h: Number(args.h ?? 1080), fps: Number(args.fps ?? 30), spp: Number(args.spp ?? 30) };
const node = (script, ...rest) => execFileSync(process.execPath, [script, ...rest], { cwd: root, stdio: "inherit" });
const remotion = (...rest) => node(join(root, "node_modules", "@remotion", "cli", "remotion-cli.js"), ...rest);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (s) => (s < 90 ? `${Math.round(s)} 秒` : s < 5400 ? `${Math.round(s / 60)} 分` : `${Math.floor(s / 3600)} 時間 ${Math.round((s % 3600) / 60)} 分`);

// ---- 先にいるもの ----
const { [EPISODE]: episode } = await import(`../src/data/${EPISODE}.ts`);
const read = (path) => (existsSync(join(root, path)) ? JSON.parse(readFileSync(join(root, path), "utf8")) : {});
if (!existsSync(join(root, "public", "cries", "cries.json"))) node("scripts/generate-cries.mjs");
/** リアルな映像を使う場面（data に film の場所が書いてあるもの） */
const EPISODE_PARTS = [
  episode.thumbnail && "thumbnail", episode.opening.film && "opening", ...episode.dinos.map((d) => d.film && d.id), episode.bout?.film && "bout", episode.meet && "meet", episode.ending.film && "ending",
].filter(Boolean);
const lines = ["opening", ...episode.dinos.map((d) => d.id), ...(episode.bout ? BOUT_BEATS.map(boutVoiceKey) : []), ...(episode.meet ? ["meet"] : []), "ending"];
const silent = lines.filter((k) => !(k in read(`public/voice/${EPISODE}/durations.json`)));
if (silent.length && !args["no-voice"]) stop(`ナレーションがまだありません（${silent.join("・")}）。先に npm run voice${EPISODE === "episode1" ? "" : ` -- --episode ${EPISODE}`} を実行してください（声の長さで、場面の長さが決まるため）`);
for (const kind of new Set((typeof args.parts === "string" ? args.parts.split(",") : EPISODE_PARTS).flatMap((part) => castOf(part, EPISODE)))) {
  const name = kind === "trex" ? "model" : kind;
  if (["bin", "json"].some((ext) => !existsSync(join(OUT, `${name}.${ext}`)))) {
    console.log(`体を作ります：${kind}`);
    node(join(V3, "build.mjs"), ...(kind === "trex" ? [] : [`--dino=${kind}`]));
  }
}
const BROWSERS = {
  win32: ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"].flatMap((k) => (process.env[k] ? [["Google", "Chrome", "Application", "chrome.exe"], ["Microsoft", "Edge", "Application", "msedge.exe"]].map((p) => join(process.env[k], ...p)) : [])),
  darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
  linux: ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
}[process.platform];
const browser = args.browser ?? BROWSERS?.sort((a, b) => Number(/msedge|Edge/.test(a)) - Number(/msedge|Edge/.test(b))).find((p) => existsSync(p));
if (!browser || !existsSync(browser)) stop("Chrome か Edge が見つかりません。--browser= で場所を書いてください");

// ---- 描くもの ----
const file = (part, i) => join(FRAMES, `v3-${EPISODE}-${part}-f${String(i).padStart(4, "0")}.jpg`);
/** 最後まで保存できている JPEG か（とちゅうで止まったコマは、描き直す） */
const whole = (path) => {
  if (!existsSync(path)) return false;
  const fd = openSync(path, "r"), end = Buffer.alloc(2), { size: n } = fstatSync(fd);
  if (n > 2) readSync(fd, end, 0, 2, n - 2);
  closeSync(fd);
  return end[0] === 0xff && end[1] === 0xd9;
};
mkdirSync(FRAMES, { recursive: true });
const all = EPISODE_PARTS, parts = [];
for (const part of typeof args.parts === "string" ? args.parts.split(",") : all) {
  const timing = await sceneTiming(EPISODE, part);
  if (!timing) stop(`リアルな映像を使わない場面です：${part}`);
  const still = part === "thumbnail", { from: _, ...own } = timing;
  const total = still ? 1 : Math.round((timing.duration / 30) * size.fps), query = { ...size, ...(still ? { spp: 2 * size.spp, shadow: 4096 } : {}), shutter: (0.5 * size.fps) / 30 };
  // 前に描いたコマは、場面の時間と大きさが同じときだけ使う。ちがうときは frames/old へどける
  const note = join(FRAMES, `v3-${EPISODE}-${part}.json`), key = JSON.stringify({ own, query });
  if (args.fresh || !existsSync(note) || readFileSync(note, "utf8") !== key) {
    const old = readdirSync(FRAMES).filter((f) => f.startsWith(`v3-${EPISODE}-${part}-f`));
    if (old.length) {
      mkdirSync(join(FRAMES, "old"), { recursive: true });
      for (const f of old) renameSync(join(FRAMES, f), join(FRAMES, "old", f));
      console.log(`${part}：前のコマ ${old.length} 枚は、時間か大きさがちがうので使いません（frames/old に移しました）`);
    }
    writeFileSync(note, key);
  }
  parts.push({ part, total, query, left: Array.from({ length: total }, (_, i) => i).filter((i) => !whole(file(part, i))) });
}

// ---- コマを描く ----
const url = `http://localhost:${PORT}`;
const server = spawn(process.execPath, [join(root, "experiments", "realistic-trex", "serve.mjs")], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "ignore", "inherit"] });
let page, closing = false;
process.on("exit", () => {
  page?.kill();
  server.kill();
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));
server.on("exit", () => closing || stop(`サーバーが止まりました（ポート ${PORT} が、ほかで使われていないか確かめてください）`));
for (let i = 0; !(await fetch(`${url}/v3.html`).then((r) => r.ok, () => false)); i++) {
  if (i > 50) stop("サーバーが動きません");
  await sleep(200);
}

/** ページを開いて、from から to の前までのコマを描く。返すのは、描けたコマの数と、1コマの秒数 */
async function draw({ part, query }, from, to) {
  const q = new URLSearchParams({ dino: part, film: EPISODE, scene: isSea(EPISODE) ? "ocean" : "forest", clip: "1", ...query, from, to });
  page = spawn(browser, [
    `--app=${url}/v3.html?${q}`, `--user-data-dir=${join(OUT, "browser")}`, "--no-first-run", "--no-default-browser-check", "--window-size=700,480", "--force_high_performance_gpu",
    // ほかの窓の下にかくれても、同じ速さで描きつづける
    "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-features=CalculateNativeWinOcclusion",
    ...(args.cpu ? ["--headless", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : []),
  ], { stdio: "ignore" });
  // 新しいコマが、patience 秒のあいだできなければ、開き直す（窓を閉じられたときは、早めに）
  const saved = [];
  let next = from, last = Date.now(), patience = args.cpu ? 1200 : 240;
  const gone = new Promise((r) => page.once("exit", r)).then(() => (patience = 30));
  while (next < to && (Date.now() - last) / 1000 < patience) {
    await sleep(args.sample ? 50 : 500);
    while (next < to && whole(file(part, next))) {
      saved.push((last = Date.now()));
      next++;
    }
  }
  page.kill();
  await Promise.race([gone, sleep(5000)]);
  await sleep(500);
  // コマは、次のコマを描き終わるころに保存される。最後の1コマだけは、すぐあとに保存されるので、時間に入れない
  const n = saved.length - 2;
  return { done: next - from, seconds: n > 0 ? (saved[n] - saved[0]) / n / 1000 : undefined };
}

if (args.sample) {
  let sum = 0;
  for (const p of parts) {
    // まだ描いていない、つづいた SAMPLE コマ（なるべく場面のまん中）
    const runs = p.left.filter((i, k) => p.left[k + SAMPLE - 1] === i + SAMPLE - 1), from = runs[Math.floor(runs.length / 2)];
    if (from === undefined || p.part === "thumbnail") continue;
    const { seconds } = await draw(p, from, from + SAMPLE);
    if (!seconds) stop(`${p.part} のコマが描けません。${url}/v3.html をブラウザで開いて、エラーが出ていないか見てください`);
    sum += seconds * p.left.length;
    console.log(`${p.part}：1コマ ${seconds.toFixed(1)} 秒 × のこり ${p.left.length} コマ ＝ ${clock(seconds * p.left.length)}`);
  }
  console.log(`全部で およそ ${clock(sum)}（コマを描く時間。このあと、まとめて書き出すのに数分〜数十分）`);
  process.exit(0);
}

const started = Date.now(), drawn = () => parts.reduce((s, p) => s + p.before - p.left.length, 0), rest = () => parts.reduce((s, p) => s + p.left.length, 0);
for (const p of parts) p.before = p.left.length;
if (rest()) console.log(`のこり ${rest()} コマを描きます。ブラウザの窓は、開いたままにしてください（閉じても、開き直して続けます）`);
for (const p of parts) {
  for (let bad = 0; p.left.length; ) {
    // つづいているコマを、まとめて描く
    let n = 1;
    while (n < CHUNK && p.left[n] === p.left[0] + n) n++;
    const { done } = await draw(p, p.left[0], p.left[0] + n);
    bad = done ? 0 : bad + 1;
    if (bad >= 3) stop(`${p.part} の ${p.left[0]} コマ目が描けません。${url}/v3.html をブラウザで開いて、エラーが出ていないか見てください`);
    p.left = p.left.filter((i) => !whole(file(p.part, i)));
    const speed = (Date.now() - started) / 1000 / Math.max(1, drawn());
    console.log(`${new Date().toLocaleTimeString("ja-JP")}  ${p.part} ${p.total - p.left.length}/${p.total} コマ${rest() ? `　全部で のこり ${rest()} コマ（およそ ${clock(speed * rest())}）` : ""}`);
  }
}
closing = true;
server.kill();

// ---- まとめる ----
for (const { part } of parts) node(join(V3, "make-film.mjs"), EPISODE, part, String(size.fps));
if (!args.parts) {
  remotion("render", EPISODE, `out/${EPISODE}-realistic.mp4`);
  if (EPISODE_PARTS.includes("thumbnail")) remotion("still", `thumbnail-${EPISODE}`, `out/${EPISODE}-realistic-thumb.png`);
  console.log(`\nできました：out/${EPISODE}-realistic.mp4${EPISODE_PARTS.includes("thumbnail") ? ` と out/${EPISODE}-realistic-thumb.png` : ""}`);
}
