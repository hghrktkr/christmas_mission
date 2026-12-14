import { Player, world } from "@minecraft/server";
import { GameLevel } from "../config/gameConfig";
import {
  DEFAULT_STORY_PROGRESS,
  isMissionCleared,
  MissionClearData,
  MissionId,
  STORY_PROGRESS_PROPERTY,
  StoryProgress,
  StoryState,
} from "../config/storyConfig";

/** ミッションごとの進行状態 */
const MISSION_STATES: Record<MissionId, { intro: StoryState; active: StoryState; cleared: StoryState }> = {
  mission1: {
    intro: StoryState.MISSION1_INTRO,
    active: StoryState.MISSION_1,
    cleared: StoryState.MISSION1_CLEARED,
  },
  mission2: {
    intro: StoryState.MISSION2_INTRO,
    active: StoryState.MISSION_2,
    cleared: StoryState.MISSION2_CLEARED,
  },
  mission3: {
    intro: StoryState.MISSION3_INTRO,
    active: StoryState.MISSION_3,
    cleared: StoryState.MISSION3_CLEARED,
  },
};

/** StoryState と NPC の scene_tag の対応 */
const SCENE_TAGS: Record<StoryState, string> = {
  [StoryState.OPENING]: "opening",
  [StoryState.MISSION1_INTRO]: "mission1_intro",
  [StoryState.MISSION_1]: "mission1",
  [StoryState.MISSION1_CLEARED]: "mission1_cleared",
  [StoryState.MISSION2_INTRO]: "mission2_intro",
  [StoryState.MISSION_2]: "mission2",
  [StoryState.MISSION2_CLEARED]: "mission2_cleared",
  [StoryState.MISSION3_INTRO]: "mission3_intro",
  [StoryState.MISSION_3]: "mission3",
  [StoryState.MISSION3_CLEARED]: "mission3_cleared",
  [StoryState.ENDING]: "ending",
};

const MISSION_IDS: MissionId[] = ["mission1", "mission2", "mission3"];
const LEVELS: GameLevel[] = ["lv1", "lv2", "lv3"];

/** ストーリーの進行・保存管理。ゲーム実行中フラグや演出は別の責務とする。 */
export class StoryManager {
  private static initialized = false;

