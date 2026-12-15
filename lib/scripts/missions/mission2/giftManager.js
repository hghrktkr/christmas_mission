import { system, world } from "@minecraft/server";
import { Mission2Config } from "../../config/mission2Config";
import { GiftType } from "../../config/gameConfig";
import { systemMessage } from "../../utils/message";
// プレゼントの箱の管理
export class GiftManager {
    constructor() {
        this.balance = 0;
        this.streak = 0;
        this.bags = [[], []];
    }
    // 左右の差は最大2問、同じ側の連続は最大3問。各側の候補を重複なしで抽選。
    draw(rule) {
        const yes = this.streak >= 3 ? !this.last : this.balance >= 2 ? false : this.balance <= -2 ? true : Math.random() < 0.5;
        this.balance += yes ? 1 : -1;
        this.streak = this.last === yes ? this.streak + 1 : 1;
        this.last = yes;
        const bag = this.bags[Number(yes)];
        if (!bag.length)
            bag.push(...Mission2Config.gifts.filter((g) => this.evaluateCondition(g, rule) === yes));
        if (!bag.length)
            throw new Error("No matching gift for sorting rule");
        return bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
    }
    spawn(rule) {
        const definition = this.draw(rule);
        const typeId = Mission2Config.giftEntityId;
        const dimension = world.getDimension(Mission2Config.dimensionId);
        const location = Mission2Config.presentationPosition;
        const colorIndex = this.getGiftColorIndex(definition);
        if (colorIndex === undefined) {
            systemMessage("[GiftManager spawn] 該当する色の組み合わせがありません");
            throw new Error("[GiftManager spawn] 該当する色の組み合わせがありません");
        }
        // 既にプレゼントが存在する場合は消す
        this.remove();
        const entity = dimension.spawnEntity(typeId, location);
        this.currentGift = { entity, definition };
        // テクスチャの変更
        entity.setProperty("edu:gift_type", colorIndex);
        // 一括削除用タグ
        entity.addTag("mission2_gift");
        return this.currentGift;
    }
    /** プレゼントの情報を消す */
    remove() {
        if (this.checkId !== undefined)
            this.stopCheck();
        if (this.currentGift === undefined) {
            return;
        }
        if (this.currentGift.entity.isValid) {
            this.currentGift.entity.remove();
        }
        this.currentGift = undefined;
    }
    /** 残存エンティティの消去 */
    cleanUp(dim) {
        const gifts = dim.getEntities({
            tags: ["mission2_gift"],
        });
        for (const gift of gifts) {
            if (gift.isValid)
                gift.remove();
        }
    }
    getCurrentGift() {
        return this.currentGift;
    }
    /** 重力をONにするイベントを発火する */
    enablePhysics() {
        if (!this.currentGift?.entity.isValid) {
            systemMessage("[GiftManager setPhysics] プレゼントのデータがありません");
            return;
        }
        this.currentGift.entity.triggerEvent("edu:physics_enabled");
    }
    /** プレゼント消去の監視開始 */
    startCheck() {
        if (this.checkId !== undefined) {
            systemMessage("[GiftManager startCheck] 既に監視中です");
            return;
        }
        this.checkId = system.runInterval(() => {
            this.checkCollected();
        }, 5);
    }
    /** プレゼント消去監視の終了 */
    stopCheck() {
        if (this.checkId === undefined) {
            systemMessage("[GiftManager stopCheck] 監視はすでに終了しています");
            return;
        }
        system.clearRun(this.checkId);
        this.checkId = undefined;
    }
    /** 地面に落ちたプレゼントを消す */
    checkCollected() {
        if (!this.currentGift) {
            systemMessage("[GiftManager checkCollected] プレゼントのデータがありません");
            this.stopCheck();
            return;
        }
        if (!this.currentGift.entity.isValid) {
            this.stopCheck();
            this.currentGift = undefined;
            return;
        }
        if (this.currentGift.entity.isOnGround) {
            this.remove();
        }
    }
    /** スポーンしたプレゼントの行先を評価する */
    evaluateCondition(gift, condition) {
        if ("not" in condition)
            return !this.evaluateCondition(gift, condition.not);
        // 単一条件
        if ("wrappingColor" in condition) {
            return gift.wrappingColor === condition.wrappingColor;
        }
        if ("ribbonColor" in condition) {
            return gift.ribbonColor === condition.ribbonColor;
        }
        // AND条件
        if (condition.operator === "AND") {
            return condition.conditions.every((c) => this.evaluateCondition(gift, c));
        }
        // OR条件
        return condition.conditions.some((c) => this.evaluateCondition(gift, c));
    }
    /** 色の組み合わせからpropertyに送る数値を返す */
    getGiftColorIndex(definition) {
        switch (definition.wrappingColor) {
            case "blue":
                switch (definition.ribbonColor) {
                    case "green":
                        return GiftType.BLUE_GREEN;
                    case "red":
                        return GiftType.BLUE_RED;
                    case "yellow":
                        return GiftType.BLUE_YELLOW;
                    default:
                        return undefined;
                }
            case "green":
                switch (definition.ribbonColor) {
                    case "blue":
                        return GiftType.GREEN_BLUE;
                    case "red":
                        return GiftType.GREEN_RED;
                    case "yellow":
                        return GiftType.GREEN_YELLOW;
                    default:
                        return undefined;
                }
            case "red":
                switch (definition.ribbonColor) {
                    case "blue":
                        return GiftType.RED_BLUE;
                    case "green":
                        return GiftType.RED_GREEN;
                    case "yellow":
                        return GiftType.RED_YELLOW;
                    default:
                        return undefined;
                }
            case "yellow":
                switch (definition.ribbonColor) {
                    case "blue":
                        return GiftType.YELLOW_BLUE;
                    case "green":
                        return GiftType.YELLOW_GREEN;
                    case "red":
                        return GiftType.YELLOW_RED;
                    default:
                        return undefined;
                }
            default:
                return undefined;
        }
    }
}
//# sourceMappingURL=giftManager.js.map