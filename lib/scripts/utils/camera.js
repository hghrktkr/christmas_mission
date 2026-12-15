// カメラの制御関係
import { EasingType, system } from "@minecraft/server";
export class CameraController {
    static play(player, steps, options) {
        const id = player.id;
        // 既存停止
        this.stop(player);
        const handles = [];
        let accumulatedTick = 0;
        steps.forEach((step, index) => {
            const tickDelay = accumulatedTick;
            const handle = system.runTimeout(() => {
                if (!player.isValid)
                    return this.stop(player);
                try {
                    step.onStart?.();
                    player.camera.setCamera("minecraft:free", {
                        location: step.location,
                        ...(step.lookAt ? { facingLocation: step.lookAt } : step.rotation ? { rotation: step.rotation } : {}),
                        ...(step.duration > 0
                            ? {
                                easeOptions: {
                                    easeTime: step.duration,
                                    easeType: step.easeType ?? EasingType.InOutSine,
                                },
                            }
                            : {}),
                    });
                    // 終了イベント
                    const endHandle = system.runTimeout(() => {
                        if (!player.isValid)
                            return this.stop(player);
                        step.onEnd?.();
                        if (index === steps.length - 1) {
                            this.timeouts.delete(id);
                            options?.onComplete?.();
                        }
                    }, step.duration * 20);
                    handles.push(endHandle);
                }
                catch (error) {
                    this.stop(player);
                    if (options?.onError)
                        options.onError(error);
                    else
                        console.warn(String(error));
                }
            }, tickDelay);
            handles.push(handle);
            accumulatedTick += Math.max(2, step.duration * 20);
        });
        this.timeouts.set(id, handles);
    }
    static stop(player) {
        const id = player.id;
        const handles = this.timeouts.get(id);
        if (handles) {
            handles.forEach((h) => system.clearRun(h));
            this.timeouts.delete(id);
        }
        if (player.isValid)
            player.camera.clear();
    }
    static skip(player) {
        this.stop(player);
    }
}
CameraController.timeouts = new Map();
//# sourceMappingURL=camera.js.map