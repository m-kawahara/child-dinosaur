// BGM と効果音を合成する部品（クイズと、だい3わの海で使う）。noise は同じ順番でよぶと、いつも同じ音になる。
import { SR } from "./cries/synth.mjs";

export const TAU = Math.PI * 2;
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
let seed = 7;
export const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648);
export const track = (seconds) => new Float32Array(Math.ceil(seconds * SR));
/** at 秒から length 秒、f(t) を足す。wrap なら、はみ出したぶんを頭に回す（くり返す曲用） */
export const add = (out, at, length, f, wrap = false) => {
  const s = Math.round(at * SR);
  for (let i = 0; i < length * SR; i++) {
    const j = s + i;
    if (j < out.length) out[j] += f(i / SR);
    else if (wrap) out[j % out.length] += f(i / SR);
  }
};
export const marimba = (f) => (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 5) + 0.3 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 16)) * Math.min(1, t * 400);
export const bell = (f) => (t) => (Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 3) + 0.2 * Math.sin(TAU * f * 3.01 * t) * Math.exp(-t * 6)) * Math.exp(-t * 3.2) * Math.min(1, t * 500);
export const bass = (f) => (t) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t)) * Math.exp(-t * 4) * Math.min(1, t * 200);
export const brass = (f, len) => (t) => {
  let v = 0;
  for (let h = 1; h <= 7; h++) v += Math.sin(TAU * f * h * t + 0.02 * Math.sin(TAU * 5.5 * t) * h) / h ** 1.3;
  return v * Math.min(1, t * 40) * Math.min(1, Math.max(0, (len - t) * 12));
};
/** ざらっとした短い音（シェイカー・ドラム） */
export const hit = (decay, tone = 0) => {
  let low = 0;
  return (t) => {
    const n = noise();
    low += (n - low) * (tone || 1);
    return (tone ? low : n - low * 0.5) * Math.exp(-t * decay);
  };
};
