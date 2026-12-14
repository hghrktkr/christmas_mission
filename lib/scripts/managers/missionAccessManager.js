import { BlockVolume, LocationInUnloadedChunkError, world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { fadeTp } from "../utils/teleport";
import { fireplaces, startButtons } from "../config/missionAccess";
import { DEFAULT_STORY_PROGRESS, isMissionCleared, STORY_PROGRESS_PROPERTY, StoryState, } from "../config/storyConfig";
import { Mission1StageManager } from "../missions/mission1/mission1StageManager";
import { Mission2Manager } from "../missions/mission2/mission2Manager";
import { Mission3Manager } from "../missions/mission3/mission3Manager";
const ids = ["mission1", "mission2", "mission3"];
const levels = ["lv1", "lv2", "lv3"];
const clearedStates = [StoryState.MISSION1_CLEARED, StoryState.MISSION2_CLEARED, StoryState.MISSION3_CLEARED];
const routes = ["mission1", "mission2"];
function load(player) {
    const raw = player.getDynamicProperty(STORY_PROGRESS_PROPERTY);
    const data = JSON.parse(raw === undefined ? JSON.stringify(DEFAULT_STORY_PROGRESS) : String(raw));
    if (!Object.values(StoryState).includes(data.state) ||
        !ids.every((id) => levels.every((lv) => typeof data.missions?.[id]?.[lv] === "boolean"))) {
        throw new Error("Invalid story progress");
    }
    return data;
}
function recordClear(player, id, lv) {
    const data = load(player);
    if (data.missions[id][lv])
        return;
    data.missions[id][lv] = true;
    const cleared = clearedStates[ids.indexOf(id)];
    const states = Object.values(StoryState);
    if (lv === "lv1" && states.indexOf(data.state) < states.indexOf(cleared))
        data.state = cleared;
    player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
    if (lv === "lv1" && id !== "mission3") {
        openNearby(player, data);
        player.sendMessage(id === "mission1" ? "だんろに はいって こうじょうへ いこう！" : "だんろに はいって やかたに もどろう！");
    }
}
export async function chooseMission(player, id) {
    const data = load(player);
    const previous = ids[ids.indexOf(id) - 1];
    if (previous && !isMissionCleared(data.missions[previous])) {
        player.sendMessage("まえの ミッションの レベル1を クリアしよう！");
        return;
    }
    const flags = data.missions[id];
    const available = levels.filter((_, i) => i === 0 || flags[levels[i - 1]]);
    const form = new ActionFormData()
        .title("ミッション " + (ids.indexOf(id) + 1))
        .body("ちょうせんする レベルを えらぼう！");
    for (const lv of available)
        form.button("レベル " + lv[2] + (flags[lv] ? "  §aクリア！" : ""));
    const result = await form.show(player);
    if (result.canceled || result.selection === undefined || !player.isValid)
        return;
    const lv = available[result.selection];
    if (!lv)
        return;
    const onClear = () => recordClear(player, id, lv);
    const Manager = { mission1: Mission1StageManager, mission2: Mission2Manager, mission3: Mission3Manager }[id];
    await new Manager(lv, onClear).runGame(player);
}
function contains([a, b], p) {
    return ["x", "y", "z"].every((k) => p[k] >= Math.min(a[k], b[k]) && p[k] < Math.max(a[k], b[k]) + 1);
}
// 離れた暖炉はチャンクが読み込まれた時に開く。1人用ワールドで開放状態は永続。
const opened = new Set();
function openNearby(player, data) {
    for (const id of routes) {
        if (opened.has(id) || !isMissionCleared(data.missions[id]))
            continue;
        const { bars } = fireplaces[id];
        const dim = player.dimension;
        try {
            if (!bars.every((pos) => dim.getBlock(pos)))
                continue;
        }
        catch (error) {
            if (error instanceof LocationInUnloadedChunkError)
                continue;
            throw error;
        }
        dim.fillBlocks(new BlockVolume(...bars), "minecraft:air", {
            blockFilter: { includeTypes: ["minecraft:iron_bars"] },
        });
        opened.add(id);
    }
}
let insideLastTick = false;
export function watchFireplaces(isBusy) {
    let moving = false;
    system.runInterval(async () => {
        if (moving)
            return;
        const player = world.getAllPlayers()[0];
        if (!player || player.dimension.id !== "minecraft:overworld") {
            insideLastTick = false;
            return;
        }
        const id = routes.find((key) => contains(fireplaces[key].bars, player.location));
        const entered = !!id && !insideLastTick;
        insideLastTick = !!id;
        if (isBusy() || (!entered && (opened.size === routes.length || system.currentTick % 20 !== 0)))
            return;
        try {
            if (player.getDynamicProperty(STORY_PROGRESS_PROPERTY) === undefined)
                return;
            const data = load(player);
            openNearby(player, data);
            if (!id || !entered || !opened.has(id) || !isMissionCleared(data.missions[id]))
                return;
            const { destination, arrivalYaw } = fireplaces[id];
            moving = true;
            await fadeTp(player, destination);
            if (arrivalYaw !== undefined && player.isValid)
                player.setRotation({ x: 0, y: arrivalYaw });
        }
        catch (error) {
            console.warn(String(error));
            if (moving && player.isValid)
                player.sendMessage("いどうできなかったよ。だんろに もういちど はいってね。");
        }
        finally {
            moving = false;
        }
    }, 1);
}
export function buttonMission(pos) {
    return ids.find((id) => contains([startButtons[id], startButtons[id]], pos));
}
//# sourceMappingURL=missionAccessManager.js.map