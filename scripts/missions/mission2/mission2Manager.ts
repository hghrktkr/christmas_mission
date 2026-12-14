import { Player, system, world } from "@minecraft/server";
import { GiftCondition, GiftDefinition, Mission2Config, SortingDestination } from "../../config/mission2Config";
import { broadcastChat, broadcastTitle, setActionBar, systemMessage } from "../../utils/message";
import { CraneManager } from "./craneManager";
import { GiftManager } from "./giftManager";
import { SortingManager, SortingResult } from "./sortingManager";
import { GameLevel, WrappingColor, RibbonColor } from "../../config/gameConfig";
import { ActionFormData } from "@minecraft/server-ui";

// ミッション2の統括管理
export class Mission2Manager {
  private sortingManager: SortingManager;
  private giftManager: GiftManager;
  private craneManager: CraneManager;

  private currentRule?: GiftCondition;
  private readonly lv: GameLevel;
  private transport?: Promise<void>;
  private failure?: Error;
  private startTime = 0;
  private isRunning: boolean = false;

  constructor(lv: GameLevel) {
    this.sortingManager = new SortingManager();
    this.giftManager = new GiftManager();
    this.craneManager = new CraneManager();
    this.lv = lv;

    this.sortingManager.setOnSortingDecided((player, destination, gift, isCorrect) => {
      this.transport = this.onSortingDecided(player, destination, gift, isCorrect).catch((error) => {
        if (this.isRunning) this.failure = new Error(String(error));
      });
    });
  }

  public static recover(): void {
    const dimension = world.getDimension(Mission2Config.dimensionId);
    new GiftManager().cleanUp(dimension);
    new CraneManager().cleanUp(dimension);
  }

  public async runGame(player: Player): Promise<boolean> {
    try {
      return await this.play(player);
    } finally {
      await this.stopTransport();
      setActionBar(player, "");
      try {
        this.giftManager.remove();
      } finally {
        this.craneManager.reset();
        if (player.isValid) player.stopMusic();
      }
    }
  }

  // 搬送処理がエンティティを参照しなくなるまで削除を待つ。
  private async stopTransport(): Promise<void> {
    this.isRunning = false;
    this.sortingManager.stopInput();
    this.giftManager.stopCheck();
    await this.transport;
    this.transport = undefined;
  }

  private async play(player: Player): Promise<boolean> {
    this.failure = undefined;
    this.initialize(player);
    this.currentRule = this.selectRandomRule();

    await this.ruleExplanation(player);
    if (!player.isValid) return false;

    broadcastTitle(
      "§6ゲームスタート！！",
      `${Mission2Config.timeLimitSeconds}びょういないにプレゼントをたくさんしわけよう！`
    );
    player.playSound("edu.gong_start");

    this.isRunning = true;
    this.startTime = Date.now();

    player.playMusic("edu.mission2_bgm", { loop: true });
    await system.waitTicks(40);
    if (!player.isValid) return false;

    // 初回分
    this.set(player);

    while (this.isRunning) {
      if (this.failure) throw this.failure;
      if (!player.isValid) return false;
      const elapsed = this.getElapsedTime();

      if (elapsed >= Mission2Config.timeLimitSeconds) {
        this.isRunning = false;
        break;
      }

      await system.waitTicks(20);
    }

    return this.endGame(player);
  }

  /** 終了処理 */
  private async endGame(player: Player): Promise<boolean> {
    broadcastTitle(`§aしゅうりょう！！`);
    setActionBar(player, "");
    player.playSound("edu.gong");
    player.stopMusic();

    await this.stopTransport();

    // 残っているエンティティを削除
    this.giftManager.remove();
    this.craneManager.remove();

    const result = this.sortingManager.getScore();

    await system.waitTicks(60);
    if (!player.isValid) return false;

    // 結果表示
    return this.playResultEffect(player, result);
  }

  /** スコアに応じて結果表示 */
  private async playResultEffect(player: Player, result: SortingResult): Promise<boolean> {
    const targetScore = Mission2Config.result[this.lv].targetScore;
    const isClear = result.score >= targetScore;

    if (isClear) {
      broadcastTitle("§aゲームクリア！！");
      player.playSound("edu.clear");
      player.spawnParticle("edu:cane", player.location);
    } else {
      broadcastTitle("§c§lゲームオーバー・・・");
      player.playSound("edu.game_over");
    }

    await system.waitTicks(60);
    if (!player.isValid) return false;
    await this.showResult(player, result);
    return isClear;
  }

  private async showResult(player: Player, result: SortingResult): Promise<void> {
    const targetScore = Mission2Config.result[this.lv].targetScore;
    const isClear = result.score >= targetScore;

    const status = isClear ? "§a§lミッションクリア！！" : "§c§lミッションしっぱい・・・";

    const message = [
      status,
      "",
      "§e【スコア】",
      `§f${result.score} てん / ${targetScore} てん`,
      "",
      "§e【しょうさい】",
      `§fせいかい：     ${result.correct}`,
      `§fふせいかい：   ${result.incorrect}`,
      `§fしわけたかず： ${result.total}`,
      "",
      "§e【せいとうりつ】",
      `§f${Math.round(result.accuracy)}パーセント`,
    ].join("\n");

    const form = new ActionFormData().title("§6ミッション2 リザルト").body(message).button("とじる");

    await form.show(player);
  }

