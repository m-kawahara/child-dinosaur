import type { BeatTiming, BoutBeat, Cries, DinoAction, DinoEntry, DinoKind, Episode, FilmAct, GroupTiming, SceneTiming, SeaKind, VoiceDurations } from "./types";

/** 海のは虫類（リアルな映像だけで、かわいい絵はない） */
const SEA_KINDS: DinoKind[] = ["mosasaurus", "plesiosaurus"] satisfies SeaKind[];
/** 海の中の回か（だい3わ）。映像がまだない所は、かわいい絵の代わりに、海の絵になる */
export const isSeaEpisode = (episode: Episode) => episode.dinos.every((d) => SEA_KINDS.includes(d.kind));

export const ENTER_FRAMES = 75;
export const EXIT_FRAMES = 60;
export const ACTION_DELAY = 10;

/** アクションの長さ（フレーム） */
export const ACTION_FRAMES: Record<DinoAction, number> = {
  roar: 60,
  headbutt: 70,
  longneck: 120,
  tailswing: 80,
  fly: 110,
  chomp: 60,
};

/** なき声のあと、ナレーションを始めるまでの間 */
const CRY_GAP = 8;
/** ナレーションのあとの2回目のアクションを、ナレーションが終わってから始めるための余白 */
const ENCORE_GAP = 15;
/** エンディングで、恐竜が順番にアクションする間 */
export const ENDING_ACTION_GAP = 45;

/** エンディングで、最初の恐竜がアクションを始めるフレーム。なき声があるときは、ナレーションが終わってから（声がまだなくても、その長さのぶん待つ） */
export const endingFirstAction = (timing: SceneTiming, withCries: boolean) =>
  withCries ? timing.voiceStart + timing.voiceFrames + 10 : 30;

// 3D の恐竜は本物らしい歩幅で歩くので、出入りに時間をかける（速くすると足がすべる）
const STAGE_FRAMES_3D: Partial<Record<DinoKind, { enter: number; exit: number }>> = {
  trex: { enter: 175, exit: 210 }, // ゆっくり大きな歩幅で歩くので長め
  triceratops: { enter: 150, exit: 145 },
  stegosaurus: { enter: 170, exit: 150 },
  brachiosaurus: { enter: 185, exit: 185 },
};

export const stageFrames = (dino: Pick<DinoEntry, "kind">) => STAGE_FRAMES_3D[dino.kind] ?? { enter: ENTER_FRAMES, exit: EXIT_FRAMES };
const HOLD_AFTER_VOICE = 25;

/**
 * リアルな映像の場面の長さ（フレーム）。enter は出てきて止まるまで、exit は去りはじめてから終わりまで。
 * acts はナレーションの前とあとの、見せ場の動き。動きの中身は experiments/realistic-trex/v3/films.js
 */
const FILMS: Partial<Record<DinoKind, { enter: number; exit: number; acts: [Omit<FilmAct, "from">, Omit<FilmAct, "from">] }>> = {
  trex: {
    enter: 180,
    exit: 150,
    acts: [
      { length: 64, cry: 14, hits: [14] }, // 息をすって、ほえる
      { length: 92, cry: 22, hits: [22] }, // もういちど、ほえる
    ],
  },
  triceratops: {
    enter: 180,
    exit: 150,
    acts: [
      { length: 60, cry: 0, hits: [18] }, // 鼻をならして、1回つき上げる
      { length: 130, cry: 50, hits: [62, 96] }, // 前足で土をかいて、2回つき上げる
    ],
  },
  brachiosaurus: {
    enter: 190,
    exit: 170,
    acts: [
      { length: 70, cry: 8, hits: [] }, // 首を上げて鳴く。葉は、ナレーションのあいだに食べはじめる
      { length: 140, cry: 72, hits: [4] }, // むしゃむしゃ食べて、もういちど鳴く
    ],
  },
  stegosaurus: {
    enter: 180,
    exit: 150,
    acts: [
      { length: 70, cry: 0, hits: [30] }, // しっぽを大きくふる
      { length: 126, cry: 6, hits: [32, 70] }, // もういちど、何回もふる
    ],
  },
  pteranodon: {
    enter: 120,
    exit: 140,
    acts: [
      { length: 40, cry: 8, hits: [] }, // 大きく曲がりながら鳴く
      { length: 76, cry: 30, hits: [58] }, // 急降下して、カメラのすぐ上を通りすぎる
    ],
  },
  // 海の2ひきは止まらない。enter は、近くまで泳いでくるまで。動きの中身は sea-films.js
  plesiosaurus: {
    enter: 110,
    exit: 80,
    acts: [
      { length: 45, cry: 8, hits: [] }, // こちらを見て、小さく鳴く
      { length: 100, cry: 200, hits: [66] }, // 魚の群れに首をのばして、パクッ（ここでは鳴かない）
    ],
  },
  mosasaurus: {
    enter: 120,
    exit: 85,
    acts: [
      { length: 80, cry: 14, hits: [18] }, // 大きく口を開けて、うなる
      { length: 96, cry: 24, hits: [74] }, // 正面から、口を開けてせまってくる
    ],
  },
};

