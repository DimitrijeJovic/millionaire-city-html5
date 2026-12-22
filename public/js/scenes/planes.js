import { FlagWave, stripColumns } from "../game/flag.js";
const PLANE_SPEED = 5;
// UI atlases hold the art at 2x; the flag bitmap is drawn at the same resolution.
const ART_SCALE = 2;
const FLAG_TEXTURE = "plane_flag";
const FLAG_OFFSET_X = -20;
// plain, plane_02 and plane_03 (plain.swf): the plane enters at the right edge of the view and pulls a flag with the
// name of the city.
export class BannerPlane {
    constructor(scene, art, text, x, y, depth) {
        this.scene = scene;
        this.art = art;
        this.wave = new FlagWave();
        this.strips = [];
        this.flagY = 0;
        const { layout, texture } = art;
        this.container = scene.add.container(x, y).setDepth(depth);
        for (const name of layout.order) {
            if (name === "Tail")
                continue;
            const l = layout.layers[name];
            this.container.add(scene.add.image(l.x, l.y, texture, l.frame).setOrigin(0, 0).setScale(1 / ART_SCALE));
        }
        this.addFlag(text);
        this.width = Math.max(...Object.values(layout.layers).map((l) => l.x + l.w), ...this.strips.map((i) => i.x + i.displayWidth));
    }
    get position() {
        return this.container;
    }
    get box() {
        const parts = Object.values(this.art.layout.layers);
        const left = Math.min(...parts.map((l) => l.x)), top = Math.min(...parts.map((l) => l.y));
        return { x: this.container.x + left, y: this.container.y + top, w: this.width - left, h: Math.max(...parts.map((l) => l.y + l.h)) - top };
    }
    get flagOffsets() {
        return this.strips.length ? this.wave.ys : null;
    }
    step(viewLeft) {
        this.container.x -= PLANE_SPEED;
        this.wave.update(40);
        for (const img of this.strips)
            img.y = this.flagY + this.wave.ys[img.getData("strip")];
        return this.container.x >= viewLeft - this.width;
    }
    destroy() {
        this.container.destroy();
        if (this.scene.textures.exists(FLAG_TEXTURE))
            this.scene.textures.remove(FLAG_TEXTURE);
    }
    // Plane.start: the Tail clip, with the name in its Caption, is drawn into a bitmap of the clip's size and replaced
    // by a Flag at (tail.x - 20, tail.y); the clip itself is hidden.
    addFlag(text) {
        const { scene } = this;
        const { layout, texture } = this.art;
        const tail = layout.layers.Tail;
        const at = layout.origins?.Tail;
        if (!tail || !at)
            return;
        const S = ART_SCALE;
        const w = Math.ceil(tail.w);
        const h = Math.ceil(tail.h);
        const rt = scene.make.renderTexture({ width: w * S, height: h * S }, false);
        const art = scene.make.image({ key: texture, frame: tail.frame }, false).setOrigin(0, 0);
        rt.draw(art, (tail.x - at[0]) * S, (tail.y - at[1]) * S);
        art.destroy();
        for (const f of layout.text_fields) {
            if (f.layer !== "Tail")
                continue;
            const label = scene.make.text({ text, style: { fontFamily: `"${f.font}"`, fontSize: `${f.size_px * S}px`, color: f.color } }, false).setOrigin(0.5);
            rt.draw(label, (f.box_px[0] + f.box_px[2] / 2 - at[0]) * S, (f.box_px[1] + f.box_px[3] / 2 - at[1]) * S);
            label.destroy();
        }
        if (scene.textures.exists(FLAG_TEXTURE))
            scene.textures.remove(FLAG_TEXTURE);
        rt.saveTexture(FLAG_TEXTURE);
        // A saved RenderTexture keeps its texture when the game object is destroyed.
        rt.destroy();
        this.flagY = at[1];
        for (let i = 0; i < this.wave.strips; i++) {
            const [c0, c1] = stripColumns(i, this.wave.strips, w);
            if (c1 <= c0)
                continue;
            const img = scene.add.image(at[0] + FLAG_OFFSET_X + w / 8, at[1], FLAG_TEXTURE).setOrigin(0, 0).setScale(1 / S)
                .setCrop(c0 * S, 0, (c1 - c0) * S, h * S);
            img.setData("strip", i);
            this.container.add(img);
            this.strips.push(img);
        }
    }
}
// Plane.start with plane_04.
const AIR_SHOW_X = 1528;
const AIR_SHOW_Y = 933;
// plane_04 (plane_show.swf): five planes that leave smoke trails, played once at a fixed place of the map. Every frame
// places the clip's pictures again; a trail is uncovered by a moving mask.
export class AirShow {
    constructor(scene, show, texture, text, depth) {
        this.scene = scene;
        this.show = show;
        this.texture = texture;
        this.depth = depth;
        this.position = { x: AIR_SHOW_X, y: AIR_SHOW_Y };
        this.flagOffsets = null;
        this.slots = [];
        this.caption = null;
        this.frame = 0;
        const field = show.tail_fields[0];
        if (field) {
            this.caption = scene.add.text(0, 0, text, { fontFamily: `"${field.font}"`, fontSize: `${field.size_px}px`, color: field.color,
                stroke: "#003964", strokeThickness: 4, letterSpacing: 3 }).setOrigin(0, 0.5).setDepth(depth + 1);
        }
        this.draw();
    }
    get box() {
        const parts = this.slots.filter((s) => s.image.visible).map((s) => s.image.getBounds());
        if (!parts.length)
            return { x: AIR_SHOW_X, y: AIR_SHOW_Y, w: 0, h: 0 };
        const x = Math.min(...parts.map((b) => b.left)), y = Math.min(...parts.map((b) => b.top));
        return { x, y, w: Math.max(...parts.map((b) => b.right)) - x, h: Math.max(...parts.map((b) => b.bottom)) - y };
    }
    step() {
        this.frame++;
        if (this.frame >= this.show.timeline.length)
            return false;
        this.draw();
        return true;
    }
    destroy() {
        for (const { image, cover, mask } of this.slots) {
            image.clearMask();
            mask?.destroy();
            cover?.destroy();
            image.destroy();
        }
        this.slots.length = 0;
        this.caption?.destroy();
    }
    draw() {
        const placed = this.show.timeline[this.frame];
        for (let i = 0; i < placed.length; i++) {
            const p = placed[i];
            const slot = this.slots[i] ?? this.addSlot(i);
            const [a, b, c, d, x, y] = p.at;
            const scaleX = Math.hypot(a, b);
            const art = this.show.scales[p.part];
            slot.image.setVisible(true).setFrame(`${p.part}/${p.frame}`).setAlpha(p.alpha).setPosition(AIR_SHOW_X + x, AIR_SHOW_Y + y)
                .setRotation(Math.atan2(b, a)).setScale(scaleX / art, (a * d - b * c) / scaleX / art);
            if (p.mask)
                this.cover(slot, p.mask[0], p.mask[1]);
            else if (slot.image.mask)
                slot.image.clearMask();
            if (p.part === this.show.tail)
                this.placeCaption(x, y);
        }
        for (let i = placed.length; i < this.slots.length; i++)
            this.slots[i].image.setVisible(false);
    }
    addSlot(index) {
        const image = this.scene.add.image(0, 0, this.texture).setDepth(this.depth + index / 1000);
        const slot = { image, cover: null, mask: null };
        this.slots.push(slot);
        return slot;
    }
    placeCaption(x, y) {
        const [fx, fy, , h] = this.show.tail_fields[0]?.box_px ?? [0, 0, 0, 0];
        this.caption?.setPosition(AIR_SHOW_X + x + fx, AIR_SHOW_Y + y + fy + h / 2);
    }
    cover(slot, id, ratio) {
        slot.cover ?? (slot.cover = this.scene.make.graphics({}, false));
        slot.mask ?? (slot.mask = slot.cover.createGeometryMask());
        const [start, end] = this.show.masks[id];
        const g = slot.cover.clear().fillStyle(0xffffff).beginPath();
        for (let i = 0; i < start.length; i++) {
            const x = AIR_SHOW_X + start[i][0] + (end[i][0] - start[i][0]) * ratio;
            const y = AIR_SHOW_Y + start[i][1] + (end[i][1] - start[i][1]) * ratio;
            if (i === 0)
                g.moveTo(x, y);
            else
                g.lineTo(x, y);
        }
        g.closePath().fillPath();
        if (slot.image.mask !== slot.mask)
            slot.image.setMask(slot.mask);
    }
}
//# sourceMappingURL=planes.js.map