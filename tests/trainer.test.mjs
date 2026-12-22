import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { SAVE_VERSION, importCity } from "../public/js/game/gameState.js";
import { GameTime } from "../public/js/game/gameTime.js";
import { parseAmount, setResource } from "../public/js/game/localProfile.js";
import { BACKUP_PROFILES_MAX, readBackup, writeBackup } from "../public/js/game/profileBackup.js";
import {
  PROFILE_BOOK_KEY, activateProfile, addProfile, parseProfileBook, profileId, profileSuffix, removeProfile, renameProfile, serializeProfileBook, unusedName,
} from "../public/js/game/profileBook.js";
import { starterCity } from "../public/js/game/starterCity.js";
import { cleanTrainerPreferences, defaultTrainerPreferences, parseTrainerPreferences } from "../public/js/game/trainerPreferences.js";
import { ProfileStore } from "../public/js/services/ProfileStore.js";
import { trainerKey } from "../public/js/services/cityAddress.js";
import { SETTINGS_KEY, readSettings, writeSettings } from "../public/js/services/localSettings.js";

const url = (path) => new URL("../" + path, import.meta.url);
const NOW = Date.UTC(2026, 11, 22, 12);
const MAIN = { id: "", name: "Glavni profil" };

class MemoryStorage {
  constructor(entries = {}, capacity = Infinity) {
    this.m = new Map(Object.entries(entries));
    this.capacity = capacity;
  }
  getItem(k) { return this.m.get(k) ?? null; }
  removeItem(k) { this.m.delete(k); }
  setItem(k, v) {
    const others = [...this.m].filter(([key]) => key !== k).reduce((n, [key, value]) => n + key.length + value.length, 0);
    if (others + k.length + v.length > this.capacity) throw new Error("QuotaExceededError");
    this.m.set(k, v);
  }
  content() { return Object.fromEntries([...this.m].sort(([a], [b]) => (a < b ? -1 : 1))); }
}

function city(coins, cityName = "Test") {
  const save = importCity(starterCity(), NOW);
  Object.assign(save.profile, { coins, cityName });
  return save;
}

const refused = (reason) => ({ reason });
const names = (book) => book.profiles.map((p) => p.name);

test("profile list: the list of version 0.9 is read as it was, and that version can read the new one", () => {
  assert.deepEqual(parseProfileBook(null), { active: "", profiles: [MAIN] });
  assert.deepEqual(parseProfileBook("{broken"), { active: "", profiles: [MAIN] });
  const book = parseProfileBook(JSON.stringify({ active: "anna", ids: ["anna", "Not Valid", "anna", 5] }));
  assert.deepEqual(book, { active: "anna", profiles: [MAIN, { id: "anna", name: "anna" }] });
  assert.equal(parseProfileBook(JSON.stringify({ active: "ghost", ids: ["anna"] })).active, "");
  const stored = JSON.parse(serializeProfileBook(book));
  assert.deepEqual([stored.active, stored.ids], ["anna", ["anna"]]);
  assert.deepEqual(parseProfileBook(serializeProfileBook(book)), book);
  assert.equal(profileSuffix(""), "");
  assert.equal(profileSuffix("anna"), ".p_anna");
  assert.equal(profileId("  Anna Marie! "), "anna_marie");
});

test("profile list: names may use any letters, ids stay plain and unique, and a name is used once", () => {
  let { book, id } = addProfile(parseProfileBook(null), "  Đorđe   Šišmiš ");
  assert.equal(id, "djordje_sismis");
  assert.deepEqual(names(book), ["Glavni profil", "Đorđe Šišmiš"]);
  ({ book, id } = addProfile(book, "Djordje Sismis"));
  assert.equal(id, "djordje_sismis_2");
  ({ book, id } = addProfile(book, "Град"));
  assert.equal(id, "profil");
  assert.equal(addProfile(book, "Nova", (free) => free !== "nova").id, "nova_2", "an id with stored data is not used again");
  assert.throws(() => addProfile(book, "đorđe šišmiš"), refused("name_taken"));
  assert.throws(() => addProfile(book, "   "), refused("name_empty"));
  assert.equal(unusedName(book, "Град"), "Град (2)");
  assert.equal(unusedName(book, "x".repeat(40)).length, 32);
  const long = addProfile(book, "a".repeat(32)).book;
  const again = addProfile(long, "a".repeat(31) + "b");
  assert.equal(again.id, "a".repeat(22) + "_2");
  assert.equal(profileId(again.id), again.id, "the id survives a reload");
});

