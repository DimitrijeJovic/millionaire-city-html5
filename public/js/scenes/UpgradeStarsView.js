import { frameAt } from "../game/animation.js";
import { TILE } from "../game/geometry.js";
import { UpgradeStars } from "../game/upgradeStars.js";
import { ICON_DEPTH } from "./cityContext.js";
const FX_STAR = "upgrade_star.star_upgrade";
// Stars over the houses that the visitor has upgraded today.
export class UpgradeStarsView {
    constructor(city) {
        this.city = city;
        this.houses = [];
    }
    show(sids) {
        const clip = this.city.manifest.fx[FX_STAR];
        for (const sid of sids) {
            if (this.houses.some((h) => h.sid === sid))
                continue;
            const stars = new UpgradeStars((clip.frames * 1000) / clip.fps, Math.random);
            const sprites = stars.stars.map(() => this.city.add.sprite(0, 0, "fx", `${FX_STAR}/0`).setScale(1 / clip.art_scale).setDepth(ICON_DEPTH).setVisible(false));
            this.houses.push({ sid, stars, sprites });
        }
    }
    step(deltaMs) {
        const { frames, fps } = this.city.manifest.fx[FX_STAR];
        for (const { sid, stars, sprites } of this.houses) {
            stars.update(deltaMs);
            const item = this.city.items.views.find((v) => v.item.sid === sid)?.item;
            stars.stars.forEach((star, i) => {
                const isShown = !!item && star.waitMs === null;
                sprites[i].setVisible(isShown);
                if (!isShown)
                    return;
                sprites[i].setPosition((item.tileX + star.x * item.def.baseCols) * TILE, (item.tileY + star.y * item.def.baseRows) * TILE)
                    .setFrame(`${FX_STAR}/${frameAt({ frames, fps, loop: false }, star.ageMs)}`);
            });
        }
    }
}
//# sourceMappingURL=UpgradeStarsView.js.map