import { playBgm } from "../utils/music";
import { playRoute } from "./storyEffectManager";
import { syncTree } from "./treeManager";
import { ACTIVITY, setCheckpoint, restoreStage, isStopping } from "./recovery";
import { LocationInUnloadedChunkError, world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { canStart, guide, arrived, ids, levels, load } from "./storyManager";
import { setActionBar } from "../utils/message";
import { fadeTp } from "../utils/teleport";
import { fireplaces, startButtons } from "../config/missionAccess";
import { isMissionCleared, STORY_PROGRESS_PROPERTY, StoryState } from "../config/storyConfig";
import { Mission1StageManager } from "../missions/mission1/mission1StageManager";
import { Mission2Manager } from "../missions/mission2/mission2Manager";
import { Mission3Manager } from "../missions/mission3/mission3Manager";
const clearedStates = [StoryState.MISSION1_CLEARED, StoryState.MISSION2_CLEARED, StoryState.MISSION3_CLEARED];
const routes = ["mission1", "mission2"];
function recordClear(player, id, lv) {
    const data = load(player);
    if (data.missions[id][lv])
        return;
    data.missions[id][lv] = true;
    const cleared = clearedStates[ids.indexOf(id)];
    const states = Object.values(StoryState);
    if (isMissionCleared(data.missions[id]) && states.indexOf(data.state) < states.indexOf(cleared))
        data.state = cleared;
    player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
}
export async function chooseMission(player, id) {
    const data = load(player);
    if (!canStart(player, data, id)) {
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
    if (isStopping() || result.canceled || result.selection === undefined || !player.isValid)
        return;
    const lv = available[result.selection];
    if (!lv)
        return;
    let firstClear = false;
    const onClear = () => {
        if (isStopping() || firstClear)
            return;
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
        }
        finally {
            // リザルトが閉じたら、ツリーやサンタの演出に入る前に通常曲へ戻す。
            if (!isStopping())
                playBgm(player, "edu.main_bgm");
        }
        if (firstClear && player.isValid && !isStopping()) {
            if (id === "mission3") {
                player.sendMessage({ translate: "message.story.mission3_cleared" });
            }
            else {
                const current = load(player);
                openNearby(player, current);
                try {
                    await playRoute(player, id, () => syncTree(current));
                }
                finally {
                    // カメラ中断時もクリア済みの外観を反映する。
                    syncTree(current);
                }
                if (player.isValid && !isStopping())
                    player.sendMessage({
                        translate: id === "mission1" ? "message.story.factory_wait" : "message.story.mission2_return",
                    });
            }
        }
    }
    finally {
        if (player.isValid && !isStopping()) {
            player.setDynamicProperty(ACTIVITY, undefined);
            guide(player, load(player));
        }
    }
}
function contains([a, b], p) {
    return ["x", "y", "z"].every((k) => p[k] >= Math.min(a[k], b[k]) && p[k] < Math.max(a[k], b[k]) + 1);
}
// 離れた暖炉はチャンクが読み込まれた時に開く。1人用ワールドで開放状態は永続。
const opened = new Set();
function openNearby(player, data) {
    const unlocked = isMissionCleared(data.missions.mission1);
    for (const id of routes) {
        const key = "edu:relock_" + id;
        if (opened.has(id) || (!unlocked && !world.getDynamicProperty(key)))
            continue;
        const { bars } = fireplaces[id];
        const dim = player.dimension;
        try {
            const [a, b] = bars;
            const blocks = [];
            for (let x = a.x; x <= b.x; x++)
                for (let y = a.y; y <= b.y; y++)
                    for (let z = a.z; z <= b.z; z++) {
                        blocks.push(dim.getBlock({ x, y, z }));
                    }
            if (blocks.some((block) => !block))
                continue;
            // リセット時にも各マスの素材・酸化段階・錆止めを維持する。
            const materialKey = "edu:bars_" + id;
            const saved = world.getDynamicProperty(materialKey);
            const types = typeof saved === "string" ? JSON.parse(saved) : [];
            const isBar = (type) => /^minecraft:(iron|(?:waxed_)?(?:(?:exposed|weathered|oxidized)_)?copper)_bars$/.test(type);
            if (unlocked) {
                blocks.forEach((block, i) => {
                    if (block && isBar(block.typeId))
                        types[i] = block.typeId;
                });
                if (types.length)
                    world.setDynamicProperty(materialKey, JSON.stringify(types));
                for (const block of blocks)
                    if (block && isBar(block.typeId))
                        block.setType("minecraft:air");
                if (blocks.some((block) => block && isBar(block.typeId)))
                    continue;
                opened.add(id);
            }
            else {
                blocks.forEach((block, i) => {
                    if (block?.typeId === "minecraft:air")
                        block.setType(types[i] ?? (id === "mission1" ? "minecraft:copper_bars" : "minecraft:iron_bars"));
                });
            }
            world.setDynamicProperty(key, undefined);
        }
        catch (error) {
            if (error instanceof LocationInUnloadedChunkError)
                continue;
            throw error;
        }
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
    for (const id of routes)
        world.setDynamicProperty("edu:relock_" + id, true);
}
export function watchFireplaces(isBusy) {
    system.runInterval(async () => {
        if (moving)
            return;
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
        if (!entered && (opened.size === routes.length || system.currentTick % 20 !== 0))
            return;
        try {
            if (player.getDynamicProperty(STORY_PROGRESS_PROPERTY) === undefined)
                return;
            const data = load(player);
            openNearby(player, data);
            if (!id || !entered || !opened.has(id) || !isMissionCleared(data.missions.mission1))
                return;
            const { destination, arrivalYaw } = fireplaces[id];
            moving = true;
            player.setDynamicProperty(ACTIVITY, "fireplace");
            player.sendMessage({ translate: "message.story.fireplace" });
            await fadeTp(player, destination);
            if (arrivalYaw !== undefined && player.isValid)
                player.setRotation({ x: 0, y: arrivalYaw });
            if (player.isValid && !isStopping())
                arrived(player, load(player), id);
        }
        catch (error) {
            console.warn(String(error));
            if (moving && player.isValid)
                player.sendMessage("いどうできなかったよ。だんろに もういちど はいってね。");
        }
        finally {
            if (moving && player.isValid)
                player.setDynamicProperty(ACTIVITY, undefined);
            moving = false;
        }
    }, 1);
}
export function buttonMission(pos) {
    return ids.find((id) => contains([startButtons[id], startButtons[id]], pos));
}
//# sourceMappingURL=missionAccessManager.js.map