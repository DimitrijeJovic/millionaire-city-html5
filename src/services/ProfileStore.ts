import { LocalProfile, parseLocalProfile } from "../game/localProfile.js";
import { ProfileBackup } from "../game/profileBackup.js";
import {
  PROFILE_BOOK_KEY, ProfileBook, ProfileError, activateProfile, addProfile, parseProfileBook, removeProfile, renameProfile, serializeProfileBook,
  unusedName,
} from "../game/profileBook.js";
import { parseServicesData } from "../game/services.js";
import { TrainerPreferences, defaultTrainerPreferences, parseTrainerPreferences } from "../game/trainerPreferences.js";
import { parseVisitLedger } from "../game/visitMode.js";
import { SaveData } from "../game/gameState.js";
import { LocalSaveStore } from "./SaveStore.js";
import { cityKeys, trainerKey } from "./cityAddress.js";
import { expiredOffersBefore } from "./localSettings.js";

// Null removes the key.
type Changes = Map<string, string | null>;

// The stored profiles. Every operation is written completely or, if the storage refuses a part of it, not at all.
export class ProfileStore {
  constructor(private readonly storage: Storage = window.localStorage) {}

  book(): ProfileBook {
    return parseProfileBook(this.storage.getItem(PROFILE_BOOK_KEY));
  }

  city(id: string): SaveData | null {
    return new LocalSaveStore(keysOf(id).save, this.storage).load();
  }

  // The Trainer's preferences of a profile, stored the first time it is opened: a new profile gets the defaults, and one
  // of an earlier version keeps the shop option that used to apply to all profiles.
  preferences(id: string): TrainerPreferences {
    const stored = this.storage.getItem(trainerKey(id));
    if (stored !== null) return parseTrainerPreferences(stored);
    const preferences = defaultTrainerPreferences();
    if (this.isUsed(id)) preferences.options.expiredOffers = expiredOffersBefore(this.storage);
    try {
      this.savePreferences(id, preferences);
    } catch (e) {
      // The city can still be played; the preferences are decided again next time.
      console.error("could not store the preferences", e);
    }
    return preferences;
  }

  savePreferences(id: string, preferences: TrainerPreferences): void {
    this.write(new Map([[trainerKey(id), JSON.stringify(preferences)]]));
  }

  savePlayer(id: string, player: LocalProfile): void {
    this.write(new Map([[keysOf(id).profile, JSON.stringify(player)]]));
  }

  // A profile that begins with the starter city; its city is created when it is opened.
  createNew(name: string): void {
    const { book, id } = this.added(this.book(), name);
    const player: LocalProfile = { userName: nameOf(book, id), picture: null };
    this.write(new Map([
      [keysOf(id).profile, JSON.stringify(player)], [trainerKey(id), JSON.stringify(defaultTrainerPreferences())], bookEntry(activateProfile(book, id)),
    ]));
  }

  // A copy of the active profile. Its city has to be saved first.
  createCopy(name: string): void {
    const current = this.book();
    const { book, id } = this.added(current, name);
    const from = storageKeys(current.active);
    const changes: Changes = new Map(storageKeys(id).map((key, i) => [key, this.storage.getItem(from[i])]));
    this.write(changes.set(...bookEntry(activateProfile(book, id))));
  }

  activate(id: string): void {
    this.write(new Map([bookEntry(activateProfile(this.book(), id))]));
  }

  rename(id: string, name: string): void {
    this.write(new Map([bookEntry(renameProfile(this.book(), id, name))]));
  }

  remove(id: string): void {
    const book = removeProfile(this.book(), id);
    this.write(new Map([...storageKeys(id).map((key): [string, null] => [key, null]), bookEntry(book)]));
  }

  backup(id: string): ProfileBackup {
    const keys = keysOf(id);
    return {
      name: nameOf(this.book(), id), player: parseLocalProfile(this.storage.getItem(keys.profile)), city: this.city(id),
      services: parseServicesData(this.storage.getItem(keys.services)), visits: parseVisitLedger(this.storage.getItem(keys.visits)),
      trainer: this.preferences(id),
    };
  }

  // Adds the profiles of a backup next to the present ones, which stay as they are; returns the names they were given.
  restore(profiles: ProfileBackup[]): string[] {
    const changes: Changes = new Map();
    const names: string[] = [];
    let book = this.book();
    for (const profile of profiles) {
      const added = this.added(book, unusedName(book, profile.name));
      book = added.book;
      const keys = keysOf(added.id);
      names.push(nameOf(book, added.id));
      if (profile.city) changes.set(keys.save, JSON.stringify(profile.city));
      changes.set(keys.profile, JSON.stringify(profile.player)).set(keys.services, JSON.stringify(profile.services))
        .set(keys.visits, JSON.stringify(profile.visits)).set(trainerKey(added.id), JSON.stringify(profile.trainer));
    }
    this.write(changes.set(...bookEntry(book)));
    return names;
  }

  private added(book: ProfileBook, name: string): { book: ProfileBook; id: string } {
    return addProfile(book, name, (id) => !this.isUsed(id));
  }

  private isUsed(id: string): boolean {
    return storageKeys(id).some((key) => this.storage.getItem(key) !== null);
  }

  private write(changes: Changes): void {
    const before: Changes = new Map([...changes.keys()].map((key) => [key, this.storage.getItem(key)]));
    try {
      this.apply(changes);
    } catch {
      // Removing first makes the room that the previous values need.
      for (const key of before.keys()) this.storage.removeItem(key);
      this.apply(before);
      throw new ProfileError("storage");
    }
  }

  private apply(changes: Changes): void {
    for (const [key, value] of changes) {
      if (value === null) this.storage.removeItem(key);
      else this.storage.setItem(key, value);
    }
  }
}

function keysOf(id: string) {
  return cityKeys({ profile: id, cityName: null });
}

function storageKeys(id: string): string[] {
  const { save, services, visits, profile } = keysOf(id);
  return [save, save + ".prev", services, visits, profile, trainerKey(id)];
}

function bookEntry(book: ProfileBook): [string, string] {
  return [PROFILE_BOOK_KEY, serializeProfileBook(book)];
}

function nameOf(book: ProfileBook, id: string): string {
  return book.profiles.find((p) => p.id === id)!.name;
}