test("profile list: renaming keeps the id; the active and the last profile cannot be deleted", () => {
  const start = addProfile(parseProfileBook(null), "Ana").book;
  const renamed = renameProfile(start, "ana", "Bojana");
  assert.deepEqual(renamed.profiles[1], { id: "ana", name: "Bojana" });
  assert.deepEqual(names(renameProfile(renamed, "ana", "BOJANA")), ["Glavni profil", "BOJANA"], "its own name in other letters");
  assert.throws(() => renameProfile(renamed, "ana", "glavni PROFIL"), refused("name_taken"));
  assert.throws(() => removeProfile(renamed, ""), refused("active"));
  assert.throws(() => removeProfile(renamed, "ghost"), refused("unknown"));
  assert.throws(() => activateProfile(renamed, "ghost"), refused("unknown"));
  const alone = removeProfile(activateProfile(renamed, "ana"), "");
  assert.deepEqual(parseProfileBook(serializeProfileBook(alone)), alone, "the main profile stays deleted");
  assert.throws(() => removeProfile(alone, "ana"), refused("last"));
});

test("amounts are read as people write them; an exact total moves the company value with it", () => {
  const cases = { "2500": 2500, " 2.500 ": 2500, "2,500": 2500, "1 000 000": 1_000_000, "250K": 250_000, "10m": 10_000_000, "0": 0, "999999999": 999_999_999 };
  for (const [text, n] of Object.entries(cases)) assert.equal(parseAmount(text), n, text);
  for (const text of ["", "-5", "1.5", "1.50", "1.000,000", "12e3", "1000M", "abc"]) assert.equal(parseAmount(text), null, text);
  const p = { coins: 100, cash: 5, exp: 50, companyValue: 400_000 };
  setResource(p, "money", 1_100, 60_000);
  setResource(p, "gold", 3, 60_000);
  setResource(p, "xp", 0, 60_000);
  assert.deepEqual(p, { coins: 1_100, cash: 3, exp: 0, companyValue: 281_000 });
});

