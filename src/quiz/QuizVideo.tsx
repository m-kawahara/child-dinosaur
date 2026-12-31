import React from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, random, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { INK } from "../components/Background";
import { fontFamily } from "../components/font";
import { Pill, StickerText, TITLE_COLORS } from "../components/Sticker";
import { episode1 } from "../data/episode1";
import type { DinoKind } from "../data/types";
import { Host } from "./Host";
import { COUNT_SECONDS, type CryCue, type QuestionTiming, type QuizTiming, type QuizVoices } from "./timeline";
import type { Question, Quiz } from "./types";

export type QuizProps = { quiz: Quiz; timing: QuizTiming; voices: QuizVoices };

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = { ...clamp, easing: Easing.inOut(Easing.cubic) };
const infoOf = (kind: DinoKind) => episode1.dinos.find((d) => d.kind === kind)!;

/** しげみのまんなか（scripts/draw-quiz-forest.mjs の絵の中の場所） */
const THICKET = { x: 1130, y: 590 };

const VOICE_VOLUME = 1.3;
const CRY_VOLUME = 0.55;
const BGM = { normal: 0.2, voice: 0.085, off: 0 };

/** 「だい1わ」のリアルな恐竜の映像。cry は、映像の中で鳴きはじめるフレーム */
const film = (name: string) => staticFile(`film/episode1/${name}.mp4`);
const FILM_CRY: Record<DinoKind, number> = { trex: 204, triceratops: 190, brachiosaurus: 208, stegosaurus: 190, pteranodon: 138 };
/** 映像の音（足音と森の音）の大きさ */
const FILM_VOLUME = 0.5;
/** ティラノサウルスの声は、もう映像の音に入っている */
const CRY_IN_FILM: DinoKind[] = ["trex"];
/** 夕方の映像を、おわりの場面の長さに合わせてゆっくり流す。ティラノサウルスが口をあける所が、みんなで鳴く所に合う */
const ENDING = { rate: 0.7, roar: 258 };

/** ゆれているしげみの絵（1つおき）と、1まいを見せるフレーム数 */
const SHAKE = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const forest = (i: number) => staticFile(`quiz/forest/${String(i).padStart(2, "0")}.jpg`);

/** 恐竜がかくれている森。shake は、ゆれはじめてからのフレーム（ゆれていないときは undefined） */
const Forest: React.FC<{ zoom: number; shake?: number }> = ({ zoom, shake }) => {
  const mask = "radial-gradient(ellipse 41% 34% at 58.5% 56%, #000 68%, transparent 100%)";
  const jolt = shake === undefined ? 0 : 3;
  return (
    <AbsoluteFill style={{ transform: `translate(${Math.sin((shake ?? 0) * 1.9) * jolt}px, ${Math.cos((shake ?? 0) * 2.3) * jolt}px) scale(${zoom + 0.01})`, transformOrigin: `${THICKET.x}px ${THICKET.y}px` }}>
      <Img src={forest(0)} style={{ position: "absolute", width: 1920, height: 1080 }} />
      {shake === undefined ? null : <Img src={forest(SHAKE[Math.floor(shake / 2) % SHAKE.length])} style={{ position: "absolute", width: 1920, height: 1080, maskImage: mask, WebkitMaskImage: mask }} />}
    </AbsoluteFill>
  );
};

/** しげみから広がる、声のわっか */
const Waves: React.FC<{ t: number }> = ({ t }) => (
  <svg viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
    {[0, 1, 2, 3].map((i) => {
      const p = ((t + i * 9) % 36) / 36;
      return p * 36 > t ? null : <ellipse key={i} cx={THICKET.x} cy={THICKET.y} rx={150 + p * 640} ry={90 + p * 400} fill="none" stroke="#fff" strokeWidth={16 * (1 - p) + 2} opacity={0.85 * (1 - p)} />;
    })}
  </svg>
);

