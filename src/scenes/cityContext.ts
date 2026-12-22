import { AudioEvents } from "../audio/AudioEvents.js";
import { PlacedItem } from "../game/city.js";
import { FixedStepClock } from "../game/clock.js";
import { Builder } from "../game/construction.js";
import { Rules } from "../game/economy.js";
import { GameState, SaveData } from "../game/gameState.js";
import { GameTime } from "../game/gameTime.js";
import { GiftRules } from "../game/gifts.js";
import { ItemVisual } from "../game/itemVisual.js";
import { LocalProfile } from "../game/localProfile.js";
import { RivalMarket } from "../game/rivals.js";
import { TextLookup } from "../game/textFormat.js";
import { TrainerPreferences } from "../game/trainerPreferences.js";
import { NpcCityFile } from "../game/visitMode.js";
import { Neighbor } from "../ui/BottomBar.js";
import type { CityAddress, CityKeys } from "../services/cityAddress.js";
import { ContractBar } from "../ui/ContractBar.js";
import { RevealFrame } from "../ui/GiftFlight.js";
import { ScalableWindow } from "../ui/HireCrewPopup.js";
import { Hud } from "../ui/Hud.js";
import { InfoPanel } from "../ui/InfoPanel.js";
import { PressMotion } from "../ui/PressWindow.js";
import { ShopPanel } from "../ui/ShopPanel.js";
import { StoragePanel } from "../ui/StoragePanel.js";
import { PanelLayout, UiFrames } from "../ui/SwfPanel.js";
import { Tool, Toolbar } from "../ui/Toolbar.js";
import { BonusArt } from "../ui/bonusPopups.js";
import { IconStyle } from "../ui/collectibleArt.js";
import { ExtrasArt } from "../ui/extraPopups.js";
import type { BuildTools } from "./BuildTools.js";
import type { CityCamera } from "./CityCamera.js";
import type { CityLoader } from "./CityLoader.js";
import type { ClubController } from "./ClubController.js";
import type { CollectiblesController } from "./CollectiblesController.js";
import type { ContractorsController } from "./ContractorsController.js";
import type { ContractsController } from "./ContractsController.js";
import type { EffectsLayer } from "./EffectsLayer.js";
import type { EnhancedEffects } from "./EnhancedEffects.js";
import type { ExpansionSigns } from "./ExpansionSigns.js";
import type { ItemViews } from "./ItemViews.js";
import type { MapInfoController } from "./MapInfoController.js";
import type { MapInteractions } from "./MapInteractions.js";
import type { PlaneController } from "./PlaneController.js";
import type { RivalsController } from "./RivalsController.js";
import type { TutorialController } from "./TutorialController.js";
import type { VisitorController } from "./VisitorController.js";

export interface AssetManifest {
  items: Record<string, { status: string; frames: number; fps: number; art_scale: number; atlas?: string; icon?: string;
    // Where bars are attached, from the bottom left corner of the base (ItemObject.getBarX / getBarY).
    bar_position?: [number, number] | null }>;
  shop_icon_atlas: { json: string };
  construction: Record<string, { frame: string; w: number; h: number }>;
  construction_atlas: { json: string };
  fx: Record<string, { frames: number; fps: number; art_scale: number }>;
  fx_atlas: { json: string };
  // sequence: the frame drawn at each step of the clip (only different frames are in the atlas).
  no_road_icon: { json: string; sequence: number[]; fps: number; art_scale: number };
  mission_icons: Record<string, string>;
  // Mission feed pictures copied from feed/ (PopupReward).
  feed_images?: string[];
  cars?: Record<string, { status: string; frames: number; atlas?: string; art_scale: number }>;
  status_icons: { rent: string; contract: string; frame: number; commerce: Record<string, string> };
  background: { tiles: Array<{ file: string; x: number; y: number }>; size: [number, number] };
  tileset: { file: string; tile: number };
  ui_atlas: { json: string; layout: string };
  collectables: { json: string; layout: string };
  planes: { json: string; layout: string };
  air_show: { json: string; timeline: string };
  gift_reveal: RevealFrame[];
  daily_bonus: { json: string; layout: string };
  starter: { json: string; layout: string };
  extras: { json: string; layout: string };
  fences: { json: string; names: string[]; art_scale: number };
  press_motion: PressMotion;
  scalable_window: ScalableWindow;
  locale: string;
}

