import React from "react";
import { AbsoluteFill } from "remotion";
import { StickerText } from "./Sticker";

/** 海の回で、映像がまだない所に出す、青い海の絵。title は、まん中に出す名前 */
export const SeaBackdrop: React.FC<{ title?: string }> = ({ title }) => (
  <AbsoluteFill style={{ background: "linear-gradient(#7fd3e6, #1c7fb0 45%, #0b3f73)", justifyContent: "center" }}>{title ? <StickerText text={title} size={150} /> : null}</AbsoluteFill>
);
