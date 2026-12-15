import { playBgm } from "../utils/music";
import { isPresenting, playRoute, storyTitle } from "./storyEffectManager";
import { syncTree } from "./treeManager";
import { applySettings, watchSettings } from "./worldSettings";
import { PlayerPermissionLevel, Player, system, world } from "@minecraft/server";
import { phaseLocations } from "../config/phaseLocations";
import { ACTIVITY, cleanup, restoreControls, setCheckpoint, clearStop, requestStop, isStopping } from "./recovery";
import { DEFAULT_STORY_PROGRESS, isMissionCleared, STORY_PROGRESS_PROPERTY, StoryState as S, } from "../config/storyConfig";
import { NpcManager } from "./npcManager";
import { broadcastTitle, setActionBar } from "../utils/message";
export const ids = ["mission1", "mission2", "mission3"];
export const levels = ["lv1", "lv2", "lv3"];
export function load(player) {
    const raw = player.getDynamicProperty(STORY_PROGRESS_PROPERTY);
    const data = JSON.parse(raw === undefined ? JSON.stringify(DEFAULT_STORY_PROGRESS) : String(raw));
    if (!Object.values(S).includes(data.state) ||
        !ids.every((id) => levels.every((lv) => typeof data.missions?.[id]?.[lv] === "boolean"))) {
        throw new Error("Invalid story progress");
    }
    return data;
}
const intros = [S.MISSION1_INTRO, S.MISSION2_INTRO, S.MISSION3_INTRO];
const playing = [S.MISSION_1, S.MISSION_2, S.MISSION_3];
const santaType = "edu:santa_claus_red";
let generation = 0;
let dialoguePending = false;
let recovering = false;
let busy = () => false;
export function isRecovering() {
    return recovering || isStopping();
}
function prepareDialogue(state) {
    const dim = world.getDimension("overworld");
    const { santa: pos, santaYaw } = phaseLocations[state];
    if (!dim.getBlock(pos))
        throw new Error("Santa: chunk unavailable");
    const data = { type: santaType, name: "サンタクロース", dim, pos };
    const npc = NpcManager.get(data) ?? dim.getEntities({ type: santaType })[0] ?? NpcManager.spawn(data);
    npc.nameTag = data.name;
    npc.teleport(pos, { rotation: { x: 0, y: santaYaw } });
    const scene = state.toLowerCase().replace("mission_", "mission");
    if (!NpcManager.changeDialogue(npc, scene))
        throw new Error("Santa dialogue: " + scene);
    for (const other of dim.getEntities({ type: santaType })) {
        if (other.id !== npc.id)
            other.remove();
    }
}
function showGuide(player, data) {
    const i = playing.indexOf(data.state);
    let hint = "サンタクロースに はなしかけよう！";
    if (i >= 0) {
        hint = "ミッション" + (i + 1) + " の ボタンで レベル1に ちょうせんしよう！";
    }
    if (data.state === S.MISSION1_CLEARED)
        hint = "だんろに はいって こうじょうへ いこう！";
    if (data.state === S.MISSION2_CLEARED)
        hint = "だんろから いえに もどろう！";
    if (data.state === S.MISSION2_INTRO)
        hint = "こうじょうで サンタクロースに はなしかけよう！";
    if (data.state === S.MISSION3_INTRO || data.state === S.MISSION3_CLEARED)
        hint = "2かいの サンタクロースに はなしかけよう！";
    if (data.state === S.ENDING)
        hint = "";
    setActionBar(player, hint);
    setCheckpoint(player, data.state);
    prepareDialogue(data.state);
}
// 失敗時はキャッシュではなく最新の保存フェーズを読み直す。新しい遷移があれば古い再試行を破棄。
export function guide(player, data) {
    const token = ++generation;
    function apply(attempt) {
        if (!player.isValid || token !== generation || (attempt && busy()))
            return;
        try {
            showGuide(player, attempt === 0 ? data : load(player));
            dialoguePending = false;
        }
        catch (error) {
            dialoguePending = true;
            console.warn("[Story] " + String(error));
            if (attempt < 3)
                system.runTimeout(() => apply(attempt + 1), 20);
            else
                player.sendMessage("サンタを よびだせなかったよ。せんせいに しらせてね。");
        }
    }
    apply(0);
}
function advance(player, data, state) {
    data.state = state;
    player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
    applySettings(player, state);
    if (state === S.MISSION1_INTRO) {
        ++generation;
        void playRoute(player, "opening").finally(() => {
            if (player.isValid && !isStopping())
                guide(player, load(player));
        });
        return;
    }
    guide(player, data);
    if (state === S.MISSION2_INTRO)
        storyTitle(player, "mission2_arrival");
    if (state === S.MISSION3_INTRO)
        storyTitle(player, "return");
    if (state === S.MISSION_3)
        player.sendMessage({ translate: "message.story.mission3_arrival" });
    if (state === S.ENDING) {
        player.sendMessage({ translate: "message.story.all_cleared" });
        title(state);
    }
}
export function arrived(player, data, id) {
    if (id === "mission1" && data.state === S.MISSION1_CLEARED)
        advance(player, data, S.MISSION2_INTRO);
    if (id === "mission2" && data.state === S.MISSION2_CLEARED)
        advance(player, data, S.MISSION3_INTRO);
}
export function canStart(player, data, id) {
    if (isPresenting())
        return false;
    const i = ids.indexOf(id);
    if (isMissionCleared(data.missions[id]))
        return true;
    if (!ids.slice(0, i).every((key) => isMissionCleared(data.missions[key]))) {
        player.sendMessage("まえの ミッションの レベル1を クリアしよう！");
        return false;
    }
    if (data.state === S.OPENING || data.state === intros[i]) {
        player.sendMessage("§eまずは サンタクロースに はなしかけよう！");
        return false;
    }
    if (data.state === playing[i])
        return true;
    guide(player, data);
    return false;
}
function normalize(data) {
    // 旧版の進行状態を Lv1 の記録と照合する。
    const missing = ids.findIndex((id) => !isMissionCleared(data.missions[id]));
    const order = Object.values(S);
    if (missing >= 0 && order.indexOf(data.state) > order.indexOf(playing[missing]))
        data.state = intros[missing];
    const current = playing.indexOf(data.state);
    if (current >= 0 && isMissionCleared(data.missions[ids[current]])) {
        data.state = [S.MISSION1_CLEARED, S.MISSION2_CLEARED, S.MISSION3_CLEARED][current];
    }
}
function title(state) {
    if (state === S.OPENING)
        broadcastTitle("Christmas Missions!!", "サンタクロースの おてつだい");
    if (state === S.ENDING)
        broadcastTitle("§6メリークリスマス！", "クリアおめでとう！");
}
// 復旧中に別の開始ボタンや古いタイマーが割り込まないようにする。
function restore(player, forceMove, showTitle) {
    const token = ++generation;
    recovering = true;
    function run(attempt) {
        if (token !== generation)
            return;
        if (!player.isValid) {
            recovering = false;
            return;
        }
        try {
            restoreControls(player);
            const data = load(player);
            normalize(data);
            applySettings(player, data.state);
            const activity = player.getDynamicProperty(ACTIVITY);
            const move = forceMove || activity !== undefined || data.state === S.OPENING;
            player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
            const interrupted = ids.findIndex((id) => id === activity);
            // 再挑戦を含め、中断したゲームは開始地点からやり直す。
            const target = interrupted >= 0 && !forceMove ? playing[interrupted] : data.state;
            setCheckpoint(player, target, move);
            cleanup(player);
            syncTree(data, forceMove || showTitle);
            player.setDynamicProperty(ACTIVITY, undefined);
            recovering = false;
            playBgm(player, "edu.main_bgm");
            if (showTitle && (forceMove || data.state === S.OPENING))
                title(data.state);
            if (activity !== undefined)
                player.sendMessage({ translate: "message.story.mission_restored" });
            guide(player, data);
        }
        catch (error) {
            console.warn("[Story restore] " + String(error));
            if (attempt < 4)
                system.runTimeout(() => run(attempt + 1), 20);
            else {
                recovering = false;
                player.sendMessage("ふっき できなかったよ。せんせいに しらせてね。");
            }
        }
    }
    run(0);
}
// 終了処理の完了前にステージを再構築すると、古いタイマーで再度破壊される。
function resumeWhenIdle(player, forceMove, initialSpawn) {
    if (busy())
        requestStop();
    function resume() {
        if (!player.isValid) {
            clearStop();
            return;
        }
        if (busy()) {
            system.runTimeout(resume, 5);
            return;
        }
        clearStop();
        restore(player, forceMove, initialSpawn);
    }
    resume();
}
const commands = ["status", "recover", "reset", ...ids, "ending"];
function admin(player, message, resetRoutes) {
    if (!(player.playerPermissionLevel >= PlayerPermissionLevel.Operator))
        return;
    const [cmd] = message.split(" ");
    if (cmd === "status") {
        player.sendMessage(JSON.stringify({
            progress: player.getDynamicProperty(STORY_PROGRESS_PROPERTY),
            activity: player.getDynamicProperty(ACTIVITY),
            busy: busy(),
            recovering,
        }));
        return;
    }
    if (cmd === "recover" && !isRecovering()) {
        resumeWhenIdle(player, true, false);
        return;
    }
    if (busy() || isRecovering()) {
        player.sendMessage("ゲーム・移動・復旧の終了後に実行してください。");
        return;
    }
    if (message !== cmd + " confirm") {
        player.sendMessage("進行記録を置き換えます。実行するには /scriptevent edu:story " + cmd + " confirm");
        return;
    }
    const data = JSON.parse(JSON.stringify(DEFAULT_STORY_PROGRESS));
    const index = cmd === "ending" ? ids.length : ids.indexOf(cmd);
    for (let i = 0; i < index; i++)
        data.missions[ids[i]].lv1 = true;
    data.state = cmd === "reset" ? S.OPENING : cmd === "ending" ? S.ENDING : intros[index];
    player.setDynamicProperty(STORY_PROGRESS_PROPERTY, JSON.stringify(data));
    player.setDynamicProperty(ACTIVITY, undefined);
    resetRoutes();
    restore(player, true, true);
}
export function startStory(isBusy, resetRoutes) {
    busy = () => isBusy() || isPresenting();
    watchSettings();
    world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
        if (!isStopping())
            resumeWhenIdle(player, false, initialSpawn);
    });
    system.runInterval(() => {
        if (busy() || isRecovering())
            return;
        const player = world.getAllPlayers()[0];
        if (!player || player.getDynamicProperty(STORY_PROGRESS_PROPERTY) === undefined)
            return;
        const npcs = world.getDimension("overworld").getEntities({ type: santaType });
        if (npcs.length !== 1 || dialoguePending) {
            try {
                guide(player, load(player));
            }
            catch (error) {
                console.warn(String(error));
            }
        }
    }, 100);
    system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
        if (id !== "edu:story")
            return;
        if (commands.includes(message.split(" ")[0])) {
            if (sourceEntity instanceof Player)
                admin(sourceEntity, message, resetRoutes);
            return;
        }
        if (busy() || isRecovering())
            return;
        const player = world.getAllPlayers()[0];
        if (!player)
            return;
        const data = load(player);
        if (sourceEntity?.typeId !== "edu:santa_claus_red" && sourceEntity?.id !== player.id)
            return;
        if (message === "accept_request" && data.state === S.OPENING)
            advance(player, data, S.MISSION1_INTRO);
        const i = intros.indexOf(data.state);
        if (i >= 0 && message === "ready_" + (i + 1))
            advance(player, data, playing[i]);
        if (message === "finish_story" &&
            data.state === S.MISSION3_CLEARED &&
            ids.every((key) => isMissionCleared(data.missions[key])))
            advance(player, data, S.ENDING);
    });
}
//# sourceMappingURL=storyManager.js.map