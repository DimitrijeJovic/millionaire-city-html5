// Free gifts (giftDefinitions.xml): boxes with a prize, free moves and decorations. They wait in the storage under their
// own sku; a decoration is stored as the item it is.
export const FREE_MOVE_SKU = "fgift_001";
export const BOX_TYPES = ["briefcase", "birthday_box", "safe_box", "platinum_safe"];
const PRIZE_TYPES = ["cash", "exp", "gold", "move", "item"];
const isBoxType = (type) => BOX_TYPES.includes(type);
// Items that cannot be shown (`hasItem`) are left out.
export function parseGifts(definitions, prizes, sequence, hasItem = () => true) {
    const gifts = new Map();
    for (const n of definitions._children ?? []) {
        const [sku, type] = [String(n.sku), String(n.giftType)];
        const itemSku = type === "item" ? String(n.value) : null;
        if (itemSku !== null ? !hasItem(itemSku) : sku !== FREE_MOVE_SKU && !isBoxType(type))
            continue;
        gifts.set(sku, { sku, tid: String(n.tid ?? ""), type: type, itemSku, maxAmount: Math.trunc(Number(n.maxAmount)) || 0 });
    }
    const bySku = new Map();
    for (const n of prizes._children ?? []) {
        const [sku, box, type] = [String(n.sku), String(n.item), String(n.giftType)];
        const itemSku = type === "item" ? String(n.value) : null;
        if (!isBoxType(box) || !PRIZE_TYPES.includes(type) || (itemSku !== null && !hasItem(itemSku)))
            continue;
        bySku.set(sku, { box, prize: { sku, type: type, value: itemSku === null ? Math.trunc(Number(n.value)) || 0 : 0, itemSku,
                tid: String(n.tid ?? ""), picture: String(n.resname ?? "") } });
    }
    const sequences = new Map(BOX_TYPES.map((box) => [box, []]));
    for (const n of sequence._children ?? []) {
        const entry = bySku.get(String(n.sku));
        if (entry)
            sequences.get(entry.box).push(entry.prize);
    }
    return { gifts, sequences };
}
// The amount that the player receives (PopupBoxOpen).
export function prizeAmount(prize, level) {
    if (prize.type === "cash")
        return prize.value * level.level;
    if (prize.type === "exp")
        return Math.trunc((prize.value / 100) * ((level.nextLevelExp ?? level.levelStartExp) - level.levelStartExp));
    return prize.type === "item" ? 1 : prize.value;
}
//# sourceMappingURL=gifts.js.map