/** しげみの上の「？」 */
const Hatena: React.FC<{ frame: number; from: number; big: boolean }> = ({ frame, from, big }) => (
  <div style={{ position: "absolute", left: THICKET.x - 200, width: 400, top: 380 + Math.sin(frame * 0.1) * 10, transform: `scale(${big ? 1.12 + 0.05 * Math.sin(frame * 1.2) : 1})` }}>
    <StickerText text="？" size={300} delay={from} sink={0} colors={["#ffd95a"]} />
  </div>
);

const Confetti: React.FC<{ t: number; seed: string }> = ({ t, seed }) =>
  t < 0 || t > 100 ? null : (
    <AbsoluteFill>
      {Array.from({ length: 70 }, (_, i) => {
        const r = (k: string) => random(`${seed}-${i}-${k}`);
        const y = -60 + (t - r("d") * 25) * (11 + r("v") * 7);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: r("x") * 1920 + Math.sin(t * 0.12 + i) * 24,
              top: y,
              width: 22,
              height: 30,
              borderRadius: 6,
              border: `4px solid ${INK}`,
              background: TITLE_COLORS[i % TITLE_COLORS.length],
              transform: `rotate(${t * (4 + r("r") * 8) + i * 40}deg) scaleY(${0.4 + 0.6 * Math.abs(Math.cos(t * 0.16 + i))})`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );

const Clock: React.FC<{ t: number; fps: number; small: boolean }> = ({ t, fps, small }) => {
  const left = COUNT_SECONDS - t / fps;
  const n = Math.max(1, Math.ceil(left));
  const beat = (t % fps) / fps;
  const R = 104;
  const around = 2 * Math.PI * R;
  return (
    <svg viewBox="-150 -150 300 300" width={300} height={300} style={{ position: "absolute", left: small ? 1590 : 1560, top: small ? 640 : 104, transform: `scale(${(small ? 1 : 0.94) + 0.1 * Math.exp(-beat * 6)})` }}>
      <circle r={134} fill="#fff" stroke={INK} strokeWidth={9} />
      <circle r={R} fill="none" stroke="#eee6d6" strokeWidth={26} />
      <circle r={R} fill="none" stroke={n <= 2 ? "#ff5a5a" : "#5cc46b"} strokeWidth={26} strokeDasharray={`${around * Math.max(0, left / COUNT_SECONDS)} ${around}`} transform="rotate(-90)" />
      <text textAnchor="middle" y={44} fontSize={126} fontWeight={800} fill={INK} fontFamily={fontFamily}>
        {n}
      </text>
    </svg>
  );
};

const Card: React.FC<{ kind: DinoKind; number: number; w: number; scale: number; bounce: number }> = ({ kind, number, w, scale, bounce }) => {
  const pic = w - 16;
  return (
    <div style={{ width: w, transform: `translateY(${-bounce * 16}px) scale(${scale})`, background: "#fff", border: `8px solid ${INK}`, borderRadius: 40, boxShadow: `0 12px 0 ${INK}`, position: "relative", overflow: "hidden", boxSizing: "border-box", fontFamily, fontWeight: 800, color: INK, textAlign: "center" }}>
      <Img src={staticFile(`quiz/cards/${kind}.jpg`)} style={{ display: "block", width: pic, height: pic * 0.75, borderBottom: `7px solid ${INK}` }} />
      <div style={{ position: "absolute", left: 12, top: 12, width: 66, height: 66, boxSizing: "border-box", borderRadius: "50%", border: `6px solid ${INK}`, background: TITLE_COLORS[(number - 1) % TITLE_COLORS.length], color: "#fff", fontSize: 40, lineHeight: "50px", WebkitTextStroke: `8px ${INK}`, paintOrder: "stroke fill" }}>{number}</div>
      <div style={{ padding: "10px 0 16px", fontSize: Math.min(48, (w - 30) / 8.2), lineHeight: 1.25, whiteSpace: "nowrap" }}>{infoOf(kind).name}</div>
    </div>
  );
};

const QuestionScene: React.FC<{ q: Question; t: QuestionTiming; n: number; props: QuizProps; cry?: CryCue }> = ({ q, t, n, props, cry }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const drumming = frame >= t.drum && frame < t.reveal;
  const count = frame - t.count;
  const answer = infoOf(q.answer);
  const shown = props.timing.cries.find((c) => c.shown && c.from >= t.reveal)!;
  const fact = props.timing.lines.find((l) => l.key === `q${n + 1}-fact-0`)?.from ?? t.end;
  // 答えの映像。鳴く所を声に合わせて流しはじめ、film を書いたまめちしきで、その所へ切りかえる
  const shots = [
    { from: t.reveal, film: FILM_CRY[q.answer] - (shown.from - t.reveal) },
    ...q.facts.flatMap((f, i) => (f.film === undefined ? [] : [{ from: (props.timing.lines.find((l) => l.key === `q${n + 1}-fact-${i}`)?.from ?? t.end) - 4, film: f.film }])),
  ];
  // カードのあいだは森を暗くして、ドラムロールで、しげみに近よる
  const cards = interpolate(frame, [t.toChoices, t.toChoices + 14], [0, 1], ease) * interpolate(frame, [t.drum - 4, t.drum + 10], [1, 0], ease);
  const zoom = 1 + 0.05 * interpolate(frame, [t.from, t.toChoices], [0, 1], clamp) * (1 - cards) + 0.16 * interpolate(frame, [t.drum, t.reveal], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
  const listening = cry !== undefined && !cry.shown;
  const shake = drumming ? frame - t.drum : listening ? frame - cry.from : undefined;
  const wipe = interpolate(frame, [t.reveal, t.reveal + 11], [60, 1500], { ...clamp, easing: Easing.in(Easing.quad) });

  const many = q.choices.length > 3;
  const cw = many ? 340 : q.choices.length === 3 ? 446 : 580;
  const gap = many ? 24 : 26;
  const rows = many ? [q.choices.slice(0, 3), q.choices.slice(3)] : [q.choices];
  return (
    <>
      {frame < t.reveal + 12 ? <Forest zoom={zoom} shake={shake} /> : null}
      {listening ? <Waves t={frame - cry.from} /> : null}
      {frame >= t.bannerEnd && frame < t.toChoices + 6 ? <Hatena frame={frame} from={t.bannerEnd + 8} big={listening} /> : null}
      {drumming ? <Hatena frame={frame} from={t.drum + 2} big /> : null}
      <AbsoluteFill style={{ background: "#0d2a1c", opacity: 0.45 * cards }} />

      {frame >= t.reveal ? (
        <>
          <AbsoluteFill style={{ clipPath: `circle(${wipe + 60}px at ${THICKET.x}px ${THICKET.y}px)`, background: "#fff3a8" }} />
          <AbsoluteFill style={{ clipPath: wipe < 1500 ? `circle(${wipe}px at ${THICKET.x}px ${THICKET.y}px)` : undefined }}>
            {shots.map((s, i) => (
              <Sequence key={s.from} from={s.from} durationInFrames={(shots[i + 1]?.from ?? t.end + 1) - s.from} layout="none">
                <OffthreadVideo src={film(q.answer)} startFrom={s.film} volume={FILM_VOLUME} style={{ width: 1920, height: 1080 }} />
              </Sequence>
            ))}
          </AbsoluteFill>
        </>
      ) : null}

      {frame >= t.toChoices && frame < t.drum + 14 ? (
        <div style={{ position: "absolute", left: 490, width: 1410, top: many ? 238 : q.choices.length === 3 ? 440 : 412, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
          {rows.map((row, r) => (
            <div key={r} style={{ display: "flex", gap }}>
              {row.map((kind) => {
                const i = q.choices.indexOf(kind);
                const show = spring({ frame: frame - t.cards[i], fps, config: { damping: 11, stiffness: 160 } });
                const hide = interpolate(frame, [t.drum - 4, t.drum + 8], [1, 0], clamp);
                // 考えているあいだ、順番にぴょこぴょこする
                const bounce = count >= 0 && frame < t.drum ? Math.max(0, Math.sin(((count - i * 6) / fps) * Math.PI * 2)) * 0.8 : 0;
                return <Card key={kind} kind={kind} number={i + 1} w={cw} scale={frame < t.cards[i] ? 0 : show * hide} bounce={bounce} />;
              })}
            </div>
          ))}
        </div>
      ) : null}
      {count >= 0 && count < COUNT_SECONDS * fps ? <Clock t={count} fps={fps} small={many} /> : null}
      {t.hint && q.hint && frame >= t.hint.from && frame < t.hint.until ? (
        <div style={{ position: "absolute", left: many ? 30 : 516, top: many ? 150 : 170, width: many ? 410 : 460, transform: `rotate(-4deg) scale(${spring({ frame: frame - t.hint.from, fps, config: { damping: 11, stiffness: 160 } })})`, background: "#ffd95a", border: `8px solid ${INK}`, borderRadius: 36, boxShadow: `0 10px 0 ${INK}`, padding: "12px 20px 20px", textAlign: "center", fontFamily, fontWeight: 800, color: INK }}>
          <div style={{ fontSize: 38, color: "#c43d2c" }}>ヒント</div>
          <div style={{ fontSize: 48, lineHeight: 1.25, wordBreak: "keep-all", textWrap: "balance" }}>{q.hint.text.replace(/^ヒント！\s*/, "")}</div>
        </div>
      ) : null}

      {/* 名前は、まめちしきが始まったら上の札にして、恐竜にかぶらないようにする */}
      {frame >= t.reveal + 10 && frame < fact ? (
        <div style={{ position: "absolute", left: 400, width: 1510, bottom: 100, opacity: interpolate(frame, [fact - 8, fact], [1, 0], clamp) }}>
          <StickerText text={answer.name} size={142} delay={t.reveal + 12} sink={0} colors={["#ffffff", "#ffd95a"]} />
        </div>
      ) : null}
      {frame >= fact - 4 ? (
        <div style={{ position: "absolute", left: 420, top: 36 }}>
          <Pill size={54} delay={fact - 4}>
            {answer.name}
          </Pill>
        </div>
      ) : null}
      <Confetti t={frame - t.reveal} seed={`q${n}`} />
      <Status n={n} total={props.quiz.questions.length} solved={frame >= t.reveal} />
    </>
  );
};

/** 左上に「だい○もん」、右上に、できた問題の数 */
const Status: React.FC<{ n: number; total: number; solved: boolean }> = ({ n, total, solved }) => (
  <>
    <div style={{ position: "absolute", left: 44, top: 36 }}>
      <Pill size={54} rotate={-3} background="#ff7b54" color="#fff" style={{ WebkitTextStroke: `10px ${INK}`, paintOrder: "stroke fill" }}>
        だい{n + 1}もん
      </Pill>
    </div>
    <div style={{ position: "absolute", right: 40, top: 32, display: "flex", gap: 12 }}>
      {Array.from({ length: total }, (_, i) => {
        const done = i < n || (i === n && solved);
        return (
          <svg key={i} viewBox="0 0 40 48" width={56} height={67} style={{ transform: `scale(${i === n ? 1.12 : 1})` }}>
            <path d="M20 3C32 3 37 20 37 29A17 17 0 0 1 3 29C3 20 8 3 20 3Z" fill={done ? TITLE_COLORS[i] : "#fff"} stroke={INK} strokeWidth={4} />
            {done ? <path d="M11 27l7 7 12-14" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" /> : <g fill="#ffd9a0"><circle cx={14} cy={20} r={4} /><circle cx={26} cy={29} r={5} /><circle cx={14} cy={36} r={3} /></g>}
          </svg>
        );
      })}
    </div>
  </>
);

/** 「だい○もん！」の札。まるく広がって画面をおおい、まるくすぼまって消える */
const Banner: React.FC<{ n: number; t: QuestionTiming }> = ({ n, t }) => {
  const frame = useCurrentFrame();
  const from = t.from - 10;
  if (frame < from || frame > t.bannerEnd + 12) return null;
  const r = interpolate(frame, [from, t.from, t.bannerEnd, t.bannerEnd + 12], [0, 1150, 1150, 0], clamp);
  return (
    <AbsoluteFill style={{ background: "#ffd95a", clipPath: `circle(${r}px at 960px 540px)` }}>
      <svg viewBox="0 0 1920 1080">
        <g transform={`translate(960 540) rotate(${frame * 0.5})`} fill="#fff" opacity={0.5}>
          {Array.from({ length: 16 }, (_, i) => (
            <polygon key={i} points="0,0 1300,-128 1300,128" transform={`rotate(${i * 22.5})`} />
          ))}
        </g>
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: 350 }}>
        <StickerText text={`だい${n + 1}もん！`} size={290} delay={t.from - 2} />
      </div>
    </AbsoluteFill>
  );
};

/** 字幕の文字の大きさ。長いせりふは、右にはみ出さないように小さくする */
const subtitleSize = (text: string) => Math.min(48, 1300 / [...text].reduce((w, c) => w + (c === " " ? 0.3 : c < "\u007f" ? 0.5 : 1), 0));

const Subtitle: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", left: 470, width: 1440, bottom: 28, display: "flex", justifyContent: "center" }}>
    <div style={{ fontFamily, fontWeight: 800, fontSize: subtitleSize(text), lineHeight: 1.3, color: INK, background: "#fff", border: `7px solid ${INK}`, borderRadius: 40, padding: "8px 40px 14px", whiteSpace: "nowrap" }}>{text}</div>
  </div>
);

export const QuizVideo: React.FC<QuizProps> = (props) => {
  const { quiz, timing, voices } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { teaser, intro, outro } = timing;

  const line = timing.lines.find((l) => frame >= l.from && frame < l.from + l.frames);
  const caption = timing.lines.find((l) => frame >= l.from && frame < l.from + l.frames + 5);
  const mouthTrack = line ? voices[line.key]?.mouth : undefined;
  const at = line ? (frame - line.from) / fps : 0;
  const mouth = mouthTrack?.findLast(([s]) => s <= at)?.[1] ?? "";
  const cry = timing.cries.find((c) => frame >= c.from && frame < c.from + c.frames);
  const n = timing.questions.findIndex((q) => frame >= q.from && frame < q.end);
  const inBanner = timing.questions.some((q) => frame >= q.from - 4 && frame < q.bannerEnd + 4);

  // BGM：話しているあいだは小さく、声を聞くところと、考える時間は止める
  const quietRanges = [
    ...timing.cries.filter((c) => !c.shown).map((c) => [c.from, c.from + c.frames + 12]),
    ...timing.questions.map((q) => [q.count, q.reveal + 4]),
    ...timing.questions.map((q) => [q.from - 4, q.bannerEnd - 14]),
    [0, teaser.end],
  ];
  const bgmVolume = (f: number) => {
    const inside = (ranges: number[][], fade: number) => Math.max(0, ...ranges.map(([a, b]) => interpolate(f, [a - fade, a, b, b + fade], [0, 1, 1, 0], clamp)));
    const duck = inside(timing.lines.map((l) => [l.from, l.from + l.frames]), 8);
    const v = BGM.normal + (BGM.voice - BGM.normal) * duck;
    return v * (1 - inside(quietRanges, 8)) * interpolate(f, [timing.total - 50, timing.total - 5], [1, 0], clamp);
  };

  const sound = (key: string, from: number, name: string, volume: number, frames = 200) => (
    <Sequence key={key} from={from} durationInFrames={frames} layout="none">
      <Audio src={staticFile(`quiz/${name}.wav`)} volume={volume} />
    </Sequence>
  );

  const hostIn = spring({ frame: frame - teaser.end + 4, fps, config: { damping: 13, stiffness: 120 } });
  const titleOn = frame >= intro.title && frame < intro.end;
  const wave = outro.end - 45;

  // はじめに森 → みんなが歩く朝 → しげみのある森
  const opening = { from: intro.from - 4, end: timing.lines[3].from - 2 };
  const openingShown = interpolate(frame, [opening.from, opening.from + 10, opening.end, opening.end + 10], [0, 1, 1, 0], clamp);
  const allCry = timing.cries.find((c) => c.from > outro.from)!;
  // 答えの恐竜が出ているあいだは、小さくなってすみに立つ
  const small = Math.max(...timing.questions.map((q) => interpolate(frame, [q.reveal, q.reveal + 14, q.end - 1, q.end], [0, 1, 1, 0], ease)), interpolate(frame, [outro.from, outro.from + 1], [0, 0.7], clamp));
  const rustle = timing.lines[3].from + 6;

  return (
    <AbsoluteFill style={{ background: "#26402c" }}>
      {frame < intro.end ? (
        <>
          <Forest zoom={1 + (frame < intro.from ? frame * 0.0006 : (frame - opening.end) * 0.0004)} shake={cry ? frame - cry.from : frame >= rustle && frame < rustle + 48 ? frame - rustle : undefined} />
          {cry ? <Waves t={frame - cry.from} /> : null}
          {frame < intro.from ? <Hatena frame={frame} from={0} big={cry !== undefined} /> : null}
          {frame > opening.end ? <Hatena frame={frame} from={opening.end + 12} big={false} /> : null}
          <AbsoluteFill style={{ opacity: openingShown }}>
            <Sequence from={opening.from} durationInFrames={opening.end + 11 - opening.from} layout="none">
              <OffthreadVideo src={film("opening")} volume={(f) => FILM_VOLUME * interpolate(f, [0, 10, opening.end - opening.from, opening.end - opening.from + 10], [0, 1, 1, 0], clamp)} style={{ width: 1920, height: 1080 }} />
            </Sequence>
          </AbsoluteFill>
          {frame >= 8 && frame < teaser.end ? (
            <div style={{ position: "absolute", left: 0, right: 0, top: 70 }}>
              <StickerText text="なんのこえ！？" size={180} delay={(timing.cries[0]?.from ?? 0) + (timing.cries[0]?.frames ?? 0) - 14} colors={["#ffffff", "#ffd95a"]} />
            </div>
          ) : null}
          {titleOn ? (
            <div style={{ position: "absolute", left: 90, width: 1500, top: 40, display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
              <StickerText text={quiz.title.replace(/\s/g, "")} size={196} delay={intro.title} />
              <Pill size={56} delay={intro.title + 26} rotate={-2}>
                {quiz.subtitle}
              </Pill>
            </div>
          ) : null}
        </>
      ) : null}

      {n >= 0 ? <QuestionScene q={quiz.questions[n]} t={timing.questions[n]} n={n} props={props} cry={cry} /> : null}

      {frame >= outro.from ? (
        <>
          <Sequence from={outro.from} layout="none">
            <OffthreadVideo src={film("ending")} muted playbackRate={ENDING.rate} startFrom={Math.max(0, Math.round(ENDING.roar - (allCry.from - outro.from) * ENDING.rate))} style={{ width: 1920, height: 1080 }} />
          </Sequence>
          <div style={{ position: "absolute", left: 0, right: 0, top: 60 }}>
            {frame < timing.lines.at(-3)!.from ? <StickerText text="ぜんぶできたね！" size={170} delay={outro.from + 14} /> : frame >= timing.lines.at(-1)!.from - 4 ? <StickerText text="またね！" size={240} delay={timing.lines.at(-1)!.from} /> : null}
          </div>
          <Confetti t={frame - outro.from - 12} seed="outro" />
        </>
      ) : null}

      <div style={{ position: "absolute", left: 40 - small * 20, top: 1050 - 600 + (1 - hostIn) * 700, width: 427, height: 600, transform: `scale(${1 - 0.45 * small})`, transformOrigin: "0% 100%" }}>
        <Host frame={frame} fps={fps} poses={timing.poses} mouth={mouth} />
      </div>
      {caption && !inBanner && !caption.key.endsWith("-reveal") ? <Subtitle text={caption.line.text} /> : null}
      {timing.questions.map((q, i) => (
        <Banner key={i} n={i} t={q} />
      ))}
      <AbsoluteFill style={{ background: "#fff", opacity: interpolate(frame, [wave + 25, outro.end - 2], [0, 1], clamp) }} />

      <Audio src={staticFile("quiz/bgm.wav")} loop volume={bgmVolume} />
      {timing.lines.map((l) =>
        l.hasVoice ? (
          <Sequence key={l.key} from={l.from} durationInFrames={l.frames + 2} layout="none">
            <Audio src={staticFile(`voice/${quiz.id}/${l.key}.wav`)} volume={VOICE_VOLUME} />
          </Sequence>
        ) : null,
      )}
      {timing.cries.filter((c) => !(c.shown && c.from < outro.from && CRY_IN_FILM.includes(c.kind))).map((c) => (
        <Sequence key={`cry-${c.from}`} from={c.from} layout="none" durationInFrames={110}>
          <Audio src={staticFile(`quiz/cries/${c.kind}.wav`)} volume={c.from > outro.from ? CRY_VOLUME * 0.6 : CRY_VOLUME} />
        </Sequence>
      ))}
      {timing.cries.filter((c) => !c.shown).map((c) => sound(`rustle-${c.from}`, c.from - 6, "rustle", 0.35))}
      {sound("title", intro.title, "number", 0.4)}
      {timing.questions.flatMap((q, i) => [
        sound(`number-${i}`, q.from - 6, "number", 0.45),
        sound(`up-${i}`, q.toChoices, "swish", 0.5),
        ...q.cards.map((c, j) => sound(`card-${i}-${j}`, c, "pop", 0.4)),
        ...(q.hint ? [sound(`hint-${i}`, q.hint.from, "pop", 0.5)] : []),
        sound(`think-${i}`, q.count, "think", 0.45),
        sound(`drum-${i}`, q.drum + 6, "drum", 0.5),
        sound(`correct-${i}`, q.reveal, "correct", 0.45),
      ])}
    </AbsoluteFill>
  );
};

/** サムネイル（1920x1080 で組んで 1280x720 に縮める） */
export const QuizThumbnail: React.FC<{ quiz: Quiz }> = ({ quiz }) => (
  <AbsoluteFill style={{ width: 1920, height: 1080, transform: "scale(0.6667)", transformOrigin: "top left" }}>
    <Img src={staticFile("film/episode1/thumbnail.jpg")} style={{ position: "absolute", width: 1920, height: 1080 }} />
    <div style={{ position: "absolute", top: 24, left: 0, right: 0 }}>
      <StickerText text={quiz.title.replace(/\s/g, "")} size={300} colors={["#ff7b54", "#ffffff", "#5cc46b", "#4aa8e8", "#ffffff", "#f08fb0"]} />
    </div>
    <div style={{ position: "absolute", left: 30, top: 640, width: 330, height: 463 }}>
      <Host frame={60} fps={30} poses={[{ from: 0, pose: "listen" }]} mouth="o" />
    </div>
    <div style={{ position: "absolute", right: 40, bottom: 36 }}>
      <Pill size={84} rotate={-3} background="#ff5a5a" color="#fff" style={{ borderRadius: 42 }}>
        ぜんぶで {quiz.questions.length}もん！
      </Pill>
    </div>
  </AbsoluteFill>
);
