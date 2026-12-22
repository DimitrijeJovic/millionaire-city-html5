import { MapInfoData, MapInfoKind, mapInfoAnchor, mapInfoView } from "../game/mapInfo.js";
import { TextLookup } from "../game/textFormat.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";

// DCFillBar.MIN_WIDTH, in the bar clip's own units.
const BAR_MIN_WIDTH = 1;
const BAR_GLOSS = "FillBar/#123";
const RED = "#ff0000";

function symbolOf(kind: MapInfoKind, side: "left" | "right"): string {
  if (kind === "disconnected") return `popup_info_house_${side}_empty`;
  return kind === "decoration" ? `popup_info_decorations_${side}` : `popup_info_${kind}_${side}`;
}

export interface ScreenRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// The info box of an item on the map. InfoBox.show tweens the box from scale 0.2 and alpha 0 in 0.35 s
// (Back.easeOut); close tweens back in 0.25 s. The tween lengths live in game.css (.map-info).
export class MapInfoBox {
  private panel: SwfPanel | null = null;
  private bar: HTMLElement | null = null;
  private key = "";

  constructor(private readonly host: HTMLElement, private readonly layouts: Record<string, PanelLayout>, private readonly ui: UiFrames,
    private readonly text: TextLookup) {}

  get visible(): boolean {
    return this.panel !== null;
  }

  show(d: MapInfoData, item: ScreenRect): void {
    const right = this.layouts[symbolOf(d.kind, "right")];
    const width = Math.max(...Object.values(right.layers).map((l) => l.x + l.w));
    const at = mapInfoAnchor(item, width, window.innerWidth);
    const key = symbolOf(d.kind, at.side);
    if (this.key !== key) {
      this.remove();
      this.build(key);
    }
    const p = this.panel!;
    p.root.style.left = `${at.x + p.minX}px`;
    p.root.style.top = `${at.y + p.minY}px`;
    this.update(d);
    requestAnimationFrame(() => p.root.classList.add("open"));
  }

  update(d: MapInfoData): void {
    const p = this.panel;
    if (!p) return;
    const view = mapInfoView(d, this.text);
    for (const [path, value] of Object.entries(view.texts)) p.setText(path, value, path !== "Text");
    if (view.redPrefix) {
      const red = document.createElement("span");
      red.style.color = RED;
      red.textContent = view.redPrefix;
      p.textElement("Text")?.prepend(red);
    }
    for (const f of p.layout.text_fields) {
      const el = p.textElement(f.path);
      if (el) el.style.color = view.colors[f.path] ?? f.color;
    }
    const bar = p.layout.layers["FillBar/bar"];
    const size = p.layout.bounds["FillBar/bar_size"];
    if (this.bar && bar && size) {
      // The bar clip is 1 unit wide at rest; its scale on the stage is bar.w / BAR_MIN_WIDTH units per pixel.
      const unit = bar.w / BAR_MIN_WIDTH;
      const full = size[2] / unit;
      const w = (BAR_MIN_WIDTH + view.fill * (full - BAR_MIN_WIDTH)) * unit;
      this.bar.style.transform = `scaleX(${w / bar.w})`;
    }
  }

  hide(): void {
    const el = this.panel?.root;
    if (!el) return;
    this.panel = null;
    this.bar = null;
    this.key = "";
    el.classList.remove("open");
    el.classList.add("closing");
    window.setTimeout(() => el.remove(), 250);
  }

  private build(key: string): void {
    const layout = this.layouts[key];
    const p = new SwfPanel(layout, this.ui);
    p.root.classList.add("map-info");
    p.root.style.transformOrigin = `${-p.minX}px ${-p.minY}px`;
    const bar = layout.layers["FillBar/bar"];
    const frame = p.layer("FillBar");
    if (bar && frame) {
      this.bar = this.layerElement(p, bar);
      this.bar.classList.add("map-info-bar");
      frame.after(this.bar);
      const gloss = layout.layers[BAR_GLOSS];
      if (gloss) this.bar.after(this.layerElement(p, gloss));
    }
    this.host.append(p.root);
    this.panel = p;
    this.key = key;
  }

  private layerElement(p: SwfPanel, layer: PanelLayout["layers"][string]): HTMLElement {
    const el = document.createElement("div");
    el.className = "swf-layer";
    this.ui.apply(el, layer.frame);
    el.style.left = `${layer.x - p.minX}px`;
    el.style.top = `${layer.y - p.minY}px`;
    return el;
  }

  private remove(): void {
    this.panel?.root.remove();
    this.panel = null;
    this.bar = null;
    this.key = "";
  }
}
