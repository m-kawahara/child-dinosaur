/** かわいい絵（3D と SVG）もある恐竜 */
export type CuteKind = "trex" | "triceratops" | "brachiosaurus" | "stegosaurus" | "pteranodon";
/** 海のは虫類。リアルな映像だけで、かわいい絵はない */
export type SeaKind = "mosasaurus" | "plesiosaurus";
export type DinoKind = CuteKind | SeaKind;
export type DinoAction = "roar" | "headbutt" | "longneck" | "tailswing" | "fly" | "chomp";

export type DinoEntry = {
  id: string;
  kind: DinoKind;
  /** テロップに大きく出す名前（カタカナ） */
  name: string;
  /** 名前の下に小さく出すひとこと */
  fact: string;
  color: string;
  accent: string;
  action: DinoAction;
  narration: string;
  /** あれば、ナレーションのあとに「ほんもの」の映像をはさむ */
  real?: RealClip;
  /**
   * 場面をはじめから終わりまで写した、リアルな映像（public の中の動画。1920x1080、30fps）。
   * あれば、かわいい絵の代わりに使う。ないときは、かわいい場面のまま
   */
  film?: string;
};

/** 紹介の途中にはさむ、本物らしい恐竜の映像 */
export type RealClip = {
  /** public の中の動画（1920x1080、30fps）。ファイルがないときは、はさまない */
  file: string;
  /** 映像の長さ（秒） */
  seconds: number;
  /** 映像の左上に出す文字。\n で行を分ける */
  caption: string;
  /** 文字が出るときに読む文 */
  narration: string;
};

export type VoiceSettings = VoicevoxSettings | IrodoriSettings;

/** Irodori-TTS で作る声（scripts/irodori/）。読み方の台本は src/data/<回>.voice.ts */
export type IrodoriSettings = {
  engine: "irodori";
  /** 声の見本（リポジトリの中の場所）。この声をまねて、全部の文を読む */
  ref: string;
  /** 全体の話し方（日本語の説明文） */
  style: string;
  /** 乱数の種。数を変えると、同じ台本でも読み方が少し変わる。lines の seed で、文ごとにも変えられる */
  seed: number;
  /** 声の長さの倍率（1 がふつう。大きいほどゆっくり） */
  slow?: number;
  credit: string;
};

/** 読み方の台本。キーは VoiceDurations と同じ */
export type VoiceScript = Record<string, { text: string; seed?: number }>;

export type VoicevoxSettings = {
  engine?: undefined;
  /** VOICEVOX の話者ID（`npm run voice -- --list` で一覧） */
  speaker: number;
  /** 話す速さ（1 が普通） */
  speed: number;
  /** YouTube の概要欄に書くクレジット */
  credit: string;
};

/**
 * おすもうの取組の場面（この順に進む）。
 * face: 向き合う / charge: ぶつかって押し合う / roar: east がほえて west が下がる / comeback: west が押し返す /
 * finish: east が土俵の外でしりもち / winner: west が勝って鳴く / friends: なかなおり
 * （並び順は timeline.ts の BOUT_BEATS）
 */
export type BoutBeat = "face" | "charge" | "roar" | "comeback" | "finish" | "winner" | "friends";

/** おすもうの取組。east（左から来る）は trex、west（右から来て勝つ）は triceratops の振り付け */
export type Bout = {
  /** 恐竜の id（dinos の中のもの） */
  east: string;
  west: string;
  /** 場面ごとのナレーション */
  lines: Record<BoutBeat, string>;
  /** 場面ごとに画面に大きく出す文字 */
  captions?: Partial<Record<BoutBeat, string>>;
  /** 取組をはじめから終わりまで写した、リアルな映像（恐竜の film と同じきまり。ないときは、かわいい絵の取組） */
  film?: string;
};

/** 大きさくらべの場面。labels は、恐竜ごとに出す文字と場所（画面の左上から、1920x1080 の px） */
export type Meet = { narration: string; title: string; film: string; labels: { text: string; color: string; left: number; top: number }[] };

