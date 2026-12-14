import type { Vector3 } from "@minecraft/server";
import { StoryState as S } from "./storyConfig";
import { fireplaces } from "./missionAccess";
import { mission1Config } from "./mission1Config";
import { mission3Config } from "./mission3Config";

const hall = { x: -836, y: 71, z: 753.5 };
const factory = fireplaces.mission1.destination;
const home = { x: -828, y: 71, z: 747 };
const machine = { x: -816, y: 71, z: 748 };
const arrival = { x: -791, y: 31, z: 754 };
const sorting = { ...arrival, y: 34 };
const upstairs = { x: -815, y: 80, z: 762 };

export const santaRoutes = {
  opening: [home, { x: -825, y: 71, z: 747 }, { x: -825, y: 71, z: 753 }, { x: -816, y: 71, z: 753 }, machine],
  mission1: [machine, { x: -816, y: 71, z: 753 }, { x: -795, y: 71, z: 753 }],
  mission2: [sorting, { x: -791, y: 34, z: 750 }, { x: -786, y: 31, z: 750 }, { x: -786, y: 31, z: 743 }],
};

type PhaseLocation = { spawn: Vector3; yaw: number; santa: Vector3; santaYaw: number };
function location(spawn: Vector3, santa = home, yaw = -90, santaYaw = 0): PhaseLocation {
  return { spawn: { ...spawn }, yaw, santa: { ...santa }, santaYaw };
}

// 向きは東 -90、南 0、西 90、北 180。サンタの歩行経路とは独立した配置。
export const phaseLocations: Record<S, PhaseLocation> = {
  [S.OPENING]: location(hall),
  [S.MISSION1_INTRO]: location(hall, machine),
  [S.MISSION_1]: location(mission1Config.lv1.spawnPointRoom, machine),
  [S.MISSION1_CLEARED]: location(hall, arrival, -90, -90),
  [S.MISSION2_INTRO]: location(factory, arrival, 180, -90),
  [S.MISSION_2]: location(factory, sorting, 180, -90),
  [S.MISSION2_CLEARED]: location(factory, upstairs, 180, 180),
  [S.MISSION3_INTRO]: location(mission3Config.start, upstairs, 90, 180),
  [S.MISSION_3]: location(mission3Config.start, upstairs, 90, 180),
  [S.MISSION3_CLEARED]: location(mission3Config.start, upstairs, 90, 180),
  [S.ENDING]: location(hall, upstairs, -90, 180),
};
