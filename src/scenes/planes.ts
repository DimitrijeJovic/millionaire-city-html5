import { Box } from "../audio/planeSound.js";
import { FlagWave, stripColumns } from "../game/flag.js";
import { PanelLayout } from "../ui/SwfPanel.js";

// A plane crossing the map (Plane). Both kinds advance once per 40 ms logic step.
export interface FlyingPlane {
  readonly position: { x: number; y: number };
  readonly flagOffsets: readonly number[] | null;
  // The part of the map it covers now.
  readonly box: Box;
  // False once the plane has left; it must then be destroyed.
  step(viewLeft: number): boolean;
  destroy(): void;
}

export interface BannerPlaneArt {
  layout: PanelLayout;
  texture: string;
}

const PLANE_SPEED = 5;
// UI atlases hold the art at 2x; the flag bitmap is drawn at the same resolution.
const ART_SCALE = 2;
const FLAG_TEXTURE = "plane_flag";
const FLAG_OFFSET_X = -20;

// plain, plane_02 and plane_03 (plain.swf): the plane enters at the right edge of the view and pulls a flag with the
// name of the city.
export class BannerPlane implements FlyingPlane {
  private readonly container: Phaser.GameObjects.Container;
  private readonly wave = new FlagWave();
  private readonly strips: Phaser.GameObjects.Image[] = [];
  private readonly width: number;
  private flagY = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly art: BannerPlaneArt, text: string, x: number, y: number, depth: number) {
    const { layout, texture } = art;
    this.container = scene.add.container(x, y).setDepth(depth);
    for (const name of layout.order) {
      if (name === "Tail") continue;
      const l = layout.layers[name];
      this.container.add(scene.add.image(l.x, l.y, texture, l.frame).setOrigin(0, 0).setScale(1 / ART_SCALE));
    }
    this.addFlag(text);
    this.width = Math.max(...Object.values(layout.layers).map((l) => l.x + l.w), ...this.strips.map((i) => i.x + i.displayWidth));
  }

  get position() {
    return this.container;
  }

  get box(): Box {
    const parts = Object.values(this.art.layout.layers);
    const left = Math.min(...parts.map((l) => l.x)), top = Math.min(...parts.map((l) => l.y));
    return { x: this.container.x + left, y: this.container.y + top, w: this.width - left, h: Math.max(...parts.map((l) => l.y + l.h)) - top };
  }

  get flagOffsets() {
    return this.strips.length ? this.wave.ys : null;
  }

  step(viewLeft: number): boolean {
    this.container.x -= PLANE_SPEED;
    this.wave.update(40);
    for (const img of this.strips) img.y = this.flagY + this.wave.ys[img.getData("strip") as number];
    return this.container.x >= viewLeft - this.width;
  }

  destroy(): void {
    this.container.destroy();
    if (this.scene.textures.exists(FLAG_TEXTURE)) this.scene.textures.remove(FLAG_TEXTURE);
  }

  // Plane.start: the Tail clip, with the name in its Caption, is drawn into a bitmap of the clip's size and replaced
  // by a Flag at (tail.x - 20, tail.y); the clip itself is hidden.
  private addFlag(text: string): void {
    const { scene } = this;
    const { layout, texture } = this.art;
    const tail = layout.layers.Tail;
    const at = layout.origins?.Tail;
    if (!tail || !at) return;
    const S = ART_SCALE;
    const w = Math.ceil(tail.w);
    const h = Math.ceil(tail.h);
    const rt = scene.make.renderTexture({ width: w * S, height: h * S }, false);
    const art = scene.make.image({ key: texture, frame: tail.frame }, false).setOrigin(0, 0);
    rt.draw(art, (tail.x - at[0]) * S, (tail.y - at[1]) * S);
    art.destroy();
    for (const f of layout.text_fields) {
      if (f.layer !== "Tail") continue;
      const label = scene.make.text({ text, style: { fontFamily: `"${f.font}"`, fontSize: `${f.size_px * S}px`, color: f.color } }, false).setOrigin(0.5);
      rt.draw(label, (f.box_px[0] + f.box_px[2] / 2 - at[0]) * S, (f.box_px[1] + f.box_px[3] / 2 - at[1]) * S);
      label.destroy();
    }
    if (scene.textures.exists(FLAG_TEXTURE)) scene.textures.remove(FLAG_TEXTURE);
    rt.saveTexture(FLAG_TEXTURE);
    // A saved RenderTexture keeps its texture when the game object is destroyed.
    rt.destroy();
    this.flagY = at[1];
    for (let i = 0; i < this.wave.strips; i++) {
      const [c0, c1] = stripColumns(i, this.wave.strips, w);
      if (c1 <= c0) continue;
      const img = scene.add.image(at[0] + FLAG_OFFSET_X + w / 8, at[1], FLAG_TEXTURE).setOrigin(0, 0).setScale(1 / S)
        .setCrop(c0 * S, 0, (c1 - c0) * S, h * S);
      img.setData("strip", i);
      this.container.add(img);
      this.strips.push(img);
    }
  }
}

