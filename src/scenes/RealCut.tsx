import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { REAL_VOLUME } from "../audio";
import { INK } from "../components/Background";
import { Pill } from "../components/Sticker";
import { REAL_WIPE } from "../data/timeline";
import type { RealClip, RealTiming, SceneTiming } from "../data/types";

/** まるい窓のまんなか。かわいい恐竜の体のところからひらいて、ほんものの顔のところへとじる */
const OPEN_AT = { x: 800, y: 600 };
const CLOSE_AT = { x: 1150, y: 330 };
/** 窓のふちの白い輪の太さ。両がわに、こい紫のふちどりがつく */
const RING = 20;
const RING_LINE = 8;

/** 「ほんもの」の映像。まるい窓がひらいて画面いっぱいになり、最後はまるくとじて、下のかわいい絵にもどる */
const RealCut: React.FC<{ clip: RealClip; duration: number }> = ({ clip, duration }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const opening = frame < duration / 2;
  const { x, y } = opening ? OPEN_AT : CLOSE_AT;
  const open = Math.min(1, (opening ? frame + 1 : duration - frame) / (REAL_WIPE + 1));
  // いちばん遠い角までとどけば、画面いっぱい
  const r = (Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + RING) * open ** 2;
  return (
    <>
      <AbsoluteFill style={open < 1 ? { clipPath: `circle(${r}px at ${x}px ${y}px)` } : undefined}>
        <OffthreadVideo src={staticFile(clip.file)} volume={REAL_VOLUME} style={{ width: "100%", height: "100%" }} />
        <Pill size={80} delay={REAL_WIPE + 4} rotate={-3} style={{ position: "absolute", left: 80, top: 70, whiteSpace: "pre", borderRadius: 64, textAlign: "center" }}>
          {clip.caption}
        </Pill>
      </AbsoluteFill>
      {open < 1 ? (
        <svg width={width} height={height} style={{ position: "absolute" }} fill="none">
          <circle cx={x} cy={y} r={r} stroke={INK} strokeWidth={RING + RING_LINE * 2} />
          <circle cx={x} cy={y} r={r} stroke="#fff" strokeWidth={RING} />
        </svg>
      ) : null}
    </>
  );
};

/**
 * 場面の途中に「ほんもの」の映像をはさむ。かわいい場面は、映像に隠れているあいだ止まっていて、窓がとじるときに続きから動く。
 * voice は映像のあいだに流す声のファイル。scene は場面を描く関数で、映像のぶんを引いた、もとの場面の時間を渡す
 */
export const SceneWithReal: React.FC<{
  timing: SceneTiming;
  real: RealTiming;
  clip: RealClip;
  voice: string;
  scene: (timing: SceneTiming) => React.ReactNode;
}> = ({ timing, real, clip, voice, scene }) => {
  const hidden = real.duration - 2 * REAL_WIPE;
  const pause = real.from + REAL_WIPE;
  const own = { ...timing, duration: timing.duration - hidden };
  return (
    <>
      <Sequence durationInFrames={pause} layout="none">
        {scene(own)}
      </Sequence>
      <Sequence from={pause + hidden} layout="none">
        <Sequence from={-pause} layout="none">
          {/* 背景の雲は、映像のあいだも流れていたことにする（次の場面に変わるときに飛ばないように） */}
          {scene({ ...own, from: timing.from + hidden })}
        </Sequence>
      </Sequence>
      <Sequence from={real.from} durationInFrames={real.duration} layout="none" name="ほんもの">
        <RealCut clip={clip} duration={real.duration} />
      </Sequence>
      {real.hasVoice ? (
        <Sequence from={real.voiceStart} layout="none">
          <Audio src={staticFile(voice)} />
        </Sequence>
      ) : null}
    </>
  );
};
