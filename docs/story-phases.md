# ストーリーのフェーズ管理

2026-12-14。main 8594f51 の StoryManager と前回の修正を使用。対象は1人1ワールド。既存の台詞、ゲームの座標・ルール・得点式は維持した。

## 遊び方と進行

開始時は配置済みの edu:santa_claus_red に話しかけて依頼を受ける。棒は Mission1（テストモードでは通常使用で Lv1、しゃがみ使用で Lv3。詳細は [立体ステージ](mission1-lv3.md) を参照）、エンドロッドは Mission2、ブリーズロッドは Mission3 のレベル選択を開く。以前の固定レベルでのテスト起動から変更した。現在のフェーズで許可されているミッションだけを受け付ける。

選択をキャンセルした場合は INTRO を保つ。実際の開始時に挑戦中へ進み、失敗時も挑戦済みのまま再挑戦できる。Lv1 と Lv2 の両方でクリア。Lv3 は任意で、次のエリアへの到着前ならクリア後も再挑戦できる。最終報告で ENDING になり起動を停止する。

## 建築側からの通知

プレイヤー本人が実行するか、コマンドブロックからは対象プレイヤーを実行者に指定する。例として工場到着後の1人用コマンドは `/execute as @p at @s run scriptevent edu:story arrive_mission2`。座標チェックは建築側が担当する。移動の成功後だけ送信する。

| /scriptevent edu:story に続けるメッセージ | 用途 |
|---|---|
| accept_request | 既存の opening ボタンで依頼を受ける |
| start mission1 lv1 | レベルを指定して起動。mission1～3、lv1～3 の組み合わせが使える |
| tree_seen | 屋外ツリーに到着。暖炉の案内に切り替える。進行には必須でない |
| arrive_mission2 | M1クリア後、暖炉で工場に到着 |
| arrive_mission3 | M2クリア後、2階に到着 |
| finish_story | 既存の mission3_cleared ボタンで完了報告 |

NPC の initiator を優先し、プレイヤーを特定できない通知、順序違い、ゲーム中の通知を無視する。スクリプトイベントはテストや建築連携の入口であり、任意コマンドの実行権限を持つ人は位置判定を経ずに通知できる。

### 解放状態

待機中に以下のプレイヤータグを復元する。物理的な通路・構造物を操作するコマンドは建築が決まってから接続する。

- 依頼受諾後に `edu:m1_open`
- M1達成後に `edu:tree_complete` と `edu:fireplace_open`
- M2達成後に `edu:return_open` と `edu:upstairs_open`
- 最終報告後に `edu:story_ending`

## 実装と保存

- scripts/managers/storyManager.ts はプレイヤーの edu:story_progress の保存・11段階の遷移・scene_tag の定義を担当する。不正データを初期値で上書きしない。
- scripts/config/storyPhaseConfig.ts にタイトル、案内、サンタの配置キーを集約した。santaPositions の home、factory、upstairs は未設定。各地点の dimension、pos、必要なら yaw を設定する。未設定時はプレイヤーと同じディメンションに配置済みのサンタが必要。
- scripts/managers/storyPhaseManager.ts は初回進入、復元、表示更新を区別する。タイトルは10/50/10 tick。画面の競合を避けるため scripts/utils/message.ts でゲームタイトルの終了予定を管理する。案内は20 tick ごとに更新する。サンタの会話は自動で開かない。M1・M2クリア時の会話後の案内は操作イベントを基準にし、既読状態は保存しない。mission1_fireplace は独立フェーズにしない。
- 初めに見つけたサンタのIDをワールドの edu:story_santa_id に保存する。登録個体や配置先が未ロードなら複製せず再試行する。登録個体が完全に削除された場合も自動再生成しない。既存の重複個体は事前に確認する。
- scripts/main.ts でレベル選択から結果と後処理まで排他する。各ミッションの runGame が返した成否に基づいて保存する。ゲーム中はストーリー表示を停止。初回参加・再参加・再読み込みに対応し、死亡リスポーン時には再初期化しない。
- 中断識別はプレイヤーの edu:running_mission に分離した。再参加時は M1 の移動・カメラ、M2 の箱とクレーン、M3 の箱・目印とヒント、BGM を整理する。ヒント消去は Mission3 の clear @s edu:hint を維持。途中の問題・時間は復元しない。結果画面中に退出すると、その回のクリアは未記録になり得る。

## 検証と残課題

固定版 server 2.2.0 / server-ui 2.1.0 の別コピーで npx tsc --noEmit、npm run build、npm run lint が成功。node tools/check-packs.cjs は JSON 78件、会話12件を含め成功。node tools/check-story.cjs はゲーム本体と Minecraft API をモックに置き換え、全11フェーズ、会話、選択キャンセル、順序違い、二重起動、失敗、Lv3、再挑戦、復元を確認した。配布用 JS は別途ビルドする。

実機では NPC のボタンと initiator、会話切替、開始アイテムの反応、表示の重なり、結果中の退出、再参加後の片付けを確認する。未ロードの箱や強制終了時の床の復旧は保証できない。ロビーの開始位置、サンタの位置・向き、ツリーの構造物ID、暖炉と帰路、2階の範囲、実際の移動・開閉は未設定。物理的な解放演出と到着通知を接続するまでは上記コマンドで確認できる。
