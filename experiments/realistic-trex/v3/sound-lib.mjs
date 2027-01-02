// 映像につける音の部品：音を重ねる台、足音、森の空気、WAV への書き出し。
// noise は同じ順番でよぶと、いつも同じ音になる。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const SR = 44100, TAU = Math.PI * 2;
export const make = (sec, f) => Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => f(i / SR, i));
/** 1次の低い音だけ通すフィルター */
export const low = (x, hz) => {
  const k = 1 - Math.exp((-TAU * hz) / SR), y = new Float32Array(x.length);
  for (let i = 0, v = 0; i < x.length; i++) y[i] = v += k * (x[i] - v);
  return y;
};

/** WAV（16ビット、1チャンネル）を読む */
export function readWav(path) {
  const wav = readFileSync(path);
  let at = 12, rate = SR, samples = new Float32Array(0);
  while (at + 8 <= wav.length) {
    const id = wav.toString("ascii", at, at + 4), n = wav.readUInt32LE(at + 4);
    if (id === "fmt ") rate = wav.readUInt32LE(at + 12);
    if (id === "data") samples = Float32Array.from({ length: n >> 1 }, (_, i) => wav.readInt16LE(at + 8 + 2 * i) / 32768);
    at += 8 + n + (n & 1);
  }
  return { rate, samples };
}

