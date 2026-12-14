import { PlayerPermissionLevel, Player, system, world, Vector3 } from "@minecraft/server";
import { fireplaces } from "../config/missionAccess";
import { GameLevel } from "../config/gameConfig";
import {
  DEFAULT_STORY_PROGRESS,
  isMissionCleared,
  MissionId,
  STORY_PROGRESS_PROPERTY,
  StoryProgress,
  StoryState as S,
} from "../config/storyConfig";
import { NpcManager } from "./npcManager";
import { entityWalk } from "../utils/teleport";
import { broadcastTitle, setActionBar } from "../utils/message";

export const ids: MissionId[] = ["mission1", "mission2", "mission3"];
export const levels: GameLevel[] = ["lv1", "lv2", "lv3"];

export function load(player: Player): StoryProgress {
  const raw = player.getDynamicProperty(STORY_PROGRESS_PROPERTY);
  const data: StoryProgress = JSON.parse(raw === undefined ? JSON.stringify(DEFAULT_STORY_PROGRESS) : String(raw));
  if (
    !Object.values(S).includes(data.state) ||
    !ids.every((id) => levels.every((lv) => typeof data.missions?.[id]?.[lv] === "boolean"))
  ) {
    throw new Error("Invalid story progress");
  }
  return data;
}

const intros = [S.MISSION1_INTRO, S.MISSION2_INTRO, S.MISSION3_INTRO];
const playing = [S.MISSION_1, S.MISSION_2, S.MISSION_3];
const home = { x: -828, y: 71, z: 747 };
const walks: Partial<Record<S, Vector3>> = {};
// 建築側の保存名と原点が確定したら登録する。
const trees: Partial<Record<"mission1" | "mission2", { name: string; origin: Vector3 }>> = {};

function santa() {
  const dim = world.getDimension("overworld");
  const data = { type: "edu:santa_claus_red", name: "サンタクロース", dim, pos: home };
  const existing = NpcManager.get(data) ?? dim.getEntities({ type: data.type })[0];
  if (existing) {
    existing.nameTag = data.name;
    return existing;
  }
  if (!dim.getBlock(home)) return;
  const npc = NpcManager.spawn(data);
  npc.setRotation({ x: 0, y: 0 });
  return npc;
}

function prepareDialogue(state: S) {
  const npc = santa();
  if (!npc) return;
  // 工場の帰りの暖炉はまだ閉じているため、説明中は同じサンタを到着地点のそばに置く。
  if (state === S.MISSION2_INTRO) {
    const { x, y, z } = fireplaces.mission1.destination;
    npc.teleport({ x, y, z: z - 2 }, { rotation: { x: 0, y: 0 } });
  } else if (state === S.OPENING || state === S.MISSION_2 || state === S.MISSION3_INTRO) {
    npc.teleport(home, { rotation: { x: 0, y: 0 } });
  }
  const scene = state.toLowerCase().replace("mission_", "mission");
  NpcManager.changeDialogue(npc, scene);
}

export function guide(player: Player, data: StoryProgress) {
  const i = playing.indexOf(data.state);
  let hint = "サンタクロースに はなしかけよう！";
  if (i >= 0) {
    hint = "ミッション" + (i + 1) + " の ボタンで レベル1に ちょうせんしよう！";
  }
  if (data.state === S.MISSION1_CLEARED) hint = "だんろに はいって こうじょうへ いこう！";
  if (data.state === S.MISSION2_CLEARED) hint = "だんろから いえに もどろう！";
  if (data.state === S.ENDING) hint = "";
  setActionBar(player, hint);
  prepareDialogue(data.state);
}

function advance(player: Player, data: StoryProgress, state: S) {
  data.state = state;
  player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
  guide(player, data);
  const target = walks[state];
  if (target) {
    const npc = santa();
    if (npc) void entityWalk(npc.dimension, npc.typeId, npc.location, target, npc.nameTag).catch(console.warn);
  }
  if (state === S.ENDING) broadcastTitle("§6メリークリスマス！", "クリアおめでとう！");
}

export function arrived(player: Player, data: StoryProgress, id: MissionId) {
  if (id === "mission1" && data.state === S.MISSION1_CLEARED) advance(player, data, S.MISSION2_INTRO);
  if (id === "mission2" && data.state === S.MISSION2_CLEARED) advance(player, data, S.MISSION3_INTRO);
}

export function canStart(player: Player, data: StoryProgress, id: MissionId) {
  const i = ids.indexOf(id);
  if (isMissionCleared(data.missions[id])) return true;
  if (!ids.slice(0, i).every((key) => isMissionCleared(data.missions[key]))) {
    player.sendMessage("まえの ミッションの レベル1を クリアしよう！");
    return false;
  }
  if (data.state === S.OPENING || data.state === intros[i]) {
    player.sendMessage("§eまずは サンタクロースに はなしかけよう！");
    return false;
  }
  if (data.state === playing[i]) return true;
  guide(player, data);
  return false;
}

export function placeTree(id: "mission1" | "mission2") {
  const tree = trees[id];
  if (tree) world.structureManager.place(tree.name, world.getDimension("overworld"), tree.origin);
}

export function startStory(busy: () => boolean) {
  world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
    if (!initialSpawn) return;
    world.gameRules.showCoordinates = false;
    const data = load(player);
    if (data.state === S.OPENING) {
      player.teleport(
        { x: -836, y: 71, z: 753.5 },
        { dimension: world.getDimension("overworld"), rotation: { x: 0, y: -90 } }
      );
      broadcastTitle("Christmas Missions!!", "サンタクロースの おてつだい");
    }
    // 旧版の進行状態を Lv1 の記録と照合する。
    const missing = ids.findIndex((id) => !isMissionCleared(data.missions[id]));
    const order = Object.values(S);
    if (missing >= 0 && order.indexOf(data.state) > order.indexOf(playing[missing])) data.state = intros[missing];
    const current = playing.indexOf(data.state);
    if (current >= 0 && isMissionCleared(data.missions[ids[current]])) {
      data.state = [S.MISSION1_CLEARED, S.MISSION2_CLEARED, S.MISSION3_CLEARED][current];
    }
    player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
    system.runTimeout(() => {
      if (player.isValid && !busy()) guide(player, load(player));
    }, 10);
  });
  system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
    if (id !== "edu:story" || busy()) return;
    const player = world.getAllPlayers()[0];
    if (!player) return;
    const data = load(player);
    if (
      message === "status" &&
      sourceEntity instanceof Player &&
      sourceEntity.playerPermissionLevel >= PlayerPermissionLevel.Operator
    ) {
      sourceEntity.sendMessage(JSON.stringify(data));
      return;
    }
    if (sourceEntity?.typeId !== "edu:santa_claus_red" && sourceEntity?.id !== player.id) return;
    if (message === "accept_request" && data.state === S.OPENING) advance(player, data, S.MISSION1_INTRO);
    const i = intros.indexOf(data.state);
    if (i >= 0 && message === "ready_" + (i + 1)) advance(player, data, playing[i]);
    if (
      message === "finish_story" &&
      data.state === S.MISSION3_CLEARED &&
      ids.every((key) => isMissionCleared(data.missions[key]))
    )
      advance(player, data, S.ENDING);
  });
}
