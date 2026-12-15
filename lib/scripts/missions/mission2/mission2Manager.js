import { isStopping } from "../../managers/recovery";
import { system } from "@minecraft/server";
import { Mission2Config } from "../../config/mission2Config";
import { broadcastChat, broadcastTitle, setActionBar, systemMessage } from "../../utils/message";
import { CraneManager } from "./craneManager";
import { GiftManager } from "./giftManager";
import { SortingManager } from "./sortingManager";
import { ActionFormData } from "@minecraft/server-ui";
// ワールドを開いている間は同じレベルの全条件を一巡させる。
const remaining = { lv1: [], lv2: [], lv3: [] };
// ミッション2の統括管理
export class Mission2Manager {
    constructor(lv, onClear) {
        this.onClear = onClear;
        this.startTime = 0;
        this.isRunning = false;
        this.sortingManager = new SortingManager();
        this.giftManager = new GiftManager();
        this.craneManager = new CraneManager();
        this.lv = lv;
        this.sortingManager.setOnSortingDecided((player, destination, gift, isCorrect) => {
            this.onSortingDecided(player, destination, gift, isCorrect).catch((error) => {
                if (this.isRunning)
                    this.failure = new Error(String(error));
            });
        });
    }
    async runGame(player) {
        try {
            await this.play(player);
        }
        finally {
            this.isRunning = false;
            this.sortingManager.stopInput();
            setActionBar(player, "");
            try {
                this.giftManager.remove();
            }
            finally {
                this.craneManager.reset();
                if (player.isValid)
                    player.stopMusic();
            }
        }
    }
    async play(player) {
        this.failure = undefined;
        this.initialize(player);
        this.currentRule = this.selectRandomRule();
        await this.ruleExplanation(player);
        if (isStopping())
            return;
        if (!player.isValid)
            return;
        broadcastTitle("§6ゲームスタート！！", `${Mission2Config.timeLimitSeconds}びょういないにプレゼントをたくさんしわけよう！`);
        player.playSound("edu.gong_start");
        this.isRunning = true;
        this.startTime = Date.now();
        player.playMusic("edu.mission2_bgm", { loop: true });
        await system.waitTicks(40);
        if (!player.isValid)
            return;
        // 初回分
        this.set(player);
        while (this.isRunning) {
            if (isStopping())
                return;
            if (this.failure)
                throw this.failure;
            if (!player.isValid)
                return;
            const elapsed = this.getElapsedTime();
            if (elapsed >= Mission2Config.timeLimitSeconds) {
                this.isRunning = false;
                break;
            }
            await system.waitTicks(20);
        }
        if (!isStopping())
            await this.endGame(player);
    }
    /** 終了処理 */
    async endGame(player) {
        broadcastTitle(`§aしゅうりょう！！`);
        setActionBar(player, "");
        player.playSound("edu.gong");
        player.stopMusic();
        this.sortingManager.stopInput();
        // 残っているエンティティを削除
        this.giftManager.remove();
        this.craneManager.remove();
        const result = this.sortingManager.getScore();
        if (result.score >= Mission2Config.result[this.lv].targetScore)
            this.onClear?.();
        await system.waitTicks(60);
        if (!player.isValid)
            return;
        // 結果表示
        await this.playResultEffect(player, result);
    }
    /** スコアに応じて結果表示 */
    async playResultEffect(player, result) {
        const targetScore = Mission2Config.result[this.lv].targetScore;
        const isClear = result.score >= targetScore;
        if (isClear) {
            broadcastTitle("§aゲームクリア！！");
            player.playSound("edu.clear");
            player.spawnParticle("edu:cane", player.location);
        }
        else {
            broadcastTitle("§c§lゲームオーバー・・・");
            player.playSound("edu.game_over");
        }
        await system.waitTicks(60);
        if (!player.isValid)
            return;
        await this.showResult(player, result);
    }
    async showResult(player, result) {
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
    getElapsedTime() {
        return (Date.now() - this.startTime) / 1000;
    }
    /** チャットでレベルに応じた条件分岐を説明 */
    async ruleExplanation(player) {
        if (!this.currentRule) {
            throw new Error("[Mission2Manager ruleExplanation] 出題条件が設定されていません");
        }
        const description = this.getRuleDescription(this.currentRule);
        broadcastChat("========== 仕分けルール ==========");
        broadcastChat(`${description}のプレゼントは§l○のふくろ§rへ入れよう！`);
        broadcastChat("それいがいのプレゼントは§l×のふくろ§rへ入れよう！");
        broadcastChat("================================");
        await system.waitTicks(40);
        if (!player.isValid)
            return;
        setActionBar(player, `${description}のプレゼントを○のふくろへ`);
    }
    /** 条件式を子ども向けの説明文に変換 */
    getRuleDescription(condition) {
        if ("not" in condition)
            return this.getRuleDescription(condition.not) + "ではない";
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
    getColorName(color) {
        const colorNames = {
            blue: "§bあお§r",
            green: "§aみどり§r",
            red: "§cあか§r",
            yellow: "§6きいろ§r",
        };
        return colorNames[color];
    }
    initialize(player) {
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
    set(player) {
        if (!this.isRunning || !player.isValid)
            return;
        this.craneManager.spawn();
        // 正解の判定
        if (!this.currentRule) {
            systemMessage("[Mission2Manager set] 出題条件が設定されていません");
            throw new Error("[Mission2Manager set] 出題条件が設定されていません");
        }
        const currentGift = this.giftManager.spawn(this.currentRule);
        this.sortingManager.setCurrentGiftData(currentGift.definition);
        // 正解となる袋がどちらか判定
        const isTrue = this.giftManager.evaluateCondition(currentGift.definition, this.currentRule);
        broadcastTitle("§aただしいボタンをえらぼう！");
        // ボタン押下監視スタート
        this.sortingManager.startListening(player, isTrue);
    }
    /** ゲームの正解判定ルールをランダムに選択する */
    selectRandomRule() {
        const rules = remaining[this.lv];
        if (!rules.length)
            rules.push(...Mission2Config.rules[this.lv]);
        return rules.splice(Math.floor(Math.random() * rules.length), 1)[0];
    }
    // CraneManagerへわたす処理
    async onSortingDecided(player, destination, gift, isCorrect) {
        systemMessage("[Mission2Manager onSortingDecided] callback開始");
        if (!this.isRunning)
            return;
        const giftData = this.giftManager.getCurrentGift();
        if (!giftData?.entity.isValid)
            throw new Error("Missing sorting gift");
        // クレーンとプレゼントを移動させる
        await this.craneManager.transportGift(giftData.entity, destination);
        if (!this.isRunning || !player.isValid)
            return;
        if (!giftData.entity.isValid)
            throw new Error("Gift disappeared during transport");
        // 重力ON
        this.giftManager.enablePhysics();
        this.giftManager.startCheck();
        await system.waitTicks(10);
        if (!this.isRunning || !player.isValid)
            return;
        // 元の位置に戻す
        await this.craneManager.resetCranePos();
        this.set(player);
    }
}
//# sourceMappingURL=mission2Manager.js.map