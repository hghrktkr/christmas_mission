export function removeHint(player) {
    // 持っているアイテムを削除
    if (!player.isValid)
        return;
    const inventory = player.getComponent("minecraft:inventory")?.container;
    if (!inventory)
        return;
    for (let slot = 0; slot < inventory.size; slot++) {
        if (inventory.getItem(slot)?.typeId === "edu:hint")
            inventory.setItem(slot);
    }
}
//# sourceMappingURL=hintItem.js.map