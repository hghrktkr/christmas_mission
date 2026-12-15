import { playBgm, stopBeforeMission } from "../../utils/music";
import { missionCoordinates } from "../../managers/worldSettings";
import { hideCarpets, restoreCarpets, backupStage, restoreStage, isStopping } from "../../managers/recovery";
import { EntityDamageCause, InputPermissionCategory, system, world, } from "@minecraft/server";
import { mission1Config } from "../../config/mission1Config";
import { broadcastTitle, setActionBar, systemMessage } from "../../utils/message";
import { isSameLocation, makeBlockVolume, offset, toBlockLocation } from "../../utils/location";
import { fadeTp } from "../../utils/teleport";
import { MinecraftBlockTypes } from "@minecraft/vanilla-data";
// ステージの破壊・復旧
export class Mission1StageManager {
    constructor(lv, onClear) {
        this.onClear = onClear;
        this.validPositions = [];
        this.lv = lv;
    }
    /** ゲーム全体の処理 */
    async runGame(player) {
        const movement = player.inputPermissions.isPermissionCategoryEnabled(InputPermissionCategory.Movement);
        const previousCoordinates = world.gameRules.showCoordinates;
        try {
            missionCoordinates(this.lv !== "lv1");
            if (this.lv === "lv1")
                hideCarpets();
            await this.play(player);
        }
        finally {
            missionCoordinates(previousCoordinates);
            if (player.isValid) {
                player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, movement);
                player.stopMusic();
                setActionBar(player, "");
            }
            if (this.lv === "lv1") {
                restoreStage();
                restoreCarpets();
            }
        }
    }
    async play(player) {
        const { rule } = this.getData();
        if (this.lv === "lv3") {
            this.validPositions = this.scanFloors(player);
            if (new Set(this.validPositions.map((p) => p.y)).size < 2) {
                player.sendMessage("ちがう たかさの ゆかが みつからないよ。せんせいに しらせてね。");
                console.warn("[Mission1 Lv3] 有効な床が2層未満です。床の種類・高さ・読み込み範囲を確認してください。");
                return;
            }
        }
        // 初期化
        this.initialize();
        if (this.survivals === undefined || this.deaths === undefined) {
            throw new Error("[Mission1StageManager runGame] 初期化失敗");
        }
        broadcastTitle("§6ゲームスタート！！");
        await stopBeforeMission(player);
        if (isStopping() || !player.isValid)
            return;
        playBgm(player, "edu.mission1_bgm");
        await system.waitTicks(30);
        if (isStopping())
            return;
        if (!player.isValid)
            throw new Error("Player left");
        // 必要回数までラウンドを繰り返す
        while (this.survivals <= rule.requiredSurvivals) {
            const resultRound = await this.runRound(player);
            if (isStopping())
                return;
            // クリアまたはゲームオーバーの処理
            if (resultRound) {
                broadcastTitle(`§a${this.survivals}かいめクリア！`);
                player.playSound("edu.good");
                await system.waitTicks(20);
                if (isStopping())
                    return;
                if (!player.isValid)
                    throw new Error("Player left");
                this.survivals++;
            }
            else {
                this.deaths++;
                // 死亡回数で分岐
                if (this.deaths >= rule.maxDeaths) {
                    player.stopMusic();
                    await this.playDeathEffect(player);
                    setActionBar(player, "");
                    return;
                }
                else {
                    broadcastTitle("§bざんねん・・・");
                    player.playSound("edu.miss");
                    systemMessage(`[Mission1StageManager runGame] ${this.deaths}回死亡`);
                    await system.waitTicks(20);
                    if (isStopping())
                        return;
                    if (!player.isValid)
                        throw new Error("Player left");
                }
            }
        }
        this.onClear?.();
        player.stopMusic();
        await this.playGameClearEffect(player);
        setActionBar(player, "");
    }
    /** lvに応じてデータ取得 */
    getData() {
        return mission1Config[this.lv];
    }
    /** 初期化 */
    initialize() {
        this.correctPos = undefined;
        this.survivals = 1;
        this.deaths = 0;
    }
    /** 固定ステージを開始時に一度だけ調べる。階段や頭上の狭い場所を除く。 */
    scanFloors(player) {
        const { stageOrigin, stageOffset, floorScan } = this.getData();
        if (!floorScan)
            throw new Error("Mission1 Lv3: floorScan is missing");
        const dim = player.dimension;
        const { min, max } = dim.heightRange;
        const positions = [];
        for (const dy of floorScan.offsets) {
            const y = stageOrigin.y + dy;
            if (y < min || y + 2 > max)
                continue;
            for (let x = stageOrigin.x; x <= stageOrigin.x + stageOffset.x; x++) {
                for (let z = stageOrigin.z; z <= stageOrigin.z + stageOffset.z; z++) {
                    const floor = dim.getBlock({ x, y, z });
                    if (!floor || !floorScan.blockIds.includes(floor.typeId))
                        continue;
                    const feet = { x, y: y + 1, z };
                    if (dim.getBlock(feet)?.isAir && dim.getBlock({ x, y: y + 2, z })?.isAir) {
                        positions.push(feet);
                    }
                }
            }
        }
        return positions;
    }
    /** 正解となる座標を選択する */
    chooseRandomLoc() {
        const { stageOrigin, stageOffset } = this.getData();
        this.correctPos = {
            x: stageOrigin.x + Math.floor(Math.random() * (stageOffset.x + 1)),
            y: stageOrigin.y + Math.floor(Math.random() * (stageOffset.y + 1)) + 1,
            z: stageOrigin.z + Math.floor(Math.random() * (stageOffset.z + 1)),
        };
    }
    /** プレイヤーが正解の位置にいるか確認する */
    check(player) {
        if (!this.correctPos) {
            systemMessage(`[Mission1StageManager check] 正解の座標が${this.correctPos}です`);
            throw new Error(`[Mission1StageManager check] 正解の座標が${this.correctPos}です`);
        }
        const playerPos = toBlockLocation(player.location);
        systemMessage(`[Mission1StageManager check] player: (${playerPos.x}, ${playerPos.y}, ${playerPos.z})`);
        systemMessage(`[Mission1StageManager check] correct: (${this.correctPos.x}, ${this.correctPos.y}, ${this.correctPos.z})`);
        return isSameLocation(this.correctPos, playerPos);
    }
    /** 正解位置を表すタイトルの文面を、レベルに応じて作成する */
    makeCorrectPosText() {
        const { stageOrigin } = this.getData();
        if (!this.correctPos) {
            systemMessage(`[Mission1StageManager makeCorrectPosText] 正解の座標が${this.correctPos}です`);
            throw new Error(`[Mission1StageManager makeCorrectPosText] 正解の座標が${this.correctPos}です`);
        }
        let titleText = "";
        switch (this.lv) {
            case "lv1": {
                // lv1のとき：相対位置を作成して表示
                const relativePos = {
                    x: this.correctPos.x - stageOrigin.x + 1,
                    y: this.correctPos.z - stageOrigin.z + 1,
                };
                titleText = `§a(~${relativePos.x}, ~${relativePos.y})へいどうしよう！`;
                break;
            }
            case "lv2":
            case "lv3": {
                // lv2,3のとき：ワールド座標で表示
                titleText = `§a(${this.correctPos.x}, ${this.correctPos.y}, ${this.correctPos.z})へいどうしよう！`;
                break;
            }
            default:
                break;
        }
        return titleText;
    }
    /** プレイヤーをレベルに応じてスタート地点へ移動させる */
    async setStartPosition(player) {
        const { stageOrigin, stageOffset, spawnPointStage, rule } = this.getData();
        if (rule.randomRotate) {
            const randomLoc = {
                x: stageOrigin.x + Math.floor(Math.random() * (stageOffset.x + 1)),
                y: stageOrigin.y + Math.floor(Math.random() * (stageOffset.y + 1)) + 1,
                z: stageOrigin.z + Math.floor(Math.random() * (stageOffset.z + 1)),
            };
            const randomRot = {
                x: 0,
                y: Math.floor(Math.random() * 360),
            };
            await fadeTp(player, randomLoc, 3, 3);
            player.setRotation(randomRot);
        }
        else {
            const startLoc = {
                x: spawnPointStage.x,
                y: spawnPointStage.y + 1,
                z: spawnPointStage.z,
            };
            await fadeTp(player, startLoc, 3, 3);
            player.setRotation({ x: 0, y: 0 });
        }
    }
    /** 1ラウンドを実行する */
    async runRound(player) {
        const { rule } = this.getData();
        if (this.lv === "lv3") {
            // 開始前に2層以上あることを確認済み。着地点はブロック中央に寄せる。
            const start = this.validPositions[Math.floor(Math.random() * this.validPositions.length)];
            const targets = this.validPositions.filter((p) => p.y !== start.y);
            this.correctPos = targets[Math.floor(Math.random() * targets.length)];
            await fadeTp(player, { x: start.x + 0.5, y: start.y, z: start.z + 0.5 }, 3, 3);
            if (rule.randomRotate)
                player.setRotation({ x: 0, y: Math.floor(Math.random() * 360) });
        }
        else {
            this.chooseRandomLoc();
            await this.setStartPosition(player);
        }
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
        // タイトル作成
        const correctText = this.makeCorrectPosText();
        // 正解位置を表示する処理
        broadcastTitle(correctText, `${rule.timeLimitSeconds}びょういないにたどりつこう`);
        setActionBar(player, correctText);
        await system.waitTicks(60);
        if (isStopping())
            return false;
        if (!player.isValid)
            throw new Error("Player left");
        // スタートして動作開始
        broadcastTitle("§6スタート！");
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
        // 制限時間が経過するまで待機
        let currentSeconds = 0;
        while (currentSeconds < rule.timeLimitSeconds) {
            // 残り3秒になったらタイトルで残り秒数を表示する
            const timeLeft = rule.timeLimitSeconds - currentSeconds;
            if (timeLeft <= 3) {
                broadcastTitle(`§cのこり${timeLeft}びょう`);
                player.playSound("edu.switch");
            }
            currentSeconds++;
            // 1秒待つ
            await system.waitTicks(20);
            if (isStopping())
                return false;
            if (!player.isValid)
                throw new Error("Player left");
        }
        return this.check(player);
    }
    /**
     * エフェクト関連
     */
    /** 死亡演出をランダムに選択して実行する */
    async playDeathEffect(player) {
        const { stageOrigin, stageOffset } = this.getData();
        // ステージ中央に固定
        const tpPos = {
            x: stageOrigin.x + stageOffset.x / 2,
            y: stageOrigin.y + 1,
            z: stageOrigin.z + stageOffset.z / 2,
        };
        if (this.lv !== "lv3")
            player.teleport(tpPos);
        // タイトル表示
        broadcastTitle("§c§lゲームオーバー・・・");
        player.playSound("edu.game_over");
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
        await system.waitTicks(40);
        if (isStopping())
            return;
        if (!player.isValid)
            throw new Error("Player left");
        // 立体ステージでは床の置換や金床の設置を行わない。
        if (this.lv === "lv3") {
            player.playMusic("edu.alert");
            await this.playExplosionEffect(player);
            return;
        }
        const effects = [
            () => this.playLavaEffect(player),
            () => this.playAnvilEffect(player),
            () => this.playExplosionEffect(player),
        ];
        const index = Math.floor(Math.random() * effects.length);
        player.playMusic("edu.alert");
        await effects[index]();
        if (isStopping())
            return;
        if (!player.isValid)
            throw new Error("Player left");
        player.stopMusic();
    }
    /** 溶岩を使った失敗演出 */
    async playLavaEffect(player) {
        const { stageOrigin, stageOffset } = this.getData();
        const originBelow = offset(stageOrigin, { x: 0, y: -1, z: 0 });
        // 溶岩の演出
        broadcastTitle("§cマグマだ！！");
        const volume = makeBlockVolume(stageOrigin, stageOffset);
        const volumeBelow = makeBlockVolume(originBelow, stageOffset);
        const dimension = player.dimension;
        backupStage(this.lv, true);
        try {
            dimension.fillBlocks(volumeBelow, MinecraftBlockTypes.Lava);
            dimension.fillBlocks(volume, MinecraftBlockTypes.Air);
            player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
            await system.waitTicks(40);
            if (player.isValid && !isStopping())
                player.applyDamage(200, { cause: EntityDamageCause.lava });
            // 炎ダメージが無効で生き残ったとき、復元する床に埋まらないようにする。
            if (player.isValid &&
                (player.getComponent("minecraft:health")?.currentValue ?? 0) > 0 &&
                player.location.y < stageOrigin.y + 1) {
                player.teleport(this.getData().spawnPointRoom);
            }
        }
        finally {
            restoreStage();
        }
    }
    /** 金床を使った失敗演出 */
    async playAnvilEffect(player) {
        const { stageOrigin, stageOffset } = this.getData();
        const startAbove = offset(stageOrigin, { x: 0, y: 6, z: 0 });
        const dimension = player.dimension;
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
        broadcastTitle("§c金床だ！！");
        await system.waitTicks(20);
        if (!player.isValid || isStopping())
            return;
        let hit;
        const impact = new Promise((resolve) => {
            hit = resolve;
        });
        const handler = (event) => {
            if (event.hurtEntity.id === player.id && event.damageSource.cause === EntityDamageCause.anvil)
                hit();
        };
        backupStage(this.lv, false);
        try {
            world.afterEvents.entityHurt.subscribe(handler);
            try {
                dimension.fillBlocks(makeBlockVolume(startAbove, stageOffset), MinecraftBlockTypes.Anvil);
                await Promise.race([impact, system.waitTicks(60)]);
            }
            finally {
                world.afterEvents.entityHurt.unsubscribe(handler);
            }
            if (!player.isValid || isStopping())
                return;
            player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
            player.applyDamage(200, { cause: EntityDamageCause.anvil });
            await system.waitTicks(20);
            if (isStopping())
                return;
            if (!player.isValid)
                throw new Error("Player left");
        }
        finally {
            restoreStage();
        }
    }
    async playExplosionEffect(player) {
        // 爆発の演出
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
        broadcastTitle("§cばくはつするー！！");
        await system.waitTicks(40);
        if (isStopping())
            return;
        if (!player.isValid)
            throw new Error("Player left");
        const countdown = [3, 2, 1];
        for (const num of countdown) {
            broadcastTitle(`§c${num}`);
            player.playSound("edu.switch");
            await system.waitTicks(20);
            if (isStopping())
                return;
            if (!player.isValid)
                throw new Error("Player left");
        }
        broadcastTitle("");
        // 演出終了まで待機
        player.spawnParticle("minecraft:huge_explosion_emitter", player.location);
        player.playSound("random.explode");
        player.applyDamage(200, { cause: EntityDamageCause.entityExplosion });
    }
    async playGameClearEffect(player) {
        broadcastTitle("§aゲームクリア！！");
        player.playSound("edu.clear");
        player.spawnParticle("edu:snowman", player.location);
        // タイトルは 2 + 100 + 4 tick、クリア音は約 2.93 秒。
        await system.waitTicks(106);
    }
}
//# sourceMappingURL=mission1StageManager.js.map