import { RulesNode } from "./definitions.js";

// Free gifts (giftDefinitions.xml): boxes with a prize, free moves and decorations. They wait in the storage under their
// own sku; a decoration is stored as the item it is.
export const FREE_MOVE_SKU = "fgift_001";
export const BOX_TYPES = ["briefcase", "birthday_box", "safe_box", "platinum_safe"] as const;
export type BoxType = (typeof BOX_TYPES)[number];

export interface Gift {
  sku: string;
  tid: string;
  type: BoxType | "move" | "item";
  // The decoration that this gift is.
  itemSku: string | null;
  // The most of them that fit in the storage.
  maxAmount: number;
}

export type PrizeType = "cash" | "exp" | "gold" | "move" | "item";

export interface BoxPrize {
  sku: string;
  type: PrizeType;
  // Dollars per level, percent of the current level's experience, gold bars or free moves; 0 for an item.
  value: number;
  itemSku: string | null;
  tid: string;
  picture: string;
}

export interface GiftRules {
  gifts: ReadonlyMap<string, Gift>;
  // What each kind of box holds, one prize after the other.
  sequences: ReadonlyMap<BoxType, BoxPrize[]>;
}

const PRIZE_TYPES: readonly string[] = ["cash", "exp", "gold", "move", "item"];
const isBoxType = (type: string): type is BoxType => (BOX_TYPES as readonly string[]).includes(type);

// Items that cannot be shown (`hasItem`) are left out.
export function parseGifts(definitions: RulesNode, prizes: RulesNode, sequence: RulesNode, hasItem: (sku: string) => boolean = () => true): GiftRules {
  const gifts = new Map<string, Gift>();
  for (const n of definitions._children ?? []) {
    const [sku, type] = [String(n.sku), String(n.giftType)];
    const itemSku = type === "item" ? String(n.value) : null;
    if (itemSku !== null ? !hasItem(itemSku) : sku !== FREE_MOVE_SKU && !isBoxType(type)) continue;
    gifts.set(sku, { sku, tid: String(n.tid ?? ""), type: type as Gift["type"], itemSku, maxAmount: Math.trunc(Number(n.maxAmount)) || 0 });
  }
  const bySku = new Map<string, { box: BoxType; prize: BoxPrize }>();
  for (const n of prizes._children ?? []) {
    const [sku, box, type] = [String(n.sku), String(n.item), String(n.giftType)];
    const itemSku = type === "item" ? String(n.value) : null;
    if (!isBoxType(box) || !PRIZE_TYPES.includes(type) || (itemSku !== null && !hasItem(itemSku))) continue;
    bySku.set(sku, { box, prize: { sku, type: type as PrizeType, value: itemSku === null ? Math.trunc(Number(n.value)) || 0 : 0, itemSku,
      tid: String(n.tid ?? ""), picture: String(n.resname ?? "") } });
  }
  const sequences = new Map<BoxType, BoxPrize[]>(BOX_TYPES.map((box) => [box, []]));
  for (const n of sequence._children ?? []) {
    const entry = bySku.get(String(n.sku));
    if (entry) sequences.get(entry.box)!.push(entry.prize);
  }
  return { gifts, sequences };
}

// The amount that the player receives (PopupBoxOpen).
export function prizeAmount(prize: BoxPrize, level: { level: number; levelStartExp: number; nextLevelExp: number | null }): number {
  if (prize.type === "cash") return prize.value * level.level;
  if (prize.type === "exp") return Math.trunc((prize.value / 100) * ((level.nextLevelExp ?? level.levelStartExp) - level.levelStartExp));
  return prize.type === "item" ? 1 : prize.value;
}
