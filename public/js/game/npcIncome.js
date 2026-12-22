// Target of a wonder that adds to the bonus of every advisor.
const ANY_ADVISOR = "Advisor";
// DollarsGame.visitGetRewardCoins. `wonderBonus` is WonderEffects.npcDailyBonus of the visitor's own city.
export function npcIncomeCoins(npc, basicCoins, wonderBonus) {
    const advisorCoins = npc.isAdvisor ? basicCoins + (wonderBonus[ANY_ADVISOR] ?? 0) : 0;
    return advisorCoins + (wonderBonus[npc.name] ?? 0);
}
export function isNpcIncomeSave(data) {
    return !!data && typeof data === "object" && !Array.isArray(data) && Object.values(data).every((t) => Number.isFinite(t));
}
//# sourceMappingURL=npcIncome.js.map