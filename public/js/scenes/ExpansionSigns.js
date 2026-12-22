import { SoundId } from "../audio/AudioEvents.js";
import { PlotType, plotRect } from "../game/expansions.js";
import { fencesOf } from "../game/fences.js";
import { closePopup, showExpansionPopup } from "../ui/CityPopups.js";
import { ICON_DEPTH } from "./cityContext.js";
import { SURROUND_EXTENT_PX } from "./mapSurround.js";
// The plots of land that are not owned yet, with their signs.
export class ExpansionSigns {
    constructor(city) {
        this.city = city;
        this.layer = null;
        this.fences = [];
    }
    // Background.fencesBuild: the fences stand among the buildings.
    drawFences(plots) {
        for (const fence of this.fences)
            fence.destroy();
        const { names, art_scale } = this.city.manifest.fences;
        this.fences = fencesOf(names, this.city.builder.expansionRules, plots).map(({ name, x, y, tileX, tileY }) => this.city.add.image(x, y, "fences", `${name}/0`).setScale(1 / art_scale).setDepth(tileY * 1000 + tileX));
    }
    // Background.createExpansions: plots not owned are darkened (black, 30 %); each one shows the
    // popup_for_sale_expansion sign at its centre, with the padlock while its unlock order is still closed.
    draw() {
        this.layer?.destroy();
        const layer = this.city.add.container(0, 0).setDepth(ICON_DEPTH - 3);
        this.layer = layer;
        const plots = this.city.builder.plots();
        this.drawFences(plots);
        const sign = this.city.layouts.popup_for_sale_expansion;
        const g = this.city.add.graphics();
        layer.add(g);
        const rects = this.city.builder.expansionRules.map((rule) => plotRect(rule));
        const minX = Math.min(...rects.map((r) => r.x)), minY = Math.min(...rects.map((r) => r.y));
        const maxX = Math.max(...rects.map((r) => r.x + r.w));
        const E = SURROUND_EXTENT_PX;
        for (const rule of this.city.builder.expansionRules) {
            if (plots[rule.index] === PlotType.Full)
                continue;
            const r = plotRect(rule);
            g.fillStyle(0x000000, 0.3).fillRect(r.x, r.y, r.w, r.h);
            // A plot on the edge of the expansion grid also darkens the map surround beside it (mapSurround.ts).
            const left = r.x === minX, right = r.x + r.w === maxX, top = r.y === minY;
            if (left)
                g.fillRect(-E, r.y, E + r.x, r.h);
            if (right)
                g.fillRect(r.x + r.w, r.y, E, r.h);
            if (top)
                g.fillRect(r.x, -E, r.w, E + r.y);
            if (top && left)
                g.fillRect(-E, -E, E + r.x, E + r.y);
            if (top && right)
                g.fillRect(r.x + r.w, -E, E, E + r.y);
            const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
            for (const name of sign.order) {
                if (name === "locked" && plots[rule.index] !== PlotType.Locked)
                    continue;
                const l = sign.layers[name];
                const img = this.city.add.image(cx + l.x, cy + l.y, "ui", l.frame).setOrigin(0, 0).setScale(0.5);
                layer.add(img);
                if (name !== "locked" && plots[rule.index] === PlotType.Normal) {
                    img.setInteractive({ useHandCursor: true }).on("pointerup", (p) => {
                        if (this.city.interactions.fromCanvas(p))
                            this.openPopup(rule.index);
                    });
                }
            }
            for (const f of sign.text_fields) {
                const label = f.path === "prize" ? this.city.texts.TID_CLICK_TO_BUY ?? "Click to buy" : this.city.texts.TID_PANEL_EXPANSION_FOR_SALE ?? "";
                const t = this.city.add.text(cx + f.box_px[0] + f.box_px[2] / 2, cy + f.box_px[1] + f.box_px[3] / 2, label, {
                    fontFamily: `"${f.font}"`, fontSize: `${f.size_px}px`, color: f.color, align: "center", wordWrap: { width: f.box_px[2] },
                }).setOrigin(0.5);
                layer.add(t);
            }
        }
    }
    openPopup(index) {
        if (this.city.toolbar.tool !== "select" || this.city.tutorial)
            return;
        const price = this.city.builder.expansionPrice();
        if (!price)
            return;
        showExpansionPopup(document.getElementById("popup-host"), this.city.layouts, this.city.uiFrames, this.city.lookup, {
            coins: price.coins, cash: price.cash, friendsNeeded: price.friendsNeeded,
            // PopupConfirmExpansion.onBuy offers gold for missing dollars, so the dollar button always works.
            canCoins: true, canCash: this.city.builder.canBuyExpansion(index, "cash"),
        }, (currency) => {
            if (currency === "coins")
                this.city.withCoins(price.coins, () => this.buy(index, currency));
            else
                this.buy(index, currency);
        }, () => this.city.serverOnly("invest"));
    }
    buy(index, currency) {
        if (!this.city.builder.buyExpansion(index, currency))
            return;
        closePopup(document.getElementById("popup-host"));
        this.city.audio.sfx(SoundId.Expansion);
        this.city.enhanced.landUnlocked(plotRect(this.city.builder.expansionRules.find((rule) => rule.index === index)));
        // Map.buyExpansion registers MISSION_EVENT_BUY_EXPANSION.
        this.city.missionEvents([["buyExpansion", ""]]);
        this.draw();
        this.city.persist();
        this.city.refreshHud(false);
    }
}
//# sourceMappingURL=ExpansionSigns.js.map