# Eドライブ移行後のビルド確認（2026-12-15）

追跡済みの生成物を保護するため、作業リポジトリ から同じドライブの別フォルダーにソースと設定をコピーして確認した。Node.js v24.21.0、npm 11.19.0 を使用。

npm ci、npx tsc --noEmit、npm run build が成功し、dist/scripts/main.js（377,459 バイト）が生成された。scripts 単独の ESLint も成功した。

npm run lint は生成物 lib/scripts/utils/music.js の16行目で minecraft-linting/avoid-unnecessary-command が未定義となり失敗した。プラグインの適用範囲は scripts/**/*.ts に限られる。生成物の除外設定が検討課題。今回は設定変更なし。Minecraft Education への配置・実機確認は未実施。

## main 統合時の再検証

サンタの会話と翻訳は作業ブランチの組み合わせを採用。生成物のルール未定義エラーを解消するため、ESLint の対象から lib と dist を除外した。別コピーで npm ci、npx tsc --noEmit、npm run build、npm run lint、tools/check-story.cjs、tools/check-packs.cjs が成功。実機での会話、進行、カメラと BGM は未確認。既存の main と作業側の文書は Lv1 で進行する記述で、作業指示の Lv1・Lv2 必須と異なる。今回の統合で独自のルール変更は行っていない。