import { CollectibleGift, CollectibleGroup, CollectibleGroupState } from "../game/collectibles.js";
import { ItemInfoBox } from "./ItemInfoBox.js";
import { SwfPanel } from "./SwfPanel.js";
import { CollectibleArt, addRewardPicture, giftName, giftPicture, rewardName } from "./collectibleArt.js";

// PopupCollectables constants: place of the list and the height of one collection.
const LIST_X = -289.3;
const LIST_Y = -112.05;
const LIST_W = 598.95;
const ROW_H = 179.95;
export const ROWS_PER_PAGE = 2;

const UNIT_SLOTS = ["item1", "item2", "item3", "item4"];
// Scale of the item1..item4 and BuyButton clips in collectableItemGroup.
const UNIT_SCALE = 0.744;

export interface ShownGroup {
  group: CollectibleGroup;
  state: CollectibleGroupState;
  // Reward of the collection that must be claimed first.
  requiredReward: string;
}

export interface CollectiblesSource {
  groups(commerce: boolean): ShownGroup[];
  count(giftSku: string): number;
  canBuy(giftSku: string): boolean;
}

export interface CollectiblesActions {
  buy(gift: CollectibleGift): void;
  claim(group: CollectibleGroup): void;
  help(): void;
  close(): void;
}

// First collection shown after `pages` clicks on the down arrow: two at a time, the last page always full.
export function firstShownRow(page: number, rows: number): number {
  return Math.max(0, Math.min(page * ROWS_PER_PAGE, rows - ROWS_PER_PAGE));
}

export function unitCount(count: number): string {
  return count > 0 ? "x" + String(count).padStart(2, "0") : "";
}

// PopupCollectables (GUI/collectables.swf): House Collections and Commerce Collections.
export class CollectiblesPanel {
  private readonly popup: SwfPanel;
  private readonly track = document.createElement("div");
  private readonly info: ItemInfoBox;
  private commerce = false;
  private page = 0;
  private rows = 0;

  constructor(private readonly host: HTMLElement, private readonly art: CollectibleArt, private readonly source: CollectiblesSource,
    private readonly actions: CollectiblesActions, infoBox: (host: HTMLElement) => ItemInfoBox) {
    // counter_fbc is the Facebook Credits balance.
    const p = this.popup = new SwfPanel(art.layouts.popup_background_collectables, art.ui, new Set(["counter_fbc"]));
    p.setText("Caption", art.text("TID_COLLECTIBLES_SHOP_TITLE", "Collectibles"), true);
    p.setText("jueves", "");
    this.labelButton("Decorations", art.text("TID_COLLECTIBLES_SHOP_HOUSE_BUTTON01", "House Collections"));
    this.labelButton("Commerces", art.text("TID_COLLECTIBLES_SHOP_COMMERCE_BUTTON02", "Commerce Collections"));
    p.makeButton("Decorations", () => this.show(false));
    p.makeButton("Commerces", () => this.show(true));
    p.makeButton("mArrowUp", () => this.turn(-1));
    p.makeButton("mArrowDown", () => this.turn(1));
    p.makeButton("mClose", () => actions.close());
    p.makeButton("Buttonhelp", () => actions.help());
    p.layer("Buttonhelp")?.setAttribute("title", art.text("TID_INVEST_HELP_TITLE", "Help"));
    const list = document.createElement("div");
    list.className = "collection-list";
    Object.assign(list.style, { left: `${LIST_X - p.minX}px`, top: `${LIST_Y - p.minY}px`, width: `${LIST_W}px`, height: `${ROWS_PER_PAGE * ROW_H}px` });
    this.track.className = "collection-track";
    list.append(this.track);
    (p.layer("mArrowUp") ?? p.root.lastElementChild!).before(list);
    p.root.style.left = `${p.minX}px`;
    p.root.style.top = `${p.minY}px`;
    host.append(p.root);
    host.hidden = true;
    this.info = infoBox(p.root);
  }

  get open(): boolean {
    return !this.host.hidden;
  }

  show(commerce = this.commerce): void {
    if (commerce !== this.commerce || !this.open) this.page = 0;
    this.commerce = commerce;
    this.host.hidden = false;
    this.popup.setActiveTab("Decorations", !commerce);
    this.popup.setActiveTab("Commerces", commerce);
    this.popup.showFrame("bg", commerce ? 2 : 1);
    this.refresh();
  }

  hide(): void {
    this.info.hide();
    this.host.hidden = true;
  }

