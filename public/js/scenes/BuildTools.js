import { SoundId } from "../audio/AudioEvents.js";
import { coveredArtSku } from "../game/appearance.js";
import { FREE_MOVE_SKU } from "../game/gifts.js";
import { TILE, grabbedTile, tileToRelative, worldToTile } from "../game/geometry.js";
import { itemEvents } from "../game/missionEvents.js";
import { buyService, serviceActive } from "../game/services.js";
import { safeSet } from "../services/localSettings.js";
import { showDestroyPopup, showNoCashPopup, showNoGoldPopup, showNoticePopup, showTradePopup } from "../ui/CityPopups.js";
import { showConfirmMove, showPayMove } from "../ui/Contractors.js";
import { FX_BUILD_DONE, FX_HQ_SKIN, FX_TERRAIN, FX_TERRAIN_DESTROY } from "./EffectsLayer.js";
import { BASE_NO, BASE_OK, ICON_DEPTH } from "./cityContext.js";
// Placing, moving, painting, demolishing and finishing items on the map.
export class BuildTools {
    constructor(city) {
        this.city = city;
        this.placement = null;
        this.painting = false;
    }
    setup() {
        this.cursor = this.city.add.graphics().setDepth(ICON_DEPTH - 1);
    }
    async startPlacement(sku, fromStorage = false) {
        this.city.mapInfo.schedule(null);
        this.city.shop.hide();
        this.city.storage.hide();
        const def = this.city.state.defs.get(sku);
        if (!def)
            return;
        const base = this.city.add.graphics().setDepth(ICON_DEPTH - 2);
        this.placement = { sku, base, fromStorage };
        const artSku = this.city.items.artSkuOf(def);
        if (def.kind === "club")
            void this.city.ensureItemArt(coveredArtSku(sku));
        if (await this.city.ensureItemArt(artSku) && this.placement?.sku === sku) {
            const art = this.city.manifest.items[artSku];
            this.placement.ghost = this.city.add.sprite(0, 0, "item:" + artSku, `${artSku}/0`).setScale(1 / art.art_scale).setAlpha(0.75).setDepth(ICON_DEPTH - 2);
        }
        this.updatePlacement(this.city.input.activePointer);
    }
    cancelPlacement() {
        const moving = this.placement?.moveSid;
        if (moving !== undefined) {
            const v = this.city.items.views.find((x) => x.item.sid === moving);
            v?.sprite.setVisible(true);
            v?.icon?.sprite.setVisible(true);
            v?.noRoadIcon?.setVisible(true);
            v?.crewBubble?.setVisible(true);
            if (v)
                this.city.items.refreshContractBar(v);
        }
        this.placement?.ghost?.destroy();
        this.placement?.base.destroy();
        this.placement = null;
    }
    pointerTile(p) {
        const w = this.city.cameras.main.getWorldPoint(p.x, p.y);
        return worldToTile(w.x, w.y);
    }
    updatePlacement(p) {
        const pl = this.placement;
        if (!pl)
            return;
        const def = this.city.state.defs.get(pl.sku);
        const t = this.pointerTile(p);
        const [dx, dy] = grabbedTile(def.baseCols, def.baseRows);
        const [tx, ty] = [t.x - dx, t.y - dy];
        const moveErr = pl.moveSid !== undefined ? this.city.builder.canMove(pl.moveSid, tx, ty) : undefined;
        const placeErr = pl.fromStorage ? this.city.builder.canPlaceFromStorage(pl.sku, tx, ty) : this.city.builder.canPlace(pl.sku, tx, ty);
        // A missing price is no reason for a red base: the click then asks for the money (ToolBuild.itemAttachedCheckPrice).
        const fits = moveErr !== undefined ? moveErr === null || moveErr === "same" : placeErr === null || placeErr === "coins" || placeErr === "cash";
        const color = fits && this.tutorialAllowsPlacement(pl.sku, tx, ty) ? BASE_OK : BASE_NO;
        pl.base.clear().lineStyle(2, color, 1).fillStyle(color, 0.3);
        pl.base.fillRect(tx * TILE, ty * TILE, def.baseCols * TILE, def.baseRows * TILE).strokeRect(tx * TILE, ty * TILE, def.baseCols * TILE, def.baseRows * TILE);
        pl.ghost?.setPosition(tx * TILE, (ty + def.baseRows) * TILE);
        pl.base.setData("tile", [tx, ty]);
    }
    tutorialAllowsPlacement(sku, tx, ty) {
        const { x, y } = tileToRelative(tx, ty);
        return !this.city.tutorial || this.city.tutorial.allowsPlacement(sku, x, y);
    }
    tutorialAllowsTile(t) {
        const { x, y } = tileToRelative(t.x, t.y);
        return !this.city.tutorial || this.city.tutorial.allowsTile(x, y);
    }
    confirmPlacement() {
        const pl = this.placement;
        if (!pl)
            return;
        const [tx, ty] = pl.base.getData("tile");
        if (!this.tutorialAllowsPlacement(pl.sku, tx, ty)) {
            this.city.audio.interface(SoundId.Denied);
            return;
        }
        if (pl.moveSid !== undefined) {
            this.placeMovedItem(pl.moveSid, tx, ty);
            return;
        }
        const err = pl.fromStorage ? null : this.city.builder.canPlace(pl.sku, tx, ty);
        const { constructionCoins, constructionCash } = this.city.state.defs.get(pl.sku).attributes;
        // ToolBuild.itemAttachedCheckPrice checks the price in gold first.
        const missingGold = Number(constructionCash ?? 0) - this.city.state.data.profile.cash;
        if ((err === "coins" || err === "cash") && missingGold > 0) {
            this.city.audio.interface(SoundId.Denied);
            showNoGoldPopup(document.getElementById("popup-host"), this.city.layouts, this.city.uiFrames, this.city.lookup, { missingGold });
            return;
        }
        if (err === "coins") {
            // The exchange continues with the tile that was clicked, wherever the pointer is by then.
            this.city.withCoins(Number(constructionCoins ?? 0), () => this.placeItem(pl, tx, ty));
            return;
        }
        this.placeItem(pl, tx, ty);
    }
    placeItem(pl, tx, ty) {
        const sid = pl.fromStorage ? this.city.builder.placeFromStorage(pl.sku, tx, ty, this.city.gameTime.now()) : this.city.builder.place(pl.sku, tx, ty, this.city.gameTime.now());
        if (sid === null) {
            this.city.audio.interface(SoundId.Denied);
            return;
        }
        this.city.persist();
        // ToolBuild.startBuildingItem plays SOUND_BUILD when an item is placed.
        this.city.audio.sfx(SoundId.Build);
        const view = this.city.items.add(this.city.state.item(sid));
        // Map.launchHQSkinAnimation.
        if (view?.item.def.kind === "headquarters")
            this.city.effects.play(FX_HQ_SKIN, ...this.city.items.baseCentre(view));
        this.city.items.refreshConnections();
        this.city.missionEvents(itemEvents("build", this.city.state.defs.get(pl.sku)));
        this.city.refreshHud(false);
        this.cancelPlacement();
        this.city.setTool("select");
    }
    // ToolMove.doReportMouseUp in STATE_WAITING_FOR_ITEM: an own movable item is attached to the cursor.
    async pickMoveItem(view) {
        if (!view || !this.city.builder.isMovable(view.item.sid))
            return;
        const { artSku } = view;
        const { sid, sku } = view.item;
        this.city.mapInfo.schedule(null);
        const base = this.city.add.graphics().setDepth(ICON_DEPTH - 2);
        this.placement = { sku, base, moveSid: sid };
        view.sprite.setVisible(false);
        view.icon?.sprite.setVisible(false);
        view.noRoadIcon?.setVisible(false);
        view.contractBar?.setVisible(false);
        view.crewBubble?.setVisible(false);
        if (await this.city.ensureItemArt(artSku) && this.placement?.moveSid === sid) {
            const art = this.city.manifest.items[artSku];
            this.placement.ghost = this.city.add.sprite(0, 0, "item:" + artSku, `${artSku}/0`).setScale(1 / art.art_scale).setAlpha(0.75).setDepth(ICON_DEPTH - 2);
        }
        this.updatePlacement(this.city.input.activePointer);
    }
    // STATE_MOVING_WITH_ITEM: the same position puts the item back; a place where it cannot stand does nothing;
    // otherwise itemAttachedCheckPrize asks PopupConfirmMove (free moves running) or PopupPayMove. Closing either
    // popup cancels the move (onCancelMove) and the item stays where it was.
    placeMovedItem(sid, tx, ty) {
        const err = this.city.builder.canMove(sid, tx, ty);
        if (err === "same") {
            this.cancelPlacement();
            return;
        }
        if (err) {
            this.city.audio.interface(SoundId.Denied);
            return;
        }
        const host = document.getElementById("popup-host");
        const finish = (payment) => {
            if (payment === "gift" ? this.city.builder.moveWithGift(sid, tx, ty) : this.city.builder.move(sid, tx, ty, payment === "service")) {
                this.cancelPlacement();
                this.city.audio.interface(SoundId.Denied);
                showNoCashPopup(host, this.city.layouts, this.city.uiFrames, this.city.lookup);
                return;
            }
            this.placement?.ghost?.destroy();
            this.placement?.base.destroy();
            this.placement = null;
            this.city.items.remove(sid);
            const view = this.city.items.add(this.city.state.item(sid));
            this.city.items.refreshConnections();
            if (this.city.audio.addedEnabled)
                this.city.audio.sfx(SoundId.Moved);
            else
                this.city.audio.sfx(SoundId.Build);
            if (view)
                this.city.enhanced.itemMoved(view);
            this.city.persist();
            this.city.refreshHud(false);
            if (payment === "gift" && this.city.state.storedCount(FREE_MOVE_SKU) === 0)
                this.city.setTool("select");
        };
        if (this.city.contractors.freeMove) {
            showConfirmMove(host, this.city.layouts.popup_confirm_buy_crane_operator, this.city.uiFrames, this.city.lookup, () => finish("gift"), () => this.cancelPlacement());
            return;
        }
        const now = this.city.gameTime.now();
        if (serviceActive(this.city.contractors.services, "move", now)) {
            showConfirmMove(host, this.city.layouts.popup_confirm_buy_crane_operator, this.city.uiFrames, this.city.lookup, () => finish("service"), () => this.cancelPlacement());
            return;
        }
        const price = this.city.builder.movePrice(sid);
        const offer = this.city.contractors.offers.get("move")?.[0];
        const label = price.cash > 0 ? String(price.cash) : this.city.lookup("TID_COIN_SYMBOL", "$") + price.coins.toLocaleString("en-US");
        showPayMove(host, this.city.layouts.popup_confirm_buy_rent_crane_operator, this.city.uiFrames, this.city.lookup, label, offer?.priceCash ?? 0, () => this.city.withCoins(price.coins, () => finish("price"), () => this.cancelPlacement(), "noCash"), () => {
            const wallet = { cash: this.city.state.data.profile.cash, coins: this.city.state.data.profile.coins };
            if (!offer || !buyService(this.city.contractors.services, offer, this.city.gameTime.now(), wallet)) {
                this.cancelPlacement();
                this.city.audio.interface(SoundId.Denied);
                showNoticePopup(host, this.city.layouts.popup_confirm, this.city.uiFrames, this.city.lookup("TID_NO_GOLD_TITLE", "Not Enough Gold"), this.city.lookup("TID_NO_GOLD_BODY", "You don't have enough Gold Bars."));
                return;
            }
            this.city.state.data.profile.cash = wallet.cash;
            this.city.state.data.profile.coins = wallet.coins;
            safeSet(this.city.keys.services, JSON.stringify(this.city.contractors.services));
            this.city.audio.sfx(SoundId.Service);
            finish("service");
        }, () => this.cancelPlacement());
    }
    updateCursor(p) {
        const tool = this.city.toolbar.tool;
        this.cursor.clear();
        if (tool !== "terrain" && tool !== "road" && tool !== "demolish")
            return;
        const t = this.pointerTile(p);
        const ok = this.tutorialAllowsTile(t) && (tool === "terrain" ? this.city.builder.canBuyTerrain(t.x, t.y) === null
            : tool === "road" ? this.city.builder.canBuildRoad(t.x, t.y) : true);
        const color = ok ? BASE_OK : BASE_NO;
        this.cursor.lineStyle(2, color, 1).fillStyle(color, 0.3).fillRect(t.x * TILE, t.y * TILE, TILE, TILE).strokeRect(t.x * TILE, t.y * TILE, TILE, TILE);
    }
    // The press that begins painting. Painting may start from a road or a plot that is already there.
    startPainting(p) {
        this.painting = true;
        const t = this.pointerTile(p);
        const refused = this.city.toolbar.tool === "terrain" ? ["not_owned", "occupied"].includes(this.city.builder.canBuyTerrain(t.x, t.y) ?? "")
            : !this.city.builder.canBuildRoad(t.x, t.y);
        if (!this.tutorialAllowsTile(t) || (refused && !this.city.builder.isPainted(t.x, t.y)))
            this.city.audio.interface(SoundId.Denied);
        this.paintTile(p);
    }
    paintTile(p) {
        const t = this.pointerTile(p);
        if (!this.tutorialAllowsTile(t))
            return;
        const centre = [t.x * TILE + TILE / 2, t.y * TILE + TILE / 2];
        if (this.city.toolbar.tool === "terrain" && this.city.builder.canBuyTerrain(t.x, t.y) === "coins") {
            this.painting = false;
            this.city.withCoins(this.city.builder.terrainPrice(), () => this.buyTerrain(t.x, t.y));
            return;
        }
        // Map.buyTerrain and Map.roadTileBuild show the terrain particle; the sounds are added.
        if (this.city.toolbar.tool === "terrain")
            this.buyTerrain(t.x, t.y);
        else if (this.city.toolbar.tool === "road" && this.city.builder.buildRoad(t.x, t.y))
            this.groundPainted(centre, SoundId.Road);
    }
    buyTerrain(tx, ty) {
        if (this.city.builder.buyTerrain(tx, ty))
            this.groundPainted([tx * TILE + TILE / 2, ty * TILE + TILE / 2], SoundId.Terrain);
    }
    groundPainted(centre, sound) {
        this.city.audio.sfx(sound);
        this.city.effects.play(FX_TERRAIN, ...centre);
        this.city.refreshGround();
        this.city.persist();
        this.city.refreshHud(false);
    }
    demolishAt(p, view) {
        if (view) {
            const refund = this.city.builder.demolishRefund(view.item.sid);
            if (refund === null)
                return;
            showDestroyPopup(document.getElementById("popup-host"), this.city.layouts.popup_destroy, this.city.uiFrames, this.city.lookup, refund, () => {
                if (this.city.builder.demolish(view.item.sid) === null)
                    return;
                this.city.items.remove(view.item.sid);
                this.city.items.refreshConnections();
                // ItemObject.onAccept plays SOUND_DESTROY except for decorations.
                if (view.item.def.kind !== "decoration")
                    this.city.audio.sfx(SoundId.Destroy);
                this.city.persist();
                this.city.refreshHud(false);
            });
            return;
        }
        else {
            const t = this.pointerTile(p);
            const centre = [t.x * TILE + TILE / 2, t.y * TILE + TILE / 2];
            // Map.roadTileBuild's counterpart removes roads silently; plots show TerrainDestroyParticle.
            if (this.city.builder.removeRoad(t.x, t.y))
                this.city.refreshGround();
            else if (this.city.builder.removeTerrain(t.x, t.y) !== null) {
                this.city.effects.play(FX_TERRAIN_DESTROY, ...centre);
                this.city.refreshGround();
            }
            else
                return;
        }
        this.city.persist();
        this.city.refreshHud(false);
    }
    finishConstruction(view) {
        if (this.city.builder.constructionLeftMs(view.item.sid) === null)
            return false;
        if (!this.city.builder.finishConstruction(view.item.sid, this.city.gameTime.now()))
            return true;
        this.city.persist();
        this.city.audio.sfx(view.item.def.kind === "club" ? SoundId.Club : SoundId.BuildingOpened);
        this.city.effects.play(FX_BUILD_DONE, ...this.city.items.baseCentre(view));
        const saved = this.city.state.item(view.item.sid);
        this.city.missionEvents([["buy", saved.sku]]);
        this.city.items.remove(view.item.sid);
        void this.city.ensureItemArt(this.city.items.artSkuOf(view.item.def)).then(() => {
            this.city.items.add(saved);
            this.city.items.refreshConnections();
        });
        this.city.refreshHud(true);
        return true;
    }
    // StateOnConstructionOwner.instantBuildStart: PopupTradeBox with the price, or the gold exchange when the dollars are
    // short; the exchange builds at once (instantBuildDoAccept).
    openInstantBuild(view) {
        const { sid } = view.item;
        const price = this.city.builder.instantBuildPrice(sid, this.city.gameTime.now());
        if (price === null)
            return;
        if (this.city.state.data.profile.coins < price) {
            this.city.withCoins(price, () => this.instantBuild(view));
            return;
        }
        showTradePopup(document.getElementById("popup-host"), this.city.layouts, this.city.uiFrames, this.city.lookup, this.city.lookup("TID_TUTORIAL_TITLE_6", "Instant Build"), price, () => this.instantBuild(view));
    }
    instantBuild(view) {
        if (this.city.builder.instantBuild(view.item.sid, this.city.gameTime.now()) !== null)
            return;
        this.city.persist();
        this.city.audio.sfx(SoundId.InstantBuild);
        this.city.enhanced.instantBuild(view);
        this.city.items.refreshNotice(view);
        this.city.interactions.updateHoverCursor();
        this.city.missionEvents([["instantBuild", ""]]);
        this.city.refreshHud(false);
    }
}
//# sourceMappingURL=BuildTools.js.map