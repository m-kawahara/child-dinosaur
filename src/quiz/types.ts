import type { CuteKind, VoicevoxSettings } from "../data/types";

/** 司会のしぐさ */
export type HostPose = "talk" | "listen" | "think" | "cheer" | "wave";

/** 司会のせりふ。text は画面に出す文字、say は VOICEVOX に読ませる文（漢字まじりのほうが、アクセントが正しくなる）。
 * それでも読みまちがえるときは、"kana:" のあとに VOICEVOX の読みの書き方で書く（' がアクセント、/ が区切り）
 */
export type Line = { text: string; say: string; pose?: HostPose };

export type Question = {
  answer: CuteKind;
  /** 画面にならべる順 */
  choices: CuteKind[];
  /** 鳴き声を聞かせる前 */
  ask: Line;
  /** もういちど聞かせる前 */
  again: Line;
  /** カードをならべるときのせりふ。choices と同じ数だけあれば、1まいずつ出す */
  choose: Line[];
  hint?: Line;
  think: Line;
  drum: Line;
  /** 答えの名前を言うせりふ */
  reveal: Line;
  /** 答えのあとの、まめちしき */
  facts: (Line & { /** このせりふで見せたい所（リアルな映像の、何フレーム目か） */ film?: number })[];
};

export type Quiz = {
  id: string;
  title: string;
  subtitle: string;
  voice: VoicevoxSettings;
  intro: Line[];
  questions: Question[];
  outro: Line[];
};
