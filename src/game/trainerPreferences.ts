import { LocalResource } from "./localProfile.js";

// What the Trainer remembers for each profile.
export const TRAINER_TABS = ["profiles", "resources", "options", "backup"] as const;
export type TrainerTab = (typeof TRAINER_TABS)[number];

export interface TrainerOptions {
  // Expired limited-time items can be bought, as with the original local server, which removed their end dates.
  expiredOffers: boolean;
  // Sounds and animations added to the original ones.
  enhancedEffects: boolean;
  // Daily bonus rewards of the birthday week (group 6 of dailyRewardsDefinitions.xml).
  birthdayRewards: boolean;
  club: boolean;
  snow: boolean;
}

export interface TrainerPreferences {
  tab: TrainerTab;
  // The amounts as they were typed.
  amounts: Record<LocalResource, string>;
  options: TrainerOptions;
  // How far the game time of the profile is ahead of the computer's clock (GameTime).
  clockOffsetMs: number;
}

const AMOUNT_TEXT_MAX = 16;
const CLOCK_OFFSET_MAX_MS = 100 * 365 * 86_400_000;

export function defaultTrainerPreferences(): TrainerPreferences {
  return {
    tab: "profiles",
    amounts: { money: "100000", gold: "100", xp: "1000" },
    options: { expiredOffers: true, enhancedEffects: true, birthdayRewards: false, club: false, snow: false },
    clockOffsetMs: 0,
  };
}

// Anything missing or unusable falls back to its default.
export function cleanTrainerPreferences(data: unknown): TrainerPreferences {
  const clean = defaultTrainerPreferences();
  if (!data || typeof data !== "object") return clean;
  const { tab, amounts, options, clockOffsetMs } = data as Partial<Record<keyof TrainerPreferences, unknown>>;
  if ((TRAINER_TABS as readonly unknown[]).includes(tab)) clean.tab = tab as TrainerTab;
  const typed = (amounts ?? {}) as Record<string, unknown>;
  for (const resource of Object.keys(clean.amounts) as LocalResource[]) {
    const amount = typed[resource];
    if (typeof amount === "string" && amount.length <= AMOUNT_TEXT_MAX) clean.amounts[resource] = amount;
  }
  const chosen = (options ?? {}) as Record<string, unknown>;
  for (const option of Object.keys(clean.options) as Array<keyof TrainerOptions>) {
    const on = chosen[option];
    if (typeof on === "boolean") clean.options[option] = on;
  }
  if (Number.isInteger(clockOffsetMs) && (clockOffsetMs as number) >= 0 && (clockOffsetMs as number) <= CLOCK_OFFSET_MAX_MS) {
    clean.clockOffsetMs = clockOffsetMs as number;
  }
  return clean;
}

export function parseTrainerPreferences(raw: string | null): TrainerPreferences {
  try {
    return cleanTrainerPreferences(JSON.parse(raw ?? "null"));
  } catch {
    return defaultTrainerPreferences();
  }
}