  /** ワールドへの初回参加・再参加時に保存データを読み込む。死亡後のリスポーンでは初期化しない。 */
  static initialize(onReady: (player: Player, first: boolean) => void): void {
    if (this.initialized) return;
    this.initialized = true;

    const ready = (player: Player) => {
      try {
        const first = player.getDynamicProperty(STORY_PROGRESS_PROPERTY) === undefined;
        this.load(player);
        onReady(player, first);
      } catch (error) {
        world.sendMessage("[StoryManager initialize] " + String(error));
      }
    };
    world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
      if (initialSpawn) ready(player);
    });
    world.afterEvents.worldLoad.subscribe(() => world.getAllPlayers().forEach(ready));
  }

  /** 未保存の場合のみ初期データを作る。破損したデータは自動で上書きしない。 */
  static load(player: Player): StoryProgress {
    const raw = player.getDynamicProperty(STORY_PROGRESS_PROPERTY);

    if (raw === undefined) {
      const progress = this.createDefault();
      this.save(player, progress);
      return progress;
    }

    if (typeof raw !== "string") {
      throw new Error("[StoryManager load] 保存データが文字列ではありません");
    }

    const data: unknown = JSON.parse(raw);
    if (!this.isValidProgress(data)) {
      throw new Error("[StoryManager load] 保存データの形式が不正です");
    }

    return data;
  }

  /** フェーズと全レベルのクリア状況を一つのJSON文字列として保存する。 */
  private static save(player: Player, progress: StoryProgress): void {
    player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(progress));
  }

  static getState(player: Player): StoryState {
    return this.load(player).state;
  }

  static getSceneTag(player: Player): string {
    return SCENE_TAGS[this.getState(player)];
  }

  static getMissionClearData(player: Player, mission: MissionId): MissionClearData {
    return this.load(player).missions[mission];
  }

  /** サンタの依頼を引き受ける。OPENING以外では進行させない。 */
  static acceptRequest(player: Player): boolean {
    return this.transition(player, StoryState.OPENING, StoryState.MISSION1_INTRO);
  }

  /** 暖炉の移動完了、または2階への到着時に呼ぶ。到着判定自体は別の処理で行う。 */
  static arriveAtMission(player: Player, mission: "mission2" | "mission3"): boolean {
    if (mission === "mission2") {
      return this.transition(player, StoryState.MISSION1_CLEARED, StoryState.MISSION2_INTRO);
    }
    return this.transition(player, StoryState.MISSION2_CLEARED, StoryState.MISSION3_INTRO);
  }

  /** ストーリー上、現在のミッションを開始できるか。二重起動の防止はゲーム起動側で行う。 */
  static canStartMission(player: Player, mission: MissionId): boolean {
    const state = this.getState(player);
    const { intro, active, cleared } = MISSION_STATES[mission];
    return state === intro || state === active || state === cleared;
  }

  /** 実際にゲームを開始する直前に呼ぶ。再挑戦・クリア後の挑戦ではフェーズを戻さない。 */
  static startMission(player: Player, mission: MissionId): boolean {
    const progress = this.load(player);
    const { intro, active, cleared } = MISSION_STATES[mission];

    if (progress.state === active || progress.state === cleared) return true;
    if (progress.state !== intro) return false;

    progress.state = active;
    this.save(player, progress);
    return true;
  }

  /** 正常にゲームをクリアした場合のみ、各MissionManagerから呼ぶ。失敗時は呼ばない。 */
  static recordMissionClear(player: Player, mission: MissionId, lv: GameLevel): boolean {
    const progress = this.load(player);
    const { active, cleared } = MISSION_STATES[mission];

    if (progress.state !== active && progress.state !== cleared) return false;
    if (!LEVELS.includes(lv)) return false;

    const clearData = progress.missions[mission];
    clearData[lv] = true;

    // Lv1・Lv2の両方をクリアした場合のみストーリーを進める。Lv3は任意。
    if (progress.state === active && isMissionCleared(clearData)) {
      progress.state = cleared;
    }

    // クリア状況とフェーズを同時に保存する。
    this.save(player, progress);
    return true;
  }

  /** Mission3クリア後、サンタへの完了報告で呼ぶ。 */
  static finishStory(player: Player): boolean {
    return this.transition(player, StoryState.MISSION3_CLEARED, StoryState.ENDING);
  }

  /** 明示的に進行を初期化する。通常の再参加・死亡処理からは呼ばない。 */
  static reset(player: Player): StoryProgress {
    const progress = this.createDefault();
    this.save(player, progress);
    return progress;
  }

  private static transition(player: Player, from: StoryState, to: StoryState): boolean {
    const progress = this.load(player);
    if (progress.state !== from) return false;

    progress.state = to;
    this.save(player, progress);
    return true;
  }

  private static createDefault(): StoryProgress {
    // 既存DEFAULTのネストされたオブジェクトを共有しない。
    return {
      state: DEFAULT_STORY_PROGRESS.state,
      missions: {
        mission1: { ...DEFAULT_STORY_PROGRESS.missions.mission1 },
        mission2: { ...DEFAULT_STORY_PROGRESS.missions.mission2 },
        mission3: { ...DEFAULT_STORY_PROGRESS.missions.mission3 },
      },
    };
  }

  private static isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static isValidProgress(value: unknown): value is StoryProgress {
    if (!this.isRecord(value) || !this.isRecord(value.missions)) return false;
    if (typeof value.state !== "string" || !Object.values(StoryState).includes(value.state as StoryState)) {
      return false;
    }

    const missions = value.missions;
    return MISSION_IDS.every((mission) => {
      const clearData = missions[mission];
      return this.isRecord(clearData) && LEVELS.every((lv) => typeof clearData[lv] === "boolean");
    });
  }
}
