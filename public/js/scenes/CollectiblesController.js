import { shownGroups } from "../game/collectibles.js";
import { CollectiblesPanel } from "../ui/CollectiblesPanel.js";
import { GiftBars } from "../ui/GiftBars.js";
import { GiftFlight } from "../ui/GiftFlight.js";
import { ItemInfoBox } from "../ui/ItemInfoBox.js";
import { VaultBar } from "../ui/VaultBar.js";
import { giftPicture, rewardName } from "../ui/collectibleArt.js";
import { showBuyGift, showCollectiblesHelp, showCollectionReady, showGiftOverLimit, showRewardClaimed } from "../ui/collectiblePopups.js";
// The collections as the player sees them: the vault bar, gifts taken from buildings, the window and its popups.
export class CollectiblesController {
    constructor(d) {
        this.d = d;
        this.flights = [];
        // Popups that wait until no other popup is open.
        this.waiting = [];
        const { art, toolbar, layouts, ui } = d;
        this.vaultBar = new VaultBar(layouts.button_multifuncion_storage, ui, art.text, d.rules.unlockLevel, (entry) => this.openVault(entry));
        toolbar.attach(this.vaultBar.panel);
        this.bars = new GiftBars(layouts.button_gifts, ui, art, (panel, at) => toolbar.attach(panel, at));
        this.panel = new CollectiblesPanel(d.panelHost, art, {
            groups: (commerce) => shownGroups(d.rules, d.state.data.collectibles, commerce).map((group) => ({
                group, state: d.state.groupState(group.sku), requiredReward: this.requiredReward(group)
            })),
            count: (sku) => d.state.giftCount(sku),
            canBuy: (sku) => [null, "cash"].includes(d.state.canBuyGift(sku)),
        }, {
            buy: (gift) => showBuyGift(d.popupHost, art, gift, () => this.buy(gift)),
            claim: (group) => this.claim(group),
            help: () => showCollectiblesHelp(d.popupHost, art),
            close: () => this.panel.hide(),
        }, (host) => new ItemInfoBox(host, layouts, ui, art.text));
    }
    get open() {
        return this.panel.open;
    }
    get vaultBarOpen() {
        return this.vaultBar.open;
    }
    get flying() {
        return this.flights.length;
    }
    toggleVaultBar(level) {
        this.vaultBar.setLevel(level);
        this.vaultBar.setOpen(!this.vaultBar.open);
    }
    close() {
        this.vaultBar.setOpen(false);
        this.panel.hide();
    }
    isFlying(sid) {
        return this.flights.some((f) => f.sid === sid);
    }
    // StateOnRent.doDoClick in MODE_COLLECTIBLE. The gift is kept at once and the flight only shows it, so closing the
    // page in the middle loses nothing. Returns true if the gift was taken.
    take(sid, position) {
        const { state, art, rules, popupHost } = this.d;
        const sku = state.pendingGift(sid);
        if (!sku)
            return false;
        if (!state.canKeepGift(sku)) {
            showGiftOverLimit(popupHost, art, rules.gifts.get(sku), rules.maxUnits, () => {
                if (state.sellGift(sid, this.d.now()) !== null)
                    this.d.changed();
            });
            return false;
        }
        const taken = state.keepGift(sid, this.d.now());
        this.d.giftTaken();
        this.flights.push(new GiftFlight(this.d.giftLayer, giftPicture(art, sku, "large"), this.d.reveal, position, () => this.d.toolbar.vaultPosition(), sid, () => this.arrived(taken)));
        this.d.changed();
        return true;
    }
    step(ms) {
        if (this.flights.length) {
            const flying = this.flights.filter((f) => f.step());
            const landed = flying.length < this.flights.length;
            this.flights = flying;
            if (landed)
                this.d.changed();
        }
        this.bars.step(ms);
        if (this.waiting.length && this.d.popupHost.hidden)
            this.waiting.shift()();
    }
    announceReward(reward) {
        this.waiting.push(() => showRewardClaimed(this.d.popupHost, this.d.art, reward));
    }
    openVault(entry) {
        if (entry === "storage")
            this.d.openStorage();
        else
            this.panel.show();
    }
    arrived(taken) {
        const gift = this.d.rules.gifts.get(taken.sku);
        this.bars.show(gift, this.d.rules.groups.get(gift.group));
        this.panel.refresh();
        this.announceReady(taken);
    }
    // PopupCollectibleComplete is not shown for the trade-in groups.
    announceReady({ completedGroup }) {
        const group = completedGroup ? this.d.rules.groups.get(completedGroup) : undefined;
        if (!group || group.tradeIn)
            return;
        this.waiting.push(() => this.d.collectionCompleted(showCollectionReady(this.d.popupHost, this.d.art, group, () => {
            if (this.panel.open)
                this.claim(group);
            else
                this.panel.show(group.commerce);
        })));
    }
    buy(gift) {
        const { state } = this.d;
        if (state.canBuyGift(gift.sku) === "cash") {
            this.d.missingGold(gift.buyCash - state.data.profile.cash);
            return;
        }
        const taken = state.buyGift(gift.sku);
        if (!taken)
            return;
        this.d.giftTaken();
        this.d.changed();
        this.panel.refresh();
        this.announceReady(taken);
    }
    claim(group) {
        const reward = this.d.state.claimGroup(group.sku);
        if (!reward)
            return;
        if (reward.type === "set")
            this.panel.refresh();
        else
            this.panel.hide();
        this.d.rewarded(reward);
    }
    requiredReward(group) {
        const required = group.requires ? this.d.rules.groups.get(group.requires) : undefined;
        return required ? rewardName(this.d.art, required.reward) : "";
    }
}
//# sourceMappingURL=CollectiblesController.js.map