import { convertNumberToString } from "../game/textFormat.js";
import { SwfPanel } from "./SwfPanel.js";
const IMAGE_MARGIN = 10;
export function giftName(art, gift) {
    return art.text(gift.tid, gift.sku).trim();
}
export function rewardName(art, reward) {
    const item = reward.type === "item" ? art.itemDef(reward.sku) : undefined;
    return (item ? art.text(item.tid, item.name) : art.text(reward.tid, reward.sku)).trim();
}
// The picture of a gift: the 47 px one of the window's boxes or the large one of the popups (coll_<sku>).
export function giftPicture(art, sku, size) {
    return new SwfPanel(art.layouts[size === "large" ? "coll_" + sku : sku], art.ui);
}
// Draws the reward centred in `area` of the panel, reduced if it is larger (ItemCollectibleReward.scaleImage).
export function addRewardPicture(panel, art, reward, area, margin = IMAGE_MARGIN) {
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
export function addIcon(panel, style, area, margin = 0) {
    const el = document.createElement("div");
    el.className = "shop-icon";
    Object.assign(el.style, style);
    fitInto(panel, el, [0, 0, parseFloat(String(style.width)), parseFloat(String(style.height))], area, margin);
    return el;
}
export function fitPicture(panel, picture, area, margin) {
    // The amounts of a "set" reward stand above its picture.
    const boxes = picture.layout.text_fields.map((f) => f.box_px);
    const [x0, y0, x1, y1] = boxes.reduce(([l, t, r, b], [x, y, w, h]) => [Math.min(l, x), Math.min(t, y), Math.max(r, x + w), Math.max(b, y + h)], [...picture.extent]);
    fitInto(panel, picture.root, [x0 - picture.minX, y0 - picture.minY, x1 - x0, y1 - y0], area, margin);
}
// `drawn` is the visible part of the element in its own pixels.
function fitInto(panel, el, drawn, area, margin) {
    const [dx, dy, w, h] = drawn;
    const scale = Math.min(1, (area[2] - margin) / w, (area[3] - margin) / h);
    el.style.transformOrigin = "0 0";
    el.style.transform = `scale(${scale})`;
    el.style.left = `${area[0] - panel.minX + (area[2] - w * scale) / 2 - dx * scale}px`;
    el.style.top = `${area[1] - panel.minY + (area[3] - h * scale) / 2 - dy * scale}px`;
    panel.root.append(el);
}
//# sourceMappingURL=collectibleArt.js.map