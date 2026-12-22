import { calendarDay } from "./dailyBonus.js";
import { ItemDefinition } from "./definitions.js";
import { Mode, Rules } from "./economy.js";
import { SaveData } from "./gameState.js";
import { SocialRules, VisitTarget } from "./visits.js";

// Visiting an NPC city (DollarsGame.changeState, visitor role). The visitor plays
// in the owner's city: the map, items, roads and terrain are the visited city's, while money, experience,
// missions and storage stay the visitor's own. Only those visitor parts are ever written back to the player's save;
// the NPC city itself is loaded fresh from its original file on every visit and never stored.
export const NPC_CITY_FILES = ["npc_advisor", "npc_boss"] as const;
export type NpcCityFile = (typeof NPC_CITY_FILES)[number];

export function isNpcCityFile(name: string | null): name is NpcCityFile {
  return name !== null && (NPC_CITY_FILES as readonly string[]).includes(name);
}

export function composeVisitSave(own: SaveData, visited: SaveData): SaveData {
  return { ...visited, profile: { ...own.profile }, missions: structuredClone(own.missions), storage: [...own.storage],
    paidCycles: [...own.paidCycles], collectibles: structuredClone(own.collectibles),
    npcIncome: { ...own.npcIncome }, bossGenre: own.bossGenre, tutorial: own.tutorial,
    press: [...own.press], newItemsSeen: own.newItemsSeen };
}

// The city as a visitor finds it: every house has tenants. The layouts of the original server leave most houses without a
// contract, which would leave a visitor hardly anything to upgrade.
export function rentOutHouses(city: SaveData, defs: ReadonlyMap<string, ItemDefinition>, rules: Rules, now: number): SaveData {
  const items = city.items.map((item) => {
    const def = defs.get(item.sku);
    const contractSku = def?.kind === "house" ? rules.contractsByType.get(def.attributes.contractsTypeSku ?? "")?.[0] : undefined;
    if (contractSku === undefined) return item;
    return { ...item, state: { mode: Mode.Renting, timeMs: rules.contracts.get(contractSku)!.incomeTimeMs, savedAt: now, contractSku } };
  });
  return { ...city, items };
}

// The player's save after a visit: the own city untouched; the visitor's profile, missions, storage, NPC payments and papers updated.
export function mergeVisitorProgress(own: SaveData, visit: SaveData): SaveData {
  return { ...own, profile: { ...visit.profile }, missions: structuredClone(visit.missions), storage: [...visit.storage],
    npcIncome: { ...visit.npcIncome }, press: [...visit.press] };
}

// StateOnRentVisitor.doIsMouseOverEnabled: a visitor can upgrade a house (ItemDefinition.isUpgradeAllowed: houses,
// not the headquarters) while it is renting (MODE_RENTING) and has not been upgraded yet.
export function isUpgradable(def: ItemDefinition, mode: number | undefined): boolean {
  return def.kind === "house" && mode === Mode.Renting;
}

// Upgrades made in each NPC city on one local calendar day.
interface VisitDay {
  day: number;
  sids: number[];
}

export type VisitLedger = Partial<Record<NpcCityFile, VisitDay>>;

export function parseVisitLedger(raw: string | null): VisitLedger {
  let data: Record<string, Partial<VisitDay> | undefined> = {};
  try {
    data = (JSON.parse(raw ?? "{}") as typeof data | null) ?? {};
  } catch {
    return {};
  }
  const ledger: VisitLedger = {};
  for (const city of NPC_CITY_FILES) {
    const d = data[city];
    if (d && Number.isInteger(d.day) && Array.isArray(d.sids)) ledger[city] = { day: d.day!, sids: d.sids.filter((sid) => Number.isInteger(sid)) };
  }
  return ledger;
}

export type VisitUpgradeRefusal = "not_upgradable" | "already_upgraded" | "day_limit";

// One stay in an NPC city. As on the original local server, a visitor can upgrade `maxItemsPerVisit` houses of a city per
// local day, each of them once. Upgrades pay the visitor UPGRADE_TYPE_NORMAL values: NPC neighbours are not partners
// (UpgradesManager.setNeighborId gives the super type only to partners).
export class NpcVisit {
  constructor(readonly city: NpcCityFile, readonly target: VisitTarget, private readonly rules: SocialRules, readonly ledger: VisitLedger) {}

  // Houses upgraded today. After the clock was set back the last upgrades count as made today, so that they are not
  // available again before the next midnight.
  private today(now: number): number[] {
    const day = calendarDay(now);
    const used = this.ledger[this.city];
    if (!used || day > used.day) return (this.ledger[this.city] = { day, sids: [] }).sids;
    used.day = day;
    return used.sids;
  }

  upgradedToday(now: number): readonly number[] {
    return this.today(now);
  }

  remaining(now: number): number {
    return Math.max(0, this.rules.maxItemsPerVisit - this.today(now).length);
  }

  check(sid: number, def: ItemDefinition, mode: number | undefined, now: number): VisitUpgradeRefusal | null {
    if (!isUpgradable(def, mode)) return "not_upgradable";
    if (this.today(now).includes(sid)) return "already_upgraded";
    return this.remaining(now) === 0 ? "day_limit" : null;
  }

  upgrade(sid: number, def: ItemDefinition, mode: number | undefined, now: number): { coins: number; exp: number } | null {
    if (this.check(sid, def, mode, now) !== null) return null;
    this.today(now).push(sid);
    const v = this.target.isPartner ? this.rules.super : this.rules.normal;
    return { coins: v.visitorCoins, exp: v.visitorExp };
  }
}
