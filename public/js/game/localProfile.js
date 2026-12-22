// "Local Profile Settings" of the original desktop launcher (apps/server launcherHtml.ts and serverApp.ts
// adjustLocalResources): player name, city name, profile picture and money / gold / XP adjustments.
export const PROFILE_NAME_MAX = 32;
export const RESOURCE_ADJUSTMENT_MAX = 999999999;
export const DEFAULT_PLAYER_NAME = "Mayor";
export function cleanProfileName(name, fallback) {
    const t = name.replace(/\s+/g, " ").trim().slice(0, PROFILE_NAME_MAX);
    return t || fallback;
}
const AMOUNT = /^(\d{1,3}(?:([., ])\d{3})(?:\2\d{3})*|\d+)([km]?)$/i;
const AMOUNT_UNITS = { "": 1, k: 1000, m: 1000000 };
// A whole number from 0 to the limit as people write it (2500, 2.500, 2,500, 250K, 10M), otherwise null.
export function parseAmount(text) {
    const match = AMOUNT.exec(text.trim());
    if (!match)
        return null;
    const n = Number(match[1].replace(/\D/g, "")) * AMOUNT_UNITS[match[3].toLowerCase()];
    return n <= RESOURCE_ADJUSTMENT_MAX ? n : null;
}
const clamp = (n) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
// adjustLocalResources: totals never go below zero; the company value follows the money and the gold
// (gold at the cashToCoins rate), XP does not change it.
export function adjustResource(p, resource, delta, cashToCoins) {
    if (resource === "money") {
        const before = p.coins;
        p.coins = clamp(before + delta);
        p.companyValue = clamp(p.companyValue + p.coins - before);
    }
    else if (resource === "gold") {
        const before = p.cash;
        p.cash = clamp(before + delta);
        p.companyValue = clamp(p.companyValue + (p.cash - before) * cashToCoins);
    }
    else {
        p.exp = clamp(p.exp + delta);
    }
}
const RESOURCE_FIELDS = { money: "coins", gold: "cash", xp: "exp" };
export function setResource(p, resource, total, cashToCoins) {
    adjustResource(p, resource, total - p[RESOURCE_FIELDS[resource]], cashToCoins);
}
export function parseLocalProfile(raw) {
    try {
        const v = JSON.parse(raw ?? "null");
        const picture = typeof v?.picture === "string" && /^data:image\/(png|jpeg|gif|webp);base64,/.test(v.picture) ? v.picture : null;
        return { userName: cleanProfileName(String(v?.userName ?? ""), DEFAULT_PLAYER_NAME), picture };
    }
    catch {
        return { userName: DEFAULT_PLAYER_NAME, picture: null };
    }
}
//# sourceMappingURL=localProfile.js.map