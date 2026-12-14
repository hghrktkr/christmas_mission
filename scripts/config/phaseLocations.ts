import type { Vector3 } from "@minecraft/server";
import { StoryState as S } from "./storyConfig";
import { fireplaces } from "./missionAccess";
import { mission1Config } from "./mission1Config";
import { mission3Config } from "./mission3Config";

const hall = { x: -836, y: 71, z: 753.5 };
const factory = fireplaces.mission1.destination;
const home = { x: -828, y: 71, z: 747 };
const entrance = { ...factory, z: factory.z - 2 };

type PhaseLocation = { spawn: Vector3; yaw: number; santa: Vector3; santaYaw: number };
function location(spawn: Vector3, santa = home, yaw = -90, santaYaw = 0): PhaseLocation {
  return { spawn: { ...spawn }, yaw, santa: { ...santa }, santaYaw };
}

// 向きは東 -90、南 0、西 90、北 180。サンタの歩行経路とは独立した配置。
export const phaseLocations: Record<S, PhaseLocation> = {
  [S.OPENING]: location(hall),
  [S.MISSION1_INTRO]: location(hall),
  [S.MISSION_1]: location(mission1Config.lv1.spawnPointRoom),
  [S.MISSION1_CLEARED]: location(hall),
  [S.MISSION2_INTRO]: location(factory, entrance, 180),
  [S.MISSION_2]: location(factory, home, 180),
  [S.MISSION2_CLEARED]: location(factory, home, 180),
  [S.MISSION3_INTRO]: location(hall),
  [S.MISSION_3]: location(mission3Config.start, home, 90),
  [S.MISSION3_CLEARED]: location(hall),
  [S.ENDING]: location(hall),
};
