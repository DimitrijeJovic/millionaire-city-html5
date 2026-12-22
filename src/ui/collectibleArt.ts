import { CollectibleGift, CollectibleReward } from "../game/collectibles.js";
import { ItemDefinition } from "../game/definitions.js";
import { TextLookup, convertNumberToString } from "../game/textFormat.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";

export type IconStyle = Partial<CSSStyleDeclaration>;

// What the collection windows need to draw gifts and rewards. `layouts` and `ui` belong to the "collectables" atlas.
export interface CollectibleArt {
  layouts: Record<string, PanelLayout>;
  ui: UiFrames;
  text: TextLookup;
  itemIcon: (sku: string) => IconStyle | null;
  itemDef: (sku: string) => ItemDefinition | undefined;
}

const IMAGE_MARGIN = 10;

export function giftName(art: CollectibleArt, gift: CollectibleGift): string {
  return art.text(gift.tid, gift.sku).trim();
}

export function rewardName(art: CollectibleArt, reward: CollectibleReward): string {
  const item = reward.type === "item" ? art.itemDef(reward.sku) : undefined;
  return (item ? art.text(item.tid, item.name) : art.text(reward.tid, reward.sku)).trim();
}

// The picture of a gift: the 47 px one of the window's boxes or the large one of the popups (coll_<sku>).
export function giftPicture(art: CollectibleArt, sku: string, size: "small" | "large"): SwfPanel {
  return new SwfPanel(art.layouts[size === "large" ? "coll_" + sku : sku], art.ui);
}

// Draws the reward centred in `area` of the panel, reduced if it is larger (ItemCollectibleReward.scaleImage).
export function addRewardPicture(panel: SwfPanel, art: CollectibleArt, reward: CollectibleReward, area: [number, number, number, number],
  margin = IMAGE_MARGIN): HTMLElement | null {
  if (reward.type === "item") {
    const style = art.itemIcon(reward.sku);
    return style && addIcon(panel, style, area, margin);
  }
  const picture = new SwfPanel(art.layouts[reward.sku], art.ui);
  if (reward.type === "set") {
    picture.setText("experience", art.text("TID_COLLECTIBLES_REWARD_EXP", "%U XP").replace("%U", convertNumberToString(reward.exp, null, 0)), true);
    picture.setText("Cash", art.text("TID_COLLECTIBLES_REWARD_CASH", "$ %U").replace("%U", convertNumberToString(reward.coins, null, 0)), true);
  }
  fitPicture(panel, picture, area, margin);
  return picture.root;
}

// Draws an icon centred in `area` of the panel, reduced if it is larger.
export function addIcon(panel: SwfPanel, style: IconStyle, area: [number, number, number, number], margin = 0): HTMLElement {
  const el = document.createElement("div");
  el.className = "shop-icon";
  Object.assign(el.style, style);
  fitInto(panel, el, [0, 0, parseFloat(String(style.width)), parseFloat(String(style.height))], area, margin);
  return el;
}

export function fitPicture(panel: SwfPanel, picture: SwfPanel, area: [number, number, number, number], margin: number): void {
  // The amounts of a "set" reward stand above its picture.
  const boxes = picture.layout.text_fields.map((f) => f.box_px);
  const [x0, y0, x1, y1] = boxes.reduce(([l, t, r, b], [x, y, w, h]) => [Math.min(l, x), Math.min(t, y), Math.max(r, x + w), Math.max(b, y + h)], [...picture.extent]);
  fitInto(panel, picture.root, [x0 - picture.minX, y0 - picture.minY, x1 - x0, y1 - y0], area, margin);
}

// `drawn` is the visible part of the element in its own pixels.
function fitInto(panel: SwfPanel, el: HTMLElement, drawn: [number, number, number, number], area: [number, number, number, number], margin: number): void {
  const [dx, dy, w, h] = drawn;
  const scale = Math.min(1, (area[2] - margin) / w, (area[3] - margin) / h);
  el.style.transformOrigin = "0 0";
  el.style.transform = `scale(${scale})`;
  el.style.left = `${area[0] - panel.minX + (area[2] - w * scale) / 2 - dx * scale}px`;
  el.style.top = `${area[1] - panel.minY + (area[3] - h * scale) / 2 - dy * scale}px`;
  panel.root.append(el);
}
