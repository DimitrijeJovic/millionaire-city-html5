import { cityDataFile } from "../game/city.js";
import { profileSuffix } from "../game/profileBook.js";
import { isNpcCityFile } from "../game/visitMode.js";
export function parseCityAddress(search, profile) {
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
function profileKey(profile) {
    return "mcity.localProfile.v1" + profileSuffix(profile);
}
// The preferences of the Trainer belong to the profile, whichever city it has open.
export function trainerKey(profile) {
    return "mcity.trainer.v1" + profileSuffix(profile);
}
export function cityKeys({ profile, cityName }) {
    const suffix = profileSuffix(profile) + (cityName ? "." + cityName : "");
    return { save: "mcity.save.v1" + suffix, services: "mcity.services.v1" + suffix, visits: "mcity.visits.v1" + suffix, profile: profileKey(profile) };
}
export function cityFileOf({ visit, cityName }) {
    return cityDataFile(visit ?? cityName);
}
function without(search, names) {
    const q = new URLSearchParams(search);
    for (const n of names)
        q.delete(n);
    return q;
}
function toSearch(q) {
    const s = q.toString();
    return s ? "?" + s : "";
}
export function homeSearch(search) {
    return toSearch(without(search, ["visit", "fresh", "view"]));
}
export function visitSearch(search, city) {
    const q = without(search, ["visit", "fresh", "view"]);
    q.set("visit", city);
    return toSearch(q);
}
// ?fresh=1 starts the city again. Once it has begun, going back to that address must not wipe it a second time.
export function startedSearch(search) {
    return new URLSearchParams(search).has("fresh") ? toSearch(without(search, ["fresh"])) : search;
}
//# sourceMappingURL=cityAddress.js.map