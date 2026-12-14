import { Player, system, world } from "@minecraft/server";
import { phases, santaPositions, santaType } from "../config/storyPhaseConfig";
import { isMissionCleared, StoryProgress, StoryState as S } from "../config/storyConfig";
import { titleUntil } from "../utils/message";
import { NpcManager } from "./npcManager";
import { StoryManager } from "./storyManager";

export function guidance(progress: StoryProgress, talked: boolean, sawTree: boolean): string {
  const { state, missions } = progress;
  const phase = phases[state];
  if ("mission" in phase) {
    const { lv1, lv2 } = missions[phase.mission];
    const n = Number(lv1) + Number(lv2);
    return (
      "§eミッション" + phase.mission.slice(-1) + "：クリア " + n + "/2｜Lv" + (lv1 ? 2 : 1) + "に ちょうせんしよう！"
    );
  }
  if (state === S.MISSION1_CLEARED) {
    if (sawTree) return "§eまほうの だんろに はいろう！";
    if (talked) return "§eそとの ツリーを みにいこう！";
  }
  if (state === S.MISSION2_CLEARED && talked) return "§eサンタの いえの 2かいへ むかおう！";
  return (state === S.ENDING ? "§a" : "§e") + phase.guide;
}

// 1人1ワールド。保存済みの状態から再構成できる表示だけを保持する。
export class StoryPhaseManager {
  private state?: S;
  private talked = false;
  private sawTree = false;
  private appliedNpc?: string;
  private pendingTitle?: S;
  private retrying = false;
  private paused = false;

  constructor(readonly player: Player) {}

  pause(): void {
    this.paused = true;
    this.pendingTitle = undefined;
    this.player.onScreenDisplay.setActionBar("");
    this.player.onScreenDisplay.setTitle("");
  }

  resume(): void {
    this.paused = false;
    this.refresh();
  }

  notify(kind: "talk" | "tree"): void {
    if (this.paused) return;
    if (kind === "talk") this.talked = true;
    if (kind === "tree" && this.state === S.MISSION1_CLEARED) this.sawTree = true;
    this.refresh();
  }

  applyPhase(mode: "enter" | "restore" | "refresh"): void {
    const next = StoryManager.getState(this.player);
    if (next !== this.state || mode === "restore") {
      this.pendingTitle = mode === "enter" ? next : undefined;
      this.state = next;
      this.talked = false;
      this.sawTree = false;
      this.appliedNpc = undefined;
    }
    this.refresh();
  }

  refresh(): void {
    const player = this.player;
    if (!player.isValid || this.paused) return;
    const progress = StoryManager.load(player);
    const { state, missions } = progress;
    if (state !== this.state) return this.applyPhase("refresh");
    const phase = phases[state];
    if (this.pendingTitle === state && system.currentTick >= titleUntil) {
      if (phase.title)
        player.onScreenDisplay.setTitle(phase.title, {
          subtitle: phase.subtitle,
          fadeInDuration: 10,
          stayDuration: 50,
          fadeOutDuration: 10,
        });
      this.pendingTitle = undefined;
    }
    player.onScreenDisplay.setActionBar(guidance(progress, this.talked, this.sawTree));

    // 建築側のコマンドから利用する累積解放フラグ。保存の正本は StoryProgress。
    const first = isMissionCleared(missions.mission1);
    const second = isMissionCleared(missions.mission2);
    const flags = {
      "edu:m1_open": state !== S.OPENING,
      "edu:tree_complete": first,
      "edu:fireplace_open": first,
      "edu:return_open": second,
      "edu:upstairs_open": second,
      "edu:story_ending": state === S.ENDING,
    };
    for (const [tag, enabled] of Object.entries(flags)) {
      if (enabled !== player.hasTag(tag)) {
        if (enabled) player.addTag(tag);
        else player.removeTag(tag);
      }
    }
    try {
      this.syncSanta(state);
    } catch (error) {
      if (!this.retrying) console.warn(String(error));
      this.retrying = true;
    }
  }

  private syncSanta(state: S): void {
    const site = santaPositions[phases[state].site];
    const dim = site ? world.getDimension(site.dimension) : this.player.dimension;
    const key = "edu:story_santa_id";
    const id = world.getDynamicProperty(key);
    // 未ロードの登録済み個体を置き換えない。
    let npc = typeof id === "string" ? world.getEntity(id) : dim.getEntities({ type: santaType })[0];
    if (!npc && id !== undefined) {
      this.appliedNpc = undefined;
      return;
    }
    if (site && !dim.getBlock(site.pos)) return;
    if (!npc && site) npc = NpcManager.spawn({ type: santaType, dim, pos: site.pos, name: "" });
    if (!npc?.isValid || npc.typeId !== santaType) return;
    if (id === undefined) world.setDynamicProperty(key, npc.id);
    const scene =
      this.sawTree && state === S.MISSION1_CLEARED ? "mission1_fireplace" : StoryManager.getSceneTag(this.player);
    const token = npc.id + "|" + scene;
    if (this.appliedNpc === token) return;
    if (site && !npc.tryTeleport(site.pos, { dimension: dim, rotation: { x: 0, y: site.yaw ?? npc.getRotation().y } }))
      return;
    if (NpcManager.changeDialogue(npc, scene)) {
      this.appliedNpc = token;
      this.retrying = false;
    }
  }
}
