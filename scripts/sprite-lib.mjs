// 恐竜の絵（背景が透明な PNG）を切りぬくための部品。build-game.mjs と draw-quiz-sprites.mjs で使う。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** 全部のコマで、透明でない所をかこむ四角 */
export const boundsOf = (frames) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  for (const f of frames) {
    const w = readFileSync(f).readUInt32BE(16);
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

/** スマホの小さなスピーカーは低い音が出ないので、低い声の恐竜は、まんなかの高さを持ち上げる（ffmpeg の -af） */
export const PHONE_EQ = {
  brachiosaurus: "highpass=f=70,equalizer=f=750:t=o:w=2:g=10,alimiter=limit=0.8:level=0",
  triceratops: "equalizer=f=900:t=o:w=2:g=4,alimiter=limit=0.8:level=0",
};
