# AGENTS.md

## プロジェクト概要
- Minecraft Education 向けクリスマスワールド。小学生（低学年を含む）が対象。1人1ワールドを想定する。
- TypeScript / ScriptAPI を使用する。`@minecraft/server` は 2.2.0、`@minecraft/server-ui` は 2.1.0 に完全固定し、package.json・lock・BP manifest を一致させる。

## ディレクトリ
- `scripts/`: TypeScript。設定は `config/`、共通処理は `managers/`・`utils/`、個別ゲームは `missions/`。
- `behavior_packs/christmas_mission/`: BP。
- `resource_packs/christmas_mission/`: RP。
- `dist/`、`lib/`、`node_modules/`: 生成物・依存関係。原則手動編集しない。
- `.env` の値、認証情報、個人のローカルパスは公開しない。

## 設計方針
- 既存の型、クラス、命名、IDを尊重する。定数・座標はconfigに集約し、未確定の座標を推測で変更しない。
- ストーリー進行とゲームの実行状態を分離する。既存 `StoryState`、`StoryProgress`、プレイヤーの Dynamic Property `edu:story_progress` を基準にする。
- OPENING → 各ミッションの INTRO・挑戦中・CLEARED → ENDING の11段階を維持する。現行 `isMissionCleared` はlv1とlv2の両方のクリアを要求する。lv3は任意。
- 再参加時は進行を復元し、中断したゲームを安全に初期化する。何度も適用可能なワールド状態と、一度限りの演出を分離する。
- NPCはサンタクロース一人。既存 `NpcManager` を活用する。ゲームの詳細なルールは紙のプリントで説明する。
- Mission1: ツリー製造機を修理し、家の外にツリーを完成させる。ツリーの魔法で暖炉が起動し、Mission2へ移動できる。
- Mission2: プレゼントの仕分け。Mission3: 手がかりをもとに必要なプレゼントを探索。ヒントアイテム管理はMission3側に限定する。消去は実機確認済みの `clear @s edu:hint` を維持する。
- NPCの名前、台詞、ボタンはRPの `texts/ja_JP.lang` の `dialog.santa.*` 翻訳キーで管理する。低学年向けのひらがな・カタカナ、文節スペースを基本とする。
- `mission1_fireplace` は MISSION1_CLEARED 内の追加シーンであり、独立したフェーズではない。

## 検証
- BP/RP JSON構文、カスタムID、テクスチャ、ジオメトリ、アニメーション、レンダーコントローラー、翻訳キー、manifestの依存関係を確認する。
- 実行できる環境では `npm ci`、`npx tsc --noEmit`、`npm run build`、`npm run lint` を確認する。実行できなかった検証は明記する。
- Minecraft Educationでの実機動作、ワールド建築、座標調整は開発者が確認する。
- 既存ゲームのルール・スコア・座標・APIバージョンを無断変更しない。不具合の根拠と修正範囲を明示する。

## Git運用
- 最新mainを確認し、作業用ブランチで変更する。mainへ直接push・無断マージしない。
- 担当範囲外のファイルと既存作業を保持し、論理的な単位でコミットする。
- Pull Requestに変更内容、検証結果、未確認事項を記載する。最終マージは開発者が行う。
