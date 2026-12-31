import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { cryAt } from "../animation/cry";
import type { Cries } from "../data/types";
import { type CameraSpec, Dino3D } from "../three/Dino3D";
import type { DinoModelName } from "../three/dinoAsset";
import type { DinoPose3D } from "../three/rigBase";

// 声当てゲーム（game/）で使う恐竜の絵。背景は透明。
// 1ぴきにつき SPRITE_FRAMES まい：0 = 立っている、1 = まばたき、2〜 = 鳴いているところ（声の始めから終わりまでを等分）
export const SPRITE_DINOS: DinoModelName[] = ["trex", "triceratops", "brachiosaurus", "stegosaurus", "pteranodon"];
export const CRY_FRAMES = 12;
export const SPRITE_FRAMES = 2 + CRY_FRAMES;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const SKY_Y = 30;
/** 翼を広げているところ（はばたきの1周期が 1） */
const GLIDE = 0.35;
/** 翼の表がよく見えるように、こちらへかたむける */
const BANK = 0.6;

/** p は声の進み具合（0〜1）、mouth は口の開き */
const SETUP: Record<DinoModelName, { camera: CameraSpec; cry: (p: number, mouth: number) => DinoPose3D }> = {
  trex: {
    camera: { position: [11.5, 4.8, 15], lookAt: [0.3, 2.5, 0], fov: 32 },
    cry: (_, m) => ({ jaw: m, raise: m }),
  },
  triceratops: {
    camera: { position: [10.5, 4.6, 13.3], lookAt: [0.6, 2.0, 0], fov: 32 },
    cry: (p, m) => ({ jaw: m, butt: 0.7 * Math.sin(Math.PI * p) }),
  },
  brachiosaurus: {
    camera: { position: [13.5, 7, 18.5], lookAt: [0.5, 3.9, 0], fov: 32 },
    cry: (p, m) => ({ jaw: m, reach: interpolate(p, [0, 0.35, 0.75, 1], [0, 1, 1, 0], clamp) }),
  },
  stegosaurus: {
    camera: { position: [10, 4.8, 12.8], lookAt: [0, 1.9, 0], fov: 32 },
    cry: (p, m) => ({ jaw: m, tailSwing: Math.sin(p * Math.PI * 4) }),
  },
  pteranodon: {
    // 地面に影が落ちないように、空の高い所（y = SKY_Y）に置く
    camera: { position: [3.4, SKY_Y + 5.9, 6.6], lookAt: [0.2, SKY_Y, 0], fov: 38 },
    cry: (p, m) => ({ jaw: m, flap: GLIDE + 0.16 * Math.sin(p * Math.PI * 4) }),
  },
};

export const GameSprite: React.FC<{ cries: Cries }> = ({ cries }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const name = SPRITE_DINOS[Math.floor(frame / SPRITE_FRAMES)];
  const i = frame % SPRITE_FRAMES;
  const { camera, cry } = SETUP[name];
  let pose: DinoPose3D = { idle: 0, flap: GLIDE, bank: BANK, blink: i === 1 ? 1 : 0 };
  const info = cries[name];
  if (i >= 2 && info) {
    const p = (i - 2 + 0.5) / CRY_FRAMES;
    pose = { ...pose, ...cry(p, cryAt(info, p * info.seconds).mouth) };
  }
  return (
    <AbsoluteFill>
      {/* 恐竜が変わったら、読み込みからやり直す */}
      <Dino3D key={name} name={name} width={width} height={height} pose={pose} x={0} y={name === "pteranodon" ? SKY_Y : 0} camera={camera} />
    </AbsoluteFill>
  );
};
