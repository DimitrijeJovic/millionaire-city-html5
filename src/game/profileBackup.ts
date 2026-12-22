import { SAVE_VERSION, SaveData, SavedItem, migrateSave } from "./gameState.js";
import { isInsideMap, relativeToTile } from "./geometry.js";
import { LocalProfile, PROFILE_NAME_MAX, parseLocalProfile } from "./localProfile.js";
import { ServicesData, parseServicesData } from "./services.js";
import { TrainerPreferences, cleanTrainerPreferences } from "./trainerPreferences.js";
import { VisitLedger, parseVisitLedger } from "./visitMode.js";

const BACKUP_KIND = "mcity-html5-backup";
const BACKUP_VERSION = 1;
export const BACKUP_PROFILES_MAX = 50;

// Everything that is stored for one profile.
export interface ProfileBackup {
  name: string;
  player: LocalProfile;
  // Null for a profile whose city has not been opened yet.
  city: SaveData | null;
  services: ServicesData;
  visits: VisitLedger;
  trainer: TrainerPreferences;
}

export type BackupErrorReason = "unreadable" | "foreign" | "newer" | "empty" | "too_many" | "damaged_city";

export class BackupError extends Error {
  // `profileName`: the profile whose city is damaged.
  constructor(readonly reason: BackupErrorReason, readonly profileName = "") {
    super(reason);
    this.name = "BackupError";
  }
}

export function writeBackup(profiles: ProfileBackup[], createdAt: Date): string {
  return JSON.stringify({ kind: BACKUP_KIND, version: BACKUP_VERSION, createdAt: createdAt.toISOString(), profiles });
}

// Reads the whole file before anything is stored: one damaged city rejects all of it.
export function readBackup(text: string): ProfileBackup[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("unreadable");
  }
  const file = (data ?? {}) as { kind?: unknown; version?: unknown; profiles?: unknown };
  if (file.kind !== BACKUP_KIND || !Number.isInteger(file.version)) throw new BackupError("foreign");
  if ((file.version as number) > BACKUP_VERSION) throw new BackupError("newer");
  if (!Array.isArray(file.profiles) || file.profiles.length === 0) throw new BackupError("empty");
  if (file.profiles.length > BACKUP_PROFILES_MAX) throw new BackupError("too_many");
  return file.profiles.map(readProfile);
}

function readProfile(data: unknown, index: number): ProfileBackup {
  const stored = (data && typeof data === "object" ? data : {}) as Partial<Record<keyof ProfileBackup, unknown>>;
  const name = (typeof stored.name === "string" && stored.name.trim().slice(0, PROFILE_NAME_MAX)) || `Profil ${index + 1}`;
  return {
    name, city: stored.city === null ? null : readCity(stored.city, name),
    player: parseLocalProfile(asJson(stored.player)), services: parseServicesData(asJson(stored.services)),
    visits: parseVisitLedger(asJson(stored.visits)), trainer: cleanTrainerPreferences(stored.trainer),
  };
}

const asJson = (value: unknown) => JSON.stringify(value ?? null);

function readCity(data: unknown, profileName: string): SaveData {
  if (Number((data as SaveData | undefined)?.version) > SAVE_VERSION) throw new BackupError("newer");
  let city: SaveData | null = null;
  try {
    city = migrateSave(data);
  } catch {
    // An old version with parts missing.
  }
  if (!city || !isPlayable(city)) throw new BackupError("damaged_city", profileName);
  return city;
}

// migrateSave checks the outline of a save, which is enough for one the game wrote itself. A file from outside is
// checked down to every value the simulation and the map calculate with.
function isPlayable({ profile, items, rivals, roads, terrain, areas, missions, storage, paidCycles }: SaveData): boolean {
  const sids = [...items, ...rivals].map((i) => i.sid);
  return [profile.coins, profile.cash, profile.exp, profile.companyValue].every((n) => Number.isFinite(n) && n >= 0) &&
    typeof profile.cityName === "string" && items.every(isPlayableItem) && rivals.every(isOnMap) && new Set(sids).size === sids.length &&
    roads.every(isTile) && terrain.every(isTile) && areas.every(Number.isInteger) &&
    [missions.up, missions.reached, missions.given].every((list) => list.every(Number.isInteger)) &&
    missions.counts !== null && Object.values(missions.counts).every(Number.isFinite) &&
    [...storage, ...paidCycles].every((entry) => typeof entry === "string");
}

function isPlayableItem({ x, y, state, construction }: SavedItem): boolean {
  return isOnMap({ x, y }) && (!state || (Number.isInteger(state.mode) && isTimer(state))) &&
    (!construction || isTimer(construction));
}

function isTimer({ timeMs, savedAt }: { timeMs: number; savedAt: number }): boolean {
  return Number.isFinite(timeMs) && Number.isFinite(savedAt);
}

function isTile(tile: unknown): boolean {
  return Array.isArray(tile) && tile.length === 2 && isOnMap({ x: tile[0], y: tile[1] });
}

function isOnMap({ x, y }: { x: number; y: number }): boolean {
  const tile = relativeToTile(x, y);
  return Number.isInteger(x) && Number.isInteger(y) && isInsideMap(tile.x, tile.y);
}
