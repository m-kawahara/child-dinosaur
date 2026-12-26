import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile } from "remotion";
import { ACTION_SE, CRY_VOLUME, cryFile, FILM_VOLUME, SE_FILES, voiceFile } from "../audio";
import { ActionBubble } from "../components/ActionBubble";
import { SceneProgress, Telop } from "../components/Telop";
import type { AudioAvailability, DinoEntry, DinoKind, FilmTiming, SceneTiming } from "../data/types";

/** ふきだしの文字と場所（そのときの頭と重ならない所） */
const BUBBLES: Partial<Record<DinoKind, { text: string; left: number; top: number; tail: "left" | "right" }>> = {
  trex: { text: "ガオーッ！", left: 340, top: 90, tail: "right" },
  triceratops: { text: "ドーン！", left: 470, top: 84, tail: "right" },
  brachiosaurus: { text: "もぐもぐ", left: 130, top: 110, tail: "right" },
  stegosaurus: { text: "ブンブン！", left: 170, top: 110, tail: "right" },
  pteranodon: { text: "ビューン！", left: 1150, top: 110, tail: "left" },
};
/** なき声が映像の音に入っている恐竜（リアルなすがたに合わせて、低くひびく声にしてある） */
const CRY_IN_FILM: DinoKind[] = ["trex"];
/** ふきだしが出ている長さ（フレーム） */
const BUBBLE_FRAMES = 30;

/**
 * リアルな映像の場面。はじめから終わりまで1本の映像で、その上に名前・ふきだし・声・効果音を重ねる。
 * 映像は experiments/realistic-trex/v3 で、同じ時間（timing.film）に合わせて描く
 */
export const FilmScene: React.FC<{
  episodeId: string;
  dino: DinoEntry;
  timing: SceneTiming;
  film: FilmTiming;
  audio: AudioAvailability;
  /** 何ひき目か（0 から）と、全員の色（右上の進み具合に使う） */
  index: number;
  colors: string[];
}> = ({ episodeId, dino, timing, film, audio, index, colors }) => {
  const { enter, acts, exitStart } = film;
  const bubble = BUBBLES[dino.kind];
  const se = ACTION_SE[dino.action];
  const hits = acts.flatMap((a) => a.hits.map((h) => a.from + h));
  return (
    <>
      <AbsoluteFill style={{ backgroundColor: "#10160d" }}>
        <OffthreadVideo src={staticFile(dino.film!)} volume={FILM_VOLUME} style={{ width: "100%", height: "100%" }} />
      </AbsoluteFill>
      {bubble ? hits.map((h) => <ActionBubble key={h} {...bubble} from={h} duration={BUBBLE_FRAMES} colors={[dino.color, "#ffb938", "#ff7b54"]} />) : null}
      <Telop name={dino.name} fact={dino.fact} color={dino.color} accent={dino.accent} number={index + 1} from={enter - 10} until={exitStart} corner />
      <SceneProgress colors={colors} current={index} from={enter - 10} until={exitStart} />
      {timing.hasVoice ? (
        <Sequence from={timing.voiceStart} layout="none">
          <Audio src={staticFile(voiceFile(episodeId, dino.id))} />
        </Sequence>
      ) : null}
      {audio.se[SE_FILES.pop] ? (
        <Sequence from={enter - 10} durationInFrames={45} layout="none">
          <Audio src={staticFile(SE_FILES.pop)} volume={0.6} />
        </Sequence>
      ) : null}
      {se && audio.se[se]
        ? hits.map((h) => (
            <Sequence key={h} from={h} durationInFrames={40} layout="none">
              <Audio src={staticFile(se)} volume={0.7} />
            </Sequence>
          ))
        : null}
      {audio.cries[dino.kind] && !CRY_IN_FILM.includes(dino.kind)
        ? acts.map((a) => (
            <Sequence key={a.from} from={a.from + a.cry} layout="none">
              <Audio src={staticFile(cryFile(dino.kind))} volume={CRY_VOLUME} />
            </Sequence>
          ))
        : null}
    </>
  );
};