type Matrix = [number, number, number, number, number, number];
type Outline = Array<[number, number]>;

export interface AirShowTimeline {
  tail: number;
  tail_fields: PanelLayout["text_fields"];
  // Pixels of the art per pixel of the clip, by part.
  scales: Record<string, number>;
  // Corners of every mask at the start and the end of its morph.
  masks: Record<string, [Outline, Outline]>;
  timeline: Array<Array<{ part: number; frame: number; at: Matrix; alpha: number; mask?: [number, number] }>>;
}

interface Slot {
  image: Phaser.GameObjects.Image;
  cover: Phaser.GameObjects.Graphics | null;
  mask: Phaser.Display.Masks.GeometryMask | null;
}

// Plane.start with plane_04.
const AIR_SHOW_X = 1528;
const AIR_SHOW_Y = 933;

// plane_04 (plane_show.swf): five planes that leave smoke trails, played once at a fixed place of the map. Every frame
// places the clip's pictures again; a trail is uncovered by a moving mask.
export class AirShow implements FlyingPlane {
  readonly position = { x: AIR_SHOW_X, y: AIR_SHOW_Y };
  readonly flagOffsets = null;
  private readonly slots: Slot[] = [];
  private readonly caption: Phaser.GameObjects.Text | null = null;
  private frame = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly show: AirShowTimeline, private readonly texture: string, text: string,
    private readonly depth: number) {
    const field = show.tail_fields[0];
    if (field) {
      this.caption = scene.add.text(0, 0, text, { fontFamily: `"${field.font}"`, fontSize: `${field.size_px}px`, color: field.color,
        stroke: "#003964", strokeThickness: 4, letterSpacing: 3 }).setOrigin(0, 0.5).setDepth(depth + 1);
    }
    this.draw();
  }

  get box(): Box {
    const parts = this.slots.filter((s) => s.image.visible).map((s) => s.image.getBounds());
    if (!parts.length) return { x: AIR_SHOW_X, y: AIR_SHOW_Y, w: 0, h: 0 };
    const x = Math.min(...parts.map((b) => b.left)), y = Math.min(...parts.map((b) => b.top));
    return { x, y, w: Math.max(...parts.map((b) => b.right)) - x, h: Math.max(...parts.map((b) => b.bottom)) - y };
  }

  step(): boolean {
    this.frame++;
    if (this.frame >= this.show.timeline.length) return false;
    this.draw();
    return true;
  }

  destroy(): void {
    for (const { image, cover, mask } of this.slots) {
      image.clearMask();
      mask?.destroy();
      cover?.destroy();
      image.destroy();
    }
    this.slots.length = 0;
    this.caption?.destroy();
  }

  private draw(): void {
    const placed = this.show.timeline[this.frame];
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      const slot = this.slots[i] ?? this.addSlot(i);
      const [a, b, c, d, x, y] = p.at;
      const scaleX = Math.hypot(a, b);
      const art = this.show.scales[p.part];
      slot.image.setVisible(true).setFrame(`${p.part}/${p.frame}`).setAlpha(p.alpha).setPosition(AIR_SHOW_X + x, AIR_SHOW_Y + y)
        .setRotation(Math.atan2(b, a)).setScale(scaleX / art, (a * d - b * c) / scaleX / art);
      if (p.mask) this.cover(slot, p.mask[0], p.mask[1]);
      else if (slot.image.mask) slot.image.clearMask();
      if (p.part === this.show.tail) this.placeCaption(x, y);
    }
    for (let i = placed.length; i < this.slots.length; i++) this.slots[i].image.setVisible(false);
  }

  private addSlot(index: number): Slot {
    const image = this.scene.add.image(0, 0, this.texture).setDepth(this.depth + index / 1000);
    const slot: Slot = { image, cover: null, mask: null };
    this.slots.push(slot);
    return slot;
  }

  private placeCaption(x: number, y: number): void {
    const [fx, fy, , h] = this.show.tail_fields[0]?.box_px ?? [0, 0, 0, 0];
    this.caption?.setPosition(AIR_SHOW_X + x + fx, AIR_SHOW_Y + y + fy + h / 2);
  }

  private cover(slot: Slot, id: number, ratio: number): void {
    slot.cover ??= this.scene.make.graphics({}, false);
    slot.mask ??= slot.cover.createGeometryMask();
    const [start, end] = this.show.masks[id];
    const g = slot.cover.clear().fillStyle(0xffffff).beginPath();
    for (let i = 0; i < start.length; i++) {
      const x = AIR_SHOW_X + start[i][0] + (end[i][0] - start[i][0]) * ratio;
      const y = AIR_SHOW_Y + start[i][1] + (end[i][1] - start[i][1]) * ratio;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath().fillPath();
    if (slot.image.mask !== slot.mask) slot.image.setMask(slot.mask);
  }
}
