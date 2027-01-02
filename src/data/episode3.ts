import type { Episode } from "./types";

// 3本目：うみの だいぼうけん！（モササウルスとプレシオサウルス）
// ナレーションを変えたら `npm run voice:3` で音声を作り直して、`npm run film:3` で映像も描き直す。
// narration は画面に出ないので、VOICEVOX が正しく読めるように漢字もまぜる（「はが」は「わが」、「はちゅうるい」は「わちゅうるい」と読まれてしまう）。
// 2ひきは恐竜ではなく、海にすんでいた「は虫類」。生きていた時代もちがう（プレシオサウルスはジュラ紀のはじめ、モササウルスは白亜紀の終わり）
export const episode3: Episode = {
  id: "episode3",
  title: "うみの だいぼうけん！",
  thumbnail: "film/episode3/thumbnail.jpg",
  voice: { speaker: 3, speed: 0.95, credit: "VOICEVOX:ずんだもん" },
  bgm: "sea/bgm.wav",
  se: { title: "sea/kira.wav", pop: "sea/pop.wav" },
  opening: {
    narration: "海の 大冒険！ 今日は 海に もぐって、大昔の 生き物に 会いに 行くよ。",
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
      narration: "さいしょは プレシオサウルス！ 首が とっても 長いね。よっつの 大きな ヒレを パタパタ 動かして、鳥みたいに 泳ぐよ。",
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
      narration: "つぎは モササウルス！ 大きな 口に、するどい 歯が ずらり。長い しっぽを 振って、ぐいぐい 泳ぐ、海の 王さまだよ。",
    },
  ],
  meet: {
    title: "おおきさくらべ",
    narration: "並んでみると、モササウルスは こんなに 大きい！ 本当は、別々の 時代に いたんだけど、今日は 特別だよ。",
    film: "film/episode3/meet.mp4",
    labels: [
      { text: "プレシオサウルス やく3.5メートル", color: "#4fb3a5", left: 640, top: 196 },
      { text: "モササウルス やく12メートル", color: "#4a7fd0", left: 560, top: 900 },
    ],
  },
  ending: {
    narration: "ふたりは 恐竜じゃなくて、海に すんでいた 爬虫類の 仲間なんだ。また 海で 会おうね。ばいばーい！",
    title: "またね！",
    subtitle: "また うみで あおうね",
    film: "film/episode3/ending.mp4",
  },
};
