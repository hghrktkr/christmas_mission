import { Vector3 } from "@minecraft/server";
import { GameLevel } from "./gameConfig";

export interface Mission1Data {
  // プレイヤーの足元座標。spawnPointStage は固定開始時のみ使用する。
  spawnPointRoom: Vector3;
  spawnPointStage: Vector3;

  /**
   * ステージの座標設定
   * stageOrigin: 基準座標
   * stageOffset: 基準座標からの最大オフセット
   */
  stageOrigin: Vector3;
  stageOffset: Vector3;
  // Lv3専用。stageOrigin.y を基準に、床の上の足元座標を抽選する。
  floorScan?: {
    offsets: number[];
    blockIds: string[];
  };

  // ルール
  rule: Mission1GameRule;

  // ステージのストラクチャーデータID
  structureId?: string;
}

export interface Mission1GameRule {
  requiredSurvivals: number;
  maxDeaths: number;
  timeLimitSeconds: number;
  randomRotate: boolean;
}

const roomSpawn = { x: -811, y: 71, z: 745 };
const stageStart = { x: -804, y: 71, z: 758 };

export const mission1Config: Record<GameLevel, Mission1Data> = {
  lv1: {
    spawnPointRoom: roomSpawn,
    spawnPointStage: { x: -813, y: 71, z: 749 },

    // 開始マスから X・Z ともに +1 ～ +9 が出題範囲。原点は床の最小座標。
    stageOrigin: { x: -812, y: 70, z: 750 },
    stageOffset: { x: 8, y: 0, z: 8 }, // size = origin + offset

    rule: {
      requiredSurvivals: 5,
      maxDeaths: 3,
      timeLimitSeconds: 7,
      randomRotate: false,
    },
  },

  lv2: {
    spawnPointRoom: roomSpawn,
    spawnPointStage: stageStart,

    stageOrigin: { x: -813, y: 70, z: 749 },
    stageOffset: { x: 9, y: 0, z: 9 },

    rule: {
      requiredSurvivals: 5,
      maxDeaths: 3,
      timeLimitSeconds: 15,
      randomRotate: true,
    },
  },

  lv3: {
    spawnPointRoom: roomSpawn,
    spawnPointStage: stageStart,

    stageOrigin: { x: -811, y: 70, z: 743 },
    stageOffset: { x: 13, y: 9, z: 21 },
    floorScan: {
      offsets: [0, 4, 8, 9],
      blockIds: ["minecraft:green_concrete", "minecraft:red_concrete", "minecraft:yellow_concrete"],
    },

    rule: {
      requiredSurvivals: 5,
      maxDeaths: 3,
      timeLimitSeconds: 20,
      randomRotate: true,
    },
  },
};
