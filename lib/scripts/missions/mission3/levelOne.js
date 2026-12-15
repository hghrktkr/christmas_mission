import { mission3Config, hintConfig } from "../../config/mission3Config";
const { origin, offset } = mission3Config;
const center = { x: origin.x + Math.floor(offset.x / 2), z: origin.z + Math.floor(offset.z / 2) };
const colors = ["blue", "green", "yellow", "red"];
function take(pool) {
    if (!pool.length)
        throw new Error("Mission3 Lv1: insufficient candidates");
    return pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
}
// 4条件をすべて使う。色が同じでも X または Z が異なる箱を1つずつ置く。
export function levelOneLayout() {
    const { spawnGiftCount, minCorrectGifts } = mission3Config.rules.lv1;
    const sx = Math.random() < 0.5 ? 1 : -1, sz = Math.random() < 0.5 ? 1 : -1;
    const cells = [];
    for (let x = origin.x; x <= origin.x + offset.x; x++)
        for (let z = origin.z; z <= origin.z + offset.z; z++)
            cells.push({ x, z });
    const pairs = colors.flatMap((wrapping) => colors.filter((c) => c !== wrapping).map((ribbon) => ({ wrapping, ribbon })));
    const target = take(pairs);
    const gifts = [];
    for (let id = 0; id < spawnGiftCount; id++) {
        const dx = id === minCorrectGifts ? -sx : sx;
        const dz = id === minCorrectGifts + 1 ? -sz : sz;
        const pos = take(cells.filter((p) => ((p.x - center.x) * dx > 0 && (p.z - center.z) * dz > 0) || id >= minCorrectGifts + 4));
        cells.splice(cells.indexOf(pos), 1);
        let pair = target;
        if (id === minCorrectGifts + 2)
            pair = take(pairs.filter((p) => p.wrapping === target.wrapping));
        else if (id === minCorrectGifts + 3)
            pair = take(pairs.filter((p) => p.ribbon === target.ribbon));
        else if (id >= minCorrectGifts + 4)
            pair = take(pairs);
        gifts.push({ id, ...pos, ...pair });
    }
    return gifts;
}
export function levelOneQuestion(context) {
    const target = context.gifts[0];
    const hints = [];
    for (const axis of ["x", "z"]) {
        const n = center[axis], greater = target[axis] > n;
        hints.push({
            id: (greater ? "greater_" : "less_") + axis,
            category: "coordinate",
            text: axis + "ざひょうは" + n + "より" + (greater ? "おおきいです" : "ちいさいです"),
            evaluate: (g) => (greater ? g[axis] > n : g[axis] < n),
        });
    }
    for (const category of ["wrapping", "ribbon"]) {
        const hint = hintConfig[category].find((h) => h.id === category + "_" + target[category]);
        if (!hint)
            throw new Error("Mission3 Lv1: missing color hint");
        const { text, evaluate } = hint.create(context);
        hints.push({ id: hint.id, category, text, evaluate });
    }
    const correctGiftIds = context.gifts.filter((g) => hints.every((h) => h.evaluate(g))).map((g) => g.id);
    if (correctGiftIds.length !== mission3Config.rules.lv1.minCorrectGifts)
        throw new Error("Mission3 Lv1: invalid layout");
    return { hints, correctGiftIds };
}
//# sourceMappingURL=levelOne.js.map