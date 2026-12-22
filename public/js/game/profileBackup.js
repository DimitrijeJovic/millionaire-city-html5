import { SAVE_VERSION, migrateSave } from "./gameState.js";
import { isInsideMap, relativeToTile } from "./geometry.js";
import { PROFILE_NAME_MAX, parseLocalProfile } from "./localProfile.js";
import { parseServicesData } from "./services.js";
import { cleanTrainerPreferences } from "./trainerPreferences.js";
import { parseVisitLedger } from "./visitMode.js";
const BACKUP_KIND = "mcity-html5-backup";
const BACKUP_VERSION = 1;
export const BACKUP_PROFILES_MAX = 50;
export class BackupError extends Error {
    // `profileName`: the profile whose city is damaged.
    constructor(reason, profileName = "") {
        super(reason);
        this.reason = reason;
        this.profileName = profileName;
        this.name = "BackupError";
    }
}
export function writeBackup(profiles, createdAt) {
    return JSON.stringify({ kind: BACKUP_KIND, version: BACKUP_VERSION, createdAt: createdAt.toISOString(), profiles });
}
// Reads the whole file before anything is stored: one damaged city rejects all of it.
export function readBackup(text) {
    let data;
    try {
        data = JSON.parse(text);
    }
    catch {
        throw new BackupError("unreadable");
    }
    const file = (data ?? {});
    if (file.kind !== BACKUP_KIND || !Number.isInteger(file.version))
        throw new BackupError("foreign");
    if (file.version > BACKUP_VERSION)
        throw new BackupError("newer");
    if (!Array.isArray(file.profiles) || file.profiles.length === 0)
        throw new BackupError("empty");
    if (file.profiles.length > BACKUP_PROFILES_MAX)
        throw new BackupError("too_many");
    return file.profiles.map(readProfile);
}
function readProfile(data, index) {
    const stored = (data && typeof data === "object" ? data : {});
    const name = (typeof stored.name === "string" && stored.name.trim().slice(0, PROFILE_NAME_MAX)) || `Profil ${index + 1}`;
    return {
        name, city: stored.city === null ? null : readCity(stored.city, name),
        player: parseLocalProfile(asJson(stored.player)), services: parseServicesData(asJson(stored.services)),
        visits: parseVisitLedger(asJson(stored.visits)), trainer: cleanTrainerPreferences(stored.trainer),
    };
}
const asJson = (value) => JSON.stringify(value ?? null);
function readCity(data, profileName) {
    if (Number(data?.version) > SAVE_VERSION)
        throw new BackupError("newer");
    let city = null;
    try {
        city = migrateSave(data);
    }
    catch {
        // An old version with parts missing.
    }
    if (!city || !isPlayable(city))
        throw new BackupError("damaged_city", profileName);
    return city;
}
// migrateSave checks the outline of a save, which is enough for one the game wrote itself. A file from outside is
// checked down to every value the simulation and the map calculate with.
function isPlayable({ profile, items, rivals, roads, terrain, areas, missions, storage, paidCycles }) {
    const sids = [...items, ...rivals].map((i) => i.sid);
    return [profile.coins, profile.cash, profile.exp, profile.companyValue].every((n) => Number.isFinite(n) && n >= 0) &&
        typeof profile.cityName === "string" && items.every(isPlayableItem) && rivals.every(isOnMap) && new Set(sids).size === sids.length &&
        roads.every(isTile) && terrain.every(isTile) && areas.every(Number.isInteger) &&
        [missions.up, missions.reached, missions.given].every((list) => list.every(Number.isInteger)) &&
        missions.counts !== null && Object.values(missions.counts).every(Number.isFinite) &&
        [...storage, ...paidCycles].every((entry) => typeof entry === "string");
}
function isPlayableItem({ x, y, state, construction }) {
    return isOnMap({ x, y }) && (!state || (Number.isInteger(state.mode) && isTimer(state))) &&
        (!construction || isTimer(construction));
}
function isTimer({ timeMs, savedAt }) {
    return Number.isFinite(timeMs) && Number.isFinite(savedAt);
}
function isTile(tile) {
    return Array.isArray(tile) && tile.length === 2 && isOnMap({ x: tile[0], y: tile[1] });
}
function isOnMap({ x, y }) {
    const tile = relativeToTile(x, y);
    return Number.isInteger(x) && Number.isInteger(y) && isInsideMap(tile.x, tile.y);
}
//# sourceMappingURL=profileBackup.js.map