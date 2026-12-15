// テレポート関係
import { InputPermissionCategory, system } from "@minecraft/server";
let isTeleporting = new Set();
export async function fadeTp(player, loc, fadeTick = 10, holdTick = 20) {
    if (isTeleporting.has(player.id))
        return;
    isTeleporting.add(player.id);
    try {
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Camera, false);
        player.camera.fade();
        await system.waitTicks(fadeTick + holdTick / 2);
        if (!player.isValid)
            throw new Error("Player left");
        const success = player.tryTeleport(loc);
        if (!success) {
            throw new Error("テレポートに失敗しました");
        }
        await system.waitTicks(fadeTick + holdTick / 2);
        if (!player.isValid)
            throw new Error("Player left");
    }
    finally {
        isTeleporting.delete(player.id);
        if (player.isValid) {
            player.camera.clear();
            player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
            player.inputPermissions.setPermissionCategory(InputPermissionCategory.Camera, true);
        }
    }
}
/** 同じ個体を毎tick補間し、最後は指定座標に正確に合わせる。 */
export async function entityWalk(entity, from, to, canContinue, speed = 3.5) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const ticks = Math.max(1, Math.ceil((Math.hypot(dx, dy, dz) * 20) / speed));
    const rotation = { x: 0, y: (Math.atan2(-dx, dz) * 180) / Math.PI };
    for (let step = 1; step <= ticks; step++) {
        await system.waitTicks(1);
        if (!entity.isValid || !canContinue())
            return false;
        const t = step / ticks;
        entity.teleport(step === ticks ? to : { x: from.x + dx * t, y: from.y + dy * t, z: from.z + dz * t }, { rotation });
    }
    return true;
}
//# sourceMappingURL=teleport.js.map