// リアルなティラノサウルスの絵（実験）を、ブラウザで描くための小さなサーバー。
// node experiments/realistic-trex/serve.mjs → http://localhost:5178/ を開くと描きはじめ、
// 描き終わると out/realistic-trex*.png に保存する。
// / は最初の版（index.html）、/v2.html は霧の森でほえる版、/v3.html は骨格から作り直した版（v3/ のファイルを使う）。動画に使っているのは v3 だけ（だい1わの「ほんもの」の映像）
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sceneTiming } from "./v3/film.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const outDir = join(root, "out");
const v3Dir = join(outDir, "realistic-trex-v3");
const PORT = Number(process.env.PORT ?? 5178);

/** ページのほかに配るファイル（v3 のプログラム、three.js、build.mjs が作ったモデル） */
const FILES = [
  [/^\/v3\/([\w-]+\.js)$/, join(here, "v3"), "text/javascript; charset=utf-8"],
  [/^\/three\/([\w.-]+\.js)$/, join(root, "node_modules", "three", "build"), "text/javascript; charset=utf-8"],
  [/^\/model\/([\w-]+\.json)$/, v3Dir, "application/json"],
  [/^\/model\/([\w-]+\.bin)$/, v3Dir, "application/octet-stream"],
];

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  try {
    // リアルな場面の時間（ナレーションの長さから計算する）
    const film = /^\/film\/(\w+)\/(\w+)\.json$/.exec(url.pathname);
    if (req.method === "GET" && film) {
      const timing = await sceneTiming(film[1], film[2]);
      res.writeHead(timing ? 200 : 404, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(timing ?? null));
      return;
    }
    if (req.method === "GET") {
      const page = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      let file = /^[a-z0-9-]+\.html$/i.test(page) ? join(here, page) : null;
      let type = "text/html; charset=utf-8";
      for (const [re, dir, t] of FILES) {
        const m = re.exec(url.pathname);
        if (m) [file, type] = [join(dir, m[1]), t];
      }
      if (file) {
        const body = await readFile(file);
        res.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(body);
        return;
      }
    }
    if (req.method === "POST" && url.pathname === "/save") {
      const name = (url.searchParams.get("name") ?? "realistic-trex").replace(/[^a-z0-9-]/gi, "");
      const chunks = [];
      for await (const c of req) chunks.push(c);
      // v3 の途中の絵は専用のフォルダへ、動画のコマ（v3-f0001 など）はその中の frames へ
      const dir = /^v3-(episode\d+-)?([a-z]+-)?f\d+$/.test(name) ? join(v3Dir, "frames") : name.startsWith("v3-") ? v3Dir : outDir;
      await mkdir(dir, { recursive: true });
      const file = join(dir, `${name}.${req.headers["content-type"] === "image/jpeg" ? "jpg" : "png"}`);
      await writeFile(file, Buffer.concat(chunks));
      console.log(`saved ${file}`);
      res.writeHead(200).end("ok");
      return;
    }
    res.writeHead(404).end("not found");
  } catch (e) {
    console.error(e);
    res.writeHead(e?.code === "ENOENT" ? 404 : 500).end(String(e));
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}/`));
