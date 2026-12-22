import { frameAt } from "../game/animation.js";
import { CityContext, ICON_DEPTH } from "./cityContext.js";

interface Effect {
  sprite: Phaser.GameObjects.Sprite;
  key: string;
  started: number;
  label?: Phaser.GameObjects.Text;
}

export const FX_HOUSE_INCOME = "houses_info.Event_Income_anim_ok";
export const FX_SHOP_CUSTOMER = "common.Event_common";
export const FX_TERRAIN = "houses_info.Event_terraint_anim_ok";
export const FX_TERRAIN_DESTROY = "houses_info.Event_terraint_destroy_anim_ok";
export const FX_BUILD_READY = "houses_info.Event_Contract_anim";
export const FX_BUILD_DONE = "houses_info.Event_Contract_anim_ok";
export const FX_VISIT_UPGRADE = "upgrades.Event_upgrade";
export const FX_CONNECTED = "houses_info.Event_Start_Income";
export const FX_DOUBLE_RENT = "houses_info.Duplicate";
export const FX_HOUSE_GIFT = "gift_event.Event";
export const FX_SHOP_GIFT = "gift_event.Event_commerce";
export const FX_GIFT_OPENED = "collectables.new_gift_001";
export const FX_BUILDING_BOUGHT = "houses_info.Event_Contract_Broken_anim_ok";
export const FX_HQ_SKIN = "houses_info.Event_Contract_anim_ok_superupgrade";

// Clips and rising texts above the map that disappear by themselves.
export class EffectsLayer {
  running: Effect[] = [];

  constructor(private readonly city: CityContext) {}

  // The label, if any, disappears with the effect.
  play(key: string, x: number, y: number, label?: Phaser.GameObjects.Text): void {
    const fx = this.city.manifest.fx[key];
    if (!fx) {
      label?.destroy();
      return;
    }
    const sprite = this.city.add.sprite(x, y, "fx", `${key}/0`).setScale(1 / fx.art_scale).setDepth(ICON_DEPTH + 1);
    this.running.push({ sprite, key, started: this.city.clock.simulatedMs, label });
  }

  update(t: number): void {
    this.running = this.running.filter((e) => {
      const fx = this.city.manifest.fx[e.key];
      const age = t - e.started;
      if (age >= (fx.frames * 1000) / fx.fps) {
        e.sprite.destroy();
        e.label?.destroy();
        return false;
      }
      e.sprite.setFrame(`${e.key}/${frameAt({ frames: fx.frames, fps: fx.fps, loop: false }, age)}`);
      return true;
    });
  }

  // PointsAnimation: what a click paid or cost rises from the item.
  floatText(x: number, y: number, label: string): void {
    const text = this.city.add.text(x, y - 20, label, {
      fontFamily: '"Challenge Bold LET"', fontSize: "20px", color: "#ffffff", stroke: "#0e2600", strokeThickness: 4,
    }).setOrigin(0.5, 1).setDepth(ICON_DEPTH + 2);
    this.city.tweens.add({ targets: text, y: text.y - 40, alpha: 0, duration: 1200, onComplete: () => text.destroy() });
  }
}
