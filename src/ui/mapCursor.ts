import { PanelLayout } from "./SwfPanel.js";

export interface AtlasImage {
  image: CanvasImageSource;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type MapCursor = "headquarters" | "instantBuild" | "gift" | "shopGift" | "buy";

// StateOnConstructionOwner.doDoMouseOver: the Instant Build cursor over a site that can be sped up;
// StateOnHeadQuarter.doDoMouseOver: the headquarters cursor, in every role; StateOnRent.doDoMouseOver in
// MODE_COLLECTIBLE: the gift cursors; StateOnIA.doDoMouseOver: the buy cursor over a building for sale. All only with the
// select tool.
export function hoverCursor(over: { kind: string; canInstantBuild: boolean; hasGift: boolean; isForSale?: boolean } | null, selecting: boolean): MapCursor | null {
  if (!over || !selecting) return null;
  if (over.kind === "headquarters") return "headquarters";
  if (over.isForSale) return "buy";
  if (over.hasGift) return over.kind === "commerce" ? "shopGift" : "gift";
  return over.canInstantBuild ? "instantBuild" : null;
}

// Atlas pages are rendered at 2x.
const ATLAS_SCALE = 2;

// A CSS cursor drawn from an exported cursor clip (Cursor.mCursorsCollection); the clip's registration point is the
// hotspot. The original hides the system cursor and moves the clip with the mouse, which a CSS cursor does by itself.
export function cursorFromClip(layout: PanelLayout | undefined, frameOf: (frame: string) => AtlasImage | null): string | null {
  const layers = layout?.order.map((name) => layout.layers[name]) ?? [];
  if (layers.length === 0) return null;
  const left = Math.min(...layers.map((l) => l.x));
  const top = Math.min(...layers.map((l) => l.y));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(Math.max(...layers.map((l) => l.x + l.w)) - left);
  canvas.height = Math.ceil(Math.max(...layers.map((l) => l.y + l.h)) - top);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  for (const layer of layers) {
    const art = frameOf(layer.frame);
    if (art) ctx.drawImage(art.image, art.x, art.y, art.w, art.h, layer.x - left, layer.y - top, art.w / ATLAS_SCALE, art.h / ATLAS_SCALE);
  }
  return `url(${canvas.toDataURL()}) ${Math.max(0, Math.round(-left))} ${Math.max(0, Math.round(-top))}, pointer`;
}
