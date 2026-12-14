import { playBgm } from "../utils/music";
import { playRoute } from "./storyEffectManager";
import { syncTree } from "./treeManager";
import { ACTIVITY, setCheckpoint, restoreStage, isStopping } from "./recovery";
import { BlockVolume, LocationInUnloadedChunkError, Player, Vector3, world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { canStart, guide, arrived, ids, levels, load } from "./storyManager";
import { setActionBar } from "../utils/message";
import { fadeTp } from "../utils/teleport";
import { Area, fireplaces, startButtons } from "../config/missionAccess";
import { GameLevel } from "../config/gameConfig";
import { isMissionCleared, MissionId, STORY_PROGRESS_PROPERTY, StoryProgress, StoryState } from "../config/storyConfig";
import { Mission1StageManager } from "../missions/mission1/mission1StageManager";
import { Mission2Manager } from "../missions/mission2/mission2Manager";
import { Mission3Manager } from "../missions/mission3/mission3Manager";

const clearedStates = [StoryState.MISSION1_CLEARED, StoryState.MISSION2_CLEARED, StoryState.MISSION3_CLEARED];
const routes = ["mission1", "mission2"] as const;

function recordClear(player: Player, id: MissionId, lv: GameLevel): void {
  const data = load(player);
  if (data.missions[id][lv]) return;
  data.missions[id][lv] = true;
  const cleared = clearedStates[ids.indexOf(id)];
  const states = Object.values(StoryState);
  if (isMissionCleared(data.missions[id]) && states.indexOf(data.state) < states.indexOf(cleared)) data.state = cleared;
  player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
}

export async function chooseMission(player: Player, id: MissionId): Promise<void> {
  const data = load(player);
  if (!canStart(player, data, id)) {
    return;
  }
  const flags = data.missions[id];
  const available = levels.filter((_, i) => i === 0 || flags[levels[i - 1]]);
  const form = new ActionFormData()
    .title("ミッション " + (ids.indexOf(id) + 1))
    .body("ちょうせんする レベルを えらぼう！");
  for (const lv of available) form.button("レベル " + lv[2] + (flags[lv] ? "  §aクリア！" : ""));
  const result = await form.show(player);
  if (isStopping() || result.canceled || result.selection === undefined || !player.isValid) return;
  const lv = available[result.selection];
  if (!lv) return;
  let firstClear = false;
  const onClear = () => {
    if (isStopping() || firstClear) return;
    recordClear(player, id, lv);
    firstClear = lv === "lv1" && !flags.lv1;
  };
  const Manager = { mission1: Mission1StageManager, mission2: Mission2Manager, mission3: Mission3Manager }[id];
  restoreStage();
  player.setDynamicProperty(ACTIVITY, id);
  try {
    setCheckpoint(player, [StoryState.MISSION_1, StoryState.MISSION_2, StoryState.MISSION_3][ids.indexOf(id)]);
    setActionBar(player, "");
    try {
      await new Manager(lv, onClear).runGame(player);
    } finally {
      // リザルトが閉じたら、ツリーやサンタの演出に入る前に通常曲へ戻す。
      if (!isStopping()) playBgm(player, "edu.main_bgm");
    }
    if (firstClear && player.isValid && !isStopping()) {
      if (id === "mission3") {
        player.sendMessage({ translate: "message.story.mission3_cleared" });
      } else {
        const current = load(player);
        const ready = syncTree(current);
        openNearby(player, current);
        await playRoute(player, id, ready);
        if (player.isValid && !isStopping())
          player.sendMessage({
            translate: id === "mission1" ? "message.story.factory_wait" : "message.story.mission2_return",
          });
      }
    }
  } finally {
    if (player.isValid && !isStopping()) {
      player.setDynamicProperty(ACTIVITY, undefined);
      guide(player, load(player));
    }
  }
}

function contains([a, b]: Area, p: Vector3): boolean {
  return (["x", "y", "z"] as const).every((k) => p[k] >= Math.min(a[k], b[k]) && p[k] < Math.max(a[k], b[k]) + 1);
}

// 離れた暖炉はチャンクが読み込まれた時に開く。1人用ワールドで開放状態は永続。
const opened = new Set<MissionId>();
function openNearby(player: Player, data: StoryProgress): void {
  for (const id of routes) {
    const key = "edu:relock_" + id;
    const unlocked = isMissionCleared(data.missions[id]);
    if (opened.has(id) || (!unlocked && !world.getDynamicProperty(key))) continue;
    const { bars } = fireplaces[id];
    const dim = player.dimension;
    try {
      if (!bars.every((pos) => dim.getBlock(pos))) continue;
    } catch (error) {
      if (error instanceof LocationInUnloadedChunkError) continue;
      throw error;
    }
    if (!unlocked) {
      dim.fillBlocks(new BlockVolume(...bars), "minecraft:iron_bars", {
        blockFilter: { includeTypes: ["minecraft:air"] },
      });
      world.setDynamicProperty(key, undefined);
      continue;
    }
    world.setDynamicProperty(key, undefined);
    dim.fillBlocks(new BlockVolume(...bars), "minecraft:air", {
      blockFilter: { includeTypes: ["minecraft:iron_bars"] },
    });
    opened.add(id);
  }
}

let insideLastTick = false;
let moving = false;
export function isMoving() {
  return moving;
}
export function resetRoutes() {
  opened.clear();
  insideLastTick = false;
  for (const id of routes) world.setDynamicProperty("edu:relock_" + id, true);
}
export function watchFireplaces(isBusy: () => boolean): void {
  system.runInterval(async () => {
    if (moving) return;
    const player = world.getAllPlayers()[0];
    if (!player || player.dimension.id !== "minecraft:overworld") {
      insideLastTick = false;
      return;
    }
    const id = routes.find((key) => contains(fireplaces[key].bars, player.location));
    if (isBusy()) {
      insideLastTick = false;
      return;
    }
    const entered = !!id && !insideLastTick;
    insideLastTick = !!id;
    if (!entered && (opened.size === routes.length || system.currentTick % 20 !== 0)) return;
    try {
      if (player.getDynamicProperty(STORY_PROGRESS_PROPERTY) === undefined) return;
      const data = load(player);
      openNearby(player, data);
      if (!id || !entered || !opened.has(id) || !isMissionCleared(data.missions[id])) return;
      const { destination, arrivalYaw } = fireplaces[id];
      moving = true;
      player.setDynamicProperty(ACTIVITY, "fireplace");
      player.sendMessage({ translate: "message.story.fireplace" });
      await fadeTp(player, destination);
      if (arrivalYaw !== undefined && player.isValid) player.setRotation({ x: 0, y: arrivalYaw });
      if (player.isValid && !isStopping()) arrived(player, load(player), id);
    } catch (error) {
      console.warn(String(error));
      if (moving && player.isValid) player.sendMessage("いどうできなかったよ。だんろに もういちど はいってね。");
    } finally {
      if (moving && player.isValid) player.setDynamicProperty(ACTIVITY, undefined);
      moving = false;
    }
  }, 1);
}

export function buttonMission(pos: Vector3): MissionId | undefined {
  return ids.find((id) => contains([startButtons[id], startButtons[id]], pos));
}
