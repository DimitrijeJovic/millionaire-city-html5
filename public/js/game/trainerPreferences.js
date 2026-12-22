// What the Trainer remembers for each profile.
export const TRAINER_TABS = ["profiles", "resources", "options", "backup"];
const AMOUNT_TEXT_MAX = 16;
const CLOCK_OFFSET_MAX_MS = 100 * 365 * 86400000;
export function defaultTrainerPreferences() {
    return {
        tab: "profiles",
        amounts: { money: "100000", gold: "100", xp: "1000" },
        options: { expiredOffers: true, enhancedEffects: true, birthdayRewards: false, club: false, snow: false },
        clockOffsetMs: 0,
    };
}
// Anything missing or unusable falls back to its default.
export function cleanTrainerPreferences(data) {
    const clean = defaultTrainerPreferences();
    if (!data || typeof data !== "object")
        return clean;
    const { tab, amounts, options, clockOffsetMs } = data;
    if (TRAINER_TABS.includes(tab))
        clean.tab = tab;
    const typed = (amounts ?? {});
    for (const resource of Object.keys(clean.amounts)) {
        const amount = typed[resource];
        if (typeof amount === "string" && amount.length <= AMOUNT_TEXT_MAX)
            clean.amounts[resource] = amount;
    }
    const chosen = (options ?? {});
    for (const option of Object.keys(clean.options)) {
        const on = chosen[option];
        if (typeof on === "boolean")
            clean.options[option] = on;
    }
    if (Number.isInteger(clockOffsetMs) && clockOffsetMs >= 0 && clockOffsetMs <= CLOCK_OFFSET_MAX_MS) {
        clean.clockOffsetMs = clockOffsetMs;
    }
    return clean;
}
export function parseTrainerPreferences(raw) {
    try {
        return cleanTrainerPreferences(JSON.parse(raw ?? "null"));
    }
    catch {
        return defaultTrainerPreferences();
    }
}
//# sourceMappingURL=trainerPreferences.js.map