// RulesFacade.npcsIsAdvisor: the first BOSS_COUNT NPCs are the advisors.
export const ADVISOR_COUNT = 2;

export interface ItemView {
  item: PlacedItem;
  // Item whose art is drawn (the headquarters have a skin).
  artSku: string;
  sprite: Phaser.GameObjects.Sprite;
  visual: ItemVisual;
  icon?: { sprite: Phaser.GameObjects.Image; texture: string };
  noRoadIcon?: Phaser.GameObjects.Sprite;
  giftIcon?: { sprite: Phaser.GameObjects.Sprite; fx: string };
  contractBar?: ContractBar;
  // How many members a new club has found.
  crewBubble?: Phaser.GameObjects.Container;
}

// ItemObject.setBase: base outline green (BASE_BUILDABLE) or red, 2 px line, 30 % fill.
export const BASE_OK = 0x00ff00;
export const BASE_NO = 0xff0000;
export const ICON_DEPTH = 1e9;
export const ASSETS = "assets/";

// ItemObject.GLOW_COLOR, shown while the pointer is over an item.
export const HOVER_GLOW = 0xffff33;

// What the modules of a city share: the simulation, the art, the panels and each other. CityScene provides it; a module
// reads it when it works, not in its constructor, because the scene fills it while the city is being created.
export interface CityContext extends Phaser.Scene {
  readonly address: CityAddress;
  // Where this city and its owner are stored.
  readonly keys: CityKeys;
  readonly loader: CityLoader;
  readonly manifest: AssetManifest;
  readonly rules: Rules;
  readonly state: GameState;
  readonly builder: Builder;
  readonly market: RivalMarket;
  readonly gifts: GiftRules;
  readonly clock: FixedStepClock;
  // Every timer that is stored with the city uses this time.
  readonly gameTime: GameTime;
  readonly preferences: TrainerPreferences;
  readonly audio: AudioEvents;
  readonly dpr: number;
  readonly level: number;
  // Null in the player's own city.
  readonly visitCity: NpcCityFile | null;
  readonly ownSave: SaveData | null;

  readonly layouts: Record<string, PanelLayout>;
  readonly uiFrames: UiFrames;
  readonly texts: Record<string, string>;
  readonly lookup: TextLookup;
  readonly hud: Hud;
  readonly panel: InfoPanel;
  readonly toolbar: Toolbar;
  readonly shop: ShopPanel;
  readonly storage: StoragePanel;

  readonly items: ItemViews;
  readonly effects: EffectsLayer;
  readonly enhanced: EnhancedEffects;
  readonly planes: PlaneController;
  readonly expansions: ExpansionSigns;
  readonly camera: CityCamera;
  readonly mapInfo: MapInfoController;
  readonly contracts: ContractsController;
  readonly contractors: ContractorsController;
  readonly clubs: ClubController;
  readonly build: BuildTools;
  readonly interactions: MapInteractions;
  readonly visitor: VisitorController;
  // Null where the city has none.
  readonly collectibles: CollectiblesController | null;
  readonly rivals: RivalsController | null;
  readonly tutorial: TutorialController | null;

  persist(): void;
  refreshHud(animate: boolean): void;
  refreshGround(): void;
  runEconomySoon(): void;
  missionEvents(events: Array<[string, string]>): void;
  afterProgress(animateHud: boolean): void;
  setTool(tool: Tool): void;
  collect(view: ItemView): boolean;
  takeGift(view: ItemView): boolean;
  openCompanyValue(): void;
  // Runs `proceed` once the price can be paid, after an exchange of gold if necessary.
  withCoins(price: number, proceed: () => void, cancel?: () => void, withoutGold?: "noGold" | "noCash"): void;
  serverOnly(what: string): void;
  ensureItemArt(sku: string): Promise<boolean>;
  starterLayouts(): Record<string, PanelLayout>;
  bonusArt(): BonusArt;
  extrasArt(): ExtrasArt;
  itemIcon(sku: string): IconStyle | null;
  player(): LocalProfile;
  // The shop has items that the player has not been told about.
  hasNewItems(): boolean;
  bonusHost(): HTMLElement;
  bossGenre(): number;
  npcNames(): string[];
  neighbors(): Neighbor[];
}
