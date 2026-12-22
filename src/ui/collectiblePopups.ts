import { CollectibleGift, CollectibleGroup, CollectibleReward } from "../game/collectibles.js";
import { centred, closePopup, colouredText, dollars } from "./CityPopups.js";
import { SwfPanel } from "./SwfPanel.js";
import { CollectibleArt, addRewardPicture, fitPicture, giftName, giftPicture, rewardName } from "./collectibleArt.js";

// Place of a gift in popup_new_gift_found (PopupCollectibleFound).
const FOUND_GIFT_Y = -50;
// The framed square of popup_found_gift, which showed the photo of a friend.
const BUY_PICTURE: [number, number, number, number] = [-200, -82, 93, 93];
const HELP_TEXTS = ["TID_COLLECTIBLES_HELP1", "TID_COLLECTIBLES_HELP2", "TID_COLLECTIBLES_HELP3", "TID_COLLECTIBLES_HELP4"];

function label(panel: SwfPanel, layer: string, text: string): void {
  for (const f of panel.layout.text_fields) if (f.layer === layer) panel.setText(f.path, text, true);
}

function closeButton(host: HTMLElement, panel: SwfPanel, name: string): void {
  panel.makeButton(name, () => closePopup(host));
}

// popup_celebrate_building: the collection has all its gifts.
export function showCollectionReady(host: HTMLElement, art: CollectibleArt, group: CollectibleGroup, claim: () => void): SwfPanel {
  const p = celebratePopup(host, art, group.reward, new Set(["instance"]));
  p.setText("Caption", art.text("TID_POPUP_COLLECTIBLES_COLLECTION_COMPLETED_TITLE", "Congratulations!"), true);
  p.setText("TextInfo_02", art.text("TID_POPUP_COLLECTIBLES_COLLECTION_COMPLETED_BODY", "").replace("%U", art.text(group.tid, group.sku)));
  label(p, "share", art.text("TID_POPUP_COLLECTIBLES_COLLECTION_COMPLETED_BUTTON", "Claim Reward"));
  p.makeButton("share", () => {
    closePopup(host);
    claim();
  });
  return p;
}

// The same popup after the reward was taken. Its "Share Success" button and the second sentence of the text are about
// a Facebook post and are left out.
export function showRewardClaimed(host: HTMLElement, art: CollectibleArt, reward: CollectibleReward): void {
  const p = celebratePopup(host, art, reward, new Set(["instance", "share"]));
  const body = art.text("TID_POPUP_COLLECTIBLES_REWARD_CLAIMED_BODY", "");
  p.setText("Caption", art.text("TID_POPUP_COLLECTIBLES_REWARD_CLAIMED_TITLE", "Well Done!"), true);
  p.setText("TextInfo_02", `${body.slice(0, body.indexOf("!") + 1)}\n${rewardName(art, reward)}`);
}

function celebratePopup(host: HTMLElement, art: CollectibleArt, reward: CollectibleReward, skip: ReadonlySet<string>): SwfPanel {
  const layout = art.layouts.popup_celebrate_building;
  const p = new SwfPanel(layout, art.ui, skip);
  addRewardPicture(p, art, reward, layout.bounds.instance!, 0);
  closeButton(host, p, "skip");
  centred(host, p);
  return p;
}

// popup_new_gift_found for a gift of which the player has the most allowed: it can only be sold. Its other button
// sent the gift to a Facebook friend and is left out, so Sell takes the middle.
export function showGiftOverLimit(host: HTMLElement, art: CollectibleArt, gift: CollectibleGift, maxUnits: number, sell: () => void): void {
  const p = new SwfPanel(art.layouts.popup_new_gift_found, art.ui, new Set(["share", "keep"]));
  p.setText("Caption", art.text("TID_POPUP_COLLECTIBLES_OLD_GIFT_TITLE", "You found a Collectible!"), true);
  p.setText("TextInfo_02", `${giftName(art, gift)}\n${art.text("TID_COLLECTIBLES_FIND_NOKEEP", "You can't keep more than %U copies.").replace("%U", String(maxUnits))}`);
  label(p, "sell", art.text("TID_POPUP_COLLECTIBLES_OLD_GIFT_BUTTON01", "Sell"));
  p.makeButton("sell", () => showSellGift(host, art, gift, sell));
  p.shift("sell", -p.layout.origins!.sell[0]);
  p.insert(giftPicture(art, gift.sku, "large"), [0, FOUND_GIFT_Y]);
  centred(host, p);
}

