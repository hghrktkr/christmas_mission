import type { Vector3 } from "@minecraft/server";
import type { MissionId } from "./storyConfig";

// 同じオーバーワールド内のブロック座標。範囲は両端を含む。
export type Area = [Vector3, Vector3];
export interface Fireplace {
  bars: Area;
  destination: Vector3;
  arrivalYaw?: number;
}

// 開始ボタン本体を指定し、仕分け用ボタンとは分ける。
export const startButtons: Record<MissionId, Vector3> = {
  mission1: { x: -814, y: 72, z: 750 },
  mission2: { x: -791, y: 32, z: 754 },
  mission3: { x: -815, y: 81, z: 760 },
};

// 鉄格子の撤去範囲をそのまま進入判定に使う。
export const fireplaces: Record<"mission1" | "mission2", Fireplace> = {
  mission1: {
    bars: [
      { x: -796, y: 71, z: 752 },
      { x: -796, y: 72, z: 755 },
    ],
    destination: { x: -785.5, y: 33, z: 758 },
    arrivalYaw: 180,
  },
  mission2: {
    bars: [
      { x: -786, y: 31, z: 743 },
      { x: -785, y: 32, z: 743 },
    ],
    destination: { x: -798, y: 71, z: 754.5 },
  },
};
