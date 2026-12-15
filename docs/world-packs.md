# ワールドへのパック登録

Christmas Mission の両パックをワールドで有効にするため、world_behavior_packs.json と world_resource_packs.json を追加した。

展開した .mcworld の level.dat と同じ階層に両ファイルを置く。既存ファイルがあれば他のパックの登録を残し、同じ pack_id の項目を更新するか、新しい項目を配列に追加する。各パック本体は behavior_packs/christmas_mission/ と resource_packs/christmas_mission/ に置く。

両 JSON の構文と、各 manifest.json の header.uuid・header.version との一致を確認した。実機確認は未実施。Minecraft Education にインポート後、両パックが有効で、サンタの台詞が日本語で表示されることを確認する。