// houses_info.swf popup_confirm_buy, as PopupCollectibleFound asks before selling.
function showSellGift(host: HTMLElement, art: CollectibleArt, gift: CollectibleGift, sell: () => void): void {
  const p = new SwfPanel(art.layouts.popup_confirm_sell, art.ui, new Set(["gold"]));
  p.setText("TextInfo", art.text("TID_POPUP_COLLECTIBLES_SELL_ITEM_TITLE", "Are you sure you want to sell this?"));
  p.setText("mPrize", dollars(art.text, gift.sellCoins), true);
  label(p, "OkButton", art.text("TID_POPUP_COLLECTIBLES_OLD_GIFT_BUTTON01", "Sell"));
  label(p, "CancelButton", art.text("TID_GEN_BUTTON_CANCEL", "Cancel"));
  p.makeButton("OkButton", () => {
    closePopup(host);
    sell();
  });
  closeButton(host, p, "CancelButton");
  centred(host, p);
}

// houses_info.swf popup_found_gift. Its Ask buttons sent requests to Facebook friends and are left out.
export function showBuyGift(host: HTMLElement, art: CollectibleArt, gift: CollectibleGift, buy: () => void): void {
  const p = new SwfPanel(art.layouts.popup_found_gift, art.ui, new Set(["AcceptButton", "FCButton", "photo"]));
  p.setText("Caption", art.text("TID_POPUP_COLLECTIBLES_BUY_ITEM_TITLE", "Buy Collectible!"), true);
  colouredText(p.textElement("TextInfo")!, `${giftName(art, gift)}\n${art.text("TID_POPUP_COLLECTIBLES_BUY_ITEM_BODY", "You can buy this Collectible with %U Gold.").replace("%U", String(gift.buyCash))}`);
  label(p, "CancelButton", art.text("TID_POPUP_COLLECTIBLES_BUY_ITEM_BUTTON", "Buy"));
  p.makeButton("CancelButton", () => {
    closePopup(host);
    buy();
  });
  p.shift("CancelButton", -p.layout.origins!.CancelButton[0]);
  fitPicture(p, giftPicture(art, gift.sku, "small"), BUY_PICTURE, 6);
  closeButton(host, p, "mClose");
  centred(host, p);
}

// PopupHelpCollectibles: four pages of text.
export function showCollectiblesHelp(host: HTMLElement, art: CollectibleArt, page = 0): void {
  const p = new SwfPanel(art.layouts.popup_help_01, art.ui);
  const text = new SwfPanel(art.layouts.help_text, art.ui);
  p.setText("Caption", art.text("TID_INVEST_HELP_TITLE", "Help"), true);
  p.setText("Step", art.text("TID_TUTORIAL_STEP", "Step %U / %U1").replace("%U1", String(HELP_TEXTS.length)).replace("%U", String(page + 1)), true);
  text.setText("TextInfo_01", art.text(HELP_TEXTS[page], ""));
  p.insert(text, [0, 0]);
  label(p, "NextButton", art.text("TID_BUTTON_NEXT", "Next"));
  label(p, "BackButton", art.text("TID_BUTTON_BACK", "Back"));
  p.makeButton("NextButton", () => showCollectiblesHelp(host, art, page + 1));
  p.makeButton("BackButton", () => showCollectiblesHelp(host, art, page - 1));
  p.setDisabled("NextButton", page === HELP_TEXTS.length - 1);
  p.setDisabled("BackButton", page === 0);
  closeButton(host, p, "mClose");
  centred(host, p);
}
