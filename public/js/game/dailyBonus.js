// Daily bonus (DailyBonusManager, PopupDailyReward): one reward per calendar day, better on each consecutive day.
export const LAST_STREAK_DAY = 5;
const REWARD_TYPES = ["exp", "coins", "cash", "item"];
const DAY_MS = 86400000;
const MINUTE_MS = 60000;
export function emptyDailyBonus() {
    return { lastDay: null, collected: [], offer: null, birthday: 0 };
}
export function isDailyBonusSave(data) {
    if (!data || typeof data !== "object")
        return false;
    const { lastDay, collected, offer, birthday } = data;
    return Number.isInteger(birthday) && (lastDay === null || Number.isInteger(lastDay)) && Array.isArray(collected) && collected.every((sku) => typeof sku === "string") &&
        (offer === null || (!!offer && Number.isInteger(offer.day) && typeof offer.sku === "string"));
}
// Rewards whose item cannot be shown (`hasItem`) are left out.
export function parseDailyRewards(root, hasItem = () => true) {
    const rewards = new Map();
    for (const n of root._children ?? []) {
        const type = String(n.bonusType);
        const itemSku = type === "item" ? String(n.bonusValue) : null;
        if (!REWARD_TYPES.includes(type) || (itemSku !== null && !hasItem(itemSku)))
            continue;
        const sku = String(n.sku);
        rewards.set(sku, { sku, type: type, amount: itemSku === null ? Math.trunc(Number(n.bonusValue)) || 0 : 0, itemSku,
            group: Number(n.group) || 0, chance: Number(n.chances) || 0, date: n.date ? String(n.date) : null });
    }
    return rewards;
}
// Number of the player's local calendar day.
export function calendarDay(now, offsetMinutes = new Date(now).getTimezoneOffset()) {
    return Math.floor((now - offsetMinutes * MINUTE_MS) / DAY_MS);
}
// Day of the streak (1 to LAST_STREAK_DAY) whose reward can be taken on calendar day `today`, or null if there is
// none. A missed day starts again at 1, and so does the day after the last one.
export function streakDay(save, today) {
    if (save.lastDay === null)
        return 1;
    if (today <= save.lastDay)
        return null;
    return today === save.lastDay + 1 ? (save.collected.length % LAST_STREAK_DAY) + 1 : 1;
}
// The birthday week in the order of its dates; null once all of it has been given.
export function birthdayReward(rules, taken) {
    const day = (r) => r.date.split(":").reverse().join("");
    return [...rules.values()].filter((r) => r.date !== null).sort((a, b) => day(a).localeCompare(day(b)))[taken] ?? null;
}
// Draws one of the undated rewards of a streak day, weighted by `chances`; `random` returns a number in [0, 1).
export function drawDailyReward(rules, day, random) {
    const candidates = [...rules.values()].filter((r) => r.group === day && r.date === null && r.chance > 0);
    let roll = random() * candidates.reduce((sum, r) => sum + r.chance, 0);
    for (const r of candidates) {
        roll -= r.chance;
        if (roll < 0)
            return r;
    }
    return candidates[candidates.length - 1] ?? null;
}
//# sourceMappingURL=dailyBonus.js.map