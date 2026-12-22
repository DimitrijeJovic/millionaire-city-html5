import { CollectibleGift, CollectibleGroup, CollectibleReward, CollectibleRules, shownGroups } from "../game/collectibles.js";
import { GameState, TakenGift } from "../game/gameState.js";
import { CollectiblesPanel } from "../ui/CollectiblesPanel.js";
import { GiftBars } from "../ui/GiftBars.js";
import { GiftFlight, Point, RevealFrame } from "../ui/GiftFlight.js";
import { ItemInfoBox } from "../ui/ItemInfoBox.js";
import { PanelLayout, SwfPanel, UiFrames } from "../ui/SwfPanel.js";
import { Toolbar } from "../ui/Toolbar.js";
import { VaultBar, VaultEntry } from "../ui/VaultBar.js";
import { CollectibleArt, giftPicture, rewardName } from "../ui/collectibleArt.js";
import { showBuyGift, showCollectiblesHelp, showCollectionReady, showGiftOverLimit, showRewardClaimed } from "../ui/collectiblePopups.js";

export interface CollectiblesDeps {
  state: GameState;
  rules: CollectibleRules;
  art: CollectibleArt;
  toolbar: Toolbar;
  // Layouts and frames of the main UI atlas.
  layouts: Record<string, PanelLayout>;
  ui: UiFrames;
  reveal: RevealFrame[];
  popupHost: HTMLElement;
  panelHost: HTMLElement;
  giftLayer: HTMLElement;
  now(): number;
  openStorage(): void;
  // The gifts, the money or the state of an item changed.
  changed(): void;
  rewarded(reward: CollectibleReward): void;
  missingGold(amount: number): void;
  // The player got a gift for the collections.
  giftTaken(): void;
  // The window of a complete collection has opened.
  collectionCompleted(popup: SwfPanel): void;
}

// The collections as the player sees them: the vault bar, gifts taken from buildings, the window and its popups.
export class CollectiblesController {
  private readonly vaultBar: VaultBar;
  private readonly panel: CollectiblesPanel;
  private readonly bars: GiftBars;
  private flights: GiftFlight[] = [];
  // Popups that wait until no other popup is open.
  private waiting: Array<() => void> = [];

  constructor(private readonly d: CollectiblesDeps) {
    const { art, toolbar, layouts, ui } = d;
    this.vaultBar = new VaultBar(layouts.button_multifuncion_storage, ui, art.text, d.rules.unlockLevel, (entry) => this.openVault(entry));
    toolbar.attach(this.vaultBar.panel);
    this.bars = new GiftBars(layouts.button_gifts, ui, art, (panel, at) => toolbar.attach(panel, at));
    this.panel = new CollectiblesPanel(d.panelHost, art, {
      groups: (commerce) => shownGroups(d.rules, d.state.data.collectibles, commerce).map((group) => ({
        group, state: d.state.groupState(group.sku)!, requiredReward: this.requiredReward(group) })),
      count: (sku) => d.state.giftCount(sku),
      canBuy: (sku) => [null, "cash"].includes(d.state.canBuyGift(sku)),
    }, {
      buy: (gift) => showBuyGift(d.popupHost, art, gift, () => this.buy(gift)),
      claim: (group) => this.claim(group),
      help: () => showCollectiblesHelp(d.popupHost, art),
      close: () => this.panel.hide(),
    }, (host) => new ItemInfoBox(host, layouts, ui, art.text));
  }

  get open(): boolean {
    return this.panel.open;
  }

  get vaultBarOpen(): boolean {
    return this.vaultBar.open;
  }

  get flying(): number {
    return this.flights.length;
  }

  toggleVaultBar(level: number): void {
    this.vaultBar.setLevel(level);
    this.vaultBar.setOpen(!this.vaultBar.open);
  }

  close(): void {
    this.vaultBar.setOpen(false);
    this.panel.hide();
  }

  isFlying(sid: number): boolean {
    return this.flights.some((f) => f.sid === sid);
  }

  // StateOnRent.doDoClick in MODE_COLLECTIBLE. The gift is kept at once and the flight only shows it, so closing the
  // page in the middle loses nothing. Returns true if the gift was taken.
  take(sid: number, position: () => Point & { zoom: number }): boolean {
    const { state, art, rules, popupHost } = this.d;
    const sku = state.pendingGift(sid);
    if (!sku) return false;
    if (!state.canKeepGift(sku)) {
      showGiftOverLimit(popupHost, art, rules.gifts.get(sku)!, rules.maxUnits, () => {
        if (state.sellGift(sid, this.d.now()) !== null) this.d.changed();
      });
      return false;
    }
    const taken = state.keepGift(sid, this.d.now())!;
    this.d.giftTaken();
    this.flights.push(new GiftFlight(this.d.giftLayer, giftPicture(art, sku, "large"), this.d.reveal, position,
      () => this.d.toolbar.vaultPosition(), sid, () => this.arrived(taken)));
    this.d.changed();
    return true;
  }

  step(ms: number): void {
    if (this.flights.length) {
      const flying = this.flights.filter((f) => f.step());
      const landed = flying.length < this.flights.length;
      this.flights = flying;
      if (landed) this.d.changed();
    }
    this.bars.step(ms);
    if (this.waiting.length && this.d.popupHost.hidden) this.waiting.shift()!();
  }

  announceReward(reward: CollectibleReward): void {
    this.waiting.push(() => showRewardClaimed(this.d.popupHost, this.d.art, reward));
  }

  private openVault(entry: VaultEntry): void {
    if (entry === "storage") this.d.openStorage();
    else this.panel.show();
  }

  private arrived(taken: TakenGift): void {
    const gift = this.d.rules.gifts.get(taken.sku)!;
    this.bars.show(gift, this.d.rules.groups.get(gift.group)!);
    this.panel.refresh();
    this.announceReady(taken);
  }

  // PopupCollectibleComplete is not shown for the trade-in groups.
  private announceReady({ completedGroup }: TakenGift): void {
    const group = completedGroup ? this.d.rules.groups.get(completedGroup) : undefined;
    if (!group || group.tradeIn) return;
    this.waiting.push(() => this.d.collectionCompleted(showCollectionReady(this.d.popupHost, this.d.art, group, () => {
      if (this.panel.open) this.claim(group);
      else this.panel.show(group.commerce);
    })));
  }

  private buy(gift: CollectibleGift): void {
    const { state } = this.d;
    if (state.canBuyGift(gift.sku) === "cash") {
      this.d.missingGold(gift.buyCash - state.data.profile.cash);
      return;
    }
    const taken = state.buyGift(gift.sku);
    if (!taken) return;
    this.d.giftTaken();
    this.d.changed();
    this.panel.refresh();
    this.announceReady(taken);
  }

  private claim(group: CollectibleGroup): void {
    const reward = this.d.state.claimGroup(group.sku);
    if (!reward) return;
    if (reward.type === "set") this.panel.refresh();
    else this.panel.hide();
    this.d.rewarded(reward);
  }

  private requiredReward(group: CollectibleGroup): string {
    const required = group.requires ? this.d.rules.groups.get(group.requires) : undefined;
    return required ? rewardName(this.d.art, required.reward) : "";
  }
}
