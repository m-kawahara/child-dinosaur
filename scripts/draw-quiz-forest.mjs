// クイズ動画の「恐竜がかくれているしげみ」を描いて public/quiz/forest/ に置く。00.jpg がじっとしているところ、02〜22.jpg（1つおき）がゆれているところ。
// 使い方: `npm run quiz:forest -- --to=1` と `npm run quiz:forest -- --from=2 --step=2 --spp=12`（`-- --spp=8 --w=960 --h=540 --to=1` で試し描き）
//   GPU のない所では GL=swangle、ブラウザを指定するときは CHROMIUM=/path/to/chrome
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values: v } = parseArgs({ options: { spp: { type: "string", default: "40" }, w: { type: "string", default: "1920" }, h: { type: "string", default: "1080" }, from: { type: "string", default: "0" }, to: { type: "string", default: "24" }, step: { type: "string", default: "1" } } });
const PORT = Number(process.env.PORT ?? 5179); // 何本か同時に動かすときは、べつの番号にする
const server = spawn(process.execPath, [join(ROOT, "experiments", "realistic-trex", "serve.mjs")], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
const { openBrowser } = createRequire(import.meta.url)("@remotion/renderer");
const browser = await openBrowser("chrome", { browserExecutable: process.env.CHROMIUM ?? null, chromiumOptions: { gl: process.env.GL ?? "angle" }, logLevel: "error" });
try {
  await new Promise((r) => setTimeout(r, 800));
  const page = await browser.newPage({ context: () => null, logLevel: "error", indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {} });
  await page.goto({ url: `http://localhost:${PORT}/quiz-forest.html?${new URLSearchParams(v)}`, timeout: 300000 });
  let last = "";
  for (;;) {
    const title = await page.mainFrame().evaluate(() => document.title);
    if (title !== last) console.log((last = title));
    if (title.startsWith("失敗")) throw new Error(title);
    if (title === "できました") break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const out = join(ROOT, "public", "quiz", "forest");
  mkdirSync(out, { recursive: true });
  for (let f = Number(v.from); f < Number(v.to); f += Number(v.step)) copyFileSync(join(ROOT, "out", "realistic-trex-v3", `v3-quiz-f${String(f).padStart(4, "0")}.jpg`), join(out, `${String(f).padStart(2, "0")}.jpg`));
} finally {
  await browser.close({ silent: true }).catch(() => {});
  server.kill();
}
process.exit(0);
