import { GameMode, GameRule, GameRules, Player, system, world } from "@minecraft/server";
import { StoryState } from "../config/storyConfig";

// 初回のワールド設定より優先する値。座標表示は Mission1 が制御する。
export const ruleOverrides: Partial<Omit<GameRules, "showCoordinates">> = {};
const property = "edu:story_rules_v1";
const keys = Object.values(GameRule);
type Rules = Partial<GameRules>;
let baseline: Rules | undefined;
let locked = false;
let coordinates = false;

function readBaseline(): Rules {
  const raw = world.getDynamicProperty(property);
  const rules: Rules = typeof raw === "string" ? JSON.parse(raw) : {};
  let changed = false;
  function capture<K extends keyof GameRules>(key: K) {
    if (key === "showCoordinates") return;
    const current = world.gameRules[key];
    if (typeof current !== "boolean" && typeof current !== "number") return;
    if (typeof rules[key] !== typeof current) {
      rules[key] = current;
      changed = true;
    }
  }
  for (const key of keys) capture(key);
  if (changed) world.setDynamicProperty(property, JSON.stringify(rules));
  return { ...rules, ...ruleOverrides };
}

function enforceRule<K extends keyof GameRules>(key: K) {
  if (!locked || !baseline) return;
  if (key === "showCoordinates") {
    if (world.gameRules.showCoordinates !== coordinates) world.gameRules.showCoordinates = coordinates;
    return;
  }
  const expected = baseline[key];
  if (expected !== undefined && world.gameRules[key] !== expected) world.gameRules[key] = expected;
}

function enforce(player: Player) {
  if (!locked) return;
  if (player.getGameMode() !== GameMode.Adventure) player.setGameMode(GameMode.Adventure);
  for (const key of keys) enforceRule(key);
}

// 1人用。ENDING では設定の強制だけを停止する。
export function applySettings(player: Player, state: StoryState) {
  locked = state !== StoryState.ENDING;
  coordinates = false;
  if (!locked) return;
  baseline ??= readBaseline();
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
