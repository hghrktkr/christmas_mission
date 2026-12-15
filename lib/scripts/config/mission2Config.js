const colors = ["blue", "green", "red", "yellow"];
const gifts = colors.flatMap((wrappingColor) => colors
    .filter((c) => c !== wrappingColor)
    .map((ribbonColor) => ({ id: wrappingColor + "-" + ribbonColor, wrappingColor, ribbonColor })));
const pairs = gifts.map(({ wrappingColor, ribbonColor }) => ({ wrappingColor, ribbonColor }));
function compound(operator, negate) {
    return pairs.map(({ wrappingColor, ribbonColor }) => ({
        operator,
        conditions: [
            negate === "wrapping" ? { not: { wrappingColor } } : { wrappingColor },
            negate === "ribbon" ? { not: { ribbonColor } } : { ribbonColor },
        ],
    }));
}
export const Mission2Config = {
    dimensionId: "overworld",
    // エンティティID
    giftEntityId: "edu:gift_box",
    craneEntityId: "edu:crane",
    // ゲーム時間
    timeLimitSeconds: 60,
    // プレゼントを提示する位置
    presentationPosition: {
        x: -785,
        y: 35.5,
        z: 746.5,
    },
    // プレゼントの搬送開始位置
    craneStartPosition: {
        x: -785,
        y: 37,
        z: 746.5,
    },
    // 仕分け先の位置
    destinations: {
        true: {
            button: { x: -786, y: 33, z: 753 },
            drop: { x: -793, y: 35.5, z: 746.5 },
        },
        false: {
            button: { x: -785, y: 33, z: 753 },
            drop: { x: -777, y: 35.5, z: 746.5 },
        },
    },
    rules: {
        lv1: colors.flatMap((color) => [{ wrappingColor: color }, { ribbonColor: color }]),
        lv2: compound("AND"),
        lv3: [
            ...compound("AND"),
            ...compound("OR"),
            ...compound("AND", "wrapping"),
            ...compound("OR", "ribbon"),
            ...compound("AND", "ribbon"),
            ...compound("OR", "wrapping"),
        ],
    },
    // クリア基準
    result: {
        lv1: {
            targetScore: 800,
        },
        lv2: {
            targetScore: 1000,
        },
        lv3: {
            targetScore: 1200,
        },
    },
    gifts,
};
//# sourceMappingURL=mission2Config.js.map