# サンタの歩行演出

毎 tick のテレポートによる移動に合わせ、playRoute 内の entityWalk 全区間で同期プロパティ edu:is_walking を有効にする。経由点でも animation.santa_claus.move のループを維持し、到着・中断・再配置で解除する。

別コピーで npm ci、npx tsc --noEmit、npm run build と変更した管理処理の生成 JS 2 件の ESLint が成功。左右の腕と脚のボーン名もモデルと一致した。npm run lint は既存の lib/scripts/utils/music.js で minecraft-linting/avoid-unnecessary-command が未定義のため失敗。

実機確認は未実施。Minecraft Education で案内前は静止し、経由点でも手足が動き続け、到着後と歩行途中からの再入場後に静止することを確認する。
