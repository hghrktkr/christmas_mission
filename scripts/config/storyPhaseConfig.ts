import type { Vector3 } from "@minecraft/server";
import { MissionId, StoryState as S } from "./storyConfig";

type Site = "home" | "factory" | "upstairs";
type Phase = { site: Site; title?: string; subtitle?: string } & ({ guide: string } | { mission: MissionId });

// 建築確定後に設定。空欄の間は配置済みのサンタを使い、移動・生成を行わない。
export const santaPositions: Partial<Record<Site, { dimension: string; pos: Vector3; yaw?: number }>> = {};
export const santaType = "edu:santa_claus_red";
export const phases: Record<S, Phase> = {
  [S.OPENING]: {
    site: "home",
    title: "§6§lクリスマスミッション",
    subtitle: "§fサンタクロースを たすけよう！",
    guide: "サンタクロースに はなしかけよう！",
  },
  [S.MISSION1_INTRO]: {
    site: "home",
    title: "§6§lMISSION 1",
    subtitle: "§fクリスマスツリーせいぞうきを なおせ！",
    guide: "おくの へやの きかいへ むかおう！",
  },
  [S.MISSION_1]: { site: "home", mission: "mission1" },
  [S.MISSION1_CLEARED]: {
    site: "home",
    title: "§a§lMISSION 1 CLEAR!",
    subtitle: "§fクリスマスツリーが かんせいした！",
    guide: "サンタクロースに はなしかけよう！",
  },
  [S.MISSION2_INTRO]: {
    site: "factory",
    title: "§6§lMISSION 2",
    subtitle: "§fプレゼントしわけロボット",
    guide: "しわけロボットへ むかおう！",
  },
  [S.MISSION_2]: { site: "factory", mission: "mission2" },
  [S.MISSION2_CLEARED]: {
    site: "factory",
    title: "§a§lMISSION 2 CLEAR!",
    subtitle: "§fプレゼントの しわけが おわった！",
    guide: "サンタクロースに はなしかけよう！",
  },
  [S.MISSION3_INTRO]: {
    site: "upstairs",
    title: "§6§lMISSION 3",
    subtitle: "§fサンタこうぼうの あんごう",
    guide: "プレゼントさがしに ちょうせんしよう！",
  },
  [S.MISSION_3]: { site: "upstairs", mission: "mission3" },
  [S.MISSION3_CLEARED]: {
    site: "upstairs",
    title: "§a§lMISSION 3 CLEAR!",
    subtitle: "§fひつような プレゼントが そろった！",
    guide: "サンタクロースに ほうこくしよう！",
  },
  [S.ENDING]: {
    site: "upstairs",
    title: "§6§lMERRY CHRISTMAS!",
    subtitle: "§fきみは りっぱな サンタの じょしゅだ！",
    guide: "すべての ミッションを クリアしたよ！",
  },
};
