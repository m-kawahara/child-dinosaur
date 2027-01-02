import React from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import { BGM_FILE, voiceFile } from "./audio";
import { isSeaEpisode, realVoiceKey } from "./data/timeline";
import { SeaBackdrop } from "./components/SeaBackdrop";
import type { AudioAvailability, Episode, SceneTiming } from "./data/types";
import { BoutScene } from "./scenes/BoutScene";
import { DinoScene } from "./scenes/DinoScene";
import { Ending } from "./scenes/Ending";
import { FilmScene } from "./scenes/FilmScene";
import { MeetScene } from "./scenes/MeetScene";
import { Opening } from "./scenes/Opening";
import { Dino3DScene, has3D } from "./scenes/Dino3DScene";
import { SceneWithReal } from "./scenes/RealCut";

export type DinoIntroProps = {
  episode: Episode;
  scenes: SceneTiming[];
  audio: AudioAvailability;
};

const BGM_VOLUME = 0.25;
const BGM_DUCKED = 0.09;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const DinoIntro: React.FC<DinoIntroProps> = ({ episode, scenes, audio }) => {
  const { durationInFrames } = useVideoConfig();
  // 取組のシーンは、場面ごとにナレーションがある
  const voiceRanges = scenes
    .flatMap((s) => [s, ...(s.beats ?? []).map((b) => ({ ...b, from: s.from }))])
    .filter((v) => v.hasVoice)
    .map((v) => [v.from + v.voiceStart, v.from + v.voiceStart + v.voiceFrames] as const);
  const realRanges = scenes.flatMap((s) => (s.real ? [[s.from + s.real.from, s.from + s.real.from + s.real.duration] as const] : []));

  // ナレーションと「ほんもの」の映像のあいだはBGMを小さく。最後はフェードアウト
  const bgmVolume = (f: number) => {
    const duck = Math.max(0, ...[...voiceRanges, ...realRanges].map(([a, b]) => interpolate(f, [a - 10, a, b, b + 15], [0, 1, 1, 0], clamp)));
    const fade = interpolate(f, [durationInFrames - 60, durationInFrames], [1, 0], clamp);
    return (BGM_VOLUME + (BGM_DUCKED - BGM_VOLUME) * duck) * fade;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#d9f3ff" }}>
      {scenes.map((timing) => {
        const index = episode.dinos.findIndex((d) => d.id === timing.key);
        const dino = episode.dinos[index];
        const colors = episode.dinos.map((d) => d.color);
        const scene = (t: SceneTiming) =>
          t.key === "opening" ? (
            <Opening episode={episode} timing={t} audio={audio} />
          ) : t.key === "ending" ? (
            <Ending episode={episode} timing={t} audio={audio} />
          ) : t.key === "meet" ? (
            <MeetScene episode={episode} timing={t} audio={audio} />
          ) : t.key === "bout" ? (
            <BoutScene episode={episode} timing={t} audio={audio} />
          ) : dino && t.film ? (
            <FilmScene episodeId={episode.id} dino={dino} timing={t} film={t.film} audio={audio} index={index} colors={colors} pop={episode.se?.pop} />
          ) : dino && isSeaEpisode(episode) ? (
            <SeaBackdrop title={dino.name} />
          ) : dino && has3D(dino.kind) ? (
            <Dino3DScene episodeId={episode.id} dino={dino} timing={t} audio={audio} index={index} colors={colors} />
          ) : dino ? (
            <DinoScene episodeId={episode.id} dino={dino} timing={t} audio={audio} index={index} colors={colors} />
          ) : null;
        return (
          <Sequence key={timing.key} from={timing.from} durationInFrames={timing.duration} name={timing.key}>
            {timing.real && dino?.real ? (
              <SceneWithReal timing={timing} real={timing.real} clip={dino.real} voice={voiceFile(episode.id, realVoiceKey(dino.id))} scene={scene} />
            ) : (
              scene(timing)
            )}
          </Sequence>
        );
      })}
      {audio.bgm ? <Audio src={staticFile(episode.bgm ?? BGM_FILE)} loop volume={bgmVolume} /> : null}
    </AbsoluteFill>
  );
};
