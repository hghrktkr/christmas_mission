import { InputPermissionCategory, StructureSaveMode, world } from "@minecraft/server";
import { mission1Config } from "../config/mission1Config";
import { phaseLocations } from "../config/phaseLocations";
import { removeHint } from "../missions/mission3/hintItem";
import { setActionBar } from "../utils/message";
// プレイ中・暖炉移動中にワールドが閉じられた場合の目印。
export const ACTIVITY = "edu:story_activity";
// 1人用。中断要求後は各ゲームの finally を通してから復旧する。
let stopping = false;
export function isStopping() {
    return stopping;
}
export function requestStop() {
    stopping = true;
}
export function clearStop() {
    stopping = false;
}
export function setCheckpoint(player, state, move = false) {
    const { spawn, yaw } = phaseLocations[state];
    const dimension = world.getDimension("overworld");
    if (move)
        player.teleport(spawn, { dimension, rotation: { x: 0, y: yaw } });
    player.setSpawnPoint({ ...spawn, dimension });
}
const carpetKey = "edu:lv1_carpets";
export function hideCarpets() {
    restoreCarpets();
    const dim = world.getDimension("overworld");
    const { spawnPointStage: start, stageOrigin, stageOffset } = mission1Config.lv1;
    const carpets = [];
    for (let x = start.x; x <= stageOrigin.x + stageOffset.x; x++) {
        for (let z = start.z; z <= stageOrigin.z + stageOffset.z; z++) {
            const pos = { x, y: start.y, z };
            const block = dim.getBlock(pos);
            if (!block)
                throw new Error("Mission1: chunk unavailable");
            if (/^minecraft:(?:[a-z_]+_)?carpet$/.test(block.typeId))
                carpets.push({ ...pos, typeId: block.typeId });
        }
    }
    if (!carpets.length)
        return;
    world.setDynamicProperty(carpetKey, JSON.stringify(carpets));
    for (const pos of carpets)
        dim.getBlock(pos)?.setType("minecraft:air");
}
export function restoreCarpets() {
    const saved = world.getDynamicProperty(carpetKey);
    if (typeof saved !== "string")
        return;
    const dim = world.getDimension("overworld");
    for (const pos of JSON.parse(saved)) {
        const block = dim.getBlock(pos);
        if (!block)
            throw new Error("Mission1: chunk unavailable");
        if (block.typeId === "minecraft:air")
            block.setType(pos.typeId);
        else if (block.typeId !== pos.typeId)
            throw new Error("Mission1: carpet position occupied");
    }
    world.setDynamicProperty(carpetKey, undefined);
}
function region(lv, lava) {
    const { stageOrigin: p, stageOffset: size } = mission1Config[lv];
    return {
        name: "edu:restore_" + lv + (lava ? "_floor" : "_anvil"),
        from: { ...p, y: p.y + (lava ? -1 : 1) },
        to: { x: p.x + size.x, y: p.y + (lava ? 0 : 6), z: p.z + size.z },
    };
}
// 演出で上書きする直前にブロックのみ永続化。未復旧の退避データは上書きしない。
export function backupStage(lv, lava) {
    const { name, from, to } = region(lv, lava);
    const manager = world.structureManager;
    if (manager.get(name))
        throw new Error("Mission1: recovery pending");
    manager.createFromWorld(name, world.getDimension("overworld"), from, to, {
        includeEntities: false,
        saveMode: StructureSaveMode.World,
    });
}
export function restoreStage() {
    const dim = world.getDimension("overworld");
    const manager = world.structureManager;
    for (const lv of ["lv1", "lv2"]) {
        for (const lava of [true, false]) {
            const { name, from, to } = region(lv, lava);
            const saved = manager.get(name);
            if (!saved)
                continue;
            for (const x of [from.x, to.x])
                for (const z of [from.z, to.z]) {
                    if (!dim.getBlock({ x, y: from.y, z }))
                        throw new Error("Mission1: chunk unavailable");
                }
            manager.place(saved, dim, from, { includeEntities: false });
            if (!manager.delete(saved))
                throw new Error("Mission1: snapshot cleanup failed");
        }
    }
}
export function restoreControls(player) {
    for (const category of [InputPermissionCategory.Movement, InputPermissionCategory.Camera]) {
        player.inputPermissions.setPermissionCategory(category, true);
    }
    player.camera.clear();
    player.stopMusic();
    setActionBar(player, "");
    player.onScreenDisplay.setActionBar("");
}
export function cleanup(player) {
    removeHint(player);
    const dim = world.getDimension("overworld");
    for (const tag of ["mission2_crane", "mission2_gift", "mission3_gift", "mission3_landmark"]) {
        for (const entity of dim.getEntities({ tags: [tag] }))
            if (entity.isValid)
                entity.remove();
    }
    restoreStage();
    restoreCarpets();
}
//# sourceMappingURL=recovery.js.map