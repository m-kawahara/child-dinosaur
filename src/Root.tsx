import React from "react";
import { type CalculateMetadataFunction, Composition, staticFile, Still } from "remotion";
import { ACTION_SE, BGM_FILE, CRIES_FILE, SE_FILES, voiceDurationsFile } from "./audio";
import { EPISODES } from "./data/episodes";
import { buildTimeline, clipFilesOf } from "./data/timeline";
import type { Cries, VoiceDurations } from "./data/types";
import { DinoIntro, type DinoIntroProps } from "./DinoIntro";
import { Dino3DTest, type Dino3DTestView } from "./scenes/Dino3DTest";
import { QUIZZES } from "./quiz/quizzes";
import { type QuizProps, QuizThumbnail, QuizVideo } from "./quiz/QuizVideo";
import { buildQuizTimeline, type QuizVoices } from "./quiz/timeline";
import { GameSprite, SPRITE_DINOS, SPRITE_FRAMES } from "./scenes/GameSprite";
import type { DinoModelName } from "./three/dinoAsset";
import { Thumbnail, type ThumbnailProps } from "./Thumbnail";

const FPS = 30;

// 開発サーバーは無いファイルにも HTML を返すことがあるので、中身の種類も見る
const exists = async (path: string) => {
  try {
    const res = await fetch(staticFile(path));
    // 中身は読まないので、すぐに閉じる（開いたままだと、大きな映像が 6 本をこえたところで、次の読みこみが始まらない）
    void res.body?.cancel();
    return res.ok && !(res.headers.get("content-type") ?? "").includes("text/html");
  } catch {
    return false;
  }
};

/** 作ってあれば読む（声の長さは npm run voice、なき声は npm run cries） */
const loadJson = async <T,>(path: string, fallback: T): Promise<T> => ((await exists(path)) ? (await fetch(staticFile(path))).json() : fallback);

const calculateMetadata: CalculateMetadataFunction<DinoIntroProps> = async ({ props }) => {
  const durations = await loadJson<VoiceDurations>(voiceDurationsFile(props.episode.id), {});
  const cries = await loadJson<Cries>(CRIES_FILE, {});
  const clipFiles = clipFilesOf(props.episode);
  const clipFound = await Promise.all(clipFiles.map(exists));
  const clips = clipFiles.filter((_, i) => clipFound[i]);
  const { scenes, total } = buildTimeline(props.episode, durations, FPS, cries, clips);
  const sePaths = [...Object.values({ ...SE_FILES, ...props.episode.se }), ...Object.values(ACTION_SE)].filter((p): p is string => p !== undefined);
  const seFound = await Promise.all(sePaths.map(exists));
  return {
    durationInFrames: total,
    props: {
      ...props,
      scenes,
      audio: { bgm: await exists(props.episode.bgm ?? BGM_FILE), se: Object.fromEntries(sePaths.map((p, i) => [p, seFound[i]])), cries },
    },
  };
};

const quizMetadata: CalculateMetadataFunction<QuizProps> = async ({ props }) => {
  const [voices, cries] = await Promise.all([
    loadJson<QuizVoices>(`voice/${props.quiz.id}/voices.json`, {}),
    loadJson<Cries>(CRIES_FILE, {}),
  ]);
  const timing = buildQuizTimeline(props.quiz, voices, cries, FPS);
  return { durationInFrames: timing.total, props: { ...props, voices, timing } };
};

/** リアルなサムネイルの絵があれば使う */
const thumbnailMetadata: CalculateMetadataFunction<ThumbnailProps> = async ({ props }) => ({
  props: { ...props, photo: props.episode.thumbnail !== undefined && (await exists(props.episode.thumbnail)) },
});

// 回ごとに、動画（id は "episode1" など）とサムネイル（"thumbnail-episode1" など）
export const RemotionRoot: React.FC = () => (
  <>
    {EPISODES.map((episode) => {
      const initial = buildTimeline(episode, {}, FPS);
      return (
        <React.Fragment key={episode.id}>
          <Composition
            id={episode.id}
            component={DinoIntro}
            width={1920}
            height={1080}
            fps={FPS}
            durationInFrames={initial.total}
            defaultProps={{ episode, scenes: initial.scenes, audio: { bgm: false, se: {}, cries: {} } }}
            calculateMetadata={calculateMetadata}
          />
          <Still id={`thumbnail-${episode.id}`} component={Thumbnail} width={1280} height={720} defaultProps={{ episode, photo: false }} calculateMetadata={thumbnailMetadata} />
        </React.Fragment>
      );
    })}
    {/* 声当てクイズ（README の「声当てクイズの動画」） */}
    {QUIZZES.map((quiz) => {
      const timing = buildQuizTimeline(quiz, {}, {}, FPS);
      return (
        <React.Fragment key={quiz.id}>
          <Composition id={quiz.id} component={QuizVideo} width={1920} height={1080} fps={FPS} durationInFrames={timing.total} defaultProps={{ quiz, timing, voices: {} }} calculateMetadata={quizMetadata} />
          <Still id={`thumbnail-${quiz.id}`} component={QuizThumbnail} width={1280} height={720} defaultProps={{ quiz }} />
        </React.Fragment>
      );
    })}
    <Composition
      id="Dino3DTest"
      component={Dino3DTest}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={225}
      defaultProps={{ name: "triceratops" as DinoModelName, view: "demo" as Dino3DTestView }}
    />
    {/* 声当てゲーム（npm run game）で使う、背景が透明な恐竜の絵 */}
    <Composition
      id="GameSprite"
      component={GameSprite}
      width={800}
      height={720}
      fps={FPS}
      durationInFrames={SPRITE_DINOS.length * SPRITE_FRAMES}
      defaultProps={{ cries: {} as Cries }}
      calculateMetadata={async () => ({ props: { cries: await loadJson<Cries>(CRIES_FILE, {}) } })}
    />
  </>
);
