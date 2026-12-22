import { frameAt } from "../game/animation.js";
import { advisorArtSku, coveredArtSku, hqArtSku } from "../game/appearance.js";
import { signsContracts } from "../game/definitions.js";
import { Mode } from "../game/economy.js";
import { TILE, relativeToTile } from "../game/geometry.js";
import { itemDepth, itemVisual } from "../game/itemVisual.js";
import { iconFrameAt, iconTopLeft } from "../game/statusIcons.js";
import { ContractBar, contractProgress } from "../ui/ContractBar.js";
import { FX_BUILD_READY, FX_CONNECTED, FX_HOUSE_GIFT, FX_SHOP_GIFT } from "./EffectsLayer.js";
import { ICON_DEPTH } from "./cityContext.js";
// Caption of Event_Start_Income (houses_info.swf).
const CONNECTED_CAPTION = { fontFamily: '"Challenge Bold LET"', fontSize: "22px", color: "#ffffff", stroke: "#003964", strokeThickness: 4,
    align: "center", lineSpacing: -9, wordWrap: { width: 115 } };
// friends_accepted (crew_mechanics.swf) and the middle of its text, from the tip of the bubble.
const FX_CREW_BUBBLE = "crew_mechanics.friends_accepted";
const CREW_COUNT_Y = -26;
const CREW_COUNT = { fontFamily: '"Challenge Bold LET"', fontSize: "20px", color: "#ffffff", stroke: "#990000", strokeThickness: 3 };
// The sprites of the city's items with everything drawn over them: icons, gifts, bars and signs.
export class ItemViews {
    constructor(city) {
        this.city = city;
        this.views = [];
        // Items last seen without a road to the headquarters; leaving this set is what "Property Connected!" announces.
        this.disconnectedSids = new Set();
        this.notices = new Map();
    }
    iconTexture(view) {
        // StateOnRent.onSuspend hides the icons of a disconnected item.
        if (this.city.visitCity || !this.city.state.isHqConnected(view.item.sid) || this.city.collectibles?.isFlying(view.item.sid))
            return null;
        const mode = this.city.state.item(view.item.sid)?.state?.mode;
        const kind = view.item.def.kind;
        if (mode === Mode.GetRent && signsContracts(view.item.def))
            return "icon:rent";
        if (mode === Mode.GetRent && kind === "commerce" && this.city.textures.exists("icon:" + view.item.sku))
            return "icon:" + view.item.sku;
        if (signsContracts(view.item.def) && (mode === Mode.WaitingForContract || mode === Mode.Abandoned))
            return "icon:contract";
        return null;
    }
    // StateOnRent.setAnimationCollectible: the gift box over a house or a shop.
    refreshGiftIcon(v) {
        const { sid, def } = v.item;
        const shown = !this.city.visitCity && this.city.state.pendingGift(sid) !== null && this.city.state.isHqConnected(sid);
        if (shown === !!v.giftIcon)
            return;
        v.giftIcon?.sprite.destroy();
        v.giftIcon = undefined;
        if (!shown)
            return;
        const fx = def.kind === "commerce" ? FX_SHOP_GIFT : FX_HOUSE_GIFT;
        v.giftIcon = { fx, sprite: this.city.add.sprite(...this.baseCentre(v), "fx", `${fx}/0`).setScale(1 / this.city.manifest.fx[fx].art_scale).setDepth(ICON_DEPTH) };
    }
    // ItemObject.updateCrew: "1/3" over a club that is still looking for members.
    refreshCrewBubble(v) {
        const { sid, def, tileX, tileY } = v.item;
        const crew = this.city.visitCity ? null : this.city.state.hiredCrew(sid);
        if (!crew) {
            v.crewBubble?.destroy();
            v.crewBubble = undefined;
            return;
        }
        const count = `${crew.length}/${this.city.state.crewOf(def).jobTids.length}`;
        if (v.crewBubble) {
            v.crewBubble.last.setText(count);
            return;
        }
        const picture = this.city.add.sprite(0, 0, "fx", `${FX_CREW_BUBBLE}/0`).setScale(1 / this.city.manifest.fx[FX_CREW_BUBBLE].art_scale);
        const label = this.city.add.text(0, CREW_COUNT_Y, count, CREW_COUNT).setOrigin(0.5).setResolution(2);
        v.crewBubble = this.city.add.container((tileX + def.baseCols / 2) * TILE, tileY * TILE, [picture, label]).setDepth(ICON_DEPTH);
    }
    baseCentre(view) {
        return [view.item.tileX * TILE + (view.item.def.baseCols * TILE) / 2, view.item.tileY * TILE + (view.item.def.baseRows * TILE) / 2];
    }
    // StateOnRent.contractLoad / contractUnload; onSuspend hides the bar of a disconnected house.
    refreshContractBar(v) {
        const progress = contractProgress(this.city.state.item(v.item.sid)?.state, this.city.gameTime.now());
        if (v.contractBar?.kind !== progress?.kind) {
            v.contractBar?.destroy();
            v.contractBar = undefined;
            const at = this.city.manifest.items[v.item.sku]?.bar_position ?? [0, 0];
            if (progress) {
                v.contractBar = new ContractBar(this.city, this.city.layouts, progress.kind, [v.item.tileX * TILE + at[0], (v.item.tileY + v.item.def.baseRows) * TILE + at[1]], v.item.def.baseCols * TILE, ICON_DEPTH);
            }
        }
        if (progress)
            v.contractBar?.update(progress);
        v.contractBar?.setVisible(v.sprite.visible && this.city.state.isHqConnected(v.item.sid));
    }
    updateBars() {
        const now = this.city.gameTime.now();
        for (const v of this.views) {
            if (!v.contractBar)
                continue;
            const progress = contractProgress(this.city.state.item(v.item.sid)?.state, now);
            if (!progress)
                continue;
            v.contractBar.update(progress);
            // The mode ends with its bar, not with the next economy tick.
            if (progress.elapsedMs >= progress.periodMs)
                this.city.runEconomySoon();
        }
    }
    refreshIcons() {
        for (const v of this.views) {
            this.refreshContractBar(v);
            this.refreshGiftIcon(v);
            this.refreshCrewBubble(v);
            const texture = this.iconTexture(v);
            if (v.icon?.texture === texture)
                continue;
            v.icon?.sprite.destroy();
            v.icon = undefined;
            if (!texture)
                continue;
            const [x, y] = iconTopLeft(v.item.tileX * TILE, v.item.tileY * TILE, v.item.def.baseCols * TILE, v.item.def.baseRows * TILE);
            v.icon = { sprite: this.city.add.image(x, y, texture, 0).setOrigin(0, 0).setDepth(ICON_DEPTH), texture };
        }
    }
    // ItemObject.applyHQConnection for every item after the map changed: the no road icon at the centre of the base while
    // there is no road to the headquarters, and "Property Connected!" once there is one again.
    refreshConnections(mode = "announce") {
        for (const v of this.views) {
            const { sid } = v.item;
            if (this.city.state.isHqConnected(sid)) {
                v.noRoadIcon?.destroy();
                v.noRoadIcon = undefined;
                if (mode === "announce" && this.disconnectedSids.has(sid))
                    this.announceConnection(v);
                continue;
            }
            v.noRoadIcon ?? (v.noRoadIcon = this.city.add.sprite(...this.baseCentre(v), "no_road", "no_road/0")
                .setScale(1 / this.city.manifest.no_road_icon.art_scale).setDepth(ICON_DEPTH));
        }
        // From the saved items, because a view is missing while its art loads.
        this.disconnectedSids = new Set(this.city.state.data.items.map((it) => it.sid).filter((sid) => !this.city.state.isHqConnected(sid)));
        this.refreshIcons();
        this.city.interactions.updateHoverCursor();
    }
    announceConnection(view) {
        const [x, y] = this.baseCentre(view);
        const label = this.city.add.text(x, y, this.city.lookup("TID_HOUSE_CONNECTED", "Property Connected!"), CONNECTED_CAPTION).setOrigin(0.5).setDepth(ICON_DEPTH + 2);
        this.city.effects.play(FX_CONNECTED, x, y, label);
    }
    build() {
        for (const saved of [...this.city.state.data.items, ...this.city.state.data.rivals])
            this.add(saved);
    }
    placedItem(saved) {
        const def = this.city.state.defs.get(saved.sku);
        if (!def)
            return null;
        const t = relativeToTile(saved.x, saved.y);
        return { sid: saved.sid, sku: saved.sku, tileX: t.x, tileY: t.y, def, state: { mode: String(saved.state?.mode ?? "") } };
    }
    // The headquarters are drawn with the skin the player has, a club that is not open yet under its cover.
    artSkuOf(def, saved) {
        if (def.kind === "club" && (saved?.crew || saved?.construction))
            return coveredArtSku(def.sku);
        return def.kind === "headquarters" ? hqArtSku(this.city.state.data.hqSkin)
            : advisorArtSku(def.sku, this.city.bossGenre(), this.city.manifest.items);
    }
    add(saved) {
        const item = this.placedItem(saved);
        if (!item)
            return null;
        const artSku = this.artSkuOf(item.def, saved);
        const art = this.city.manifest.items[artSku];
        const bottom = (item.tileY + item.def.baseRows) * TILE;
        let sprite;
        let visual = { kind: "static", frame: 0 };
        const site = this.city.manifest.construction[`T${item.def.baseRows}x${item.def.baseCols}`];
        if (saved.construction && site && item.def.kind !== "club") {
            sprite = this.city.add.sprite(item.tileX * TILE, bottom - site.h, "construction", site.frame).setOrigin(0, 0);
        }
        else if (art?.status === "ok" && this.city.textures.exists("item:" + artSku)) {
            visual = itemVisual(item, art);
            const frame = visual.kind === "static" ? visual.frame : 0;
            sprite = this.city.add.sprite(item.tileX * TILE, bottom, "item:" + artSku, `${artSku}/${frame}`).setScale(1 / art.art_scale);
        }
        else {
            return null;
        }
        sprite.setDepth(itemDepth(item));
        sprite.setInteractive({ pixelPerfect: true, alphaTolerance: 1, useHandCursor: false });
        const view = { item, artSku, sprite, visual };
        sprite.setData("view", view);
        this.views.push(view);
        this.refreshNotice(view);
        if (this.city.market.isRival(item.sid)) {
            this.city.rivals?.add({ sid: item.sid, x: item.tileX * TILE, y: item.tileY * TILE, w: item.def.baseCols * TILE, h: item.def.baseRows * TILE,
                bar: this.city.manifest.items[item.sku]?.bar_position ?? [0, 0] });
        }
        return view;
    }
    remove(sid) {
        const i = this.views.findIndex((v) => v.item.sid === sid);
        if (i < 0)
            return;
        const v = this.views[i];
        this.city.interactions.forgetItem(v);
        v.icon?.sprite.destroy();
        v.noRoadIcon?.destroy();
        v.giftIcon?.sprite.destroy();
        v.contractBar?.destroy();
        v.crewBubble?.destroy();
        v.sprite.destroy();
        this.notices.get(sid)?.destroy();
        this.notices.delete(sid);
        this.views.splice(i, 1);
    }
    // NotificationConstructionEnd: once the build time is over the site shows a button to finish it.
    refreshNotice(view) {
        const left = this.city.builder.constructionLeftMs(view.item.sid);
        const has = this.notices.get(view.item.sid);
        if (left === 0 && !has) {
            const fx = this.city.manifest.fx[FX_BUILD_READY];
            if (!fx)
                return;
            const sprite = this.city.add.sprite(...this.baseCentre(view), "fx", `${FX_BUILD_READY}/0`).setScale(1 / fx.art_scale).setDepth(ICON_DEPTH);
            this.notices.set(view.item.sid, sprite);
        }
        else if (left !== 0 && has) {
            has.destroy();
            this.notices.delete(view.item.sid);
        }
    }
    animate(t) {
        const iconFrame = iconFrameAt(t);
        const notice = this.city.manifest.fx[FX_BUILD_READY];
        if (notice) {
            const f = `${FX_BUILD_READY}/${frameAt({ frames: notice.frames, fps: notice.fps, loop: true }, t)}`;
            for (const n of this.notices.values())
                n.setFrame(f);
        }
        const noRoad = this.city.manifest.no_road_icon;
        const noRoadFrame = `no_road/${noRoad.sequence[frameAt({ frames: noRoad.sequence.length, fps: noRoad.fps, loop: true }, t)]}`;
        for (const v of this.views) {
            if (v.noRoadIcon && v.noRoadIcon.frame.name !== noRoadFrame)
                v.noRoadIcon.setFrame(noRoadFrame);
            if (v.giftIcon) {
                const gift = this.city.manifest.fx[v.giftIcon.fx];
                v.giftIcon.sprite.setFrame(`${v.giftIcon.fx}/${frameAt({ frames: gift.frames, fps: gift.fps, loop: true }, t)}`);
            }
            if (v.icon && v.icon.sprite.frame.name !== String(iconFrame))
                v.icon.sprite.setFrame(iconFrame);
            if (v.visual.kind !== "loop")
                continue;
            const f = frameAt(v.visual.clip, t);
            const name = `${v.artSku}/${f}`;
            if (v.sprite.frame.name !== name)
                v.sprite.setFrame(name);
        }
    }
}
//# sourceMappingURL=ItemViews.js.map