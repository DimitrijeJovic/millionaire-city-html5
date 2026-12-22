import { cityDataFile } from "../game/city.js";
import { profileSuffix } from "../game/profileBook.js";
import { NpcCityFile, isNpcCityFile } from "../game/visitMode.js";

// Which city the page's address names, read once when the city is opened: the address and the active profile change
// while the old city is still being closed, and its last save must not end up under the keys of the next one.
export interface CityAddress {
  // The visited NPC city; null in the player's own city.
  visit: NpcCityFile | null;
  // Test city chosen with ?city=; null for the regular one.
  cityName: string | null;
  fresh: boolean;
  view: [number, number] | null;
  profile: string;
  search: string;
}

export interface CityKeys {
  save: string;
  services: string;
  visits: string;
  profile: string;
}

export function parseCityAddress(search: string, profile: string): CityAddress {
  const q = new URLSearchParams(search);
  const visit = q.get("visit");
  const view = q.get("view")?.split(",").map(Number);
  return {
    visit: isNpcCityFile(visit) ? visit : null,
    cityName: q.get("city") || null,
    fresh: q.get("fresh") === "1",
    view: view && view.length === 2 && view.every(Number.isFinite) ? [view[0], view[1]] : null,
    profile, search,
  };
}

function profileKey(profile: string): string {
  return "mcity.localProfile.v1" + profileSuffix(profile);
}

// The preferences of the Trainer belong to the profile, whichever city it has open.
export function trainerKey(profile: string): string {
  return "mcity.trainer.v1" + profileSuffix(profile);
}

export function cityKeys({ profile, cityName }: Pick<CityAddress, "profile" | "cityName">): CityKeys {
  const suffix = profileSuffix(profile) + (cityName ? "." + cityName : "");
  return { save: "mcity.save.v1" + suffix, services: "mcity.services.v1" + suffix, visits: "mcity.visits.v1" + suffix, profile: profileKey(profile) };
}

export function cityFileOf({ visit, cityName }: Pick<CityAddress, "visit" | "cityName">): string {
  return cityDataFile(visit ?? cityName);
}

function without(search: string, names: readonly string[]): URLSearchParams {
  const q = new URLSearchParams(search);
  for (const n of names) q.delete(n);
  return q;
}

function toSearch(q: URLSearchParams): string {
  const s = q.toString();
  return s ? "?" + s : "";
}

export function homeSearch(search: string): string {
  return toSearch(without(search, ["visit", "fresh", "view"]));
}

export function visitSearch(search: string, city: NpcCityFile): string {
  const q = without(search, ["visit", "fresh", "view"]);
  q.set("visit", city);
  return toSearch(q);
}

// ?fresh=1 starts the city again. Once it has begun, going back to that address must not wipe it a second time.
export function startedSearch(search: string): string {
  return new URLSearchParams(search).has("fresh") ? toSearch(without(search, ["fresh"])) : search;
}
