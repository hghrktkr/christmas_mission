import { GameMode, GameRule, system, world } from "@minecraft/server";
import { StoryState } from "../config/storyConfig";
import { gameRuleConfig } from "../config/gameRuleConfig";
const keys = Object.values(GameRule);
const rules = gameRuleConfig;
let locked = false;
let coordinates = rules.showCoordinates;
const failed = new Set();
function enforceRule(key) {
    if (!locked)
        return;
    // 一部のルールを変更できない環境でも他の設定とストーリーの復旧を続ける。
    try {
        if (key === GameRule.ShowCoordinates) {
            if (world.gameRules.showCoordinates !== coordinates)
                world.gameRules.showCoordinates = coordinates;
        }
        else if (world.gameRules[key] !== rules[key]) {
            world.gameRules[key] = rules[key];
        }
        failed.delete(key);
    }
    catch (error) {
        if (!failed.has(key))
            console.warn("[GameRule] " + key + ": " + String(error));
        failed.add(key);
    }
}
function enforce(player) {
    if (!locked)
        return;
    if (player.getGameMode() !== GameMode.Adventure)
        player.setGameMode(GameMode.Adventure);
    for (const key of keys)
        enforceRule(key);
}
// 1人用。ENDING では設定の強制だけを停止する。
export function applySettings(player, state) {
    locked = state !== StoryState.ENDING;
    coordinates = rules.showCoordinates;
    if (!locked)
        return;
    enforce(player);
}
export function missionCoordinates(visible) {
    coordinates = visible;
    if (world.gameRules.showCoordinates !== visible)
        world.gameRules.showCoordinates = visible;
}
// 変更要求後はサーバー側が既に Adventure でも明示的に再適用する。
function reapplyAdventure(player) {
    system.run(() => {
        if (locked && player.isValid)
            player.setGameMode(GameMode.Adventure);
    });
}
export function watchSettings() {
    world.beforeEvents.playerGameModeChange.subscribe((event) => {
        if (!locked || event.toGameMode === GameMode.Adventure)
            return;
        // キャンセルだけではクライアント側に変更先の表示が残る場合に備える。
        const player = event.player;
        try {
            event.toGameMode = GameMode.Adventure;
        }
        catch {
            event.cancel = true;
        }
        reapplyAdventure(player);
    });
    world.afterEvents.playerGameModeChange.subscribe(({ player, toGameMode }) => {
        if (!locked || toGameMode === GameMode.Adventure)
            return;
        reapplyAdventure(player);
    });
    world.afterEvents.gameRuleChange.subscribe(({ rule }) => enforceRule(rule));
    // 設定画面などからイベントを通らずに変更された場合の再確認。
    system.runInterval(() => {
        if (!locked)
            return;
        const player = world.getAllPlayers()[0];
        if (player)
            enforce(player);
    }, 20);
}
//# sourceMappingURL=worldSettings.js.map