import type { Entity, Vector3 } from "@minecraft/server";
import { GameLevel, WrappingColor, RibbonColor } from "./gameConfig";

// 袋の識別
export type SortingDestination = "true" | "false";

// 出題条件
export type GiftCondition =
  | { not: GiftCondition }
  | { wrappingColor: WrappingColor }
  | { ribbonColor: RibbonColor }
  | {
      operator: "AND" | "OR";
      conditions: [GiftCondition, GiftCondition, ...GiftCondition[]];
    };

export interface GiftDefinition {
  id: string;
  wrappingColor: WrappingColor;
  ribbonColor: RibbonColor;
}

/** ワールド上に存在するプレゼント */
export interface GiftData {
  entity: Entity;
  definition: GiftDefinition;
}

/** クレーンの移動先 */
export interface MoveTarget {
  entity: Entity;
  destination: Vector3;
}

const colors = ["blue", "green", "red", "yellow"] as const;
const gifts: GiftDefinition[] = colors.flatMap((wrappingColor) =>
  colors
    .filter((c) => c !== wrappingColor)
    .map((ribbonColor) => ({ id: wrappingColor + "-" + ribbonColor, wrappingColor, ribbonColor }))
);
const pairs = gifts.map(({ wrappingColor, ribbonColor }) => ({ wrappingColor, ribbonColor }));
function compound(operator: "AND" | "OR", negate?: "wrapping" | "ribbon"): GiftCondition[] {
  return pairs.map(({ wrappingColor, ribbonColor }) => ({
    operator,
    conditions: [
      negate === "wrapping" ? { not: { wrappingColor } } : { wrappingColor },
      negate === "ribbon" ? { not: { ribbonColor } } : { ribbonColor },
    ],
  }));
}
export const Mission2Config = {
  dimensionId: "overworld",

  // エンティティID
  giftEntityId: "edu:gift_box",
  craneEntityId: "edu:crane",

  // ゲーム時間
  timeLimitSeconds: 60,

  // プレゼントを提示する位置
  presentationPosition: {
    x: -785,
    y: 35.5,
    z: 746.5,
  } satisfies Vector3,

  // プレゼントの搬送開始位置
  craneStartPosition: {
    x: -785,
    y: 37,
    z: 746.5,
  } satisfies Vector3,

  // 仕分け先の位置
  destinations: {
    true: {
      button: { x: -786, y: 33, z: 753 },
      drop: { x: -793, y: 35.5, z: 746.5 },
    },
    false: {
      button: { x: -785, y: 33, z: 753 },
      drop: { x: -777, y: 35.5, z: 746.5 },
    },
  } satisfies Record<SortingDestination, { button: Vector3; drop: Vector3 }>,

  rules: {
    lv1: colors.flatMap<GiftCondition>((color) => [{ wrappingColor: color }, { ribbonColor: color }]),
    lv2: compound("AND"),
    lv3: [
      ...compound("AND"),
      ...compound("OR"),
      ...compound("AND", "wrapping"),
      ...compound("OR", "ribbon"),
      ...compound("AND", "ribbon"),
      ...compound("OR", "wrapping"),
    ],
  } satisfies Record<GameLevel, GiftCondition[]>,
  // クリア基準
  result: {
    lv1: {
      targetScore: 800,
    },
    lv2: {
      targetScore: 1000,
    },
    lv3: {
      targetScore: 1200,
    },
  } satisfies Record<
    GameLevel,
    {
      targetScore: number;
    }
  >,

  gifts,
};
