import { world } from "@minecraft/server";
import { isMissionCleared } from "../config/storyConfig";
const origin = { x: -865, y: 71, z: 731 };
const size = { x: 24, y: 36, z: 25 };
let applied;
// INTROや再挑戦中でも、達成済みのLv1から外観を復元する。
export function syncTree({ missions }, force = false) {
    const name = isMissionCleared(missions.mission2)
        ? "edu:decorated_tree"
        : isMissionCleared(missions.mission1)
            ? "edu:tree"
            : "edu:none";
    if (!force && name === applied)
        return true;
    applied = undefined;
    try {
        const structure = world.structureManager.get(name);
        if (!structure)
            throw new Error("保存済みストラクチャーがありません");
        const { x, y, z } = structure.size;
        if (x !== size.x || y !== size.y || z !== size.z) {
            throw new Error("保存サイズが異なります: " + [x, y, z].join(" × "));
        }
        world.structureManager.place(structure, world.getDimension("overworld"), origin, {
            includeBlocks: true,
            includeEntities: false,
        });
        applied = name;
        return true;
    }
    catch (error) {
        // 装飾の不備でクリア・暖炉の開放を止めない。recover または再入場時に再試行。
        console.warn("[Tree] " + name + " " + String(error));
        return false;
    }
}
//# sourceMappingURL=treeManager.js.map