/** 「ほんもの」の映像の、まるい窓がひらく・とじる長さ。このあいだは、かわいい場面も見えて動いている */
export const REAL_WIPE = 12;
/** ナレーションが終わってから、「ほんもの」の窓がひらくまでの間 */
const REAL_GAP = 6;
/** 「ほんもの」の映像が始まってから、声を始めるまで。左上の文字が出るのと同じころに聞こえる */
const REAL_VOICE_DELAY = REAL_WIPE;
export const realVoiceKey = (dinoId: string) => `${dinoId}-real`;

/** なき声がリアルな映像の音に入っている恐竜（リアルなすがたに合わせて、低くひびく声にしてある） */
export const CRY_IN_FILM: DinoKind[] = ["trex", ...SEA_KINDS];

/** その回で使う映像のファイル（public の中の場所） */
export const clipFilesOf = (episode: Episode): string[] =>
  [episode.opening.film, ...episode.dinos.flatMap((d) => [d.real?.file, d.film]), episode.bout?.film, episode.meet?.film, episode.ending.film].filter((f) => f !== undefined);
/** オープニングで、恐竜がみんな止まるまでの長さ（シーンの長さに対する割合） */
export const PARADE_ARRIVE = 0.72;

// 音声がまだ無いときは文字数から長さを見積もる（子ども向けのゆっくりめ）
const estimateSeconds = (text: string) => Math.max(2.5, text.replace(/\s/g, "").length * 0.17);

/** clips は、public にある「ほんもの」の映像と、リアルな場面の映像のファイル */
export const buildTimeline = (episode: Episode, durations: VoiceDurations, fps: number, cries: Cries = {}, clips: string[] = []) => {
  const voice = (key: string, text: string) => {
    const seconds = durations[key];
    return {
      hasVoice: seconds !== undefined,
      voiceFrames: Math.ceil((seconds ?? estimateSeconds(text)) * fps),
    };
  };

  const scenes: SceneTiming[] = [];
  let cursor = 0;
  const push = (key: string, voiceStart: number, v: ReturnType<typeof voice>, duration: number) => {
    scenes.push({ key, from: cursor, duration, voiceStart, ...v });
    cursor += duration;
    return scenes[scenes.length - 1];
  };
  /** リアルな映像があるときだけ、その時間をつける */
  const addGroup = (scene: SceneTiming, film: string | undefined, group: GroupTiming) => {
    if (film && clips.includes(film)) scene.group = group;
  };

  const op = voice("opening", episode.opening.narration);
  const opening = push("opening", 20, op, Math.max(5 * fps, 20 + op.voiceFrames + fps));
  addGroup(opening, episode.opening.film, { arrive: Math.round(opening.duration * PARADE_ARRIVE), acts: [], cries: false });

  for (const dino of episode.dinos) {
    const v = voice(dino.id, dino.narration);
    const film = dino.film && clips.includes(dino.film) ? FILMS[dino.kind] : undefined;
    if (film) {
      const [first, last] = film.acts;
      const act = film.enter + ACTION_DELAY;
      const voiceStart = act + first.length + CRY_GAP;
      const encoreFrom = voiceStart + Math.max(v.voiceFrames, 4 * fps) + HOLD_AFTER_VOICE;
      const exitStart = encoreFrom + last.length;
      push(dino.id, voiceStart, v, exitStart + film.exit);
      scenes[scenes.length - 1].film = { enter: film.enter, acts: [{ ...first, from: act }, { ...last, from: encoreFrom }], exitStart };
      continue;
    }
    const { enter, exit } = stageFrames(dino);
    // なき声があるときは「止まって鳴く → ナレーション → もう1回アクションして鳴く」。声がナレーションに重ならないように
    const cry = cries[dino.kind];
    const cryLead = cry ? ACTION_DELAY + Math.ceil(cry.seconds * fps) + CRY_GAP : 0;
    const encore = cry ? ACTION_FRAMES[dino.action] + ENCORE_GAP : 0;
    const talk = Math.max(v.voiceFrames, 4 * fps);
    const stand = cryLead + talk + HOLD_AFTER_VOICE + encore;
    // 「ほんもの」の映像は、ナレーションと2回目のアクションの間にはさむ。シーンは映像の長さだけのびる
    const clip = dino.real && clips.includes(dino.real.file) ? dino.real : undefined;
    const realFrom = enter + cryLead + talk + REAL_GAP;
    const real = clip && {
      from: realFrom,
      duration: Math.round(clip.seconds * fps),
      voiceStart: realFrom + REAL_VOICE_DELAY,
      ...voice(realVoiceKey(dino.id), clip.narration),
    };
    push(dino.id, enter + cryLead, v, enter + stand + exit + (real?.duration ?? 0));
    if (real) scenes[scenes.length - 1].real = real;
  }

  if (episode.bout) {
    const beats = boutBeats(episode, fps, cries, voice);
    const total = beats.reduce((n, b) => n + b.duration, 0);
    push("bout", 0, { hasVoice: false, voiceFrames: 0 }, total);
    scenes[scenes.length - 1].beats = beats;
    if (episode.bout.film && clips.includes(episode.bout.film)) scenes[scenes.length - 1].boutFilm = true;
  }

  if (episode.meet) {
    const v = voice("meet", episode.meet.narration);
    const meet = push("meet", 24, v, Math.max(6 * fps, 24 + v.voiceFrames + fps));
    addGroup(meet, episode.meet.film, { arrive: 0, acts: [], cries: false });
  }

  // エンディング：なき声があるときは、ナレーションのあとに1ぴきずつ鳴く時間をとる
  const ed = voice("ending", episode.ending.narration);
  const criers = episode.dinos.filter((d) => cries[d.kind] || SEA_KINDS.includes(d.kind)).length;
  const goodbye = criers > 0 ? 10 + criers * ENDING_ACTION_GAP + fps : 2 * fps;
  const ending = push("ending", 20, ed, Math.max(6 * fps, 20 + ed.voiceFrames + goodbye));
  const first = endingFirstAction(ending, criers > 0);
  addGroup(ending, episode.ending.film, { arrive: 0, acts: episode.dinos.map((d, i) => ({ id: d.id, from: first + i * ENDING_ACTION_GAP })), cries: criers > 0 });

  return { scenes, total: cursor };
};

