const HOUSES = "Houses";
const COMMERCES = "Commerces";
export function wonderEffects(activeWonders) {
    const effects = { houseIncomePercent: 0, shopIncomePercent: 0, rentMultiplierChancePercent: 0, npcDailyBonus: {} };
    for (const { attributes } of activeWonders) {
        const value = Number(attributes.incomeValue ?? 0) || 0;
        const target = attributes.target ?? "";
        if (attributes.subtype === "influence" && target === HOUSES)
            effects.houseIncomePercent += value;
        else if (attributes.subtype === "influence" && target === COMMERCES)
            effects.shopIncomePercent += value;
        else if (attributes.subtype === "incomeMultiplier" && target === HOUSES)
            effects.rentMultiplierChancePercent += value;
        else if (attributes.subtype === "npcIncome")
            effects.npcDailyBonus[target] = (effects.npcDailyBonus[target] ?? 0) + value;
    }
    return effects;
}
//# sourceMappingURL=wonders.js.map