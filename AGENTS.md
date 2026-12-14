# Christmas Mission

Minecraft Education の1人用ワールド。作業前に git status を確認し、既存変更を保持して作業ブランチを使用する。main への直接 push と無断マージは禁止。

- @minecraft/server 2.2.0 と @minecraft/server-ui 2.1.0 を package.json、lock、BP manifest で完全固定する。
- scripts と両パックを編集する。追跡済みの node_modules、lib、dist に注意し、検証は別コピーで npm ci、npx tsc --noEmit、npm run build、npm run lint を行う。
- ルール、難易度、座標、得点式は承認なく変更しない。各ミッションは Lv1 と Lv2 で進行し、Lv3 は任意。
- サンタ一人を NpcManager で扱う。StoryState の INTRO を残し、StoryProgress をプレイヤーの Dynamic Property に保存する。台詞は ja_JP.lang でかな中心にし、詳細ルールはプリントに任せる。
- ツリー製造機の修理後、屋外のツリーの魔法で暖炉が起動する。暖炉から工場へ進み、仕分け後に手がかりでプレゼントを探す。ヒントアイテムは Mission3 が管理する。
- 変更理由、検証結果、残課題、実機確認を docs に記録する。
