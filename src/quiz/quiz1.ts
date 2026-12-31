import type { Line, Quiz } from "./types";

// 声当てクイズ 1本目。せりふを変えたら `npm run quiz:voice` で声を作り直す。
const name = {
  trex: { text: "ティラノサウルス かな？", say: "ティラノサウルスかな？" },
  triceratops: { text: "トリケラトプス かな？", say: "トリケラトプスかな？" },
  brachiosaurus: { text: "ブラキオサウルス かな？", say: "ブラキオサウルスかな？" },
  stegosaurus: { text: "ステゴサウルス かな？", say: "ステゴサウルスかな？" },
  pteranodon: { text: "プテラノドン かな？", say: "プテラノドンかな？" },
} satisfies Record<string, Line>;

export const quiz1: Quiz = {
  id: "quiz1",
  title: "だれの こえ？",
  subtitle: "きょうりゅう こえあて クイズ",
  voice: { speaker: 3, speed: 1.0, credit: "VOICEVOX:ずんだもん" },
  intro: [
    { text: "みんな、こんにちは！", say: "みんな、こんにちは！", pose: "wave" },
    { text: "きょうりゅう こえあて クイズの じかんだよ！", say: "恐竜、声あてクイズの時間だよ！", pose: "cheer" },
    { text: "ぼくは しかいの カラッピ。", say: "kana:ボ'クワ、シカイノ'/カラ'ッピ" },
    { text: "しげみの なかから、きょうりゅうの こえが するよ。", say: "茂みの中から、恐竜の声がするよ。", pose: "listen" },
    { text: "だれの こえか、あててね！", say: "だれのこえか、当ててね！", pose: "cheer" },
  ],
  questions: [
    {
      answer: "trex",
      choices: ["trex", "pteranodon"],
      ask: { text: "この こえは、だーれだ？", say: "この声は、だーれだ？" },
      again: { text: "もういちど、よーく きいてね。", say: "もう一度、よーく聞いてね。" },
      choose: [name.trex, { text: "それとも、プテラノドン かな？", say: "それとも、プテラノドンかな？" }],
      think: { text: "さあ、どっちかな？", say: "さあ、どっちかな？", pose: "think" },
      drum: { text: "せいかいは……", say: "正解は…" },
      reveal: { text: "ティラノサウルス！", say: "ティラノサウルス！", pose: "cheer" },
      facts: [
        { text: "わかったかな？ すごい はくりょく だったね！", say: "わかったかな？すごい迫力だったね！" },
        { text: "ティラノサウルスの はは、バナナくらい おおきいんだよ。", say: "ティラノサウルスの歯は、バナナくらい大きいんだよ。" },
      ],
    },
    {
      answer: "pteranodon",
      choices: ["stegosaurus", "brachiosaurus", "pteranodon"],
      ask: { text: "つぎは、この こえ！", say: "次は、この声！" },
      again: { text: "もういちど、いくよ。", say: "もう一度、いくよ。" },
      choose: [name.stegosaurus, name.brachiosaurus, name.pteranodon],
      think: { text: "たかい こえだったね。だれかな？", say: "高い声だったね。誰かな？", pose: "think" },
      drum: { text: "せいかいは……", say: "正解は…" },
      reveal: { text: "プテラノドン！", say: "プテラノドン！", pose: "cheer" },
      facts: [
        { text: "おそらを とぶ、プテラノドンの こえでした！", say: "お空を飛ぶ、プテラノドンの声でした！" },
        { text: "じつは きょうりゅうじゃなくて、「よくりゅう」の なかまだよ。", say: "実は恐竜じゃなくて、翼竜の仲間だよ。" },
      ],
    },
    {
      answer: "triceratops",
      choices: ["triceratops", "pteranodon", "trex"],
      ask: { text: "はないきが きこえるよ。だれかな？", say: "鼻息が聞こえるよ。誰かな？", pose: "listen" },
      again: { text: "もういちど、きいてみよう。", say: "もう一度、聞いてみよう。" },
      choose: [name.triceratops, name.pteranodon, name.trex],
      hint: { text: "ヒント！ つのが 3ぼん あるよ。", say: "ヒント！つのが、三本あるよ。", pose: "cheer" },
      think: { text: "わかるかな？", say: "わかるかな？", pose: "think" },
      drum: { text: "せいかいは……", say: "正解は…" },
      reveal: { text: "トリケラトプス！", say: "トリケラトプス！", pose: "cheer" },
      facts: [
        { text: "フンッ、ブモォーって ないていたね。", say: "ふんっ、ぶもーって鳴いていたね。" },
        { text: "トリケラトプスは、あたまだけで 2メートルも あるんだよ。", say: "トリケラトプスは、頭だけで二メートルもあるんだよ。" },
      ],
    },
    {
      answer: "brachiosaurus",
      choices: ["stegosaurus", "trex", "brachiosaurus"],
      ask: { text: "ひくーい こえが するよ。", say: "kana:ヒク'ウイ/コ'エガ/スルヨ'", pose: "listen" },
      again: { text: "もういちど、しずかに きいてね。", say: "もう一度、静かに聞いてね。" },
      choose: [name.stegosaurus, name.trex, name.brachiosaurus],
      hint: { text: "ヒント！ くびが とっても ながいよ。", say: "ヒント！首が、とっても長いよ。", pose: "cheer" },
      think: { text: "だれだと おもう？", say: "誰だと思う？", pose: "think" },
      drum: { text: "せいかいは……", say: "正解は…" },
      reveal: { text: "ブラキオサウルス！", say: "ブラキオサウルス！", pose: "cheer" },
      facts: [
        { text: "おおきな からだに ひびく、やさしい こえだね。", say: "大きな体に響く、優しい声だね。" },
        { text: "ながい くびで、たかい きの はっぱを たべていたよ。", say: "長い首で、高い木の葉っぱを食べていたよ。" },
      ],
    },
    {
      answer: "stegosaurus",
      choices: ["trex", "triceratops", "brachiosaurus", "stegosaurus", "pteranodon"],
      ask: { text: "さいごの もんだい！ むずかしいよ。", say: "最後の問題！難しいよ。" },
      again: { text: "みじかい こえだね。もういちど！", say: "短い声だね。もう一度！" },
      choose: [{ text: "5ひきの なかの、だれかな？", say: "五匹の中の、誰かな？" }],
      hint: { text: "ヒント！ せなかに いたが ならんでいるよ。", say: "ヒント！背中に、板が並んでいるよ。", pose: "cheer" },
      think: { text: "よーく かんがえてね。", say: "よーく考えてね。", pose: "think" },
      drum: { text: "せいかいは……", say: "正解は…" },
      reveal: { text: "ステゴサウルス！", say: "ステゴサウルス！", pose: "cheer" },
      facts: [
        { text: "フゴッ、フゴッて ないていたね。", say: "ふごっ、ふごって鳴いていたね。" },
        { text: "しっぽの トゲで、てきから みを まもったんだよ。", say: "しっぽのトゲで、敵から身を守ったんだよ。", film: 490 },
      ],
    },
  ],
  outro: [
    { text: "これで ぜんぶ おしまい！ なんもん わかったかな？", say: "これで全部おしまい！何問わかったかな？", pose: "cheer" },
    { text: "ほんとうの きょうりゅうの こえは、まだ だれも しらないんだ。", say: "本当の恐竜の声は、まだ誰も知らないんだ。", pose: "think" },
    { text: "きみは、どんな こえだったと おもう？", say: "きみは、どんな声だったと思う？" },
    { text: "また あそぼうね。ばいばーい！", say: "kana:マタ'/アソボオネ'、バ'イバアイ", pose: "wave" },
  ],
};
