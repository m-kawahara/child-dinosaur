import type { Episode } from "./types";

// 3本目：うみの だいぼうけん！（モササウルスとプレシオサウルス）
// ナレーションを変えたら `npm run voice:3` で音声を作り直して、`npm run film:3` で映像も描き直す。
// 声に出す文は episode3.voice.ts。ここの narration は、声がまだないときに、場面の長さを見積もるのに使う
// 2ひきは恐竜ではなく、海にすんでいた「は虫類」。生きていた時代もちがう（プレシオサウルスはジュラ紀のはじめ、モササウルスは白亜紀の終わり）
export const episode3: Episode = {
  id: "episode3",
  title: "うみの だいぼうけん！",
  thumbnail: "film/episode3/thumbnail.jpg",
  voice: {
    engine: "irodori",
    ref: "scripts/irodori/voices/oneesan.flac",
    style: "子ども向け番組のお姉さんのような、表情豊かで親しみやすい語り。抑揚を大きく、一語ずつはっきりと話す。",
    seed: 1,
    credit: "ナレーション：Irodori-TTS（AI音声）",
  },
  bgm: "sea/bgm.wav",
  se: { title: "sea/kira.wav", pop: "sea/pop.wav" },
  opening: {
    narration: "うみの、だいぼうけん！今日は海にもぐって、大昔の生き物に会いに行くよ。どんな子が、いるのかな？",
    subtitle: "おおむかしの うみへ しゅっぱつ！",
    film: "film/episode3/opening.mp4",
  },
  dinos: [
    {
      id: "plesiosaurus",
      kind: "plesiosaurus",
      name: "プレシオサウルス",
      fact: "くびが とっても ながい",
      color: "#4fb3a5",
      accent: "#d8f5e6",
      action: "chomp",
      film: "film/episode3/plesiosaurus.mp4",
      narration: "わあ、ながーいくび！プレシオサウルスだよ。四まいの大きなヒレを、パタパタ、パタパタ。まるで、海の中を飛んでいるみたいだね。",
    },
    {
      id: "mosasaurus",
      kind: "mosasaurus",
      name: "モササウルス",
      fact: "おおきさ やく12メートル",
      color: "#4a7fd0",
      accent: "#dbe9ff",
      action: "chomp",
      film: "film/episode3/mosasaurus.mp4",
      narration: "おや？大きな影が、近づいてくるよ。モササウルスだ！大きな口に、するどい歯がずらり。ながいしっぽで、ぐいぐい泳ぐ、海の王さまだよ！",
    },
  ],
  meet: {
    title: "おおきさくらべ",
    narration: "ならんでみると、モササウルスはこーんなに大きい！ほんとうは、べつべつの時代にいたんだけど、今日は、とくべつだよ。",
    film: "film/episode3/meet.mp4",
    labels: [
      { text: "プレシオサウルス やく3.5メートル", color: "#4fb3a5", left: 640, top: 196 },
      { text: "モササウルス やく12メートル", color: "#4a7fd0", left: 560, top: 900 },
    ],
  },
  ending: {
    narration: "じつはね、ふたりは恐竜じゃなくて、海にすんでいた、爬虫類のなかまなんだ。また海で会おうね。ばいばーい！",
    title: "またね！",
    subtitle: "また うみで あおうね",
    film: "film/episode3/ending.mp4",
  },
};
