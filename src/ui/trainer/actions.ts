import { Gift } from "../../game/gifts.js";
import { LocalResource } from "../../game/localProfile.js";
import { ProfileBackup } from "../../game/profileBackup.js";
import { TrainerOptions, TrainerPreferences } from "../../game/trainerPreferences.js";
import { IconStyle } from "../collectibleArt.js";

export interface CitySummary {
  cityName: string;
  level: number;
  coins: number;
  cash: number;
}

export interface ProfileSummary {
  id: string;
  name: string;
  active: boolean;
  // Null for a profile whose city has not been opened yet.
  city: CitySummary | null;
}

export interface OpenCity extends CitySummary {
  exp: number;
  userName: string;
  picture: string | null;
}

// A gift that can be put into the storage.
export interface GiftOption {
  sku: string;
  name: string;
  kind: Gift["type"];
  icon: IconStyle | null;
  stored: number;
  maxAmount: number;
}

export interface BackupDownload {
  fileName: string;
  text: string;
}

// What the Trainer can do with the open city and the stored profiles. An action that cannot be carried out throws a
// ProfileError or a BackupError and changes nothing.
export interface TrainerActions {
  readonly preferences: TrainerPreferences;
  savePreferences(): void;
  city(): OpenCity;
  saveNames(userName: string, cityName: string, picture: string | null): void;
  changeResource(resource: LocalResource, delta: number): void;
  setResource(resource: LocalResource, total: number): void;
  skipTime(ms: number): void;
  setOption(option: keyof TrainerOptions, on: boolean): void;
  gifts(): GiftOption[];
  // False if the storage already holds the most allowed.
  addGift(sku: string): boolean;
  profiles(): ProfileSummary[];
  // The profile opened by these three replaces the city on screen, and the Trainer with it.
  openProfile(id: string): void;
  createProfile(name: string): void;
  copyProfile(name: string): void;
  renameProfile(id: string, name: string): void;
  deleteProfile(id: string): void;
  backup(which: "active" | "all"): BackupDownload;
  readBackup(text: string): Array<{ backup: ProfileBackup; city: CitySummary | null }>;
  restore(profiles: ProfileBackup[]): string[];
}

export interface TrainerWindow {
  show(text: string): void;
  fail(text: string): void;
  // Runs an action of TrainerActions and explains why it was refused; returns whether it was carried out.
  attempt(action: () => void): boolean;
  close(): void;
}

export interface TrainerTabView {
  readonly root: HTMLElement;
  // The tab has been opened.
  open(): void;
  // The totals of the city have changed.
  refresh(): void;
}
