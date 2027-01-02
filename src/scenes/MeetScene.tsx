import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import { voiceFile } from "../audio";
import { SeaBackdrop } from "../components/SeaBackdrop";
import { Pill, StickerText } from "../components/Sticker";
import type { AudioAvailability, Episode, SceneTiming } from "../data/types";
import { GroupFilm } from "./Opening";

/** 名前と大きさの文字が出るフレーム（1つずつ、ずらして出す） */
const LABEL_FROM = 40, LABEL_GAP = 22;

/** 大きさくらべ：ならんで泳ぐリアルな映像に、名前と大きさの文字を重ねる */
export const MeetScene: React.FC<{ episode: Episode; timing: SceneTiming; audio: AudioAvailability }> = ({ episode, timing, audio }) => {
  const meet = episode.meet!, pop = episode.se?.pop;
  return (
    <>
      {timing.group ? <GroupFilm file={meet.film} /> : <SeaBackdrop />}
      <div style={{ position: "absolute", top: 44, left: 0, right: 0 }}>
        <StickerText text={meet.title} size={110} delay={6} sink={0} />
      </div>
      {meet.labels.map(({ text, color, left, top }, i) => (
        <div key={text} style={{ position: "absolute", left, top }}>
          <Pill size={50} delay={LABEL_FROM + i * LABEL_GAP} background={color} color="#fff">
            {text}
          </Pill>
        </div>
      ))}
      {timing.hasVoice ? (
        <Sequence from={timing.voiceStart} layout="none">
          <Audio src={staticFile(voiceFile(episode.id, "meet"))} />
        </Sequence>
      ) : null}
      {pop && audio.se[pop]
        ? meet.labels.map(({ text }, i) => (
            <Sequence key={text} from={LABEL_FROM + i * LABEL_GAP} durationInFrames={30} layout="none">
              <Audio src={staticFile(pop)} volume={0.6} />
            </Sequence>
          ))
        : null}
    </>
  );
};
