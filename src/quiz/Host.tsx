import React from "react";
import { interpolate, spring } from "remotion";
import { INK } from "../components/Background";
import type { PoseCue } from "./timeline";
import type { HostPose } from "./types";

/** しぐさごとの、うでの角度（下むきが 0、時計まわり）・首のかたむき・目の向き */
const POSES: Record<HostPose, { mic: number; hand: number; head: number; eyeX: number; eyeY: number }> = {
  talk: { mic: -138, hand: -48, head: 0, eyeX: 2, eyeY: 0 },
  listen: { mic: -40, hand: -158, head: 9, eyeX: 9, eyeY: -1 },
  think: { mic: -30, hand: 128, head: -7, eyeX: 6, eyeY: -8 },
  cheer: { mic: 150, hand: -150, head: 0, eyeX: 0, eyeY: -2 },
  wave: { mic: -138, hand: -140, head: 5, eyeX: 0, eyeY: 0 },
};

/** 口の形。[横, たて]（0 なら閉じてにっこり） */
const MOUTHS: Record<string, [number, number]> = { a: [27, 25], i: [30, 11], u: [13, 13], e: [27, 17], o: [18, 22] };

/** 司会のカラッピ。たまごのからをかぶった、きいろい子どもの恐竜（420x590） */
export const Host: React.FC<{ frame: number; fps: number; poses: PoseCue[]; mouth: string }> = ({ frame, fps, poses, mouth }) => {
  let i = 0;
  while (i + 1 < poses.length && poses[i + 1].from <= frame) i++;
  const now = poses[i]?.pose ?? "talk";
  const prev = poses[i - 1]?.pose ?? now;
  const since = frame - (poses[i]?.from ?? 0);
  const k = now === prev ? 1 : spring({ frame: since, fps, config: { damping: 13, stiffness: 170 } });
  const mix = (key: keyof (typeof POSES)["talk"]) => POSES[prev][key] + (POSES[now][key] - POSES[prev][key]) * k;

  const talking = mouth !== "";
  const cheer = now === "cheer";
  const jump = cheer && since < 40 ? Math.abs(Math.sin((since / 20) * Math.PI)) * 34 * interpolate(since, [0, 40], [1, 0.5]) : 0;
  const bob = Math.sin(frame * 0.11) * 3 + (talking ? Math.sin(frame * 0.5) * 2 : 0);
  const mic = mix("mic");
  const hand = mix("hand") + (now === "wave" ? Math.sin(frame * 0.45) * 20 : now === "talk" && talking ? Math.sin(frame * 0.22) * 16 : cheer ? Math.sin(frame * 0.5) * 8 : 0);
  const blinking = frame % 97 < 5 || (frame + 40) % 233 < 5;
  const [mw, mh] = MOUTHS[mouth] ?? [0, 0];

  return (
    <svg viewBox="0 0 420 590" width="100%" height="100%" style={{ overflow: "visible" }} stroke={INK} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx={210} cy={574} rx={130 - jump} ry={15} fill={INK} opacity={0.22} stroke="none" />
      <g transform={`translate(0 ${-jump})`}>
        <path d="M150 470Q60 500 26 440Q14 416 40 420Q84 446 138 400Z" fill="#ffd34d" />
        <g fill="#ffd34d">
          <ellipse cx={164} cy={556} rx={44} ry={23} />
          <ellipse cx={256} cy={556} rx={44} ry={23} />
        </g>
        <g transform={`translate(0 ${bob * 0.5})`}>
          <path d="M210 300Q316 306 314 440Q310 550 210 550Q110 550 106 440Q104 306 210 300Z" fill="#ffd34d" />
          <path d="M210 352Q276 356 276 446Q272 526 210 528Q148 526 144 446Q144 356 210 352Z" fill="#fff4cf" stroke="none" />
        </g>
        {/* うでは、体の前で頭のうしろ。ただし、あごに当てる手とマイクは頭の前 */}
        {now !== "think" ? <Arm x={300} y={376} angle={hand} /> : null}
        <g transform={`translate(0 ${bob}) rotate(${mix("head")} 210 320)`}>
          <path d="M210 92Q356 92 360 212Q362 326 210 330Q58 326 60 212Q64 92 210 92Z" fill="#ffd34d" />
          <path d="M78 156Q92 22 210 18Q328 22 342 156L304 128L272 166L240 130L208 168L176 130L144 166L114 128Z" fill="#fffdf5" />
          <g stroke="none" fill="#8fd3b0">
            <circle cx={158} cy={82} r={15} />
            <circle cx={236} cy={58} r={11} />
            <circle cx={284} cy={98} r={13} />
          </g>
          <g stroke="none" fill="#ff8fa8" opacity={0.75}>
            <ellipse cx={100} cy={252} rx={23} ry={16} />
            <ellipse cx={320} cy={252} rx={23} ry={16} />
          </g>
          {[146, 274].map((x) =>
            blinking ? (
              <path key={x} d={`M${x - 22} 216Q${x} 230 ${x + 22} 216`} fill="none" />
            ) : cheer && since > 6 ? (
              <path key={x} d={`M${x - 24} 222Q${x} 188 ${x + 24} 222`} fill="none" strokeWidth={9} />
            ) : (
              <g key={x} stroke="none">
                <ellipse cx={x} cy={210} rx={27} ry={32} fill={INK} />
                <circle cx={x + 8 + mix("eyeX")} cy={199 + mix("eyeY")} r={11} fill="#fff" />
                <circle cx={x - 9 + mix("eyeX") * 0.5} cy={222 + mix("eyeY") * 0.5} r={5} fill="#fff" />
              </g>
            ),
          )}
          <g fill={INK} stroke="none">
            <circle cx={200} cy={244} r={4} />
            <circle cx={220} cy={244} r={4} />
          </g>
          {mw > 0 ? (
            <g>
              <ellipse cx={210} cy={262 + mh * 0.75} rx={mw} ry={mh} fill="#a8324a" strokeWidth={6} />
              {mh > 15 ? <ellipse cx={210} cy={262 + mh * 1.25} rx={mw * 0.6} ry={mh * 0.38} fill="#ff8fa8" stroke="none" /> : null}
            </g>
          ) : (
            <path d={cheer ? "M176 260Q210 312 244 260Z" : "M184 264Q210 284 236 264"} fill={cheer ? "#a8324a" : "none"} />
          )}
        </g>
        <g transform={`translate(210 ${342 + bob * 0.6})`} fill="#ff5a5a">
          <path d="M0 0L-46 -24Q-58 0 -46 24Z" />
          <path d="M0 0L46 -24Q58 0 46 24Z" />
          <circle r={13} />
        </g>
        {now === "think" ? <Arm x={300} y={384} angle={hand} /> : null}
        <Arm x={118} y={384} angle={mic} mic />
      </g>
    </svg>
  );
};

const Arm: React.FC<{ x: number; y: number; angle: number; mic?: boolean }> = ({ x, y, angle, mic }) => (
  <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    {mic ? (
      // マイクは、手の先で上を向ける
      <g transform={`translate(0 78) rotate(${-angle + (angle < 0 ? 14 : -8)})`}>
        <rect x={-10} y={-34} width={20} height={70} rx={8} fill="#57507a" strokeWidth={6} />
        <circle cy={-48} r={24} fill="#cfd6e6" strokeWidth={6} />
        <path d="M-20 -54Q0 -44 20 -54M-20 -42Q0 -32 20 -42" fill="none" strokeWidth={3.5} />
      </g>
    ) : null}
    <path d="M-20 0Q-24 74 0 92Q24 74 20 0Q0 -22 -20 0Z" fill="#ffd34d" />
  </g>
);
