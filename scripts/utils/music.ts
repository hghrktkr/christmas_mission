import { Player, system } from "@minecraft/server";

// 音源が読み込めなくても進行や復旧を止めない。
export function playBgm(player: Player, track: "edu.main_bgm" | "edu.mission3_bgm" | "edu.mission1_bgm") {
  if (!player.isValid) return;
  try {
    player.playMusic(track, { loop: true, fade: 0 });
  } catch (error) {
    console.warn("[BGM] " + track + " " + String(error));
  }
}

// 1人用ワールド。既存の曲をフェードなしで停止し、再生要求と間隔を空ける。
export async function stopBeforeMission(player: Player) {
  try {
    // eslint-disable-next-line minecraft-linting/avoid-unnecessary-command -- stopMusic() は停止時のフェード秒数を指定できない。
    if (!player.runCommand("music stop 0").successCount) player.stopMusic();
  } catch {
    player.stopMusic();
  }
  await system.waitTicks(5);
}
