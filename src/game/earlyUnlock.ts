import { ItemDefinition, RulesNode } from "./definitions.js";

interface Segment {
  levelStart: number;
  value: number;
}

export interface UnlockRules {
  // Gold that each level between the player and the item adds to the price.
  price: Segment[];
  // How many levels ahead items are offered.
  levelsAhead: Segment[];
  maxPrice: number;
}

export function parseUnlockRules(price: RulesNode, visibility: RulesNode, settings: RulesNode): UnlockRules {
  const segments = (root: RulesNode, attribute: string) =>
    (root._children ?? []).map((n) => ({ levelStart: Number(n.levelStart) || 0, value: Math.trunc(Number(n[attribute])) || 0 }));
  return { price: segments(price, "baseCash"), levelsAhead: segments(visibility, "levelsVisible"),
    maxPrice: Math.trunc(Number(settings._children?.[0]?.unlockMaxPrice)) || 0 };
}

// The segments of the rules overlap at level 27; the later one counts.
function valueAt(segments: Segment[], level: number): number {
  let value = 0;
  for (const s of segments) if (s.levelStart <= level) value = s.value;
  return value;
}

// Gold for an item above the player's level, or null if it is not offered: only items that wait for a level, and only
// the nearest ones.
export function earlyUnlockPrice(rules: UnlockRules, def: ItemDefinition, playerLevel: number): number | null {
  const itemLevel = Math.trunc(Number(def.attributes.level)) || 0;
  if ((def.attributes.unlockCondition ?? "level") !== "level" || itemLevel <= playerLevel) return null;
  if (itemLevel - playerLevel > valueAt(rules.levelsAhead, playerLevel)) return null;
  let price = 0;
  for (let level = playerLevel; level <= itemLevel; level++) price += valueAt(rules.price, level);
  return Math.min(price, rules.maxPrice);
}
