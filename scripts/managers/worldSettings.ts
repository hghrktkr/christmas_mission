import { GameMode, GameRule, GameRules, Player, system, world } from "@minecraft/server";
import { StoryState } from "../config/storyConfig";
import { gameRuleConfig } from "../config/gameRuleConfig";

const keys = Object.values(GameRule);
const rules: GameRules = gameRuleConfig;
let locked = false;
let coordinates: boolean = rules.showCoordinates;
const failed = new Set<keyof GameRules>();

function enforceRule<K extends keyof GameRules>(key: K) {
  if (!locked) return;
  // 一部のルールを変更できない環境でも他の設定とストーリーの復旧を続ける。
  try {
    if (key === GameRule.ShowCoordinates) {
      if (world.gameRules.showCoordinates !== coordinates) world.gameRules.showCoordinates = coordinates;
    } else if (world.gameRules[key] !== rules[key]) {
      world.gameRules[key] = rules[key];
    }
    failed.delete(key);
  } catch (error) {
    if (!failed.has(key)) console.warn("[GameRule] " + key + ": " + String(error));
    failed.add(key);
  }
}

function enforce(player: Player) {
  if (!locked) return;
  if (player.getGameMode() !== GameMode.Adventure) player.setGameMode(GameMode.Adventure);
  for (const key of keys) enforceRule(key);
}

// 1人用。ENDING では設定の強制だけを停止する。
export function applySettings(player: Player, state: StoryState) {
  locked = state !== StoryState.ENDING;
  coordinates = rules.showCoordinates;
  if (!locked) return;
  enforce(player);
}

export function missionCoordinates(visible: boolean) {
  coordinates = visible;
  if (world.gameRules.showCoordinates !== visible) world.gameRules.showCoordinates = visible;
}

export function watchSettings() {
  world.beforeEvents.playerGameModeChange.subscribe((event) => {
    if (locked && event.toGameMode !== GameMode.Adventure) event.cancel = true;
  });
  world.afterEvents.gameRuleChange.subscribe(({ rule }) => enforceRule(rule));
  // 設定画面などからイベントを通らずに変更された場合の再確認。
  system.runInterval(() => {
    if (!locked) return;
    const player = world.getAllPlayers()[0];
    if (player) enforce(player);
  }, 20);
}
