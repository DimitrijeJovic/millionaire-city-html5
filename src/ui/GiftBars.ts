import { CollectibleGift, CollectibleGroup } from "../game/collectibles.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";
import { CollectibleArt, addRewardPicture, fitPicture, giftName, giftPicture, rewardName } from "./collectibleArt.js";

// NewCollectibleBar.mMaxTimer.
const SHOWN_MS = 2000;
const OFFSET_X = -65;
const OVERLAP = 30;
const PICTURE_SIZE = 44;

// NewCollectibleBar (hud.swf button_gifts): names the gift that reached the vault and the reward of its collection.
// Bars of gifts that arrive together are stacked upwards.
export class GiftBars {
  private bars: Array<{ panel: SwfPanel; leftMs: number }> = [];

  constructor(private readonly layout: PanelLayout, private readonly ui: UiFrames, private readonly art: CollectibleArt,
    private readonly attach: (panel: SwfPanel, at: [number, number]) => void) {}

  show(gift: CollectibleGift, group: CollectibleGroup): void {
    const panel = new SwfPanel(this.layout, this.ui, new Set(["giftimage", "rewardimage"]));
    panel.setText("gift_itemtxt", giftName(this.art, gift), true);
    panel.setText("gift_collectiontxt", rewardName(this.art, group.reward), true);
    // The giftimage clip is registered at its centre, rewardimage at its corner.
    const [gx, gy] = this.layout.origins!.giftimage;
    const [rx, ry] = this.layout.origins!.rewardimage;
    fitPicture(panel, giftPicture(this.art, gift.sku, "small"), [gx - PICTURE_SIZE / 2, gy - PICTURE_SIZE / 2, PICTURE_SIZE, PICTURE_SIZE], 0);
    addRewardPicture(panel, this.art, group.reward, [rx, ry, PICTURE_SIZE, PICTURE_SIZE], 0);
    this.bars.push({ panel, leftMs: SHOWN_MS });
    this.place();
  }

  step(ms: number): void {
    if (this.bars.length === 0) return;
    for (const bar of this.bars) bar.leftMs -= ms;
    const ended = this.bars.filter((b) => b.leftMs <= 0);
    if (ended.length === 0) return;
    for (const bar of ended) bar.panel.root.remove();
    this.bars = this.bars.filter((b) => b.leftMs > 0);
    this.place();
  }

  private place(): void {
    this.bars.forEach(({ panel }, i) => {
      const [, y0, , y1] = panel.extent;
      this.attach(panel, [OFFSET_X, -i * (y1 - y0 - OVERLAP)]);
    });
  }
}
