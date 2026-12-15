# 数字ブロックの設置方向（2026-12-15）

設置時の向きを反映するため、数字1〜9に0と同じ `minecraft:cardinal_direction` とY軸回転（北180°、南0°、東90°、西270°）を追加した。

JSONを比較し、数字固有の識別子・モデル・テクスチャ以外は0と一致した。別コピーで `npm ci`、`npx tsc --noEmit`、`npm run build` が成功した。`npm run lint` は既存の `scripts/utils/music.ts` 16行目で `minecraft-linting/avoid-unnecessary-command` の定義が見つからず失敗した。

実機確認は未実施。Minecraft Educationで東西南北を向いて各数字を設置し、0と同じ向きに数字が表示されることを確認する。
