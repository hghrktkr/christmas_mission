import {
  BlockVolume,
  EntityDamageCause,
  EntityHurtAfterEvent,
  InputPermissionCategory,
  LocationInUnloadedChunkError,
  LocationOutOfWorldBoundariesError,
  Player,
  system,
  Vector2,
  Vector3,
  world,
} from "@minecraft/server";
import { GameLevel } from "../../config/gameConfig";
import { mission1Config, Mission1Data } from "../../config/mission1Config";
import { broadcastTitle, setActionBar, systemMessage } from "../../utils/message";
import { convertToDLoc, isSameLocation, makeBlockVolume, offset, toBlockLocation } from "../../utils/location";
import { fadeTp } from "../../utils/teleport";
import { MinecraftBlockTypes } from "@minecraft/vanilla-data";

// 通常のカーペット16色だけを対象にする。苔のカーペットは建築として残す。
const carpetTypes = [
  MinecraftBlockTypes.WhiteCarpet,
  MinecraftBlockTypes.OrangeCarpet,
  MinecraftBlockTypes.MagentaCarpet,
  MinecraftBlockTypes.LightBlueCarpet,
  MinecraftBlockTypes.YellowCarpet,
  MinecraftBlockTypes.LimeCarpet,
  MinecraftBlockTypes.PinkCarpet,
  MinecraftBlockTypes.GrayCarpet,
  MinecraftBlockTypes.LightGrayCarpet,
  MinecraftBlockTypes.CyanCarpet,
  MinecraftBlockTypes.PurpleCarpet,
  MinecraftBlockTypes.BlueCarpet,
  MinecraftBlockTypes.BrownCarpet,
  MinecraftBlockTypes.GreenCarpet,
  MinecraftBlockTypes.RedCarpet,
  MinecraftBlockTypes.BlackCarpet,
];

// ステージの破壊・復旧
export class Mission1StageManager {
  private readonly lv: GameLevel;
  private correctPos?: Vector3;
  private validPositions?: Vector3[];
  private survivals?: number;
  private deaths?: number;

  constructor(lv: GameLevel) {
    this.lv = lv;
  }

  /** 進行と復活地点を変更する前に、今回の挑戦で使える床を確定する。 */
  public prepare(player: Player): boolean {
    if (this.lv !== "lv3") return true;
    this.validPositions = undefined;
    const positions = this.scanFloors(player);
    if (new Set(positions.map((p) => p.y)).size < 2) {
      player.sendMessage("ちがう たかさの ゆかが みつからないよ。せんせいに しらせてね。");
      systemMessage("[Mission1 Lv3] 有効な床が2層未満です。床の種類・高さ・読み込み範囲を確認してください。");
      return false;
    }
    this.validPositions = positions;
    return true;
  }

