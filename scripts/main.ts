import { world } from "@minecraft/server";
import { MinecraftItemTypes } from "@minecraft/vanilla-data";
import { Mission1StageManager } from "./missions/mission1/mission1StageManager";
import { Mission2Manager } from "./missions/mission2/mission2Manager";
import { Mission3Manager } from "./missions/mission3/mission3Manager";

// 1ワールドで共有するステージは、リザルトを閉じるまで占有する。
let active = false;
world.afterEvents.itemUse.subscribe(async ({ source, itemStack }) => {
  if (active || !source.isValid) return;
  const type = itemStack.typeId;
  if (type !== MinecraftItemTypes.Stick && type !== MinecraftItemTypes.EndRod && type !== MinecraftItemTypes.BreezeRod)
    return;

  active = true;
  try {
    if (type === MinecraftItemTypes.Stick) await new Mission1StageManager("lv1").runGame(source);
    else if (type === MinecraftItemTypes.EndRod) await new Mission2Manager("lv1").runGame(source);
    else await new Mission3Manager("lv3").runGame(source);
  } catch (error) {
    console.error(String(error));
    if (source.isValid) source.sendMessage("ゲームを ちゅうししたよ。もういちど やってみてね。");
  } finally {
    active = false;
  }
});
