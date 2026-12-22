import { SNOWFLAKES, SNOW_COLOR, isSnowing, newSnowflake, stepSnow } from "../game/snow.js";
import { ICON_DEPTH } from "./cityContext.js";
const TEXTURE = "snowflakes";
// The flakes are drawn from a few sizes between the smallest and the largest radius.
const RADII = [1, 1.4, 1.8, 2.2, 2.6, 3];
const CELL = 8;
const DEPTH = ICON_DEPTH + 3;
// Snow above the city while the option is on and the hour is right for it.
export class SnowView {
    constructor(city) {
        this.city = city;
        this.flakes = [];
        this.layer = null;
    }
    get isFalling() {
        return this.layer !== null;
    }
    // One 40 ms step.
    step() {
        const falls = this.city.preferences.options.snow && isSnowing(new Date(this.city.gameTime.now()));
        if (falls !== this.isFalling) {
            if (falls)
                this.start();
            else
                this.stop();
        }
        if (!this.layer)
            return;
        const [width, height] = this.city.manifest.background.size;
        stepSnow(this.flakes, width, height, Math.random);
        const bobs = this.layer.children.list;
        this.flakes.forEach((flake, i) => this.show(bobs[i], flake));
    }
    start() {
        this.drawTexture();
        const [width, height] = this.city.manifest.background.size;
        this.layer = this.city.add.blitter(0, 0, TEXTURE).setDepth(DEPTH);
        this.flakes = Array.from({ length: SNOWFLAKES }, () => newSnowflake(width, height, Math.random));
        for (let i = 0; i < this.flakes.length; i++)
            this.layer.create(0, 0);
    }
    stop() {
        this.layer?.destroy();
        this.layer = null;
        this.flakes = [];
    }
    // A replaced flake can have another size, so everything is set in every step.
    show(bob, { x, y, radius, alpha }) {
        const size = Math.round((radius - RADII[0]) / (RADII[1] - RADII[0]));
        bob.setFrame(String(size)).setPosition(x - CELL / 2, y - CELL / 2).setAlpha(alpha);
    }
    drawTexture() {
        if (this.city.textures.exists(TEXTURE))
            return;
        const texture = this.city.textures.createCanvas(TEXTURE, CELL * RADII.length, CELL);
        texture.context.fillStyle = `#${SNOW_COLOR.toString(16)}`;
        RADII.forEach((radius, i) => {
            texture.context.beginPath();
            texture.context.arc(CELL * i + CELL / 2, CELL / 2, radius, 0, Math.PI * 2);
            texture.context.fill();
            texture.add(String(i), 0, CELL * i, 0, CELL, CELL);
        });
        texture.refresh();
    }
}
//# sourceMappingURL=SnowView.js.map