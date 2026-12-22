import { PROFILE_BOOK_KEY, parseProfileBook } from "../game/profileBook.js";

// Options saved on this computer for all profiles: music and sound effects on or off.
export const SETTINGS_KEY = "mcity.settings.v1";

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    console.error("could not store " + key, e);
  }
}

export function activeProfile(): string {
  return parseProfileBook(safeGet(PROFILE_BOOK_KEY)).active;
}

export interface LocalSettings {
  music: boolean;
  sound: boolean;
}

function storedSettings(raw: string | null): Record<string, unknown> {
  try {
    const v = JSON.parse(raw ?? "null") as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function readSettings(): LocalSettings {
  const v = storedSettings(safeGet(SETTINGS_KEY));
  return { music: v.music !== false, sound: v.sound !== false };
}

// Keeps the other stored values: profiles that have not been opened since version 0.9 still need `expiredOffers`.
export function writeSettings(v: LocalSettings): void {
  safeSet(SETTINGS_KEY, JSON.stringify({ ...storedSettings(safeGet(SETTINGS_KEY)), ...v }));
}

// Up to version 0.9 the shop option for expired offers was one of these settings and off by default.
export function expiredOffersBefore(storage: Pick<Storage, "getItem">): boolean {
  return storedSettings(storage.getItem(SETTINGS_KEY)).expiredOffers === true;
}
