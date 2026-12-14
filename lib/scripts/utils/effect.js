import { system } from "@minecraft/server";
// エンティティの周囲を光らせる
export function showHintEffect(player, entity, durationTicks = 40) {
    let tick = 0;
    const intervalId = system.runInterval(() => {
        if (!entity.isValid || !player.isValid || ++tick >= durationTicks)
            system.clearRun(intervalId);
        if (!entity.isValid || !player.isValid)
            return;
        const pos = entity.location;
        // アイテムの周囲にパーティクル
        for (let deg = 0; deg < 360; deg += 45) {
            const rad = (deg * Math.PI) / 180;
            player.spawnParticle("minecraft:critical_hit_emitter", {
                x: pos.x + Math.cos(rad) * 0.2,
                y: pos.y + 0.2,
                z: pos.z + Math.sin(rad) * 0.2,
            });
        }
    }, 1);
}
//# sourceMappingURL=effect.js.map