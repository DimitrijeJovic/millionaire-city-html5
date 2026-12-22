import { RulesNode } from "./definitions.js";

// Daily bonus (DailyBonusManager, PopupDailyReward): one reward per calendar day, better on each consecutive day.
export const LAST_STREAK_DAY = 5;

export type DailyRewardType = "exp" | "coins" | "cash" | "item";

export interface DailyReward {
  sku: string;
  type: DailyRewardType;
  // Experience, dollars or gold; 0 for an item.
  amount: number;
  itemSku: string | null;
  // Day of the streak on which the reward can be drawn.
  group: number;
  chance: number;
  // Rewards of the birthday week belong to one date and are not drawn; their dollars are paid for each level of the player.
  date: string | null;
}

export type DailyRewardRules = ReadonlyMap<string, DailyReward>;

export interface DailyBonusSave {
  // Calendar day of the last reward taken.
  lastDay: number | null;
  // Rewards taken in the current cycle, one per day.
  collected: string[];
  // The reward drawn for a day, kept so that loading the game again cannot change it.
  offer: { day: number; sku: string } | null;
  // Rewards of the birthday week taken so far.
  birthday: number;
}

export interface DailyOffer {
  streakDay: number;
  reward: DailyReward;
  // Rewards of the earlier days of this cycle; null for one that is no longer in the rules.
  collected: Array<DailyReward | null>;
}

const REWARD_TYPES: readonly string[] = ["exp", "coins", "cash", "item"];
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

export function emptyDailyBonus(): DailyBonusSave {
  return { lastDay: null, collected: [], offer: null, birthday: 0 };
}

export function isDailyBonusSave(data: unknown): data is DailyBonusSave {
  if (!data || typeof data !== "object") return false;
  const { lastDay, collected, offer, birthday } = data as DailyBonusSave;
  return Number.isInteger(birthday) && (lastDay === null || Number.isInteger(lastDay)) && Array.isArray(collected) && collected.every((sku) => typeof sku === "string") &&
    (offer === null || (!!offer && Number.isInteger(offer.day) && typeof offer.sku === "string"));
}

// Rewards whose item cannot be shown (`hasItem`) are left out.
export function parseDailyRewards(root: RulesNode, hasItem: (sku: string) => boolean = () => true): DailyRewardRules {
  const rewards = new Map<string, DailyReward>();
  for (const n of root._children ?? []) {
    const type = String(n.bonusType);
    const itemSku = type === "item" ? String(n.bonusValue) : null;
    if (!REWARD_TYPES.includes(type) || (itemSku !== null && !hasItem(itemSku))) continue;
    const sku = String(n.sku);
    rewards.set(sku, { sku, type: type as DailyRewardType, amount: itemSku === null ? Math.trunc(Number(n.bonusValue)) || 0 : 0, itemSku,
      group: Number(n.group) || 0, chance: Number(n.chances) || 0, date: n.date ? String(n.date) : null });
  }
  return rewards;
}

// Number of the player's local calendar day.
export function calendarDay(now: number, offsetMinutes = new Date(now).getTimezoneOffset()): number {
  return Math.floor((now - offsetMinutes * MINUTE_MS) / DAY_MS);
}

// Day of the streak (1 to LAST_STREAK_DAY) whose reward can be taken on calendar day `today`, or null if there is
// none. A missed day starts again at 1, and so does the day after the last one.
export function streakDay(save: DailyBonusSave, today: number): number | null {
  if (save.lastDay === null) return 1;
  if (today <= save.lastDay) return null;
  return today === save.lastDay + 1 ? (save.collected.length % LAST_STREAK_DAY) + 1 : 1;
}

// The birthday week in the order of its dates; null once all of it has been given.
export function birthdayReward(rules: DailyRewardRules, taken: number): DailyReward | null {
  const day = (r: DailyReward) => r.date!.split(":").reverse().join("");
  return [...rules.values()].filter((r) => r.date !== null).sort((a, b) => day(a).localeCompare(day(b)))[taken] ?? null;
}

// Draws one of the undated rewards of a streak day, weighted by `chances`; `random` returns a number in [0, 1).
export function drawDailyReward(rules: DailyRewardRules, day: number, random: () => number): DailyReward | null {
  const candidates = [...rules.values()].filter((r) => r.group === day && r.date === null && r.chance > 0);
  let roll = random() * candidates.reduce((sum, r) => sum + r.chance, 0);
  for (const r of candidates) {
    roll -= r.chance;
    if (roll < 0) return r;
  }
  return candidates[candidates.length - 1] ?? null;
}