  /** ゲーム全体の処理 */
  public async runGame(player: Player): Promise<boolean> {
    if (!this.validPositions && !this.prepare(player)) return false;
    const movement = player.inputPermissions.isPermissionCategoryEnabled(InputPermissionCategory.Movement);
    try {
      return await this.play(player);
    } finally {
      this.validPositions = undefined;
      if (player.isValid) {
        player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, movement);
        player.stopMusic();
        setActionBar(player, "");
      }
    }
  }

  private async play(player: Player): Promise<boolean> {
    const { rule } = this.getData();
    // 初期化
    this.initialize(player);

    if (this.survivals === undefined || this.deaths === undefined) {
      throw new Error("[Mission1StageManager runGame] 初期化失敗");
    }

    broadcastTitle("§6ゲームスタート！！");
    player.playMusic("edu.mission1_bgm", { loop: true });
    await system.waitTicks(30);
    if (!player.isValid) throw new Error("Player left");

    // 必要回数までラウンドを繰り返す
    while (this.survivals <= rule.requiredSurvivals) {
      const resultRound = await this.runRound(player);

      // クリアまたはゲームオーバーの処理
      if (resultRound) {
        broadcastTitle(`§a${this.survivals}かいめクリア！`);
        player.playSound("edu.good");
        await system.waitTicks(20);
        if (!player.isValid) throw new Error("Player left");
        this.survivals++;
      } else {
        this.deaths++;

        // 死亡回数で分岐
        if (this.deaths >= rule.maxDeaths) {
          player.stopMusic();
          await this.playDeathEffect(player);
          setActionBar(player, "");
          return false;
        } else {
          broadcastTitle("§bざんねん・・・");
          player.playSound("edu.miss");
          systemMessage(`[Mission1StageManager runGame] ${this.deaths}回死亡`);
          await system.waitTicks(20);
          if (!player.isValid) throw new Error("Player left");
        }
      }
    }

    player.stopMusic();
    await this.playGameClearEffect(player);
    setActionBar(player, "");
    return true;
  }

  /** lvに応じてデータ取得 */
  private getData(): Mission1Data {
    return mission1Config[this.lv];
  }

  /** 初期化 */
  private initialize(player: Player): void {
    const { spawnPointRoom, spawnPointStage, stageOrigin, stageOffset } = this.getData();
    if (this.lv === "lv1") {
      // 開始マスから対角のマスまで、足元の高さ1層だけを挑戦ごとに一度処理する。
      const corner = { x: stageOrigin.x + stageOffset.x, y: spawnPointStage.y, z: stageOrigin.z + stageOffset.z };
      player.dimension.fillBlocks(new BlockVolume(spawnPointStage, corner), MinecraftBlockTypes.Air, {
        blockFilter: { includeTypes: carpetTypes },
      });
    }
    const dLoc = convertToDLoc(player.dimension, spawnPointRoom);

    this.correctPos = undefined;
    this.survivals = 1;
    this.deaths = 0;

    // スポーンポイント更新
    player.setSpawnPoint(dLoc);
  }

  /** 固定ステージを開始時に一度だけ調べる。階段や頭上の狭い場所を除く。 */
  private scanFloors(player: Player): Vector3[] {
    const { stageOrigin, stageOffset, floorScan } = this.getData();
    if (!floorScan) throw new Error("Mission1 Lv3: floorScan is missing");
    const dim = player.dimension;
    const { min, max } = dim.heightRange;
    const positions: Vector3[] = [];
    const getBlock = (pos: Vector3) => {
      try {
        return dim.getBlock(pos);
      } catch (error) {
        if (error instanceof LocationInUnloadedChunkError || error instanceof LocationOutOfWorldBoundariesError)
          return undefined;
        throw error;
      }
    };
    for (const dy of floorScan.offsets) {
      const y = stageOrigin.y + dy;
      if (y < min || y + 2 > max) continue;
      for (let x = stageOrigin.x; x <= stageOrigin.x + stageOffset.x; x++) {
        for (let z = stageOrigin.z; z <= stageOrigin.z + stageOffset.z; z++) {
          const floor = getBlock({ x, y, z });
          if (!floor || !floorScan.blockIds.includes(floor.typeId)) continue;
          const feet = { x, y: y + 1, z };
          if (getBlock(feet)?.isAir && getBlock({ x, y: y + 2, z })?.isAir) {
            positions.push(feet);
          }
        }
      }
    }
    return positions;
  }

  /** 正解となる座標を選択する */
  private chooseRandomLoc(): void {
    const { stageOrigin, stageOffset } = this.getData();

    this.correctPos = {
      x: stageOrigin.x + Math.floor(Math.random() * (stageOffset.x + 1)),
      y: stageOrigin.y + Math.floor(Math.random() * (stageOffset.y + 1)) + 1,
      z: stageOrigin.z + Math.floor(Math.random() * (stageOffset.z + 1)),
    };
  }

  /** プレイヤーが正解の位置にいるか確認する */
  private check(player: Player): boolean {
    if (!this.correctPos) {
      systemMessage(`[Mission1StageManager check] 正解の座標が${this.correctPos}です`);
      throw new Error(`[Mission1StageManager check] 正解の座標が${this.correctPos}です`);
    }

    const playerPos = toBlockLocation(player.location);

    systemMessage(`[Mission1StageManager check] player: (${playerPos.x}, ${playerPos.y}, ${playerPos.z})`);
    systemMessage(
      `[Mission1StageManager check] correct: (${this.correctPos.x}, ${this.correctPos.y}, ${this.correctPos.z})`
    );

    return isSameLocation(this.correctPos, playerPos);
  }

  /** 正解位置を表すタイトルの文面を、レベルに応じて作成する */
  private makeCorrectPosText(): string {
    const { spawnPointStage } = this.getData();

    if (!this.correctPos) {
      systemMessage(`[Mission1StageManager makeCorrectPosText] 正解の座標が${this.correctPos}です`);
      throw new Error(`[Mission1StageManager makeCorrectPosText] 正解の座標が${this.correctPos}です`);
    }

    let titleText: string = "";

    switch (this.lv) {
      case "lv1": {
        // lv1のとき：相対位置を作成して表示

        const relativePos: Vector2 = {
          x: this.correctPos.x - spawnPointStage.x,
          y: this.correctPos.z - spawnPointStage.z,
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
  private async setStartPosition(player: Player): Promise<void> {
    const { stageOrigin, stageOffset, spawnPointStage, rule } = this.getData();

    if (rule.randomRotate) {
      const randomLoc = {
        x: stageOrigin.x + Math.floor(Math.random() * (stageOffset.x + 1)),
        y: stageOrigin.y + Math.floor(Math.random() * (stageOffset.y + 1)) + 1,
        z: stageOrigin.z + Math.floor(Math.random() * (stageOffset.z + 1)),
      };

      const randomRot: Vector2 = {
        x: 0,
        y: Math.floor(Math.random() * 360),
      };

      await fadeTp(player, randomLoc, 3, 3);
      player.setRotation(randomRot);
    } else {
      await fadeTp(player, spawnPointStage, 3, 3);
      player.setRotation({ x: 0, y: 0 });
    }
  }

  /** 1ラウンドを実行する */
  private async runRound(player: Player): Promise<boolean> {
    const { rule } = this.getData();

    if (this.validPositions) {
      // 開始前に2層以上あることを確認済み。着地点はブロック中央に寄せる。
      const start = this.validPositions[Math.floor(Math.random() * this.validPositions.length)];
      const targets = this.validPositions.filter((p) => p.y !== start.y);
      this.correctPos = targets[Math.floor(Math.random() * targets.length)];
      await fadeTp(player, { x: start.x + 0.5, y: start.y, z: start.z + 0.5 }, 3, 3);
      if (rule.randomRotate) player.setRotation({ x: 0, y: Math.floor(Math.random() * 360) });
    } else {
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
    if (!player.isValid) throw new Error("Player left");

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
      if (!player.isValid) throw new Error("Player left");
    }

    return this.check(player);
  }

  /**
   * エフェクト関連
   */

  /** 死亡演出をランダムに選択して実行する */
  private async playDeathEffect(player: Player): Promise<void> {
    const { stageOrigin, stageOffset } = this.getData();

    // ステージ中央に固定
    const tpPos = {
      x: stageOrigin.x + stageOffset.x / 2,
      y: stageOrigin.y + 1,
      z: stageOrigin.z + stageOffset.z / 2,
    };
    if (this.lv !== "lv3") player.teleport(tpPos);

    // タイトル表示
    broadcastTitle("§c§lゲームオーバー・・・");
    player.playSound("edu.game_over");
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);

    await system.waitTicks(40);
    if (!player.isValid) throw new Error("Player left");

    // 立体ステージでは床や階段を置換しない。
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
    if (!player.isValid) throw new Error("Player left");
    player.stopMusic();
  }

  /** 溶岩を使った失敗演出 */
  private async playLavaEffect(player: Player): Promise<void> {
    const { stageOrigin, stageOffset } = this.getData();
    const originBelow = offset(stageOrigin, { x: 0, y: -1, z: 0 });
    const offsetBelow = offset(stageOffset, { x: 0, y: -1, z: 0 });

    // 溶岩の演出
    broadcastTitle("§cマグマだ！！");
    const volume = makeBlockVolume(stageOrigin, stageOffset);
    const volumeBelow = makeBlockVolume(originBelow, offsetBelow);
    const dimension = player.dimension;
    dimension.fillBlocks(volumeBelow, MinecraftBlockTypes.Lava);
    try {
      dimension.fillBlocks(volume, MinecraftBlockTypes.Air);
      player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
      await system.waitTicks(40);
      if (player.isValid) player.applyDamage(200, { cause: EntityDamageCause.lava });
    } finally {
      const volumeFix = makeBlockVolume(stageOrigin, offsetBelow);
      dimension.fillBlocks(volumeFix, MinecraftBlockTypes.ChiseledStoneBricks);
    }
  }

  /** 金床を使った失敗演出 */
  private async playAnvilEffect(player: Player): Promise<void> {
    const { stageOrigin, stageOffset } = this.getData();
    const startAbove = offset(stageOrigin, { x: 0, y: 6, z: 0 });

    const dimension = player.dimension;
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
    broadcastTitle("§c金床だ！！");
    await system.waitTicks(20);
    if (!player.isValid) return;

    let timeout: number | undefined;
    let hit!: () => void;
    const impact = new Promise<void>((resolve) => {
      hit = resolve;
    });
    const handler = (event: EntityHurtAfterEvent): void => {
      if (event.hurtEntity.id === player.id && event.damageSource.cause === EntityDamageCause.anvil) hit();
    };
    try {
      world.afterEvents.entityHurt.subscribe(handler);
      try {
        dimension.fillBlocks(makeBlockVolume(startAbove, stageOffset), MinecraftBlockTypes.Anvil);
        timeout = system.runTimeout(hit, 60);
        await impact;
      } finally {
        world.afterEvents.entityHurt.unsubscribe(handler);
        if (timeout !== undefined) system.clearRun(timeout);
      }
      if (!player.isValid) return;
      player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
      player.applyDamage(200, { cause: EntityDamageCause.anvil });
      await system.waitTicks(20);
      if (!player.isValid) throw new Error("Player left");
    } finally {
      const startFix = offset(stageOrigin, { x: 0, y: 1, z: 0 });
      const volumeFix = makeBlockVolume(startFix, { x: 8, y: 3, z: 8 });
      dimension.fillBlocks(volumeFix, MinecraftBlockTypes.Air, {
        blockFilter: { includeTypes: [MinecraftBlockTypes.Anvil] },
      });
    }
  }

  private async playExplosionEffect(player: Player): Promise<void> {
    // 爆発の演出
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
    broadcastTitle("§cばくはつするー！！");
    await system.waitTicks(40);
    if (!player.isValid) throw new Error("Player left");

    const countdown = [3, 2, 1];

    for (const num of countdown) {
      broadcastTitle(`§c${num}`);
      player.playSound("edu.switch");
      await system.waitTicks(20);
      if (!player.isValid) throw new Error("Player left");
    }

    broadcastTitle("");

    // 演出終了まで待機
    player.spawnParticle("minecraft:huge_explosion_emitter", player.location);
    player.playSound("random.explode");
    player.applyDamage(200, { cause: EntityDamageCause.entityExplosion });
  }

  private async playGameClearEffect(player: Player): Promise<void> {
    broadcastTitle("§aゲームクリア！！");
    player.playSound("edu.clear");
    player.spawnParticle("edu:snowman", player.location);
  }
}