/** seconds 秒の音を重ねていく台 */
export function soundTrack(seconds) {
  const N = Math.round(SR * seconds), mixDown = new Float32Array(N);
  let seed = 7;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2147483648;
  };
  const add = (at, samples, gain) => {
    const o = Math.round(at * SR);
    for (let i = 0; i < samples.length && o + i < N; i++) if (o + i >= 0) mixDown[o + i] += samples[i] * gain;
  };
  return {
    noise, add,
    /** 足音：低い「ずしん」と、小さいスピーカーでも聞こえる「どすっ」と、土と落ち葉をふむ音 */
    footstep(at, gain) {
      add(at, make(0.7, (t) => Math.sin(TAU * (34 * t + 1.6 * (1 - Math.exp(-14 * t)))) * Math.exp(-8 * t) * Math.min(1, t * 200)), 0.55 * gain);
      add(at, make(0.4, (t) => Math.sin(TAU * (95 * t + 5 * (1 - Math.exp(-18 * t)))) * Math.exp(-12 * t) * Math.min(1, t * 250)), 0.34 * gain);
      add(at + 0.01, low(make(0.4, (t) => noise() * Math.exp(-11 * t) * Math.min(1, t * 90)), 1500), 0.42 * gain);
    },
    /** ティラノがほえる声。もとは、動画で使っている声（cry は readWav で読んだもの）。低くして重ね、体の大きさを出す */
    roar(at, { rate, samples }) {
      /** 速さを変えて読む（遅くすると、低く長くなる） */
      const pitched = (speed) => make((samples.length / rate / speed) * 0.98, (t) => {
        const p = t * rate * speed, i = Math.floor(p);
        return (samples[i] ?? 0) + ((samples[i + 1] ?? 0) - (samples[i] ?? 0)) * (p - i);
      });
      add(at, pitched(0.8), 0.62);
      add(at + 0.02, low(pitched(0.56), 900), 0.75);
      // 森にひびいて返ってくる声
      for (const [d, g] of [[0.19, 0.12], [0.34, 0.09], [0.53, 0.06], [0.78, 0.035]]) add(at + d, low(pitched(0.8), 1500), g);
    },
    /** 森の空気：遠い風と、かすかな虫の声 */
    forest() {
      const wind = low(low(make(seconds, () => noise()), 420), 700);
      const bug = (hz, rateHz, g, s) => make(seconds, (t) => g * Math.sin(TAU * hz * t) * Math.max(0, Math.sin(TAU * rateHz * t + s)) ** 6 * (0.6 + 0.4 * Math.sin(TAU * 0.13 * t + s)));
      add(0, Float32Array.from(wind, (v, i) => v * (0.8 + 0.3 * Math.sin((TAU * 0.11 * i) / SR))), 0.22);
      add(0, bug(4300, 7.1, 0.0035, 0), 1);
      add(0, bug(5150, 5.3, 0.0025, 2), 1);
    },
    /** 海の中：こもった低い水の音と、ときどき上がるあわ */
    sea() {
      const deep = low(low(make(seconds, () => noise()), 160), 240), flow = low(make(seconds, () => noise()), 700);
      add(0, Float32Array.from(deep, (v, i) => v * (0.8 + 0.35 * Math.sin((TAU * 0.16 * i) / SR))), 1.5);
      add(0, Float32Array.from(flow, (v, i) => v * (0.5 + 0.5 * Math.sin((TAU * 0.23 * i) / SR + 1)) ** 2), 0.12);
      for (let t = 0.6; t < seconds - 0.6; t += 0.9 + 1.3 * Math.abs(noise())) for (let k = 0; k < 5; k++) this.bubble(t + 0.07 * k + 0.05 * Math.abs(noise()), 380 + 520 * Math.abs(noise()), 0.045);
    },
    /** あわ：上がりながら高くなる、小さな「ぽこっ」 */
    bubble(at, hz, gain) {
      add(at, make(0.13, (t) => Math.sin(TAU * hz * (t + 2.6 * t * t)) * Math.exp(-34 * t) * Math.min(1, t * 400)), gain);
    },
    /** ひれや しっぽが、水をおす音 */
    swish(at, gain, sec = 1.1) {
      add(at, low(low(make(sec, (t) => noise() * Math.sin((Math.PI * t) / sec) ** 2), 420), 600), gain);
    },
    /** 海の中にひびく、低いうなり声（想像の声） */
    growl(at, gain, { hz = 52, sec = 2 } = {}) {
      const voice = make(sec, (t) => {
        const k = Math.sin(Math.PI * Math.min(1, t / sec)) ** 0.7, p = TAU * hz * (t - 0.09 * t * t) + 0.5 * Math.sin(TAU * 5 * t);
        return k * (0.6 + 0.4 * Math.sin(TAU * 21 * t)) * (Math.sin(p) + 0.6 * Math.sin(2 * p + 0.4) + 0.42 * Math.sin(3 * p + 1) + 0.25 * Math.sin(5 * p));
      });
      add(at, low(voice, 520), gain);
      add(at + 0.28, low(voice, 300), 0.35 * gain);
      add(at + 0.6, low(voice, 240), 0.2 * gain);
    },
    /** まとめて、大きすぎる所をなめらかに丸めて書き出す。返すのは、たしかめ用の大きさ */
    write(path) {
      let peak = 0;
      const pcm = Buffer.alloc(44 + N * 2);
      for (let i = 0; i < N; i++) {
        const t = i / SR, fade = Math.min(1, t / 0.25, (seconds - t) / 0.5);
        const v = Math.tanh(1.15 * mixDown[i]) * 0.9 * Math.max(0, fade);
        peak = Math.max(peak, Math.abs(v));
        pcm.writeInt16LE(Math.round(v * 32767), 44 + 2 * i);
      }
      pcm.write("RIFF", 0);
      pcm.writeUInt32LE(36 + N * 2, 4);
      pcm.write("WAVEfmt ", 8);
      pcm.writeUInt32LE(16, 16);
      pcm.writeUInt16LE(1, 20);
      pcm.writeUInt16LE(1, 22);
      pcm.writeUInt32LE(SR, 24);
      pcm.writeUInt32LE(SR * 2, 28);
      pcm.writeUInt16LE(2, 32);
      pcm.writeUInt16LE(16, 34);
      pcm.write("data", 36);
      pcm.writeUInt32LE(N * 2, 40);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, pcm);
      const rms = []; // 0.2 秒ごとの大きさ
      for (let i = 0; i < N; i += SR / 5) {
        let e = 0;
        for (let k = i; k < i + SR / 5 && k < N; k++) e += (pcm.readInt16LE(44 + 2 * k) / 32768) ** 2;
        rms.push(Math.sqrt(e / (SR / 5)).toFixed(2));
      }
      return { peak, rms };
    },
  };
}
