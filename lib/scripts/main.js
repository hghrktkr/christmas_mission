import { playBgm } from "./utils/music";
import { isPresenting } from "./managers/storyEffectManager";
import { startStory, isRecovering } from "./managers/storyManager";
import { Player, system, world } from "@minecraft/server";
import { buttonMission, chooseMission, watchFireplaces, isMoving, resetRoutes } from "./managers/missionAccessManager";
import { MinecraftItemTypes } from "@minecraft/vanilla-data";
import { isTestMode } from "./config/testMode";
import { Mission1StageManager } from "./missions/mission1/mission1StageManager";
import { Mission2Manager } from "./missions/mission2/mission2Manager";
import { Mission3Manager } from "./missions/mission3/mission3Manager";
system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
    blockComponentRegistry.registerCustomComponent("edu:change_to_entity", {
        onPlayerInteract({ block, dimension }) {
            const type = block.typeId;
            if (type !== "edu:snowman_blink" && type !== "edu:stuffed_bear_blink")
                return;
            const direction = block.permutation.getState("minecraft:cardinal_direction");
            const entity = dimension.spawnEntity(type.replace("_blink", ""), block.bottomCenter());
            try {
                const yaw = direction === "north" ? 180 : direction === "east" ? -90 : direction === "west" ? 90 : 0;
                entity.setRotation({ x: 0, y: yaw });
                block.setType("minecraft:air");
            }
            catch (error) {
                if (entity.isValid)
                    entity.remove();
                throw error;
            }
        },
    });
});
// 1ワールドで共有するステージは、リザルトを閉じるまで占有する。
let active = false;
startStory(() => active || isMoving(), resetRoutes);
watchFireplaces(() => active || isRecovering() || isPresenting());
world.afterEvents.buttonPush.subscribe(async ({ source, block }) => {
    if (active ||
        isPresenting() ||
        isRecovering() ||
        isMoving() ||
        !(source instanceof Player) ||
        !source.isValid ||
        block.dimension.id !== "minecraft:overworld")
        return;
    const id = buttonMission(block.location);
    if (!id)
        return;
    active = true;
    try {
        await chooseMission(source, id);
    }
    catch (error) {
        console.error(String(error));
        if (source.isValid)
            source.sendMessage("ゲームを ちゅうししたよ。もういちど やってみてね。");
    }
    finally {
        active = false;
    }
});
world.afterEvents.itemUse.subscribe(async ({ source, itemStack }) => {
    if (!isTestMode || active || isPresenting() || !source.isValid)
        return;
    const type = itemStack.typeId;
    if (type !== MinecraftItemTypes.Stick && type !== MinecraftItemTypes.EndRod && type !== MinecraftItemTypes.BreezeRod)
        return;
    active = true;
    try {
        if (type === MinecraftItemTypes.Stick)
            await new Mission1StageManager(isTestMode && source.isSneaking ? "lv3" : "lv1").runGame(source);
        else if (type === MinecraftItemTypes.EndRod)
            await new Mission2Manager("lv1").runGame(source);
        else
            await new Mission3Manager("lv3").runGame(source);
    }
    catch (error) {
        console.error(String(error));
        if (source.isValid)
            source.sendMessage("ゲームを ちゅうししたよ。もういちど やってみてね。");
    }
    finally {
        active = false;
        if (!isRecovering())
            playBgm(source, "edu.main_bgm");
    }
});
//# sourceMappingURL=main.js.map