export type Episode = {
  id: string;
  title: string;
  voice: VoiceSettings;
  /** subtitle はタイトルの下に小さく出すひとこと。film は、恐竜がみんなそろうリアルな映像（ending も同じ。恐竜の film と同じきまり） */
  opening: { narration: string; subtitle?: string; film?: string };
  dinos: DinoEntry[];
  /** あれば、恐竜の紹介のあとに取組をする */
  bout?: Bout;
  /** あれば、紹介のあとに、みんながならんで大きさをくらべる場面が入る（リアルな映像だけ） */
  meet?: Meet;
  /** この回だけの BGM と効果音（public の中の場所）。書かなければ、いつもの音（src/audio.ts） */
  bgm?: string;
  se?: { title?: string; pop?: string };
  /** title は大きく出す文字、subtitle はその下のひとこと */
  ending: { narration: string; title?: string; subtitle?: string; film?: string };
  /** リアルなサムネイルの絵（public の中の画像）。ないときは、かわいい絵のサムネイル */
  thumbnail?: string;
};

/** voice/<回>/durations.json のキー（"opening" / 恐竜の id / "<恐竜の id>-real" / "bout-<場面>" / "meet" / "ending"） */
export type VoiceDurations = Record<string, number>;

/** 取組の中の1場面。from と voiceStart はシーンの頭から数える */
export type BeatTiming = {
  beat: BoutBeat;
  from: number;
  duration: number;
  voiceStart: number;
  voiceFrames: number;
  hasVoice: boolean;
};

/** 「ほんもの」の映像の時間。from と voiceStart はシーンの頭から数える */
export type RealTiming = {
  from: number;
  duration: number;
  voiceStart: number;
  voiceFrames: number;
  hasVoice: boolean;
};

/** リアルな映像の場面で、恐竜が見せ場の動きをする時間。from はシーンの頭から、cry と hits は from から数える */
export type FilmAct = {
  from: number;
  length: number;
  /** なき声を始めるフレーム */
  cry: number;
  /** ふきだしと効果音を出すフレーム（頭つきが当たるところなど） */
  hits: number[];
};

/** リアルな映像の場面の時間。映像はこの時間に合わせて描く */
export type FilmTiming = {
  /** 恐竜が立ち止まるフレーム */
  enter: number;
  acts: [FilmAct, FilmAct];
  /** 恐竜が去りはじめるフレーム */
  exitStart: number;
};

/** 恐竜がみんなそろう、リアルな映像の時間（オープニングとエンディング） */
export type GroupTiming = {
  /** 歩いてきて、みんなが止まるフレーム（はじめから止まっているなら 0） */
  arrive: number;
  /** 1ぴきずつ、自分の動きをして鳴きはじめるフレーム */
  acts: { id: string; from: number }[];
  /** なき声があるか */
  cries: boolean;
};

export type SceneTiming = {
  key: string;
  from: number;
  duration: number;
  /** ナレーションが始まるシーン内のフレーム */
  voiceStart: number;
  voiceFrames: number;
  hasVoice: boolean;
  /** 取組のシーン（key が "bout"）だけ。ナレーションは場面ごとにある */
  beats?: BeatTiming[];
  /** 取組のシーンで、リアルな映像を使うとき true */
  boutFilm?: boolean;
  /** 途中に「ほんもの」の映像をはさむシーンだけ（duration は映像のぶんも入れた長さ） */
  real?: RealTiming;
  /** リアルな映像を使うシーンだけ */
  film?: FilmTiming;
  /** リアルな映像を使う、オープニングとエンディングだけ */
  group?: GroupTiming;
};

/** なき声（cries/cries.json）。seconds は声の長さ、mouth は口の開き（0〜1）の折れ線 [[秒, 開き], ...] */
export type CryInfo = { seconds: number; mouth: [number, number][] };
export type Cries = Partial<Record<DinoKind, CryInfo>>;

export type AudioAvailability = {
  bgm: boolean;
  se: Record<string, boolean>;
  /** npm run cries で作ったなき声（作っていなければ空） */
  cries: Cries;
};
