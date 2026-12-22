import { PROFILE_NAME_MAX } from "./localProfile.js";
// Several local profiles on one computer (a desktop addition, not in the original). The main profile keeps the original
// keys ("mcity.save.v1..."); every other profile has its own save, services and settings under ".p_<id>".
export const PROFILE_BOOK_KEY = "mcity.profiles.v1";
export const MAIN_PROFILE = "";
const MAIN_PROFILE_NAME = "Glavni profil";
const FALLBACK_ID = "profil";
const ID_MAX = 24;
export class ProfileError extends Error {
    constructor(reason) {
        super(reason);
        this.reason = reason;
        this.name = "ProfileError";
    }
}
export function profileId(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, ID_MAX);
}
export function profileSuffix(id) {
    return id ? ".p_" + id : "";
}
export function parseProfileBook(raw) {
    let stored = {};
    try {
        stored = JSON.parse(raw ?? "null") ?? {};
    }
    catch {
        // An unreadable list still leaves the main profile.
    }
    const ids = [...new Set(Array.isArray(stored.ids) ? stored.ids : [])]
        .filter((id) => typeof id === "string" && id !== "" && id === profileId(id));
    const names = new Map(Object.entries(stored.names ?? {}));
    const nameOf = (id, fallback) => {
        const name = names.get(id);
        return (typeof name === "string" && tidy(name)) || fallback;
    };
    const profiles = ids.map((id) => ({ id, name: nameOf(id, id) }));
    if (stored.mainDeleted !== true || profiles.length === 0) {
        profiles.unshift({ id: MAIN_PROFILE, name: nameOf(MAIN_PROFILE, MAIN_PROFILE_NAME) });
    }
    const active = profiles.find((p) => p.id === stored.active) ?? profiles[0];
    return { active: active.id, profiles };
}
export function serializeProfileBook({ active, profiles }) {
    return JSON.stringify({
        active, ids: profiles.map((p) => p.id).filter((id) => id !== MAIN_PROFILE),
        names: Object.fromEntries(profiles.map((p) => [p.id, p.name])),
        mainDeleted: !profiles.some((p) => p.id === MAIN_PROFILE),
    });
}
function tidy(name) {
    return name.replace(/\s+/g, " ").trim().slice(0, PROFILE_NAME_MAX).trim();
}
const sameName = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
function checkedName(book, name, own) {
    const tidied = tidy(name);
    if (!tidied)
        throw new ProfileError("name_empty");
    if (book.profiles.some((p) => p.id !== own && sameName(p.name, tidied)))
        throw new ProfileError("name_taken");
    return tidied;
}
// `isFree` rejects an id whose storage keys are still in use.
function freeId(book, name, isFree) {
    const latin = name.replace(/đ/gi, "dj").normalize("NFD").replace(/\p{M}/gu, "");
    const base = profileId(latin) || FALLBACK_ID;
    for (let n = 1;; n++) {
        const id = n === 1 ? base : `${base.slice(0, ID_MAX - 1 - String(n).length).replace(/_+$/, "")}_${n}`;
        if (!book.profiles.some((p) => p.id === id) && isFree(id))
            return id;
    }
}
export function addProfile(book, name, isFree = () => true) {
    const checked = checkedName(book, name);
    const id = freeId(book, checked, isFree);
    return { id, book: { ...book, profiles: [...book.profiles, { id, name: checked }] } };
}
// The name itself, or with the first free number: "Ana", "Ana (2)".
export function unusedName(book, name) {
    const base = tidy(name) || MAIN_PROFILE_NAME;
    for (let n = 1;; n++) {
        const suffix = n === 1 ? "" : ` (${n})`;
        const candidate = base.slice(0, PROFILE_NAME_MAX - suffix.length).trimEnd() + suffix;
        if (!book.profiles.some((p) => sameName(p.name, candidate)))
            return candidate;
    }
}
export function renameProfile(book, id, name) {
    requireProfile(book, id);
    const checked = checkedName(book, name, id);
    return { ...book, profiles: book.profiles.map((p) => (p.id === id ? { id, name: checked } : p)) };
}
export function activateProfile(book, id) {
    requireProfile(book, id);
    return { ...book, active: id };
}
// The active profile's city is still open and would be saved again, so another one has to be opened first.
export function removeProfile(book, id) {
    requireProfile(book, id);
    if (book.profiles.length === 1)
        throw new ProfileError("last");
    if (id === book.active)
        throw new ProfileError("active");
    return { ...book, profiles: book.profiles.filter((p) => p.id !== id) };
}
function requireProfile(book, id) {
    if (!book.profiles.some((p) => p.id === id))
        throw new ProfileError("unknown");
}
//# sourceMappingURL=profileBook.js.map