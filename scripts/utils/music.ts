import type { Player } from "@minecraft/server";

// 音源が読み込めなくても進行や復旧を止めない。
export function playBgm(player: Player, track: "edu.main_bgm" | "edu.mission3_bgm") {
  if (!player.isValid) return;
  try {
    player.playMusic(track, { loop: true });
  } catch (error) {
    console.warn("[BGM] " + track + " " + String(error));
  }
}
