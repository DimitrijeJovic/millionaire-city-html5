import { TextLookup, convertNumberToString } from "../game/textFormat.js";
import { RivalMarket, SELL_BAR_TIME_MS } from "../game/rivals.js";
import { ContractBar } from "../ui/ContractBar.js";
import { PanelLayout } from "../ui/SwfPanel.js";

export interface RivalSite {
  sid: number;
  // World position of the base, px.
  x: number;
  y: number;
  w: number;
  h: number;
  // Where bars are attached, from the bottom left corner of the base.
  bar: [number, number];
}

export interface RivalsDeps {
  scene: Phaser.Scene;
  market: RivalMarket;
  // Layouts of the "starter" atlas.
  layouts: Record<string, PanelLayout>;
  text: TextLookup;
  depth: number;
  // The clip over a building that waits for the finishing click.
  readyClip: { name: string; frames: number; fps: number; scale: number };
  now(): number;
  confirm(price: number, accept: () => void): void;
  // Runs `proceed` when the price can be paid.
  withCoins(price: number, proceed: () => void): void;
  changed(): void;
  bought(sid: number, price: number): void;
}

type MarkKind = "sign" | "bar" | "ready";

interface Mark {
  site: RivalSite;
  kind: MarkKind;
  sign: Phaser.GameObjects.Container | null;
  bar: ContractBar | null;
  ready: Phaser.GameObjects.Sprite | null;
}

// Atlas pages are rendered at 2x.
const ATLAS_SCALE = 2;
const MIN_FONT_SIZE = 10;
const PRICE_DIGITS = 6;

// StateOnIA: the "for sale" signs of the rival's buildings, the bar while one is being bought and the click that ends it.
export class RivalsController {
  private readonly marks = new Map<number, Mark>();

  constructor(private readonly d: RivalsDeps) {}

  add(site: RivalSite): void {
    const mark: Mark = { site, kind: "sign", sign: null, bar: null, ready: null };
    this.marks.set(site.sid, mark);
    this.show(mark, this.kindOf(site.sid, this.d.now()));
  }

  remove(sid: number): void {
    const mark = this.marks.get(sid);
    if (mark) this.clear(mark);
    this.marks.delete(sid);
  }

  isForSale(sid: number): boolean {
    return this.marks.get(sid)?.kind === "sign";
  }

  click(sid: number): void {
    const mark = this.marks.get(sid);
    const price = this.d.market.price(sid);
    if (!mark || price === null) return;
    if (mark.kind === "sign") this.d.confirm(price, () => this.d.withCoins(price, () => this.start(mark)));
    else if (mark.kind === "ready") this.d.withCoins(price, () => this.finish(sid, price));
  }

  update(simulatedMs: number): void {
    if (this.marks.size === 0) return;
    const now = this.d.now();
    for (const mark of this.marks.values()) {
      const kind = this.kindOf(mark.site.sid, now);
      if (kind !== mark.kind) this.show(mark, kind);
      mark.bar?.update({ kind: "sell", periodMs: SELL_BAR_TIME_MS, elapsedMs: SELL_BAR_TIME_MS - (this.d.market.purchaseLeftMs(mark.site.sid, now) ?? 0) });
      const { name, frames, fps } = this.d.readyClip;
      mark.ready?.setFrame(`${name}/${Math.floor((simulatedMs * fps) / 1000) % frames}`);
    }
  }

  private start(mark: Mark): void {
    if (!this.d.market.startPurchase(mark.site.sid, this.d.now())) return;
    this.show(mark, "bar");
    this.d.changed();
  }

  private finish(sid: number, price: number): void {
    if (this.d.market.finishPurchase(sid, this.d.now()) !== null) return;
    this.remove(sid);
    this.d.bought(sid, price);
  }

  private kindOf(sid: number, now: number): MarkKind {
    const left = this.d.market.purchaseLeftMs(sid, now);
    if (left === null) return "sign";
    return left > 0 ? "bar" : "ready";
  }

  private show(mark: Mark, kind: MarkKind): void {
    this.clear(mark);
    mark.kind = kind;
    const { site } = mark;
    const { scene, layouts, depth, readyClip } = this.d;
    if (kind === "sign") mark.sign = this.sign(site);
    else if (kind === "bar") mark.bar = new ContractBar(scene, layouts, "sell", [site.x + site.bar[0], site.y + site.h + site.bar[1]], site.w, depth);
    else mark.ready = scene.add.sprite(site.x + site.w / 2, site.y + site.h / 2, "fx", `${readyClip.name}/0`).setScale(readyClip.scale).setDepth(depth);
  }

  private clear(mark: Mark): void {
    mark.sign?.destroy();
    mark.bar?.destroy();
    mark.ready?.destroy();
    mark.sign = mark.bar = mark.ready = null;
  }

  private sign(site: RivalSite): Phaser.GameObjects.Container {
    const { scene, layouts, text, depth, market } = this.d;
    const layout = layouts.for_sale;
    const pictures = layout.order.map((name) => {
      const l = layout.layers[name];
      return scene.add.image(l.x, l.y, "starter", l.frame).setOrigin(0, 0).setScale(1 / ATLAS_SCALE);
    });
    const labels: Record<string, string> = { TopText: text("TID_PANEL_FOR_SALE", "FOR SALE"),
      prize: text("TID_COIN_SYMBOL", "$") + convertNumberToString(market.price(site.sid) ?? 0, "thousand", PRICE_DIGITS) };
    const texts = layout.text_fields.map((f) => {
      const [x, y, w, h] = f.box_px;
      const label = scene.add.text(x + w / 2, y + h / 2, labels[f.path] ?? "", { fontFamily: `"${f.font}"`, fontSize: `${f.size_px}px`, color: f.color })
        .setOrigin(0.5).setResolution(ATLAS_SCALE);
      for (let size = f.size_px; label.width > w && size > MIN_FONT_SIZE; size--) label.setFontSize(size - 1);
      return label;
    });
    return scene.add.container(site.x + site.w / 2, site.y + site.h, [...pictures, ...texts]).setDepth(depth);
  }
}