  refresh(): void {
    if (!this.open) return;
    this.info.hide();
    const groups = this.source.groups(this.commerce);
    this.rows = groups.length;
    this.track.replaceChildren(...groups.map((g, i) => {
      const row = this.row(g);
      row.root.style.left = `${row.minX}px`;
      row.root.style.top = `${i * ROW_H + row.minY}px`;
      return row.root;
    }));
    this.turn(0);
  }

  private turn(direction: number): void {
    this.info.hide();
    const last = Math.max(0, Math.ceil(this.rows / ROWS_PER_PAGE) - 1);
    this.page = Math.max(0, Math.min(last, this.page + direction));
    this.track.style.transform = `translateY(${-firstShownRow(this.page, this.rows) * ROW_H}px)`;
    this.popup.setDisabled("mArrowUp", this.page === 0);
    this.popup.setDisabled("mArrowDown", this.page === last);
  }

  private labelButton(name: string, label: string, panel: SwfPanel = this.popup): void {
    for (const f of panel.layout.text_fields) if (f.layer === name) panel.setText(f.path, label, true);
  }

  // ItemGroupCollectible.
  private row(g: ShownGroup): SwfPanel {
    const layout = this.art.layouts.collectableItemGroup;
    const row = new SwfPanel(layout, this.art.ui, new Set([...UNIT_SLOTS, "reward"]));
    row.setText("Title", this.art.text(g.group.tid, g.group.sku), true);
    row.root.dataset.group = g.group.sku;
    row.root.dataset.state = g.state;
    g.group.gifts.forEach((gift, i) => {
      const unit = this.unit(gift);
      unit.setScale(UNIT_SCALE);
      row.insert(unit, layout.origins![UNIT_SLOTS[i]]);
    });
    row.insert(this.reward(g), layout.origins!.reward);
    return row;
  }

  // ItemCollectible and ItemCollectibleUnit. The Ask button sent a request to Facebook friends and is left out.
  private unit(gift: CollectibleGift): SwfPanel {
    const { art } = this;
    const count = this.source.count(gift.sku);
    const layout = art.layouts[count > 0 ? "collectable_unit_owned" : "collectable_unit"];
    const unit = new SwfPanel(layout, art.ui, new Set(["gift", "mark", "askButton"]));
    unit.root.dataset.gift = gift.sku;
    unit.setText("mTitle", giftName(art, gift), true);
    unit.setText("gift_number", unitCount(count), true);
    this.labelButton("BuyButton", art.text("TID_BUTTON_GET", "Get"), unit);
    unit.makeButton("BuyButton", () => this.actions.buy(gift));
    unit.setDisabled("BuyButton", !this.source.canBuy(gift.sku));
    const picture = giftPicture(art, gift.sku, "small");
    if (count === 0) picture.setSilhouette("#336699");
    unit.insert(picture, layout.origins!.mark, "mTitle");
    return unit;
  }

  // ItemCollectibleReward.
  private reward({ group, state, requiredReward }: ShownGroup): SwfPanel {
    const { art } = this;
    const closed = state === "locked" || state === "incomplete";
    const layout = art.layouts[closed ? "collectable_reward_locked" : "collectable_reward"];
    const skip = new Set(["gift", "mark"]);
    if (state !== "locked") skip.add("Lock");
    if (state !== "completed") skip.add("collection_complete");
    if (state === "locked" || state === "completed") skip.add("claim");
    const box = new SwfPanel(layout, art.ui, skip);
    box.setText("mTitle", rewardName(art, group.reward), true);
    const picture = addRewardPicture(box, art, group.reward, layout.bounds.mark!);
    if (picture) {
      if (closed) picture.style.opacity = "0.5";
      const item = group.reward.type === "item" ? art.itemDef(group.reward.sku) : undefined;
      if (item) this.info.attach(picture, item);
      for (const name of ["Lock", "collection_complete", "claim"]) box.raise(name);
    }
    this.labelButton("Lock", art.text("TID_COLLECTIBLES_REQUIRED_UNLOCK", "%U Required.").replace("%U", requiredReward), box);
    this.labelButton("collection_complete", art.text("COLLECTION_COMPLETED", "Completed"), box);
    this.labelButton("claim", group.commerce ? art.text("TID_POPUP_COLLECTIBLES_COLLECTION_COMPLETED_TRADE_BUTTON", "TRADE IN")
      : art.text("TID_POPUP_COLLECTIBLES_COLLECTION_COMPLETED_BUTTON", "Claim Reward"), box);
    box.makeButton("claim", () => this.actions.claim(group));
    box.setDisabled("claim", state === "incomplete");
    return box;
  }
}
