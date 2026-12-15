# 数字ブロックの廃止

依頼により edu:number_0 ～ edu:number_9 の定義、モデル、画像、音とテクスチャの登録、日英の表示名を削除した。両パックと scripts に number_ の参照は残っていない。

別コピーで npm ci、npx tsc --noEmit、npm run build が成功。npm run lint は生成された lib/scripts/utils/music.js の16行目で minecraft-linting/avoid-unnecessary-command が未定義のため失敗した。

既存の .mcworld は変更していない。実機では更新したパックをワールドのコピーに適用し、配置済みの数字ブロックの跡とコンテンツログを確認する。実機確認は未実施。
