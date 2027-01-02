# きょうりゅう だいしゅうごう！

子ども向けの恐竜アニメを [Remotion](https://www.remotion.dev/) で作るプロジェクトです。恐竜はコードで組み立てたかわいい 3D（大きな目、つるっとした肌、ふちどり）、背景や文字はふちどりのあるシール絵本ふうの 2D です。恐竜のなき声もコードで作ります。

## 使い方

```sh
npm install
npm run studio      # ブラウザでプレビューしながら調整する
npm run render      # だい1わ を out/episode1.mp4 に書き出す
npm run thumbnail   # だい1わ のサムネイルを out/thumb1.png（1280x720）に書き出す
npm run render:2    # だい2わ（おすもう）を out/episode2.mp4 に
npm run thumbnail:2 # out/thumb2.png
npm run render:3    # だい3わ（海の中）を out/episode3.mp4 に
npm run thumbnail:3 # out/thumb3.png
```

| 回 | データ | Studio の名前 |
| --- | --- | --- |
| だい1わ きょうりゅう だいしゅうごう！（5ひきの紹介） | `src/data/episode1.ts` | `episode1` / `thumbnail-episode1` |
| だい2わ きょうりゅう おすもう たいかい！（ティラノサウルス vs トリケラトプス） | `src/data/episode2.ts` | `episode2` / `thumbnail-episode2` |
| だい3わ うみの だいぼうけん！（プレシオサウルスとモササウルス） | `src/data/episode3.ts` | `episode3` / `thumbnail-episode3` |

## 声当てクイズの動画

司会のカラッピが問題を出す、YouTube 用のクイズ動画です（`quiz1`、5問・約4分）。1問は「しげみの中から鳴き声を2回聞く → カードで選ぶ → 5秒考える → 答えと、まめちしき」の順に進みます。

恐竜は全部「だい1わ」のリアルな映像を使います。先に `public/film/episode1/` の映像（5ひき・`opening`・`ending`・`thumbnail.jpg`）を用意してください（作り方は、下の「リアルな場面の映像」）。

```sh
npm run cries                    # まだなら、先になき声を作る
npm run quiz:cards               # 選ぶカードの絵を、映像から切り出す
npm run quiz:forest -- --to=1                            # 恐竜がかくれている、リアルなしげみ（じっとしている絵）
npm run quiz:forest -- --from=2 --step=2 --spp=12        # ガサガサゆれている絵（GPU がない所では GL=swangle をつける）
npm run quiz:sounds              # BGM と効果音（数秒）
npm run quiz:voice               # 司会の声（VOICEVOX を起動しておく）
npm run quiz                     # out/quiz1.mp4（最後に、音の大きさを YouTube に合わせる）
npm run quiz:thumbnail           # out/quiz1-thumb.png
```

| どこを変える | ファイル |
| --- | --- |
| 問題・選ぶ恐竜・せりふ・ヒント | `src/quiz/quiz1.ts`（変えたら `npm run quiz:voice`。変わったせりふだけ作り直す） |
| 進む順番・間・考える時間 | `src/quiz/timeline.ts`（場面の長さは、声の長さに合わせて自動で変わる） |
| 画面・音の大きさ・サムネイル | `src/quiz/QuizVideo.tsx` |
| 司会の見た目としぐさ（口は、声の母音に合わせて動く） | `src/quiz/Host.tsx` |
| BGM・効果音 | `scripts/generate-quiz-sounds.mjs`（全部プログラムで合成。素材サイトのクレジットは要らない） |

- 新しい回は、`quiz1.ts` をコピーして `src/quiz/quizzes.ts` に足す。恐竜は5ひきの中から選ぶ
- 概要欄に `VOICEVOX:ずんだもん` と、ティラノサウルスのデザインのクレジット（「だい1わ」と同じ。いちばん下の CC BY 3.0 の文）を書く
- まめちしきのせりふに `film` を書くと、その所だけ映像の別の場面（フレーム番号）に切りかわる
- 恐竜のなき声は想像で作ったもの。動画の終わりでも、本当の声はまだわかっていないと話している

## 声当てゲーム

しげみに隠れた恐竜のなき声を聞いて、どの恐竜かを選ぶゲームです（スマホ・タブレット・パソコンのブラウザで遊べます）。恐竜の絵となき声は、動画と同じものを使います。

```sh
npm run dinos && npm run cries   # まだなら、先に恐竜となき声を作る
npm run game                     # out/game.html にまとめる（ffmpeg が要る）
```

- できた `out/game.html` は1つのファイルだけで動く。ネットがなくても遊べる（文字の形だけ、機械に入っているものになる）
- 画面・問題の出し方・豆知識は `game/index.html`。直したら `npm run game`
- 鳴いているときの絵は `src/scenes/GameSprite.tsx`。初回は70まい描くので数分かかる。恐竜やなき声を変えたら `npm run game -- --fresh` で描き直す
- GPU のない所では `GL=swangle npm run game`
- 「よみあげ」は、ブラウザに入っている日本語の声を使う。声がない機械では、文字だけになる

## 3D の恐竜

恐竜はオープニング・本編・エンディング・サムネイルとも 3D で描きます（だい1わは、下の「リアルな場面の映像」があれば、そちらを使います。本編は `src/scenes/Dino3DScene.tsx`、オープニングとエンディングの並び方は `src/scenes/lineup.ts`）。`src/dinos/` の SVG の恐竜は、3D のない種類のときだけ使います。

最初に一度 `npm run dinos` を実行してください。`public/models/` に恐竜ごとの `.bin` と `.json` ができます（1ぴき10秒ほど）。1ぴきだけ作り直すときは `npm run dinos -- triceratops` のように名前をつけます。作り直せるので git には入れていません。

見た目は、背景の絵本にあわせた「かわいい 3D」です。大きな丸い目でまばたきし、肌はつるっとしていて、体の色はテロップと同じ色（おなかは明るい色）、頭は大きめ、角・つめ・とげの先はまるく、背景と同じこい紫のふちどりがつきます。どの恐竜も口を開けられ、なき声に合わせて口が動きます。

| 恐竜 | 動き |
| --- | --- |
| ティラノサウルス | 2本足でゆっくり重そうに歩く、立ち止まると息をして見まわす、前かがみでほえる（あごが開く） |
| トリケラトプス | 4本足で歩く、頭突き |
| ブラキオサウルス | 4本足で歩く、首をのばしてもぐもぐ |
| ステゴサウルス | 4本足で歩く、とげのしっぽを振る |
| プテラノドン | はばたいて飛ぶ、ぐるっと回る |

| どこを変える | ファイル |
| --- | --- |
| 形・色・骨（恐竜ごと）。頭の大きさは `headSpace`、色は `PAL` | `scripts/dino3d/<名前>.mjs` |
| 5ひき共通の部品（目の置き方・口・チークの色など） | `scripts/dino3d/sdf.mjs` |
| 動き（歩く・止まる・アクション） | `src/three/<名前>Rig.ts`（4本足の共通部分は `quadrupedRig.ts`、IK は `rigBase.ts`） |
| 目・まぶた・歯・ふちどりの太さ | `src/three/rigBase.ts` |
| 肌のつや・ふちどりの描き方 | `src/three/dinoMaterial.ts` |
| 歩く速さ・止まる位置・カメラ・飛ぶ高さ・ふきだしの位置 | `src/scenes/Dino3DScene.tsx` の `STAGES` |
| 登場・退場の長さ | `src/data/timeline.ts` の `STAGE_FRAMES_3D` |
| 並べるときの大きさ（`npm run dinos` のログの back / front / height） | `src/three/models.ts` の `MODEL_INFO` |

Studio の `Dino3DTest` で1ぴきずつ見られます（`name` と `view` を切りかえる。`sheet` にすると、横・斜め・顔のアップ・口を開けたアクションを 2x2 でまとめて見られます）。本物らしい歩幅で歩くので、3D の恐竜のシーンは登場と退場に時間をかけています。

ティラノサウルスの動きは、見た目はかわいいまま、動きだけ本物らしくしてあります（`src/three/trexRig.ts`）。大きな動物らしくゆっくり大きな歩幅で歩き、足がつくたびに体が「ずしん」と沈んでゆれます。頭は体がゆれてもあまり動かさず、しっぽは付け根から遅れてしなり、腕は振らずに小さくゆれます。ゆれの大きさは `BODY`、ほえかたは `ROAR`、歩幅と足の上げ方は `GAIT` で変えられます。歩く速さを変えたときは、`Dino3DScene.tsx` の `cycle` と `timeline.ts` の登場・退場の長さもいっしょに直してください（速すぎると足がすべり、遅すぎると画面の中から歩きはじめてしまいます）。

## なき声

`npm run cries` を実行すると、`public/cries/<恐竜>.wav` と `cries.json`（声の長さと口の開き）ができます（数秒）。1ぴきだけ作り直すときは `npm run cries -- trex` のように名前をつけます。音はプログラムで合成しているので、素材サイトの規約を気にせず YouTube に出せます。作り直せるので git には入れていません。

| 恐竜 | なき声 |
| --- | --- |
| ティラノサウルス | ガオーッ（うなりながら、だんだん低く） |
| トリケラトプス | フンッ（鼻息）＋ブモォー |
| ブラキオサウルス | ボオォーン（低くやさしい） |
| ステゴサウルス | フゴッ フゴッ |
| プテラノドン | クワッ クワーッ |

- 声の高さ・長さ・響きは `scripts/cries/recipes.mjs`、音を作る部品は `scripts/cries/synth.mjs`。変えたら `npm run cries` を実行する
- 動画の中での大きさは `src/audio.ts` の `CRY_VOLUME`（ナレーションより少し大きく聞こえるくらいにしてある）
- 本編では「止まって鳴く → ナレーション → もう1回アクションして鳴く → 退場」の順。声がナレーションに重ならないように、シーンの長さは自動でのびる
- エンディングでは、ナレーションのあとに1ぴきずつ鳴いて「ばいばい」
- 口の開きは `cries.json` の折れ線に合わせて動く。なき声のファイルがないときは、鳴かずに前と同じ流れになる

## 「ほんもの」の映像

だい1わのティラノサウルスは、ナレーションのあとに、本物らしい姿の映像（6.8秒、音つき）がはさまります。まるい窓がひらいて映像になり、「ほんものは、こんな すがた！」の文字と声が出ます。窓がとじると、かわいい場面の続きにもどります。

- 映像は `public/real/trex.mp4`（1920x1080、30fps）。作り方は `experiments/realistic-trex/v3/main.js` のはじめに書いてある。描くのに時間がかかるので、できた MP4 は git の外にも保存しておく
- はさむ映像は `src/data/<回>.ts` の恐竜の `real` に書く（`file` は public の中の場所、`seconds` は長さ、`caption` は左上に出す文字、`narration` は文字が出るときに読む文）。シーンは映像の長さだけのびる。ファイルがないときは、はさまずに前と同じ流れになる
- 声は、ほかのナレーションといっしょに `npm run voice` でできる（ファイルは `<恐竜の id>-real.wav`）。声が長くても映像はのびないので、短い文にする（ティラノサウルスの映像は、4.2秒でほえる）
- 窓がひらく速さは `src/data/timeline.ts` の `REAL_WIPE`、ひらくまでの間は `REAL_GAP`、声が始まるまでの間は `REAL_VOICE_DELAY`、窓と文字の場所は `src/scenes/RealCut.tsx`、音の大きさは `src/audio.ts` の `REAL_VOLUME`

## リアルな場面の映像

だい1わは、オープニング・5ひきの場面・エンディング・サムネイルを、リアルな映像と絵にできます。場面のはじめから終わりまでを1本の映像にして、その上に題名・名前・ふきだし・声・効果音を重ねます。映像や絵のファイルがない所は、前と同じかわいい絵になります。

- 映像は `public/film/episode1/<恐竜>.mp4`（1920x1080、30fps、足音と森の音つき）。`src/data/<回>.ts` の恐竜と `opening`・`ending` の `film` に場所を書く
- サムネイルの絵は `public/film/episode1/thumbnail.jpg`（1920x1080）。場所は `src/data/<回>.ts` の `thumbnail`。題名などの文字は `src/Thumbnail.tsx` が重ねる
- 場面の時間（出てくる・見せ場・去る長さ）は `src/data/timeline.ts` の `FILMS`。オープニングでみんなが止まる時刻は `PARADE_ARRIVE`、エンディングで1ぴきずつ鳴く間は `ENDING_ACTION_GAP`。ナレーションの長さで変わるので、**先に `npm run voice` と `npm run cries` をしてから描く**。声を作り直して長さが変わったら、映像も描き直す
- 場面ごとの流れとカメラは `experiments/realistic-trex/v3/films.js`、恐竜ごとの動きは `clips.js`（ティラノサウルスは `clip.js` の歩き方とほえ方を、時間だけ変えて使う）、歩き方は `motion.js`。5ひきがそろう映像（オープニング・エンディング・サムネイル）の並び方・カメラは `group.js`
- ティラノサウルスのほえる声は、映像の音に入っている（なき声を低くひびくようにしたもの）。ほかの恐竜のなき声は、`src/scenes/FilmScene.tsx` が重ねる
- リアルな場面の映像がある恐竜では、上の「ほんもの」の映像は、はさまない
- 名前は、恐竜の頭にかからないように左下に出す（`src/components/Telop.tsx` の `corner`）。ふきだしの場所は `src/scenes/FilmScene.tsx` の `BUBBLES`

### 全部作る

GPU のある PC で、`npm run voice` のあとに実行します。Chrome か Edge の窓が開いて、1コマずつ描いていきます。

```sh
npm run film -- --sample   # 場面ごとに 4 コマだけ描いて、全部でかかる時間を見積もる
npm run film               # 全部描いて、音と文字を重ね、書き出す
```

- できるもの：`out/episode1-realistic.mp4`（動画）と `out/episode1-realistic-thumb.png`（サムネイル）。`npm run render` の `out/episode1.mp4` は上書きしない
- 何時間もかかる。とちゅうで止めても、もう一度 `npm run film` とすると、続きから始まる。描いているあいだは PC が自分から眠らないようにするが、ノート PC のふたは閉じない
- だい2わ は `npm run film:2`（先に `npm run voice:2`）。どの場面も、まわしをつけたリアルな映像になり、`out/episode2-realistic.mp4` ができる。オープニング・エンディング・サムネイルは、土俵の上の2ひき（`group.js` の `sumoOpening` など）
- 一部だけ描き直す：`npm run film -- --parts=trex,ending`（書き出しは `npm run render`）。声の長さが変わった場面は、自分で気づいて描き直す。`experiments/` のプログラムを直したときは `--fresh` をつける
- ほかの指定（大きさ・重ねる回数など）は `scripts/draw-film.mjs` のはじめに書いてある

### 1つずつ手で作る

トリケラトプスの場面の例です。ほかの場面は、名前を `trex`・`brachiosaurus`・`stegosaurus`・`pteranodon`・`opening`・`ending`・`thumbnail` に変えます。

1. 体を作る：`node experiments/realistic-trex/v3/build.mjs --dino=triceratops`（ティラノサウルスだけは `--dino` を書かない。`opening`・`ending`・`thumbnail` には、5ひき全部の体がいる）
2. サーバーを動かす：`node experiments/realistic-trex/serve.mjs`
3. ブラウザで開いて、コマを描く：`http://localhost:5178/v3.html?dino=triceratops&film=episode1&scene=forest&clip=1&spp=30&w=1920&h=1080`（`from=` と `to=` で、一部だけ描き直せる）
4. 音をつけてまとめる：`node experiments/realistic-trex/v3/make-film.mjs episode1 triceratops`（`thumbnail` は、絵を `public/film/episode1/thumbnail.jpg` に入れるだけ。文字は `npm run thumbnail` で重ねる）

### 海のは虫類（モササウルス・プレシオサウルス）

海の中を泳ぐ、リアルな動画と写真です（だい3わ にも出てきます。下の「だい3わ（海の中）」）。`npm run film` と同じく、GPU のある PC で実行します。

```sh
npm run sea                        # 2ひきとも。out/realistic-mosasaurus.mp4・out/realistic-plesiosaurus.mp4（8秒ずつ、音つき）
npm run sea -- --dino=mosasaurus   # 1ぴきだけ
npm run sea -- --photo             # 写真。out/realistic-<名前>.png（2560x1440）
```

| どこを変える | ファイル（`experiments/realistic-trex/v3/`） |
| --- | --- |
| 形・色・骨（変えたら `node experiments/realistic-trex/v3/build.mjs --dino=mosasaurus`） | `mosasaurus.mjs`・`plesiosaurus.mjs`（ひれなど、いっしょに使う部品は `marine.mjs`） |
| 泳ぎ方・カメラ・魚の群れの場所 | `sea-clips.js` |
| 海の光・水の色・海底・水面・魚 | `ocean.js`（水の中の見え方は `shaders.js` の `uWater`） |
| 音・写真のカメラ | `scripts/draw-sea.mjs` |

- どちらも恐竜ではなく、海にすんでいた「は虫類」。モササウルスは白亜紀の終わりごろ、プレシオサウルスはジュラ紀のはじめごろで、生きていた時代もちがう（ナレーションを書くときに注意）
- 体の色と、モササウルスのうなり声は想像。背中が黒くおなかが白いのは、モササウルス類の化石に残っていた色素の研究をもとにした

### だい3わ（海の中）

「もぐる → プレシオサウルス → モササウルス → 大きさくらべ → またね」の、およそ1分半の回です。どの場面もリアルな映像で、かわいい絵はありません（映像がまだない所は、青い海の絵に文字だけが出ます）。

```sh
npm run sea:sounds   # BGM と効果音（数秒。全部プログラムで合成。素材サイトのクレジットは要らない）
npm run voice:3      # ナレーション（Irodori-TTS。入れ方は「ナレーション（Irodori-TTS）」）
npm run film:3       # 全部描いて、out/episode3-realistic.mp4 と out/episode3-realistic-thumb.png に書き出す
```

| どこを変える | ファイル |
| --- | --- |
| 題名・大きさくらべの文字（`meet`） | `src/data/episode3.ts` |
| ナレーションの文・話し方の指示 | `src/data/episode3.voice.ts` |
| 場面の時間（見せ場の長さ・口をとじる時刻など） | `src/data/timeline.ts` の `FILMS` |
| 泳ぎ・カメラ・魚・水の音 | `experiments/realistic-trex/v3/sea-films.js` |
| BGM・効果音 | `scripts/generate-sea-sounds.mjs` |
| 大きさくらべの画面 | `src/scenes/MeetScene.tsx` |

- ナレーションは画面に出ない。読みまちがえやすい漢字は、ひらがなかカタカナで書く（「爬虫類」→「ハチュウルイ」）
- なき声は、どちらも想像で作ったもの。映像の音に入っている

## ナレーション（VOICEVOX）

1. [VOICEVOX](https://voicevox.hiroshiba.jp/) を入れて起動する
2. `npm run voice` を実行すると `public/voice/episode1/*.wav` と `durations.json` ができる
   - だい2わ は `npm run voice:2`（`npm run voice -- --episode episode2` と同じ）、だい3わ は `npm run voice:3`。声は回ごとのフォルダ `public/voice/<回>/` に分かれる
   - 話者の一覧：`npm run voice -- --list`
   - 話者と速さは `src/data/<回>.ts` の `voice` に書く（クレジットの文字もここ）
   - ためしに別の声で聞く：`npm run voice -- --speaker 8`
   - 1つだけ作る：`npm run voice -- --only trex-real`（ほかの声はそのまま残る）
3. 各シーンの長さは、声の長さに合わせて自動で変わる（声がないときは文字数から見積もる）

ナレーションの文章を変えたら、もう一度 `npm run voice`（だい2わ は `npm run voice:2`）を実行してください。シーンの時間を確かめるときは `node scripts/print-timeline.mjs episode2`。

`public/voice/`・`public/cries/`・`public/real/`・`public/film/`・`public/bgm/`・`public/se/` は git に入れていません。音声・なき声・「ほんもの」の映像は作り直せますし、BGM・効果音は素材サイトの規約で再配布できないことが多いためです。YouTube に出した回の音声や素材は、書き出した MP4 といっしょに git の外（クラウドドライブなど）に保存しておいてください。

## ナレーション（Irodori-TTS）

だい3わのナレーションは、話し方を言葉で指示できる [Irodori-TTS](https://github.com/Aratako/Irodori-TTS)（MIT ライセンス）で作ります。GPU がなくても動きます（1文1分ほど）。

1. このリポジトリのとなりに入れる（初回だけ。声のモデル約5GBは、最初に使うときに自動で入る）
   ```sh
   git clone https://github.com/Aratako/Irodori-TTS.git
   cd Irodori-TTS
   uv sync --extra cpu    # NVIDIA の GPU があれば --extra cu128
   ```
   ほかの場所に入れたときは、環境変数 `IRODORI_DIR` にその場所を書く
2. `npm run voice:3`（1文だけなら `npm run voice:3 -- --only mosasaurus`）

- 声は `scripts/irodori/voices/` の見本をまねる。見本を変えると、全部の文の声が変わる
- 文の中の `[excited]` などは話し方の指示で、声には出ない。1文に1〜3こくらいがよい
- 読み方が気に入らないときは、`seed` の数を変える（同じ台本でも読み方が変わる）
- 声の長さが変わったら、映像も描き直す（`npm run film:3`）

## BGM・効果音

次のファイルを置くと自動で使われます（ないファイルは鳴らしません）。

| ファイル | 使う場面 |
| --- | --- |
| `public/bgm/bgm.mp3` | ずっと流れる BGM（ナレーション中は小さくなる） |
| `public/se/kira.mp3` | タイトルが出るとき |
| `public/se/pop.mp3` | 名前テロップが出るとき |
| `public/se/stomp.mp3` | トリケラトプスの頭突き、おすもうでぶつかるとき |
| `public/se/munch.mp3` | ブラキオサウルスがもぐもぐ |
| `public/se/swish.mp3` | ステゴサウルスのしっぽ |
| `public/se/flap.mp3` | プテラノドンのはばたき |

ティラノサウルスがほえる声は、なき声（`public/cries/trex.wav`）が受け持ちます。

素材の例：[DOVA-SYNDROME](https://dova-s.jp/)（BGM）、[効果音ラボ](https://soundeffect-lab.info/)（効果音）。どちらも各サイトの利用規約を確認してから使ってください。

## 新しい回を作る

`src/data/episode1.ts` をコピーして、恐竜・ナレーション・色を変え、`src/data/episodes.ts` の `EPISODES` に足します（Studio に回の名前で出てきます）。`package.json` に `render:N` などを足しておくと便利です。

- タイトルの下のひとこと（`opening.subtitle`）、エンディングの大きな文字とひとこと（`ending.title` / `ending.subtitle`）もここに書きます
- 恐竜の `color` と `accent` は、テロップの番号のまる・ひとことの帯・右上の進み具合の色に使います。3D の恐竜の体とおなかの色も、episode1 の色にそろえてあります（変えるときは `scripts/dino3d/<名前>.mjs` の `PAL` も直して `npm run dinos`）
- 「だい 1 わ」の数字は `id`（`episode1` など）からとります

### おすもうの取組（`bout`）

`episode2.ts` のように `bout` を書くと、恐竜の紹介のあとに取組のシーン（`src/scenes/BoutScene.tsx`）が入ります。けがをしない、かわいいおすもうです。

- `east` / `west` は恐竜の id。いまの振り付けは east がティラノサウルス、west がトリケラトプス（west が勝つ）用です
- 場面は「face（はっけよい）→ charge（のこった）→ roar（ほえて押す）→ comeback（押し返す）→ finish（しりもち）→ winner（勝ち）→ friends（なかなおり）」。`lines` に場面ごとのナレーション、`captions` に大きく出す文字を書きます
- 動き（位置・押し合い・しりもち）と土俵の大きさは `src/animation/bout.ts` の `BOUT` と `BEATS`。足がすべらないように、位置の動きから歩きを計算しています（押されて下がるときは後ろ向きに歩く）
- 場面の長さは `src/data/timeline.ts` の `BEAT_FRAMES`。ほえる場面と勝った場面は、なき声のあとにナレーションが始まります
- **リアルな取組**：`public/film/episode2/bout.mp4` があれば、かわいい絵の代わりに使う（作り方は上の「全部作る」）。振り付け・カメラは `experiments/realistic-trex/v3/sumo.js`、土俵と俵は `world.js`（`RING`・`tawara`）、まわしは `trex.js` の `MAWASHI`。場面の時間は、かわいい絵と同じ `timeline.ts` から計算する
- 押し合いのポーズは `lean`（前へ押す / 後ろでこらえる）、しりもちは `sit`（ティラノサウルスだけ。形は `trexRig.ts` の `SIT`）
- 土俵は `src/components/Dohyo.tsx`（3D と同じカメラで地面に描く）
- `bout` がある回のサムネイルは、2ひきが向き合う「VS」の絵になります

デザインの部品：背景 `src/components/Background.tsx`（昼と夕方）、シールふうの文字とラベル `Sticker.tsx`、テロップと進み具合 `Telop.tsx`、アクションのふきだし `ActionBubble.tsx`（文字と位置は `Dino3DScene.tsx` の `STAGES`）。

## YouTube に出す前に

- 概要欄にクレジットを書く：`VOICEVOX:（キャラクター名）`（だい3わは `src/data/episode3.ts` の `credit`）、BGM・効果音のサイト名
- リアルなティラノサウルスが出る動画では、もとにした絵のクレジットも概要欄に書く（CC BY 3.0 の条件）：
  `ティラノサウルスのデザインは "Tyrannosaurus Rex colored" (myfavoritedinosaur.com and LadyofHats, CC BY 3.0) をもとに、3D に作り変えたものです。 https://commons.wikimedia.org/wiki/File:Tyrannosaurus_Rex_colored.png / https://creativecommons.org/licenses/by/3.0/`
- 「子ども向け」に設定する（COPPA の決まり）
- Remotion のライセンス：個人や3人以下の会社は無料。それより大きい会社で使うときは有料
