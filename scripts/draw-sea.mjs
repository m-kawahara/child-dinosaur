// 海のは虫類（モササウルス・プレシオサウルス）の、リアルな動画を作る。
//   npm run sea                          2ひきとも（8秒ずつ）→ out/realistic-mosasaurus.mp4・out/realistic-plesiosaurus.mp4
//   npm run sea -- --dino=mosasaurus     1ぴきだけ
//   npm run sea -- --photo               写真だけ → out/realistic-<名前>.png（2560x1440）
// とちゅうで止めても、もう一度実行すると続きから始める。大きさ（--w --h）・なめらかさ（--fps）・重ねる回数（--spp）を変えるか、
// プログラムを直したときは --fresh をつける。体の形を直したときは、先に build.mjs を実行する。
// --browser=<場所> で使うブラウザを、--cpu で GPU のない機械（とても遅い）を指定できる
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encode } from "../experiments/realistic-trex/v3/encode-lib.mjs";
import { soundTrack } from "../experiments/realistic-trex/v3/sound-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), V3 = join(root, "experiments", "realistic-trex", "v3"), OUT = join(root, "out", "realistic-trex-v3"), PORT = 5180, SECONDS = 8;
const args = Object.fromEntries(process.argv.slice(2).map((a) => /^--([\w-]+)(?:=(.*))?$/.exec(a)?.slice(1) ?? [a, true]).map(([k, v]) => [k, v ?? true]));
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
/** 写真の、時刻（30コマ/秒のコマ番号）とカメラ */
const PHOTOS = {
  mosasaurus: { frames: 127, pos: "6.9,5.5,7.4", target: "1.25,6.3,0.8", fov: 33 },
  plesiosaurus: { frames: 145, pos: "2.5,3.85,3.5", target: "0.85,4.35,0.25", fov: 37 },
};
/** 音：水をおす音は、ひれや しっぽの動きに合わせる */
const SOUNDS = {
  mosasaurus: (s) => {
    for (let t = 0.2; t < SECONDS; t += 0.96) s.swish(t, 1.5);
    s.growl(3.1, 0.42, { hz: 46, sec: 2.2 });
    for (let k = 0; k < 16; k++) s.bubble(3.2 + 0.11 * k, 300 + 60 * ((k * 7) % 9), 0.06);
  },
  plesiosaurus: (s) => {
    for (const t of [0.2, 2.2, 4.1, 6.8]) s.swish(t, 1.3, 1.3);
    for (let k = 0; k < 8; k++) s.bubble(4.4 + 0.12 * k, 480 + 70 * ((k * 5) % 7), 0.05);
  },
};
const names = args.dino ? [args.dino] : Object.keys(PHOTOS);
for (const n of names) if (!PHOTOS[n]) stop(`わからない名前です：${n}（${Object.keys(PHOTOS).join("・")}）`);
const BROWSERS = {
  win32: ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"].flatMap((k) => (process.env[k] ? [["Google", "Chrome", "Application", "chrome.exe"], ["Microsoft", "Edge", "Application", "msedge.exe"]].map((p) => join(process.env[k], ...p)) : [])),
  darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
  linux: ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
}[process.platform];
const browser = args.browser ?? BROWSERS?.find((p) => existsSync(p));
if (!browser || !existsSync(browser)) stop("Chrome か Edge が見つかりません。--browser= で場所を書いてください");
for (const n of names) if (["bin", "json"].some((e) => !existsSync(join(OUT, `${n}.${e}`)))) execFileSync(process.execPath, [join(V3, "build.mjs"), `--dino=${n}`], { cwd: root, stdio: "inherit" });
mkdirSync(join(OUT, "frames"), { recursive: true });

const url = `http://localhost:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [join(root, "experiments", "realistic-trex", "serve.mjs")], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "ignore", "inherit"] });
let page;
process.on("exit", () => {
  page?.kill();
  server.kill();
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));
for (let i = 0; !(await fetch(`${url}/v3.html`).then((r) => r.ok, () => false)); i++) {
  if (i > 50) stop("サーバーが動きません");
  await sleep(200);
}
const began = Date.now();
/** この実行より前からあるファイルは、--fresh なら使わない。とちゅうで切れた JPEG も使わない */
const ready = (path, fresh) => {
  if (!existsSync(path) || (fresh && statSync(path).mtimeMs < began)) return false;
  const b = readFileSync(path);
  return path.endsWith(".png") ? b.length > 12 && b.toString("latin1", b.length - 8, b.length - 4) === "IEND" : b.length > 2 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
};
/** ページを開いて、files が全部できるまで待つ。20分（--cpu でなければ4分）新しくできなければ、やめる */
async function draw(query, files, fresh) {
  page = spawn(browser, [
    `--app=${url}/v3.html?${new URLSearchParams(query)}`, `--user-data-dir=${join(OUT, "browser")}`, "--no-first-run", "--no-default-browser-check", "--window-size=700,480", "--force_high_performance_gpu",
    "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-features=CalculateNativeWinOcclusion",
    ...(args.cpu ? ["--headless", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : []),
  ], { stdio: "ignore" });
  let n = 0, last = Date.now(), closed = false;
  page.once("exit", () => (closed = true));
  while (n < files.length) {
    await sleep(500);
    while (n < files.length && ready(files[n], fresh)) {
      last = Date.now();
      if (++n % 24 === 0) console.log(`${n}/${files.length} コマ`);
    }
    if (n < files.length && (closed ? Date.now() - last > 10000 : Date.now() - last > (args.cpu ? 1200e3 : 240e3))) stop(`描けませんでした。${url}/v3.html をブラウザで開いて、エラーが出ていないか見てください`);
  }
  page.kill();
  await sleep(1000);
}
for (const n of names) {
  if (args.photo) {
    const file = join(root, "out", `realistic-${n}.png`);
    await draw({ dino: n, scene: "ocean", clip: "sheet", cols: 1, w: args.w ?? 2560, h: args.h ?? 1440, spp: args.spp ?? 160, shadow: 4096, shutter: 0.1, lens: 0.6, ...PHOTOS[n], save: `realistic-${n}` }, [file], true);
    console.log(file);
    continue;
  }
  const fps = Number(args.fps ?? 30), total = SECONDS * fps, file = (i) => join(OUT, "frames", `v3-${n}-f${String(i).padStart(4, "0")}.jpg`);
  let from = 0;
  while (from < total && ready(file(from), args.fresh)) from++;
  console.log(`${n}：${total - from} コマを描きます`);
  if (from < total) await draw({ dino: n, scene: "ocean", clip: 1, w: args.w ?? 1920, h: args.h ?? 1080, fps, spp: args.spp ?? 30, from, to: total, shutter: (0.5 * fps) / 30 }, Array.from({ length: total - from }, (_, i) => file(from + i)), args.fresh);
  const sound = soundTrack(SECONDS), wav = `out/realistic-trex-v3/${n}.wav`;
  sound.sea();
  SOUNDS[n](sound);
  sound.write(join(root, wav));
  encode({ frames: `v3-${n}-f`, total, fps, wav, out: `out/realistic-${n}.mp4` });
}
process.exit(0);