  /** 経過時間の取得 */
  private getElapsedTime(): number {
    return (Date.now() - this.startTime) / 1000;
  }

  /** チャットでレベルに応じた条件分岐を説明 */
  private async ruleExplanation(player: Player): Promise<void> {
    if (!this.currentRule) {
      throw new Error("[Mission2Manager ruleExplanation] 出題条件が設定されていません");
    }

    const description = this.getRuleDescription(this.currentRule);

    broadcastChat("========== 仕分けルール ==========");
    broadcastChat(`${description}のプレゼントは§l○のふくろ§rへ入れよう！`);
    broadcastChat("それいがいのプレゼントは§l×のふくろ§rへ入れよう！");
    broadcastChat("================================");

    await system.waitTicks(40);
    if (!player.isValid) return;
    setActionBar(player, `${description}のプレゼントを○のふくろへ`);
  }

  /** 条件式を子ども向けの説明文に変換 */
  private getRuleDescription(condition: GiftCondition): string {
    if ("wrappingColor" in condition) {
      return `ラッピングが${this.getColorName(condition.wrappingColor)}`;
    }

    if ("ribbonColor" in condition) {
      return `リボンが${this.getColorName(condition.ribbonColor)}`;
    }

    const descriptions = condition.conditions.map((c) => this.getRuleDescription(c));

    const operator = condition.operator === "AND" ? " かつ " : " または ";

    return `（${descriptions.join(operator)}）`;
  }

  /** 色の英語名を日本語に変換 */
  private getColorName(color: WrappingColor | RibbonColor): string {
    const colorNames = {
      blue: "§bあお§r",
      green: "§aみどり§r",
      red: "§cあか§r",
      yellow: "§6きいろ§r",
    };

    return colorNames[color];
  }

  private initialize(player: Player): void {
    this.currentRule = undefined;
    this.startTime = 0;
    this.isRunning = false;

    this.craneManager.reset();
    this.sortingManager.reset();
    this.giftManager.remove();

    const dim = player.dimension;
    this.craneManager.cleanUp(dim);
    this.giftManager.cleanUp(dim);
  }

  /** クレーン、プレゼントのスポーン */
  private set(player: Player): void {
    if (!this.isRunning || !player.isValid || this.getElapsedTime() >= Mission2Config.timeLimitSeconds) return;

    this.craneManager.spawn();

    const currentGift = this.giftManager.spawn(this.lv);
    this.sortingManager.setCurrentGiftData(currentGift.definition);

    // 正解の判定
    if (!this.currentRule) {
      systemMessage("[Mission2Manager set] 出題条件が設定されていません");
      throw new Error("[Mission2Manager set] 出題条件が設定されていません");
    }

    // 正解となる袋がどちらか判定
    const isTrue = this.giftManager.evaluateCondition(currentGift.definition, this.currentRule);

    broadcastTitle("§aただしいボタンをえらぼう！");

    // ボタン押下監視スタート
    this.sortingManager.startListening(player, isTrue);
  }

  /** ゲームの正解判定ルールをランダムに選択する */
  private selectRandomRule(): GiftCondition {
    const rules = Mission2Config.rules[this.lv];

    if (rules.length === 0) {
      systemMessage(`[Mission2Manager selectRandomRule] Lv.${this.lv} の出題条件が設定されていません。`);
      throw new Error(`[Mission2Manager selectRandomRule] Lv.${this.lv} の出題条件が設定されていません。`);
    }

    const index = Math.floor(Math.random() * rules.length);

    return rules[index];
  }

  // CraneManagerへわたす処理
  private async onSortingDecided(
    player: Player,
    destination: SortingDestination,
    gift: GiftDefinition,
    isCorrect: boolean
  ): Promise<void> {
    systemMessage("[Mission2Manager onSortingDecided] callback開始");
    if (!this.isRunning) return;

    const giftData = this.giftManager.getCurrentGift();

    if (!giftData?.entity.isValid) throw new Error("Missing sorting gift");

    // クレーンとプレゼントを移動させる
    await this.craneManager.transportGift(giftData.entity, destination);
    if (!this.isRunning || !player.isValid) return;
    if (!giftData.entity.isValid) throw new Error("Gift disappeared during transport");
    // 重力ON
    this.giftManager.enablePhysics();
    this.giftManager.startCheck();

    await system.waitTicks(10);

    if (!this.isRunning || !player.isValid) return;
    // 元の位置に戻す
    await this.craneManager.resetCranePos();

    this.set(player);
  }
}
