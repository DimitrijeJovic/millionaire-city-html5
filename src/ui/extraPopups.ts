import { RenewableSku } from "../game/services.js";
import { TextLookup, convertNumberToString } from "../game/textFormat.js";
import { centred, closePopup, colouredText } from "./CityPopups.js";
import { IconStyle, addIcon } from "./collectibleArt.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";

// `layouts` and `ui` belong to the "extras" atlas.
export interface ExtrasArt {
  layouts: Record<string, PanelLayout>;
  ui: UiFrames;
  text: TextLookup;
}

export interface UnlockOffer {
  name: string;
  icon: IconStyle | null;
  isWonder: boolean;
  exp: number;
  coins: number;
  cash: number;
  // Gold for unlocking it.
  price: number;
}

const GOLD_FRAME = 2;

// PopupUnlockItem: the card of the item and the gold that opens it before its level.
export function showUnlockPopup(host: HTMLElement, art: ExtrasArt, offer: UnlockOffer, accept: () => void): void {
  const { layouts, ui, text } = art;
  const L = layouts.popup_Unlock;
  // The button for Facebook Credits is left out; the card is drawn from its own symbol.
  const p = new SwfPanel(L, ui, new Set(["FCButton", "mItem"]));
  p.setText("Title", text("TID_POPUP_EARLY_UNLOCK_TITLE", "Architect's Studio"), true);
  colouredText(p.textElement("TextInfo")!, text("TID_POPUP_EARLY_UNLOCK_BODY", "%U: %U1 Gold")
    .replace("%U1", String(offer.price)).replace("%U", offer.name));
  p.setText("actionButton/ButtonText/Caption", text("TID_PLAY_MMA", "Unlock"), true);
  const card = new SwfPanel(layouts[offer.isWonder ? "unlock_item_wonder" : "unlock_item"], ui);
  card.setVisible("timeLeft", false);
  card.setText("mTitle", offer.name, true);
  card.setText("Xp", text("TID_POINTS_XP", "%U XP").replace("%U", String(offer.exp)), true);
  card.setText("mPrize", offer.cash > 0 ? String(offer.cash) : text("TID_COIN_SYMBOL", "$") + convertNumberToString(offer.coins, "millions", 7), true);
  if (offer.cash > 0) card.showFrame("gold", GOLD_FRAME);
  if (offer.icon) card.layer("icon_XP")?.before(addIcon(card, offer.icon, card.layout.bounds.image!));
  p.insert(card, L.origins!.mItem);
  p.makeButton("skipButton", () => closePopup(host));
  p.makeButton("actionButton", () => {
    closePopup(host);
    accept();
  });
  centred(host, p);
}

// PopupNewItem sets no texts: these are the ones drawn in the symbol.
export function showNewItemsPopup(host: HTMLElement, art: ExtrasArt, openShop: () => void): void {
  const p = new SwfPanel(art.layouts.popup_new_item, art.ui);
  p.setText("Caption", "New Item!", true);
  p.setText("TextInfo", "You have a new Item in the Shop", true);
  p.setText("gift/mTitle", "Build", true);
  p.setText("go_to_the_shop/ButtonText/Caption", "Go to the Shop", true);
  p.makeButton("mClose", () => closePopup(host));
  p.makeButton("go_to_the_shop", () => {
    closePopup(host);
    openShop();
  });
  centred(host, p);
}

const RENEWAL_TEXTS: Record<RenewableSku, string> = { moneyCollector: "TID_CONTRACTOR_COLLECT", contractSignator: "TID_CONTRACTOR_CONTRACT" };

// PopupServiceExpired: a contractor whose time is over offers to come back.
export function showRenewalPopup(host: HTMLElement, art: ExtrasArt, sku: RenewableSku, accept: () => void, cancel: () => void): void {
  const { layouts, ui, text } = art;
  const tid = RENEWAL_TEXTS[sku];
  const p = new SwfPanel(layouts["expired_" + sku], ui);
  p.setText("Caption", text(tid + "_TITLE", "Renew contractor"), true);
  p.setText("TextInfo", text(tid + "_BODY", ""));
  p.setText("AcceptButton/ButtonText/Caption", text(tid + "_BUTTON", "Select contractor"), true);
  p.makeButton("AcceptButton", () => {
    closePopup(host);
    accept();
  });
  p.makeButton("CancelButton", () => {
    closePopup(host);
    cancel();
  });
  centred(host, p);
}

// PopupBoxOpen: the picture of the prize, with the item itself over it, and what it is.
export function showPrizePopup(host: HTMLElement, art: ExtrasArt, picture: IconStyle, item: IconStyle | null, caption: string): void {
  const p = new SwfPanel(art.layouts.popup_box_open, art.ui, new Set(["publish"]));
  const area = p.layout.bounds.instance!;
  for (const style of [picture, item]) if (style) p.layer("mClose")?.before(addIcon(p, style, area));
  p.setText("Title", art.text("TID_BRIEFCASE_POPUP_TITLE", "Congrats! You got:"), true);
  p.setText("Caption", caption, true);
  p.makeButton("mClose", () => closePopup(host));
  centred(host, p);
}
