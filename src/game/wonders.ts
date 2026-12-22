import { ItemDefinition } from "./definitions.js";

// WonderTypeDefinition.doEffect: city-wide effects of the built wonders that are connected to the headquarters.
export interface WonderEffects {
  // subtype "influence": percent added to the income of every house or shop.
  houseIncomePercent: number;
  shopIncomePercent: number;
  // subtype "incomeMultiplier": chance (percent) that a collected house rent is multiplied. The original server decided
  // when that happened; the chance comes from the item text ("%U% probability of duplicating your rent").
  rentMultiplierChancePercent: number;
  // subtype "npcIncome": dollars added to the daily visit bonus, by NPC sku.
  npcDailyBonus: Readonly<Record<string, number>>;
}

const HOUSES = "Houses";
const COMMERCES = "Commerces";

export function wonderEffects(activeWonders: ItemDefinition[]): WonderEffects {
  const effects = { houseIncomePercent: 0, shopIncomePercent: 0, rentMultiplierChancePercent: 0, npcDailyBonus: {} as Record<string, number> };
  for (const { attributes } of activeWonders) {
    const value = Number(attributes.incomeValue ?? 0) || 0;
    const target = attributes.target ?? "";
    if (attributes.subtype === "influence" && target === HOUSES) effects.houseIncomePercent += value;
    else if (attributes.subtype === "influence" && target === COMMERCES) effects.shopIncomePercent += value;
    else if (attributes.subtype === "incomeMultiplier" && target === HOUSES) effects.rentMultiplierChancePercent += value;
    else if (attributes.subtype === "npcIncome") effects.npcDailyBonus[target] = (effects.npcDailyBonus[target] ?? 0) + value;
  }
  return effects;
}
