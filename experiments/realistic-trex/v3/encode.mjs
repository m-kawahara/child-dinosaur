// 描き終わったコマ（out/realistic-trex-v3/frames）と音（clip.wav）を、1本の動画にまとめる。
// 使い方: node experiments/realistic-trex/v3/encode.mjs → out/realistic-trex-v3.mp4
import { FPS, SECONDS } from "./clip.js";
import { encode } from "./encode-lib.mjs";

encode({ frames: "v3-f", total: Math.round(FPS * SECONDS), fps: FPS, wav: "out/realistic-trex-v3/clip.wav", out: "out/realistic-trex-v3.mp4" });
