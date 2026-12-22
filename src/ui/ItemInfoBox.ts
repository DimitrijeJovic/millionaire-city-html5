import { ItemDefinition } from "../game/definitions.js";
import { TextLookup } from "../game/textFormat.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";
import { shopInfoSymbol, shopInfoTexts } from "./shopInfo.js";

// ItemContent.TOOLTIP_DELAY.
const TOOLTIP_DELAY_MS = 200;

// The box that describes an item (ShopMenuInfoHouse, Commerce, Deco, Wonder) while the mouse is over its picture.
export class ItemInfoBox {
  private box: HTMLElement | null = null;
  private timer = 0;

  constructor(private readonly host: HTMLElement, private readonly layouts: Record<string, PanelLayout>, private readonly ui: UiFrames,
    private readonly text: TextLookup) {}

  attach(el: HTMLElement, def: ItemDefinition): void {
    el.addEventListener("pointerenter", () => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.show(def, el), TOOLTIP_DELAY_MS);
    });
    el.addEventListener("pointerleave", () => this.hide());
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.box?.remove();
    this.box = null;
  }

  // ItemContentUnlocked.showInfoBox: anchored 15 px inside the item box's right edge at its vertical centre;
  // InfoBox.show uses the _right box unless it would leave the stage, then the _left box shifted back by the box
  // width - 20.
  private show(def: ItemDefinition, itemEl: HTMLElement): void {
    this.hide();
    const symbol = shopInfoSymbol(def);
    const right = symbol ? this.layouts[symbol + "right"] : undefined;
    if (!symbol || !right) return;
    const base = this.host.getBoundingClientRect();
    const r = [itemEl, ...Array.from(itemEl.children)].map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
      .reduce((acc, b) => ({ l: Math.min(acc.l, b.left), t: Math.min(acc.t, b.top), r: Math.max(acc.r, b.right), b: Math.max(acc.b, b.bottom) }),
        { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity });
    const x = r.r - 15;
    const y = (r.t + r.b) / 2;
    const rightWidth = Math.max(...Object.values(right.layers).map((l) => l.x + l.w));
    const useLeft = x + rightWidth > window.innerWidth;
    const p = new SwfPanel(useLeft ? this.layouts[symbol + "left"] : right, this.ui);
    for (const [path, value] of Object.entries(shopInfoTexts(def, this.text))) p.setText(path, value, true);
    const ax = useLeft ? x - (r.r - r.l - 20) : x;
    p.root.style.left = `${ax - base.left + p.minX}px`;
    p.root.style.top = `${y - base.top + p.minY}px`;
    p.root.classList.add("shop-info");
    this.host.append(p.root);
    this.box = p.root;
  }
}
