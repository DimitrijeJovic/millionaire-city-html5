// DollarsGame.visitCheckGiveReward: dollars for visiting an NPC, at most once per period for each of them.
export interface Npc {
  name: string;
  // Advisors pay the basic bonus; every NPC also pays what the player's wonders add for it.
  isAdvisor: boolean;
}

// Target of a wonder that adds to the bonus of every advisor.
const ANY_ADVISOR = "Advisor";

// DollarsGame.visitGetRewardCoins. `wonderBonus` is WonderEffects.npcDailyBonus of the visitor's own city.
export function npcIncomeCoins(npc: Npc, basicCoins: number, wonderBonus: Readonly<Record<string, number>>): number {
  const advisorCoins = npc.isAdvisor ? basicCoins + (wonderBonus[ANY_ADVISOR] ?? 0) : 0;
  return advisorCoins + (wonderBonus[npc.name] ?? 0);
}

// The time of the last payment by NPC name.
export type NpcIncomeSave = Record<string, number>;

export function isNpcIncomeSave(data: unknown): data is NpcIncomeSave {
  return !!data && typeof data === "object" && !Array.isArray(data) && Object.values(data).every((t) => Number.isFinite(t));
}