test("game time: skipped hours are added to the clock, and every timer of the city reads it", () => {
  let clock = 1_000;
  const time = new GameTime(500, () => clock);
  assert.equal(time.now(), 1_500);
  time.skip(3_600_000);
  clock += 10;
  assert.equal(time.now(), 3_601_510);
  time.skip(-5);
  assert.equal(time.offsetMs, 3_600_500, "time never goes back");
  for (const dir of ["src/scenes", "src/ui", "src/ui/trainer"]) {
    for (const f of readdirSync(url(dir)).filter((n) => n.endsWith(".ts"))) {
      assert.doesNotMatch(readFileSync(url(`${dir}/${f}`), "utf8"), /Date\.now\(/, `${dir}/${f}`);
    }
  }
});

test("Trainer preferences: typed amounts, tab, options and skipped time are kept; unusable values fall back one by one", () => {
  const preferences = { tab: "backup", amounts: { money: "5M", gold: "", xp: "7" }, clockOffsetMs: 7_200_000,
    options: { expiredOffers: false, enhancedEffects: false, birthdayRewards: true, club: true, snow: true } };
  assert.deepEqual(parseTrainerPreferences(JSON.stringify(preferences)), preferences);
  assert.deepEqual(parseTrainerPreferences("{broken"), defaultTrainerPreferences());
  assert.deepEqual(cleanTrainerPreferences({ tab: "ghost", amounts: { money: 5, gold: "9".repeat(40), xp: "7" }, options: { snow: "yes", club: true }, clockOffsetMs: -1 }),
    { ...defaultTrainerPreferences(), amounts: { ...defaultTrainerPreferences().amounts, xp: "7" }, options: { ...defaultTrainerPreferences().options, club: true } });
});

test("expired offers: on for new profiles, unchanged for the profiles of version 0.9", () => {
  const offers = (entries, id = "") => new ProfileStore(new MemoryStorage(entries)).preferences(id).options.expiredOffers;
  const played = { "mcity.save.v1": JSON.stringify(city(1)) };
  assert.equal(offers({}), true, "a new installation");
  assert.equal(offers(played), false, "off was the default");
  assert.equal(offers({ ...played, [SETTINGS_KEY]: JSON.stringify({ expiredOffers: true }) }), true);
  const storage = new MemoryStorage({ ...played, [SETTINGS_KEY]: JSON.stringify({ music: false, expiredOffers: true }) });
  globalThis.localStorage = storage;
  try {
    writeSettings({ ...readSettings(), sound: false });
    assert.deepEqual(readSettings(), { music: false, sound: false });
    assert.equal(new ProfileStore(storage).preferences("").options.expiredOffers, true, "changing the sound does not lose the old choice");
  } finally {
    delete globalThis.localStorage;
  }
});

test("profile store: a new profile starts without a city, a copy has everything, and each keeps its own keys", () => {
  const storage = new MemoryStorage({ "mcity.save.v1": JSON.stringify(city(500, "Prvi")), "mcity.services.v1": '{"move":{"until":5}}',
    "mcity.visits.v1": "{}", "mcity.localProfile.v1": '{"userName":"Ana","picture":null}' });
  const store = new ProfileStore(storage);
  const preferences = store.preferences("");
  preferences.amounts.money = "42";
  store.savePreferences("", preferences);
  store.createCopy("Kopija");
  assert.equal(store.book().active, "kopija");
  assert.equal(store.city("kopija").profile.coins, 500);
  assert.equal(storage.getItem("mcity.services.v1.p_kopija"), '{"move":{"until":5}}');
  assert.equal(store.preferences("kopija").amounts.money, "42");
  storage.setItem("mcity.save.v1.p_kopija", JSON.stringify(city(9)));
  assert.equal(store.city("").profile.coins, 500, "the copy is independent");
  store.createNew("Novi");
  assert.equal(store.city("novi"), null, "its city begins when it is opened");
  assert.equal(store.preferences("novi").options.expiredOffers, true);
  assert.equal(JSON.parse(storage.getItem("mcity.localProfile.v1.p_novi")).userName, "Novi");
  store.rename("kopija", "Proba");
  assert.equal(store.city("kopija").profile.coins, 9);
  store.remove("kopija");
  assert.deepEqual(Object.keys(storage.content()).filter((k) => k.includes("kopija")), []);
  assert.deepEqual(names(store.book()), ["Glavni profil", "Novi"]);
  assert.throws(() => store.remove("novi"), refused("active"));
});

test("profile store: when the storage is full, nothing changes", () => {
  const entries = { "mcity.save.v1": JSON.stringify(city(500)), [trainerKey("")]: JSON.stringify(defaultTrainerPreferences()) };
  const size = Object.entries(entries).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const storage = new MemoryStorage(entries, Math.round(size * 1.5));
  const store = new ProfileStore(storage);
  const before = storage.content();
  const backup = store.backup("");
  assert.throws(() => store.createCopy("Kopija"), refused("storage"));
  assert.throws(() => store.restore([backup, backup]), refused("storage"));
  assert.deepEqual(storage.content(), before);
});

test("backup: all profiles come back next to the present ones, which stay as they are", () => {
  const store = new ProfileStore(new MemoryStorage({ "mcity.save.v1": JSON.stringify(city(500, "Prvi")) }));
  store.createNew("Novi");
  const text = writeBackup(store.book().profiles.map((p) => store.backup(p.id)), new Date(NOW));
  const profiles = readBackup(text);
  assert.deepEqual(profiles.map((p) => [p.name, p.city?.profile.coins ?? null]), [["Glavni profil", 500], ["Novi", null]]);

  const storage = new MemoryStorage({ "mcity.save.v1": JSON.stringify(city(7)) });
  const target = new ProfileStore(storage);
  const before = storage.content();
  assert.deepEqual(target.restore(profiles), ["Glavni profil (2)", "Novi"]);
  assert.equal(target.book().active, "", "the open profile stays open");
  for (const [key, value] of Object.entries(before)) assert.equal(storage.getItem(key), value, key);
  const { name, ...restored } = target.backup("glavni_profil_2");
  assert.deepEqual(restored, (({ name: _, ...rest }) => rest)(profiles[0]));
  assert.equal(name, "Glavni profil (2)");
  assert.deepEqual(target.restore(profiles), ["Glavni profil (3)", "Novi (2)"]);
});

test("backup: every city of the game passes the check, also one of an older version", () => {
  for (const f of readdirSync(url("public/data")).filter((n) => n.endsWith(".json"))) {
    const save = importCity(JSON.parse(readFileSync(url("public/data/" + f), "utf8")), NOW);
    assert.doesNotThrow(() => readBackup(writeBackup([{ name: f, city: save }], new Date(NOW))), f);
  }
  const old = { version: 1, profile: { coins: 5, cash: 1, exp: 0, cityName: "Stari", companyValue: 0 }, items: [], roads: [], terrain: [], paidCycles: [] };
  assert.equal(readBackup(writeBackup([{ name: "v1", city: old }], new Date(NOW)))[0].city.version, SAVE_VERSION);
});

test("backup: a file that is damaged, foreign or newer is refused as a whole", () => {
  const good = { name: "Dobar", city: city(1) };
  const fileWith = (change) => {
    const damaged = city(1);
    change(damaged);
    return writeBackup([good, { name: "Loš", city: damaged }], new Date(NOW));
  };
  const file = JSON.parse(writeBackup([good], new Date(NOW)));
  const cases = {
    unreadable: ["", "{cut", JSON.stringify(file).slice(0, -20)],
    foreign: ["null", "[]", "{}", JSON.stringify(city(1)), JSON.stringify({ ...file, version: "1" })],
    newer: [JSON.stringify({ ...file, version: 2 }), fileWith((c) => (c.version = SAVE_VERSION + 1))],
    empty: [JSON.stringify({ ...file, profiles: [] }), JSON.stringify({ ...file, profiles: {} })],
    too_many: [JSON.stringify({ ...file, profiles: Array(BACKUP_PROFILES_MAX + 1).fill({ name: "x", city: null }) })],
    damaged_city: [
      (c) => (c.profile.coins = "mnogo"), (c) => (c.profile.cash = null), (c) => (c.items[0].x = 5000), (c) => (c.items[1].sid = c.items[0].sid),
      (c) => (c.items[0].state = { mode: "x", timeMs: 1, savedAt: 1 }), (c) => c.roads.push([1]), (c) => c.terrain.push(null), (c) => (c.missions.counts = null),
      (c) => c.storage.push(7), (c) => delete c.items, (c) => (c.items[0] = null), (c) => (c.version = 0),
    ].map(fileWith).concat(JSON.stringify({ ...file, profiles: [null] })),
  };
  for (const [reason, texts] of Object.entries(cases)) texts.forEach((text, i) => assert.throws(() => readBackup(text), refused(reason), `${reason} ${i}`));
  assert.throws(() => readBackup(cases.damaged_city[0]), { profileName: "Loš" });
});

test("the Trainer list in storage uses the key of version 0.9", () => {
  assert.equal(PROFILE_BOOK_KEY, "mcity.profiles.v1");
});
