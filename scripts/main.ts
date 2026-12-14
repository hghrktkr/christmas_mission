import { InputPermissionCategory, Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { MinecraftItemTypes } from "@minecraft/vanilla-data";
import { isTestMode } from "./config/testMode";
import { GameLevel } from "./config/gameConfig";
import { MissionId } from "./config/storyConfig";
import { santaType } from "./config/storyPhaseConfig";
import { StoryManager } from "./managers/storyManager";
import { StoryPhaseManager } from "./managers/storyPhaseManager";
import { Mission1StageManager } from "./missions/mission1/mission1StageManager";
import { Mission2Manager } from "./missions/mission2/mission2Manager";
import { Mission3Manager } from "./missions/mission3/mission3Manager";

const levels: GameLevel[] = ["lv1", "lv2", "lv3"];
const managers = { mission1: Mission1StageManager, mission2: Mission2Manager, mission3: Mission3Manager };
const runningKey = "edu:running_mission";
let phase: StoryPhaseManager | undefined;
let busy = false;

function recover(player: Player) {
  const interrupted = player.getDynamicProperty(runningKey);
  if (!interrupted) return;
  if (interrupted === "mission1") {
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Camera, true);
    player.camera.clear();
  }
  if (interrupted === "mission2") Mission2Manager.recover();
  if (interrupted === "mission3") Mission3Manager.recover(player);
  player.stopMusic();
  player.setDynamicProperty(runningKey, undefined);
}

StoryManager.initialize((player, first) => {
  if (phase?.player.isValid && phase.player.id === player.id) return;
  phase = new StoryPhaseManager(player);
  try {
    recover(player);
  } finally {
    phase.applyPhase(first ? "enter" : "restore");
  }
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  if (phase?.player.id === playerId) phase = undefined;
});

system.runInterval(() => {
  if (!busy && phase?.player.isValid) {
    try {
      recover(phase.player);
      phase.refresh();
    } catch (error) {
      console.warn(String(error));
    }
  }
}, 20);

world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => {
  if (!busy && phase?.player.id === player.id && target.isValid && target.typeId === santaType) phase.notify("talk");
});

async function launch(player: Player, mission: MissionId, requested?: GameLevel): Promise<void> {
  const ui = phase;
  if (busy || !player.isValid || ui?.player.id !== player.id || !StoryManager.canStartMission(player, mission)) return;
  busy = true;
  let started = false;
  try {
    let level = requested;
    if (!level) {
      const cleared = StoryManager.getMissionClearData(player, mission);
      const form = new ActionFormData()
        .title("ミッション" + mission.slice(-1))
        .body("レベルを えらぼう！ Lv1 と Lv2 を クリアすると つぎに すすめるよ。");
      for (const lv of levels)
        form.button("Lv" + lv.slice(-1) + (lv === "lv3" ? "（おまけ）" : "") + (cleared[lv] ? " ★ クリア" : ""));
      const response = await form.show(player);
      if (response.canceled || response.selection === undefined) return;
      level = levels[response.selection];
    }
    if (!level || !player.isValid || ui !== phase) return;
    const Manager = managers[mission];
    const game = new Manager(level);
    if (game instanceof Mission1StageManager && !game.prepare(player)) return;
    if (!StoryManager.startMission(player, mission)) return;
    started = true;
    ui.pause();
    ui.applyPhase("refresh");
    player.setDynamicProperty(runningKey, mission);
    const cleared = await game.runGame(player);
    if (!player.isValid || ui !== phase) return;
    player.setDynamicProperty(runningKey, undefined);
    if (cleared && StoryManager.recordMissionClear(player, mission, level)) ui.applyPhase("enter");
  } catch (error) {
    world.sendMessage("[Mission] " + String(error));
    if (player.isValid && ui === phase) recover(player);
  } finally {
    busy = false;
    if (started && player.isValid && ui === phase) ui.resume();
  }
}

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  const type = itemStack.typeId;
  if (type === MinecraftItemTypes.Stick && source.isValid) {
    const level = isTestMode ? (source.isSneaking ? "lv3" : "lv1") : undefined;
    void launch(source, "mission1", level);
  }
  if (type === MinecraftItemTypes.EndRod) void launch(source, "mission2");
  if (type === MinecraftItemTypes.BreezeRod) void launch(source, "mission3");
});

system.afterEvents.scriptEventReceive.subscribe(({ id, message, initiator, sourceEntity }) => {
  if (id !== "edu:story" || busy || !phase) return;
  const player = initiator ?? sourceEntity;
  if (!(player instanceof Player) || !player.isValid || player.id !== phase.player.id) return;
  const start = /^start (mission[123]) (lv[123])$/.exec(message);
  if (start) {
    void launch(player, start[1] as MissionId, start[2] as GameLevel);
    return;
  }
  if (message === "tree_seen") {
    phase.notify("tree");
    return;
  }
  const changed =
    (message === "accept_request" && StoryManager.acceptRequest(player)) ||
    (message === "arrive_mission2" && StoryManager.arriveAtMission(player, "mission2")) ||
    (message === "arrive_mission3" && StoryManager.arriveAtMission(player, "mission3")) ||
    (message === "finish_story" && StoryManager.finishStory(player));
  if (changed) phase.applyPhase("enter");
});
