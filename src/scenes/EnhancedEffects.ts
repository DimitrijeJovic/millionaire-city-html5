import { TILE } from "../game/geometry.js";
import { PageEffects } from "../ui/PageEffects.js";
import { SwfPanel } from "../ui/SwfPanel.js";
import { DOUBLE_RENT, EffectArt, INSTANT_BUILD, LANDING_DUST, contractCancelled, landUnlocked, landing } from "../ui/enhancedArt.js";
import { CityContext, ICON_DEPTH, ItemView } from "./cityContext.js";

// Width of the building's base in the drawings, px.
const DRAWN_BASE = 76;
const MAX_SCALE = 2;
const RESOLUTION = 2;
// Over the original effects, under the amounts that rise from a building.
const DEPTH = ICON_DEPTH + 1.5;

interface MapEffect {
  art: EffectArt;
  texture: Phaser.Textures.CanvasTexture;
  images: Phaser.GameObjects.Image[];
  seconds: number;
}

interface Landing {
  sprite: Phaser.GameObjects.Sprite;
  from: { x: number; y: number; scale: number };
  centre: [number, number];
  drawnScale: number;
  seconds: number;
}

// The animations that the original game does not have. All of them can be switched off in the Trainer.
export class EnhancedEffects {
  private onMap: MapEffect[] = [];
  private landings: Landing[] = [];
  private pageEffects: PageEffects | null = null;
  private serial = 0;

  constructor(private readonly city: CityContext) {}

  get running(): number {
    return this.onMap.length + this.landings.length;
  }

  private get enabled(): boolean {
    return this.city.preferences.options.enhancedEffects;
  }

  private get page(): PageEffects {
    const element = (id: string) => document.getElementById(id)!;
    this.pageEffects ??= new PageEffects({ effects: element("gift-layer"), behindPopups: element("rain-back"), overPopups: element("rain-front") });
    return this.pageEffects;
  }

  instantBuild(view: ItemView): void {
    this.playOn(view, INSTANT_BUILD);
  }

  doubleRent(view: ItemView): void {
    this.playOn(view, DOUBLE_RENT);
  }

  contractCancelled(view: ItemView, refundPercent: number): void {
    this.playOn(view, contractCancelled(refundPercent));
  }

  itemMoved(view: ItemView): void {
    if (!this.enabled) return;
    const { sprite } = view;
    this.landings.push({ sprite, from: { x: sprite.x, y: sprite.y, scale: sprite.scale }, centre: this.city.items.baseCentre(view),
      drawnScale: this.scaleFor(view), seconds: 0 });
    this.playOn(view, LANDING_DUST);
    this.step(0);
  }

  landUnlocked(plot: { x: number; y: number; w: number; h: number }): void {
    if (!this.enabled) return;
    const art = landUnlocked(plot.h / plot.w);
    this.play(art, plot.x + plot.w / 2, plot.y + plot.h / 2, plot.w / art.width);
  }

  goldExchanged(gold: number, coins: number): void {
    if (this.enabled) this.page.goldExchanged(gold, coins);
  }

  dayClaimed(day: HTMLElement, at: [number, number]): void {
    if (this.enabled) this.page.dayClaimed(day, at);
  }

  collectionCompleted(popup: SwfPanel): void {
    if (this.enabled) this.page.collectionCompleted(popup);
  }

  update(deltaMs: number): void {
    this.step(deltaMs / 1000);
    this.pageEffects?.update(deltaMs / 1000);
  }

  close(): void {
    for (const effect of this.onMap) this.remove(effect);
    this.onMap = [];
    for (const l of this.landings) this.place(l, 1);
    this.landings = [];
    this.pageEffects?.close();
    this.pageEffects = null;
  }

  private step(seconds: number): void {
    this.onMap = this.onMap.filter((effect) => {
      effect.seconds += seconds;
      if (effect.seconds < effect.art.seconds) {
        this.draw(effect);
        return true;
      }
      this.remove(effect);
      return false;
    });
    this.landings = this.landings.filter((l) => {
      l.seconds += seconds;
      // The building may have been sold or picked up again.
      if (!l.sprite.active) return false;
      const progress = Math.min(1, l.seconds / LANDING_DUST.seconds);
      this.place(l, progress);
      return progress < 1;
    });
  }

  private scaleFor(view: ItemView): number {
    return Math.min(MAX_SCALE, Math.max(1, (view.item.def.baseCols * TILE) / DRAWN_BASE));
  }

  private playOn(view: ItemView, art: EffectArt): void {
    if (this.enabled) this.play(art, ...this.city.items.baseCentre(view), this.scaleFor(view));
  }

  private play(art: EffectArt, x: number, y: number, scale: number): void {
    const effect = this.startedNow(art) ?? this.start(art);
    if (!effect) return;
    effect.images.push(this.city.add.image(x, y, effect.texture.key).setOrigin(art.anchor[0] / art.width, art.anchor[1] / art.height)
      .setScale(scale / RESOLUTION).setDepth(DEPTH));
  }

  // Many houses can be collected with one click; they show the same picture.
  private startedNow(art: EffectArt): MapEffect | undefined {
    return this.onMap.find((e) => e.art === art && e.seconds === 0);
  }

  private start(art: EffectArt): MapEffect | null {
    const texture = this.city.textures.createCanvas(`enhanced:${this.serial++}`, Math.ceil(art.width * RESOLUTION), Math.ceil(art.height * RESOLUTION));
    if (!texture) return null;
    const effect: MapEffect = { art, texture, images: [], seconds: 0 };
    this.onMap.push(effect);
    this.draw(effect);
    return effect;
  }

  private draw({ art, texture, seconds }: MapEffect): void {
    const ctx = texture.context;
    ctx.setTransform(RESOLUTION, 0, 0, RESOLUTION, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, art.width, art.height);
    art.draw(ctx, seconds / art.seconds);
    texture.refresh();
  }

  private remove({ images, texture }: MapEffect): void {
    for (const image of images) image.destroy();
    this.city.textures.remove(texture.key);
  }

  // The building is scaled about the middle of its base.
  private place({ sprite, from, centre: [x, y], drawnScale }: Landing, progress: number): void {
    if (!sprite.active) return;
    const { lift, scale } = landing(progress);
    sprite.setScale(from.scale * scale).setPosition(x + (from.x - x) * scale, y + (from.y - y) * scale - lift * drawnScale);
  }
}
