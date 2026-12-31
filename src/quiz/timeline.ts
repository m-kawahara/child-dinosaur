import type { Cries, DinoKind } from "../data/types.ts";
import type { HostPose, Line, Quiz } from "./types.ts";

/** 声の長さ（秒）と、口の形の移り変わり [[秒, "a" | "i" | "u" | "e" | "o" | ""], ...] */
export type QuizVoices = Record<string, { seconds: number; mouth: [number, string][] }>;

/** from は動画の頭から数えたフレーム */
export type LineCue = { key: string; line: Line; from: number; frames: number; hasVoice: boolean };
export type CryCue = { kind: DinoKind; from: number; frames: number; /** 答えのあと、姿を見せて鳴く */ shown: boolean };
export type PoseCue = { from: number; pose: HostPose };

export type QuestionTiming = {
  from: number;
  /** 次の場面の始まり */
  end: number;
  /** 「だい1もん」の札が消える */
  bannerEnd: number;
  /** しげみが上へうつる */
  toChoices: number;
  /** カードが出るフレーム（choices の順） */
  cards: number[];
  hint?: { from: number; until: number };
  count: number;
  drum: number;
  reveal: number;
};

export type QuizTiming = {
  total: number;
  /** はじめの「だれの こえ？」（つかみ） */
  teaser: { from: number; end: number };
  intro: { from: number; end: number; title: number };
  questions: QuestionTiming[];
  outro: { from: number; end: number };
  lines: LineCue[];
  cries: CryCue[];
  poses: PoseCue[];
};

/** 考える時間（秒）。scripts/generate-quiz-sounds.mjs の think の長さと同じ */
export const COUNT_SECONDS = 5;
/** ドラムロールの長さ（フレーム） */
const DRUM = 50;

const NUMBER_KANA = ["ダイイチ'モン", "ダイニ'モン", "ダイサ'ンモン", "ダイヨ'ンモン", "ダイゴ'モン", "ダイロク'モン", "ダイナナ'モン", "ダイハチ'モン", "ダイキュ'ウモン"];

/** せりふのファイル名と中身（ナレーションの順） */
export const lineKeys = (quiz: Quiz): [string, Line][] => [
  ...quiz.intro.map((l, i): [string, Line] => [`intro-${i}`, l]),
  ...quiz.questions.flatMap((q, n): [string, Line][] => {
    const k = `q${n + 1}`;
    return [
      [`${k}-number`, { text: `だい${n + 1}もん！`, say: `kana:${NUMBER_KANA[n]}`, pose: "cheer" }],
      [`${k}-ask`, q.ask],
      [`${k}-again`, q.again],
      ...q.choose.map((l, i): [string, Line] => [`${k}-choose-${i}`, l]),
      ...(q.hint ? [[`${k}-hint`, q.hint] as [string, Line]] : []),
      [`${k}-think`, q.think],
      [`${k}-drum`, q.drum],
      [`${k}-reveal`, q.reveal],
      ...q.facts.map((l, i): [string, Line] => [`${k}-fact-${i}`, l]),
    ];
  }),
  ...quiz.outro.map((l, i): [string, Line] => [`outro-${i}`, l]),
];

export const buildQuizTimeline = (quiz: Quiz, voices: QuizVoices, cryInfo: Cries, fps: number): QuizTiming => {
  const script = new Map(lineKeys(quiz));
  const lines: LineCue[] = [];
  const cries: CryCue[] = [];
  const poses: PoseCue[] = [];
  let t = 0;
  const pose = (p: HostPose, at = t) => poses.push({ from: at, pose: p });
  /** せりふを言う。gap は言い終わってからの間 */
  const say = (key: string, gap = 6) => {
    const line = script.get(key)!;
    const v = voices[key];
    const frames = Math.ceil((v?.seconds ?? Math.max(1.5, line.say.length * 0.15)) * fps);
    lines.push({ key, line, from: t, frames, hasVoice: v !== undefined });
    pose(line.pose ?? "talk");
    const from = t;
    t += frames + gap;
    return from;
  };
  const cry = (kind: DinoKind, shown: boolean, gap: number) => {
    const frames = Math.round((cryInfo[kind]?.seconds ?? 1.5) * fps);
    if (!shown) pose("listen");
    cries.push({ kind, from: t, frames, shown });
    t += frames + gap;
  };

  // つかみ：いきなり声がする
  const first = quiz.questions[0].answer;
  t = 12;
  cry(first, false, 48);
  const teaser = { from: 0, end: t };

  const intro = { from: t, end: 0, title: 0 };
  t += 12;
  quiz.intro.forEach((_, i) => {
    const at = say(`intro-${i}`, 8);
    if (i === 1) intro.title = at;
  });
  t += 10;
  intro.end = t;

  const questions = quiz.questions.map((q, n): QuestionTiming => {
    const k = `q${n + 1}`;
    const from = t;
    t += 8;
    say(`${k}-number`, 12);
    const bannerEnd = t;
    t += 12;
    say(`${k}-ask`, 8);
    cry(q.answer, false, 22);
    say(`${k}-again`, 8);
    cry(q.answer, false, 18);
    const toChoices = t;
    t += 16;
    const oneByOne = q.choose.length === q.choices.length;
    const chooseFrom = q.choose.map((_, i) => say(`${k}-choose-${i}`, 5));
    const cards = q.choices.map((_, i) => (oneByOne ? chooseFrom[i] : chooseFrom[0] - 8 + i * 7));
    let hint: QuestionTiming["hint"];
    if (q.hint) {
      t += 6;
      const at = say(`${k}-hint`, 10);
      hint = { from: at, until: 0 };
    }
    say(`${k}-think`, 6);
    const count = t;
    pose("think");
    t += COUNT_SECONDS * fps + 14;
    if (hint) hint.until = t;
    say(`${k}-drum`, 0);
    const drum = t - 6;
    t = drum + DRUM;
    const reveal = t;
    pose("cheer");
    t += 14;
    say(`${k}-reveal`, 8);
    cry(q.answer, true, 22);
    q.facts.forEach((_, i) => say(`${k}-fact-${i}`, 10));
    t += 14;
    return { from, end: t, bannerEnd, toChoices, cards, hint, count, drum, reveal };
  });

  const outro = { from: t, end: 0 };
  t += 14;
  // 「ばいばーい」の前に、みんなで鳴く
  quiz.outro.forEach((_, i) => {
    if (i === quiz.outro.length - 1) {
      pose("cheer");
      quiz.questions.forEach((q) => cry(q.answer, true, -Math.round((cryInfo[q.answer]?.seconds ?? 1.5) * fps * 0.35)));
      t += 24;
    }
    say(`outro-${i}`, 10);
  });
  t += 45;
  outro.end = t;
  return { total: t, teaser, intro, questions, outro, lines, cries, poses };
};
