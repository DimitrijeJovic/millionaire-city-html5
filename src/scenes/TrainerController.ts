import { GameTime } from "../game/gameTime.js";
import { SaveData } from "../game/gameState.js";
import { LocalProfile, LocalResource, adjustResource, cleanProfileName, setResource } from "../game/localProfile.js";
import { ProfileBackup, readBackup, writeBackup } from "../game/profileBackup.js";
import { profileId } from "../game/profileBook.js";
import { TrainerOptions, TrainerPreferences } from "../game/trainerPreferences.js";
import { ProfileStore } from "../services/ProfileStore.js";
import { BackupDownload, CitySummary, GiftOption, OpenCity, ProfileSummary, TrainerActions } from "../ui/trainer/actions.js";

export interface TrainerDeps {
  // The profile of the open city.
  profile: string;
  store: ProfileStore;
  preferences: TrainerPreferences;
  gameTime: GameTime;
  city: SaveData;
  // Dollars for one bar of gold (Company value).
  cashToCoins: number;
  levelOf(exp: number): number;
  player(): LocalProfile;
  playerChanged(player: LocalProfile): void;
  // Money, gold or experience changed.
  totalsChanged(): void;
  timeSkipped(): void;
  gifts(): GiftOption[];
  // False if the storage already holds the most allowed.
  addGift(sku: string): boolean;
  optionsChanged(): void;
  saveCity(): void;
  // Opens the city of the active profile.
  openActiveProfile(): void;
}

// Carries out what the player does in the Trainer.
export class TrainerController implements TrainerActions {
  constructor(private readonly d: TrainerDeps) {}

  get preferences(): TrainerPreferences {
    return this.d.preferences;
  }

  savePreferences(): void {
    this.d.store.savePreferences(this.d.profile, this.d.preferences);
  }

  city(): OpenCity {
    return { ...this.summary(this.d.city), exp: this.d.city.profile.exp, ...this.d.player() };
  }

  saveNames(userName: string, cityName: string, picture: string | null): void {
    const { city, store, profile } = this.d;
    const player = { userName: cleanProfileName(userName, this.d.player().userName), picture };
    store.savePlayer(profile, player);
    city.profile.cityName = cleanProfileName(cityName, city.profile.cityName);
    this.d.playerChanged(player);
  }

  changeResource(resource: LocalResource, delta: number): void {
    adjustResource(this.d.city.profile, resource, delta, this.d.cashToCoins);
    this.d.totalsChanged();
  }

  setResource(resource: LocalResource, total: number): void {
    setResource(this.d.city.profile, resource, total, this.d.cashToCoins);
    this.d.totalsChanged();
  }

  // The new offset is stored first: a city saved with later timestamps than its clock would stand still.
  skipTime(ms: number): void {
    const { gameTime, preferences } = this.d;
    const before = preferences.clockOffsetMs;
    preferences.clockOffsetMs = gameTime.offsetMs + ms;
    try {
      this.savePreferences();
    } catch (e) {
      preferences.clockOffsetMs = before;
      throw e;
    }
    gameTime.skip(ms);
    this.d.timeSkipped();
  }

  setOption(option: keyof TrainerOptions, on: boolean): void {
    const { options } = this.d.preferences;
    const before = options[option];
    options[option] = on;
    try {
      this.savePreferences();
    } catch (e) {
      options[option] = before;
      throw e;
    }
    this.d.optionsChanged();
  }

  gifts(): GiftOption[] {
    return this.d.gifts();
  }

  addGift(sku: string): boolean {
    return this.d.addGift(sku);
  }

  profiles(): ProfileSummary[] {
    const { active, profiles } = this.d.store.book();
    return profiles.map(({ id, name }) => {
      const city = id === this.d.profile ? this.d.city : this.d.store.city(id);
      return { id, name, active: id === active, city: city && this.summary(city) };
    });
  }

  openProfile(id: string): void {
    this.d.store.activate(id);
    this.d.openActiveProfile();
  }

  createProfile(name: string): void {
    this.d.store.createNew(name);
    this.d.openActiveProfile();
  }

  copyProfile(name: string): void {
    this.d.saveCity();
    this.d.store.createCopy(name);
    this.d.openActiveProfile();
  }

  renameProfile(id: string, name: string): void {
    this.d.store.rename(id, name);
  }

  deleteProfile(id: string): void {
    this.d.store.remove(id);
  }

  backup(which: "active" | "all"): BackupDownload {
    const { store, profile } = this.d;
    this.d.saveCity();
    const ids = which === "all" ? store.book().profiles.map((p) => p.id) : [profile];
    const backups = ids.map((id) => store.backup(id));
    const now = new Date();
    const label = which === "all" ? "svi-profili" : profileId(backups[0].name).replace(/_/g, "-") || "profil";
    return { fileName: `millionaire-city-${label}-${fileStamp(now)}.json`, text: writeBackup(backups, now) };
  }

  readBackup(text: string): Array<{ backup: ProfileBackup; city: CitySummary | null }> {
    return readBackup(text).map((backup) => ({ backup, city: backup.city && this.summary(backup.city) }));
  }

  restore(profiles: ProfileBackup[]): string[] {
    return this.d.store.restore(profiles);
  }

  private summary({ profile }: SaveData): CitySummary {
    return { cityName: profile.cityName, level: this.d.levelOf(profile.exp), coins: profile.coins, cash: profile.cash };
  }
}

// Local date and time: 2026-12-22-1405.
function fileStamp(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
}
