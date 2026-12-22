import { PROFILE_NAME_MAX } from "./localProfile.js";

// Several local profiles on one computer (a desktop addition, not in the original). The main profile keeps the original
// keys ("mcity.save.v1..."); every other profile has its own save, services and settings under ".p_<id>".
export const PROFILE_BOOK_KEY = "mcity.profiles.v1";
export const MAIN_PROFILE = "";
const MAIN_PROFILE_NAME = "Glavni profil";
const FALLBACK_ID = "profil";
const ID_MAX = 24;

export interface ProfileEntry {
  // Part of the storage keys; it never changes, so a profile can be renamed.
  id: string;
  name: string;
}

export interface ProfileBook {
  active: string;
  profiles: ProfileEntry[];
}

export type ProfileErrorReason = "name_empty" | "name_taken" | "unknown" | "active" | "last" | "storage";

export class ProfileError extends Error {
  constructor(readonly reason: ProfileErrorReason) {
    super(reason);
    this.name = "ProfileError";
  }
}

export function profileId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, ID_MAX);
}

export function profileSuffix(id: string): string {
  return id ? ".p_" + id : "";
}

// The stored form is the one of version 0.9 (`active`, `ids`) with two more fields, so that version can still read it.
interface StoredBook {
  active: string;
  ids: string[];
  names?: Record<string, string>;
  mainDeleted?: boolean;
}

export function parseProfileBook(raw: string | null): ProfileBook {
  let stored: Partial<StoredBook> = {};
  try {
    stored = (JSON.parse(raw ?? "null") as Partial<StoredBook> | null) ?? {};
  } catch {
    // An unreadable list still leaves the main profile.
  }
  const ids = [...new Set(Array.isArray(stored.ids) ? stored.ids : [])]
    .filter((id): id is string => typeof id === "string" && id !== "" && id === profileId(id));
  const names = new Map(Object.entries(stored.names ?? {}));
  const nameOf = (id: string, fallback: string) => {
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

export function serializeProfileBook({ active, profiles }: ProfileBook): string {
  return JSON.stringify({
    active, ids: profiles.map((p) => p.id).filter((id) => id !== MAIN_PROFILE),
    names: Object.fromEntries(profiles.map((p) => [p.id, p.name])),
    mainDeleted: !profiles.some((p) => p.id === MAIN_PROFILE),
  } satisfies StoredBook);
}

function tidy(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, PROFILE_NAME_MAX).trim();
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

function checkedName(book: ProfileBook, name: string, own?: string): string {
  const tidied = tidy(name);
  if (!tidied) throw new ProfileError("name_empty");
  if (book.profiles.some((p) => p.id !== own && sameName(p.name, tidied))) throw new ProfileError("name_taken");
  return tidied;
}

// `isFree` rejects an id whose storage keys are still in use.
function freeId(book: ProfileBook, name: string, isFree: (id: string) => boolean): string {
  const latin = name.replace(/đ/gi, "dj").normalize("NFD").replace(/\p{M}/gu, "");
  const base = profileId(latin) || FALLBACK_ID;
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base.slice(0, ID_MAX - 1 - String(n).length).replace(/_+$/, "")}_${n}`;
    if (!book.profiles.some((p) => p.id === id) && isFree(id)) return id;
  }
}

export function addProfile(book: ProfileBook, name: string, isFree: (id: string) => boolean = () => true): { book: ProfileBook; id: string } {
  const checked = checkedName(book, name);
  const id = freeId(book, checked, isFree);
  return { id, book: { ...book, profiles: [...book.profiles, { id, name: checked }] } };
}

// The name itself, or with the first free number: "Ana", "Ana (2)".
export function unusedName(book: ProfileBook, name: string): string {
  const base = tidy(name) || MAIN_PROFILE_NAME;
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : ` (${n})`;
    const candidate = base.slice(0, PROFILE_NAME_MAX - suffix.length).trimEnd() + suffix;
    if (!book.profiles.some((p) => sameName(p.name, candidate))) return candidate;
  }
}

export function renameProfile(book: ProfileBook, id: string, name: string): ProfileBook {
  requireProfile(book, id);
  const checked = checkedName(book, name, id);
  return { ...book, profiles: book.profiles.map((p) => (p.id === id ? { id, name: checked } : p)) };
}

export function activateProfile(book: ProfileBook, id: string): ProfileBook {
  requireProfile(book, id);
  return { ...book, active: id };
}

// The active profile's city is still open and would be saved again, so another one has to be opened first.
export function removeProfile(book: ProfileBook, id: string): ProfileBook {
  requireProfile(book, id);
  if (book.profiles.length === 1) throw new ProfileError("last");
  if (id === book.active) throw new ProfileError("active");
  return { ...book, profiles: book.profiles.filter((p) => p.id !== id) };
}

function requireProfile(book: ProfileBook, id: string): void {
  if (!book.profiles.some((p) => p.id === id)) throw new ProfileError("unknown");
}
