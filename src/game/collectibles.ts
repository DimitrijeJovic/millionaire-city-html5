import { RulesNode } from "./definitions.js";

// Collections (CollectibleManager): gifts found while collecting rents and shop income, grouped in sets of four that
// are exchanged for a reward.
export interface CollectibleGift {
  sku: string;
  tid: string;
  group: string;
  order: number;
  sellCoins: number;
  buyCash: number;
  // contractsTypeSku of the houses, or skus of the shops, that can hold the gift.
  sources: ReadonlySet<string>;
}

export type CollectibleRewardType = "hq" | "plane" | "item" | "set";

export interface CollectibleReward {
  sku: string;
  tid: string;
  type: CollectibleRewardType;
  cash: number;
  coins: number;
  exp: number;
}

export interface CollectibleGroup {
  sku: string;
  tid: string;
  order: number;
  // Group whose reward must be claimed first.
  requires: string | null;
  // Trade-in groups cost one of each gift and can be claimed again.
  tradeIn: boolean;
  commerce: boolean;
  reward: CollectibleReward;
  gifts: CollectibleGift[];
}

export interface CollectibleRules {
  gifts: Map<string, CollectibleGift>;
  groups: Map<string, CollectibleGroup>;
  // collectiblesChances.xml, shortest contract first.
  chances: Array<{ timeMs: number; percent: number }>;
  // settings.xml collectRewardInCommerceChances.
  shopChancePercent: number;
  unlockLevel: number;
  maxUnits: number;
}

export interface CollectibleSave {
  counts: Record<string, number>;
  // Groups whose one-time reward was taken.
  claimed: string[];
}

export type CollectibleGroupState = "locked" | "incomplete" | "ready" | "completed";

export function emptyCollectibles(): CollectibleSave {
  return { counts: {}, claimed: [] };
}

export function isCollectibleSave(data: unknown): data is CollectibleSave {
  if (!data || typeof data !== "object") return false;
  const { counts, claimed } = data as CollectibleSave;
  return !!counts && typeof counts === "object" && Object.values(counts).every((n) => Number.isInteger(n) && n >= 0) &&
    Array.isArray(claimed) && claimed.every((sku) => typeof sku === "string");
}

export interface CollectibleFiles {
  gifts: RulesNode;
  groups: RulesNode;
  rewards: RulesNode;
  chances: RulesNode;
  settings: RulesNode;
}

const list = (v: unknown) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

function parseReward(node: RulesNode): CollectibleReward {
  // value of a "set" reward: gold:dollars:experience.
  const [cash, coins, exp] = String(node.value ?? "").split(":").map((v) => Math.trunc(Number(v)) || 0);
  return { sku: String(node.sku), tid: String(node.tid ?? ""), type: node.rewardType as CollectibleRewardType, cash: cash ?? 0, coins: coins ?? 0, exp: exp ?? 0 };
}

// Groups whose reward item cannot be shown (`hasItem`) are left out with their gifts, as on the local server
// (loadAvailableCollectibleGroupSkus).
export function parseCollectibles(files: CollectibleFiles, hasItem: (sku: string) => boolean = () => true): CollectibleRules {
  const rewards = new Map((files.rewards._children ?? []).map((n) => [String(n.sku), parseReward(n)]));
  const groups = new Map<string, CollectibleGroup>();
  for (const n of files.groups._children ?? []) {
    const reward = rewards.get(String(n.reward));
    if (!reward || (reward.type === "item" && !hasItem(reward.sku))) continue;
    groups.set(String(n.sku), { sku: String(n.sku), tid: String(n.tid ?? ""), order: Number(n.order) || 0,
      requires: n.requirements ? String(n.requirements) : null, tradeIn: n.tradein === "1", commerce: n.commerce === "1", reward, gifts: [] });
  }
  const gifts = new Map<string, CollectibleGift>();
  for (const n of files.gifts._children ?? []) {
    const group = groups.get(String(n.collection));
    if (!group) continue;
    const gift: CollectibleGift = { sku: String(n.sku), tid: String(n.tid ?? ""), group: group.sku, order: Number(n.orderInCollection) || 0,
      sellCoins: Math.trunc(Number(n.priceCoins)) || 0, buyCash: Math.trunc(Number(n.priceCash)) || 0,
      sources: new Set(list(group.commerce ? n.commerce : n.contracsGroupList)) };
    gifts.set(gift.sku, gift);
    group.gifts.push(gift);
  }
  for (const g of groups.values()) g.gifts.sort((a, b) => a.order - b.order);
  const settings = files.settings._children?.[0];
  return {
    gifts, groups,
    chances: (files.chances._children ?? []).map((n) => ({ timeMs: Math.round(Number(n.hours) * 3_600_000), percent: Number(n.finalResult) || 0 }))
      .sort((a, b) => a.timeMs - b.timeMs),
    shopChancePercent: Number(settings?.collectRewardInCommerceChances ?? 0) || 0,
    unlockLevel: Number(settings?.collectibleUnlockLevel ?? 0) || 0, maxUnits: Number(settings?.collectibleMaxUnitsPerItem ?? 0) || 0,
  };
}

// Chance in percent that a collected rent brings a gift, by the length of the contract. The client reads neither
// collectiblesChances.xml nor collectRewardInCommerceChances, so taking them as percentages per collection is an
// assumption (docs/engine_facts.md).
export function rentGiftChance(rules: CollectibleRules, contractMs: number): number {
  let percent = 0;
  for (const c of rules.chances) if (c.timeMs <= contractMs) percent = c.percent;
  return percent;
}

// Local server stableStringHash.
function stableHash(text: string): number {
  let hash = 17;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return hash;
}

// Local server pickCollectibleSkuForHouse: the gift the player has fewest of, counting those still waiting in the city;
// equal counts are ordered by a hash of the item and the gift.
export function pickGift(rules: CollectibleRules, source: string, sid: number, countOf: (sku: string) => number): string | null {
  const candidates = [...rules.gifts.values()].filter((g) => g.sources.has(source))
    .map((g) => ({ sku: g.sku, count: countOf(g.sku), hash: stableHash(`${sid}:${g.sku}`) }));
  candidates.sort((a, b) => a.count - b.count || a.hash - b.hash || (a.sku < b.sku ? -1 : 1));
  return candidates[0]?.sku ?? null;
}

// CollectibleGroupObject states.
export function groupState(rules: CollectibleRules, save: CollectibleSave, groupSku: string): CollectibleGroupState | null {
  const group = rules.groups.get(groupSku);
  if (!group) return null;
  if (!group.tradeIn && save.claimed.includes(groupSku)) return "completed";
  if (group.requires && !save.claimed.includes(group.requires)) return "locked";
  return group.gifts.every((g) => (save.counts[g.sku] ?? 0) > 0) ? "ready" : "incomplete";
}

const SHOWN_ORDER: CollectibleGroupState[][] = [["ready", "incomplete"], ["locked"], ["completed"]];

// PopupCollectables.fillTabs: open groups, then locked, then completed ones, each by `order`.
export function shownGroups(rules: CollectibleRules, save: CollectibleSave, commerce: boolean): CollectibleGroup[] {
  const groups = [...rules.groups.values()].filter((g) => g.commerce === commerce).sort((a, b) => a.order - b.order);
  return SHOWN_ORDER.flatMap((states) => groups.filter((g) => states.includes(groupState(rules, save, g.sku)!)));
}
