import type { VoiceScript } from "./types";

// だい3わの、読み方の台本（Irodori-TTS 用）。`npm run voice:3` が使う。声の見本と全体の話し方は episode3.ts の voice。
// [ ] は話し方の指示、<emphasis> は強める言葉で、声には出ない（書き方は Irodori-TTS の docs/inference.md。1文に1〜3こくらい）。
// 読みまちがえたら、ひらがなかカタカナで書くか、その文だけ seed（数）を変える。
export const voiceScript: VoiceScript = {
  opening: {
    text: "[cheerful and enthusiastic]うみの、だいぼうけん！[brief pause]今日は海にもぐって、大昔の生き物に会いに行くよ。[playful, curious]どんな子が、いるのかな？",
  },
  plesiosaurus: {
    text: "[amazed, cheerful]わあ、<emphasis>ながーい</emphasis>くび！[brief pause]プレシオサウルスだよ。[gentle, warm]四まいの大きなヒレを、パタパタ、パタパタ。まるで、海の中を飛んでいるみたいだね。",
  },
  mosasaurus: {
    text: "[suspenseful, hushed]おや？[brief pause]大きな影が、近づいてくるよ。[excited, dramatic]<emphasis>モササウルス</emphasis>だ！大きな口に、するどい歯がずらり。ながいしっぽで、ぐいぐい泳ぐ、海の王さまだよ！",
  },
  meet: {
    text: "[amazed, cheerful]ならんでみると、モササウルスは<emphasis>こーんなに</emphasis>大きい！[brief pause][playful, secretive]ほんとうは、べつべつの時代にいたんだけど、今日は、とくべつだよ。",
  },
  ending: {
    text: "[playful, secretive]じつはね、ふたりは恐竜じゃなくて、海にすんでいた、爬虫類のなかまなんだ。[brief pause][warm, cheerful]また海で会おうね。ばいばーい！",
  },
};
