import { InputPermissionCategory, system, world } from "@minecraft/server";
import { santaRoutes } from "../config/phaseLocations";
import { CameraController } from "../utils/camera";
import { entityWalk } from "../utils/teleport";
import { setActionBar } from "../utils/message";
import { NpcManager } from "./npcManager";
import { isStopping } from "./recovery";
let presenting = false;
export function isPresenting() {
    return presenting;
}
export function storyTitle(player, key) {
    player.onScreenDisplay.setTitle({ translate: "title.story." + key }, {
        subtitle: { translate: "subtitle.story." + key },
        fadeInDuration: 8,
        stayDuration: 76,
        fadeOutDuration: 12,
    });
}
async function showTree(player, continuing, decorate) {
    const permissions = player.inputPermissions;
    const movement = permissions.isPermissionCategoryEnabled(InputPermissionCategory.Movement);
    const camera = permissions.isPermissionCategoryEnabled(InputPermissionCategory.Camera);
    let done = false;
    const lookAt = { x: -853, y: 89, z: 743.5 };
    try {
        permissions.setPermissionCategory(InputPermissionCategory.Movement, false);
        permissions.setPermissionCategory(InputPermissionCategory.Camera, false);
        setActionBar(player, "");
        player.onScreenDisplay.setActionBar("");
        CameraController.play(player, [
            { location: { x: -869, y: 90, z: 735 }, lookAt, duration: decorate ? 1 : 0 },
            {
                location: { x: -881, y: 95, z: 755 },
                lookAt,
                duration: 6,
                onStart: () => {
                    if (!decorate)
                        storyTitle(player, "mission1_cleared");
                    else if (continuing() && decorate())
                        storyTitle(player, "mission2_cleared");
                },
            },
        ], {
            onComplete: () => {
                done = true;
            },
            onError: (error) => {
                console.warn("[Tree camera] " + String(error));
                done = true;
            },
        });
        for (let tick = 0; tick < 160 && continuing() && !done; tick++)
            await system.waitTicks(1);
    }
    finally {
        try {
            CameraController.stop(player);
        }
        finally {
            if (player.isValid) {
                permissions.setPermissionCategory(InputPermissionCategory.Camera, camera);
                permissions.setPermissionCategory(InputPermissionCategory.Movement, movement);
            }
        }
    }
}
// フェーズは呼び出し元で先に保存。中断時も案内先の座標と通常会話を再適用できる。
export async function playRoute(player, route, applyTree) {
    if (presenting || !player.isValid || isStopping())
        return;
    presenting = true;
    try {
        const points = santaRoutes[route];
        const dim = world.getDimension("overworld");
        const data = { dim, pos: points[0], type: "edu:santa_claus_red", name: "サンタクロース" };
        const npc = NpcManager.get(data) ?? dim.getEntities({ type: data.type })[0] ?? NpcManager.spawn(data);
        const continuing = () => player.isValid && !isStopping();
        if (!NpcManager.changeDialogue(npc, "santa_moving"))
            console.warn("Santa: moving dialogue unavailable");
        npc.teleport(points[0]);
        if (route !== "opening") {
            player.sendMessage({ translate: "message.story." + route + "_cleared" });
            if (applyTree && (route === "mission2" || applyTree())) {
                try {
                    await showTree(player, continuing, route === "mission2" ? applyTree : undefined);
                }
                catch (error) {
                    console.warn("[Tree camera] " + String(error));
                }
            }
            if (route === "mission1" && continuing())
                player.sendMessage({ translate: "message.story.fireplace_unlocked" });
        }
        if (!continuing())
            return;
        player.sendMessage({ translate: "message.story.follow" });
        setActionBar(player, "§eサンタクロースに ついていこう！");
        for (let i = 1; i < points.length; i++) {
            if (!(await entityWalk(npc, points[i - 1], points[i], continuing)))
                return;
        }
    }
    catch (error) {
        console.warn("[Santa route] " + String(error));
    }
    finally {
        presenting = false;
        setActionBar(player, "");
    }
}
//# sourceMappingURL=storyEffectManager.js.map