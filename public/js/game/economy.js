// StateOnRent modes (StateOnRent.<cinit>).
export const Mode = {
    None: 0, WaitingForContract: 1, SigningContract: 2, CancelingContract: 3, Renting: 4, GetRent: 5, GivingRent: 6, Abandoned: 7,
    // A gift waits on the item; the next contract or income period starts once it is taken.
    Collectible: 14,
};
export const CONTRACT_SIGN_TIME_MS = 3000;
export function parseRules(contracts, types, settings) {
    const c = new Map();
    // ContractDefinition stores cost, income and XP through EncryptionUtils.encryptCustom, whose bit
    // shifts turn them into 32-bit integers ("97.5" becomes 97).
    const int = (v) => Math.trunc(Number(v)) | 0;
    for (const n of contracts._children ?? []) {
        c.set(String(n.sku), {
            sku: String(n.sku), costCoins: int(n.costCoins), incomeCoins: int(n.incomeCoins), incomeXp: int(n.incomeXp),
            incomeTimeMs: Number(n.incomeTime) * 3600000,
        });
    }
    const t = new Map();
    for (const n of types._children ?? [])
        t.set(String(n.sku), String(n.contractsSkus).split(",").filter(Boolean));
    const s = (settings._children ?? [])[0] ?? {};
    return {
        contracts: c, contractsByType: t,
        settings: {
            abandonMinTimeMs: Number(s.abandonMinTime ?? 60) * 60000, abandonTimePercentage: Number(s.abandonTimePercentage ?? 100),
            cancelRefundPercentage: Number(s.cancelContractProfitPercentage ?? 0) || 0, incomeMultiplier: Number(s.incomeMultiplier ?? 1) || 1,
            cashToCoins: Number(s.cashToCoins ?? 0) || 0,
            npcIncomeCoins: Math.trunc(Number(s.dailyBonus ?? 0)) || 0, npcIncomePeriodMs: (Number(s.dailyBonusMinTime ?? 24) || 24) * 3600000,
        },
    };
}
// ContractDefinition.build copies the tid of the ContractNameDefinition named by the contract. ActionGetDefinitions
// numbers definitions without a tid attribute in file order, so contractsNames.xml entry n is TID_CONTRACT<n>
// (TID_CONTRACT1 = Tourists, TID_CONTRACT2 = Students, as in the locale).
export function parseContractViews(contracts, names) {
    const index = new Map((names._children ?? []).map((n, i) => [String(n.sku), i + 1]));
    const out = new Map();
    for (const n of contracts._children ?? []) {
        const i = index.get(String(n.name));
        out.set(String(n.sku), { tid: i ? `TID_CONTRACT${i}` : "", level: Number(n.level ?? 1), icon: String(n.icon ?? "contract_01") });
    }
    return out;
}
const num = (def, key) => Number(def.attributes[key] ?? 0) || 0;
function overlaps(area, f) {
    return f.tileX < area.x1 && f.tileX + f.def.baseCols > area.x0 && f.tileY < area.y1 && f.tileY + f.def.baseRows > area.y0;
}
// ItemObject.influenceLoopNeighbours: the item's base grown by influenceRatio tiles on every side.
export function influenceArea(f) {
    const r = num(f.def, "influenceRatio");
    return { x0: f.tileX - r, y0: f.tileY - r, x1: f.tileX + f.def.baseCols + r, y1: f.tileY + f.def.baseRows + r };
}
// Footprint lists are not modified after footprints() builds them, so the decorations of one list are found once
// and reused for every house checked against it.
const decorationCache = new WeakMap();
function influencingDecorations(all) {
    let list = decorationCache.get(all);
    if (!list) {
        list = [];
        for (const d of all) {
            const value = d.def.kind === "decoration" ? num(d.def, "influenceValue") : 0;
            if (value)
                list.push({ sid: d.sid, area: influenceArea(d), value });
        }
        decorationCache.set(all, list);
    }
    return list;
}
// ItemObject.registerItemInfluence: a house gains the influenceValue of each decoration whose area covers it.
export function houseInfluencePercent(house, all) {
    if (house.def.kind !== "house")
        return 0;
    let total = 0;
    for (const d of influencingDecorations(all))
        if (d.sid !== house.sid && overlaps(d.area, house))
            total += d.value;
    return total;
}
// ItemObject.getIncomeValue: the influence bonus is added to the income, both as unsigned integers.
function withInfluence(income, influencePercent) {
    return (income + Math.trunc((income * influencePercent) / 100)) >>> 0;
}
// ItemObject.getIncomeValue for a house: definition income plus contract income, then the influence bonus.
export function houseIncome(def, contract, influencePercent) {
    const base = (num(def, "incomeValue") + contract.incomeCoins) >>> 0;
    return { coins: withInfluence(base, influencePercent), xp: (num(def, "incomeXP") + contract.incomeXp) | 0 };
}
export function abandonTimeMs(rules, contract, fallbackMs) {
    const base = contract && contract.incomeTimeMs > 0 ? contract.incomeTimeMs : Math.max(0, fallbackMs);
    return Math.max(Math.round((base * rules.settings.abandonTimePercentage) / 100), rules.settings.abandonMinTimeMs);
}
// ItemDefinition.set incomeTime: shop income times are in minutes, everything else in hours.
export function itemIncomeTimeMs(def) {
    const t = num(def, "incomeTime");
    return def.kind === "commerce" ? t * 60000 : t * 3600000;
}
// StateOnRent.isAffectedByType: a house counts for a shop only while it is renting or has rent ready.
export function countsForShop(mode) {
    return mode === Mode.Renting || mode === Mode.GetRent;
}
// ItemObject.influenceGetItemsAffectedByCommerce: rented houses whose base lies in the shop's area.
export function shopCustomers(shop, all, modeOf) {
    const area = influenceArea(shop);
    return all.filter((h) => h.def.kind === "house" && countsForShop(modeOf(h.sid)) && overlaps(area, h));
}
export function population(houses) {
    return houses.reduce((sum, h) => sum + (Math.trunc(num(h.def, "tenants")) | 0), 0);
}
// ItemObject.getIncomeValue for a club: every tenant in its area pays the fee of the contract, and a bonus that grows with
// the player's level. Decorations and wonders do not change it.
export function clubIncome(club, contract, tenants, playerLevel) {
    const fees = contract.incomeCoins * tenants;
    const bonus = fees > 0 ? num(club, "incomeLevelFactor") * playerLevel * tenants : 0;
    return { coins: Math.trunc(fees + bonus), xp: (num(club, "incomeXP") + contract.incomeXp) | 0 };
}
// StateOnRent.onIncome for a shop: giveIncome once per customer house, each paying
// incomeValue x tenants plus the influence of wonders (ItemObject.getIncomeValue) and the shop's incomeXP.
export function shopIncome(shop, customers, influencePercent = 0) {
    const perTenant = Math.trunc(num(shop.def, "incomeValue")) | 0;
    let coins = 0;
    for (const h of customers)
        coins += withInfluence((perTenant * (Math.trunc(num(h.def, "tenants")) | 0)) >>> 0, influencePercent);
    return { coins, xp: (Math.trunc(num(shop.def, "incomeXP")) | 0) * customers.length };
}
//# sourceMappingURL=economy.js.map