/** 取組の場面の順番 */
export const BOUT_BEATS: BoutBeat[] = ["face", "charge", "roar", "comeback", "finish", "winner", "friends"];
export const boutVoiceKey = (beat: BoutBeat) => `bout-${beat}`;

/**
 * 取組の場面ごとの時間（フレーム）。lead は動きを見せてからナレーションを始めるまで、
 * min は場面の最低の長さ（動きが終わるまで）、tail はナレーションのあとの余白。
 * roar と winner の lead は、なき声があればその長さにする（声がナレーションに重ならないように）
 */
export const BEAT_FRAMES: Record<BoutBeat, { lead: number; min: number; tail: number }> = {
  face: { lead: 30, min: 210, tail: 20 },
  charge: { lead: 22, min: 140, tail: 15 },
  roar: { lead: ACTION_FRAMES.roar, min: 150, tail: 25 },
  comeback: { lead: 15, min: 115, tail: 15 },
  finish: { lead: 55, min: 120, tail: 20 },
  winner: { lead: 45, min: 100, tail: 25 },
  friends: { lead: 20, min: 175, tail: 30 },
};

/** なき声のある場面で、なき声を始めるフレーム（場面の頭から） */
export const BOUT_CRY_DELAY = ACTION_DELAY;

/** 場面ごとの「なき声 → ナレーション」の前置き */
export const beatLead = (beat: BoutBeat, cryKind: DinoKind | undefined, cries: Cries, fps: number) => {
  const cry = cryKind ? cries[cryKind] : undefined;
  const base = BEAT_FRAMES[beat].lead;
  return cry ? Math.max(base, BOUT_CRY_DELAY + Math.ceil(cry.seconds * fps) + CRY_GAP) : base;
};

/** その場面で鳴く恐竜（east はほえる場面、west は勝った場面） */
export const beatCrier = (episode: Episode, beat: BoutBeat): DinoKind | undefined => {
  const id = beat === "roar" ? episode.bout?.east : beat === "winner" ? episode.bout?.west : undefined;
  return episode.dinos.find((d) => d.id === id)?.kind;
};

const boutBeats = (
  episode: Episode,
  fps: number,
  cries: Cries,
  voice: (key: string, text: string) => { hasVoice: boolean; voiceFrames: number },
): BeatTiming[] => {
  const bout = episode.bout!;
  let from = 0;
  return BOUT_BEATS.map((beat) => {
    const v = voice(boutVoiceKey(beat), bout.lines[beat]);
    const lead = beatLead(beat, beatCrier(episode, beat), cries, fps);
    const { min, tail } = BEAT_FRAMES[beat];
    const duration = Math.max(min, lead + v.voiceFrames + tail);
    const timing: BeatTiming = { beat, from, duration, voiceStart: from + lead, ...v };
    from += duration;
    return timing;
  });
};
