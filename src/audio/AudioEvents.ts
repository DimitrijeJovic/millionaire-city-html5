// The game's sounds: the original ids (DollarsGame.loadingInitSoundManager) and the ones added to them, which
// tools/render_sounds.mjs renders from the chosen samples.
export const SoundId = {
  Build: "Build_Sound",
  Destroy: "Destroy_Sound",
  Contract: "Contract_Sound",
  Level: "Level_Sound",
  Income: "Income_Sound",
  MainMusic: "Main_Music",
  TutorialMusic: "Tutorail_Music",
  RonaldMusic: "Ronald_Music",
  Click: "ui_click",
  WindowOpened: "ui_popup_open",
  WindowClosed: "ui_popup_close",
  Denied: "error_deny",
  Terrain: "terrain_buy",
  Road: "road_place",
  ContractCancelled: "cancel_contract",
  InstantBuild: "instant_build",
  GoldExchanged: "gold_exchange",
  Expansion: "expansion_buy",
  Collectible: "collectible_drop",
  DailyBonus: "daily_bonus",
  Moved: "move_place",
  Plane: "plane_flyby",
  Service: "manager_service",
  RivalBought: "rival_buyout",
  BuildingOpened: "build_complete_click",
  EarlyUnlock: "early_unlock_gold",
  Club: "club_hire_open",
  Newspaper: "newspaper_magazine",
  PrizeBox: "prize_box_open",
} as const;
export type SoundId = (typeof SoundId)[keyof typeof SoundId];

const ORIGINAL_FILES = {
  Build_Sound: "build.mp3",
  Destroy_Sound: "bulldoze.mp3",
  Contract_Sound: "contract.mp3",
  Level_Sound: "levelup.mp3",
  Income_Sound: "money.mp3",
  Main_Music: "main.mp3",
  Tutorail_Music: "tutorial2.mp3",
  Ronald_Music: "tycoon.mp3",
};
const isOriginal = (id: SoundId): boolean => id in ORIGINAL_FILES;

export const SOUND_FILES = Object.fromEntries(Object.values(SoundId)
  .map((id) => [id, isOriginal(id) ? ORIGINAL_FILES[id as keyof typeof ORIGINAL_FILES] : `${id}.wav`])) as Record<SoundId, string>;

export const MUSIC: ReadonlySet<SoundId> = new Set([SoundId.MainMusic, SoundId.TutorialMusic, SoundId.RonaldMusic]);

// Sounds of the interface itself, from the least to the most telling.
const INTERFACE = [SoundId.Click, SoundId.WindowClosed, SoundId.WindowOpened, SoundId.Denied] as const;
export type InterfaceSound = (typeof INTERFACE)[number];

const DEDUPE_MS = 80;
// Painting puts down many tiles a second.
const PAINT_DEDUPE_MS = 160;
const DEDUPE_BY_SOUND: Partial<Record<SoundId, number>> = { [SoundId.Terrain]: PAINT_DEDUPE_MS, [SoundId.Road]: PAINT_DEDUPE_MS };
// An interface sound is left out when the action it belongs to has just been heard.
const ACTION_COVERS_MS = 100;
// Two added sounds of one action, such as an exchange and what it paid for, follow each other.
const SEQUENCE_GAP_MS = 350;

export interface PlayOptions {
  delayMs?: number;
  volume?: number;
}

export interface SoundBackend {
  play(id: SoundId, loop: boolean, options?: PlayOptions): void;
  stop(id: SoundId): void;
  // Moves a looping sound to this volume without a step in it.
  setVolume?(id: SoundId, volume: number): void;
}

// Decides which sounds are heard: suppresses accidental double playback of the same effect inside a short window, gives
// every action one sound and keeps to the player's settings.
export class AudioEvents {
  private lastPlayed = new Map<SoundId, number>();
  private currentMusic: SoundId | null = null;
  private lastAction = -Infinity;
  private lastAdded = -Infinity;
  private addedInAction = 0;
  private waiting: InterfaceSound | null = null;
  private sustained = new Set<SoundId>();
  sfxEnabled = true;
  musicEnabled = true;
  // The sounds that the original game does not have.
  addedEnabled = true;

  constructor(private readonly backend: SoundBackend, private readonly now: () => number) {}

  sfx(id: SoundId): boolean {
    if (!this.allows(id)) return false;
    const t = this.now();
    if (!this.isNew(id, t)) return false;
    this.lastAction = t;
    if (isOriginal(id)) {
      this.backend.play(id, false);
      return true;
    }
    this.addedInAction = t === this.lastAdded ? this.addedInAction + 1 : 0;
    this.lastAdded = t;
    if (this.addedInAction) this.backend.play(id, false, { delayMs: this.addedInAction * SEQUENCE_GAP_MS });
    else this.backend.play(id, false);
    return true;
  }

  // Asks for a sound of the interface. One click can press a button, close a window and open another; only the most
  // telling of them is heard, and none if the action has a sound of its own.
  interface(id: InterfaceSound): void {
    if (!this.waiting || INTERFACE.indexOf(id) > INTERFACE.indexOf(this.waiting)) this.waiting = id;
  }

  // Plays what `interface` was asked for since the last frame.
  flush(): void {
    const id = this.waiting;
    this.waiting = null;
    const t = this.now();
    if (!id || !this.allows(id) || t - this.lastAction < ACTION_COVERS_MS || !this.isNew(id, t)) return;
    this.backend.play(id, false);
  }

  // Keeps an effect sounding at this volume for as long as it is called; 0 ends it.
  sustain(id: SoundId, volume: number): void {
    if (volume <= 0 || !this.allows(id)) {
      if (this.sustained.delete(id)) this.backend.stop(id);
      return;
    }
    if (!this.sustained.has(id)) {
      this.sustained.add(id);
      this.backend.play(id, true, { volume: 0 });
    }
    this.backend.setVolume?.(id, volume);
  }

  endSustained(): void {
    for (const id of this.sustained) this.backend.stop(id);
    this.sustained.clear();
  }

  music(id: SoundId | null): void {
    if (id === this.currentMusic) return;
    if (this.currentMusic) this.backend.stop(this.currentMusic);
    this.currentMusic = id;
    if (id && this.musicEnabled) this.backend.play(id, true);
  }

  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    const id = this.currentMusic;
    if (!id) return;
    if (on) this.backend.play(id, true);
    else this.backend.stop(id);
  }

  private allows(id: SoundId): boolean {
    return this.sfxEnabled && !MUSIC.has(id) && (this.addedEnabled || isOriginal(id));
  }

  private isNew(id: SoundId, t: number): boolean {
    const last = this.lastPlayed.get(id);
    if (last !== undefined && t - last < (DEDUPE_BY_SOUND[id] ?? DEDUPE_MS)) return false;
    this.lastPlayed.set(id, t);
    return true;
  }
}
