import { TILE } from "../game/geometry.js";
import { PageEffects } from "../ui/PageEffects.js";
import { DOUBLE_RENT, INSTANT_BUILD, LANDING_DUST, contractCancelled, landUnlocked, landing } from "../ui/enhancedArt.js";
import { ICON_DEPTH } from "./cityContext.js";
// Width of the building's base in the drawings, px.
const DRAWN_BASE = 76;
const MAX_SCALE = 2;
const RESOLUTION = 2;
// Over the original effects, under the amounts that rise from a building.
const DEPTH = ICON_DEPTH + 1.5;
// The animations that the original game does not have. All of them can be switched off in the Trainer.
export class EnhancedEffects {
    constructor(city) {
        this.city = city;
        this.onMap = [];
        this.landings = [];
        this.pageEffects = null;
        this.serial = 0;
    }
    get running() {
        return this.onMap.length + this.landings.length;
    }
    get enabled() {
        return this.city.preferences.options.enhancedEffects;
    }
    get page() {
        const element = (id) => document.getElementById(id);
        this.pageEffects ?? (this.pageEffects = new PageEffects({ effects: element("gift-layer"), behindPopups: element("rain-back"), overPopups: element("rain-front") }));
        return this.pageEffects;
    }
    instantBuild(view) {
        this.playOn(view, INSTANT_BUILD);
    }
    doubleRent(view) {
        this.playOn(view, DOUBLE_RENT);
    }
    contractCancelled(view, refundPercent) {
        this.playOn(view, contractCancelled(refundPercent));
    }
    itemMoved(view) {
        if (!this.enabled)
            return;
        const { sprite } = view;
        this.landings.push({ sprite, from: { x: sprite.x, y: sprite.y, scale: sprite.scale }, centre: this.city.items.baseCentre(view),
            drawnScale: this.scaleFor(view), seconds: 0 });
        this.playOn(view, LANDING_DUST);
        this.step(0);
    }
    landUnlocked(plot) {
        if (!this.enabled)
            return;
        const art = landUnlocked(plot.h / plot.w);
        this.play(art, plot.x + plot.w / 2, plot.y + plot.h / 2, plot.w / art.width);
    }
    goldExchanged(gold, coins) {
        if (this.enabled)
            this.page.goldExchanged(gold, coins);
    }
    dayClaimed(day, at) {
        if (this.enabled)
            this.page.dayClaimed(day, at);
    }
    collectionCompleted(popup) {
        if (this.enabled)
            this.page.collectionCompleted(popup);
    }
    update(deltaMs) {
        this.step(deltaMs / 1000);
        this.pageEffects?.update(deltaMs / 1000);
    }
    close() {
        for (const effect of this.onMap)
            this.remove(effect);
        this.onMap = [];
        for (const l of this.landings)
            this.place(l, 1);
        this.landings = [];
        this.pageEffects?.close();
        this.pageEffects = null;
    }
    step(seconds) {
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
            if (!l.sprite.active)
                return false;
            const progress = Math.min(1, l.seconds / LANDING_DUST.seconds);
            this.place(l, progress);
            return progress < 1;
        });
    }
    scaleFor(view) {
        return Math.min(MAX_SCALE, Math.max(1, (view.item.def.baseCols * TILE) / DRAWN_BASE));
    }
    playOn(view, art) {
        if (this.enabled)
            this.play(art, ...this.city.items.baseCentre(view), this.scaleFor(view));
    }
    play(art, x, y, scale) {
        const effect = this.startedNow(art) ?? this.start(art);
        if (!effect)
            return;
        effect.images.push(this.city.add.image(x, y, effect.texture.key).setOrigin(art.anchor[0] / art.width, art.anchor[1] / art.height)
            .setScale(scale / RESOLUTION).setDepth(DEPTH));
    }
    // Many houses can be collected with one click; they show the same picture.
    startedNow(art) {
        return this.onMap.find((e) => e.art === art && e.seconds === 0);
    }
    start(art) {
        const texture = this.city.textures.createCanvas(`enhanced:${this.serial++}`, Math.ceil(art.width * RESOLUTION), Math.ceil(art.height * RESOLUTION));
        if (!texture)
            return null;
        const effect = { art, texture, images: [], seconds: 0 };
        this.onMap.push(effect);
        this.draw(effect);
        return effect;
    }
    draw({ art, texture, seconds }) {
        const ctx = texture.context;
        ctx.setTransform(RESOLUTION, 0, 0, RESOLUTION, 0, 0);
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, art.width, art.height);
        art.draw(ctx, seconds / art.seconds);
        texture.refresh();
    }
    remove({ images, texture }) {
        for (const image of images)
            image.destroy();
        this.city.textures.remove(texture.key);
    }
    // The building is scaled about the middle of its base.
    place({ sprite, from, centre: [x, y], drawnScale }, progress) {
        if (!sprite.active)
            return;
        const { lift, scale } = landing(progress);
        sprite.setScale(from.scale * scale).setPosition(x + (from.x - x) * scale, y + (from.y - y) * scale - lift * drawnScale);
    }
}
//# sourceMappingURL=EnhancedEffects.js.map