import { hqCursorSymbol } from "../game/appearance.js";
import { signsContracts } from "../game/definitions.js";
import { Mode } from "../game/economy.js";
import { hasMapInfoBox } from "../game/mapInfo.js";
import { cursorFromClip, hoverCursor } from "../ui/mapCursor.js";
import { HOVER_GLOW } from "./cityContext.js";
const DRAG_THRESHOLD_PX = 4;
// What the pointer does on the map: dragging, hovering and clicking items.
export class MapInteractions {
    constructor(city) {
        this.city = city;
        this.dragStart = null;
        this.dragged = false;
        this.selected = null;
        this.hovered = null;
    }
    setupCursors() {
        this.mapCursors = { headquarters: this.clipCursor(hqCursorSymbol(this.city.state.data.hqSkin)), instantBuild: this.clipCursor("cursor_instant_build"),
            gift: this.clipCursor("cursor_gift"), shopGift: this.clipCursor("cursor_gift_commerce"),
            buy: this.city.rivals && this.clipCursor("cursor_buy", "starter") };
    }
    refreshHqCursor() {
        this.mapCursors.headquarters = this.clipCursor(hqCursorSymbol(this.city.state.data.hqSkin));
    }
    clipCursor(symbol, atlas = "ui") {
        const layouts = atlas === "ui" ? this.city.layouts : this.city.starterLayouts();
        return cursorFromClip(layouts[symbol], (frame) => {
            const f = this.city.textures.getFrame(atlas, frame);
            return f && { image: f.source.image, x: f.cutX, y: f.cutY, w: f.cutWidth, h: f.cutHeight };
        });
    }
    setup() {
        this.city.input.on(Phaser.Input.Events.POINTER_DOWN, (p) => {
            if (!this.fromCanvas(p))
                return;
            this.dragStart = { x: p.x, y: p.y, scrollX: this.city.cameras.main.scrollX, scrollY: this.city.cameras.main.scrollY };
            this.dragged = false;
            const tool = this.city.toolbar.tool;
            if ((tool === "terrain" || tool === "road") && !this.city.build.placement) {
                this.city.build.startPainting(p);
            }
        });
        this.city.input.on(Phaser.Input.Events.POINTER_MOVE, (p) => {
            this.city.contractors.drawArea(p);
            this.city.build.updatePlacement(p);
            this.city.build.updateCursor(p);
            if (this.city.build.painting && p.isDown) {
                this.city.build.paintTile(p);
                return;
            }
            if (!this.dragStart || !p.isDown)
                return;
            const dx = p.x - this.dragStart.x;
            const dy = p.y - this.dragStart.y;
            if (!this.dragged && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX * this.city.dpr)
                return;
            if (!this.dragged)
                this.city.mapInfo.schedule(null);
            this.dragged = true;
            const cam = this.city.cameras.main;
            cam.setScroll(this.dragStart.scrollX - dx / cam.zoom, this.dragStart.scrollY - dy / cam.zoom);
        });
        this.city.input.on(Phaser.Input.Events.POINTER_UP, (p, over) => {
            const wasPainting = this.city.build.painting;
            this.city.build.painting = false;
            if (this.dragStart && !this.dragged && !wasPainting) {
                const top = over.find((o) => o.getData("view"));
                const view = top ? top.getData("view") : null;
                if (this.city.build.placement)
                    this.city.build.confirmPlacement();
                else if (this.city.contractors.moveTool)
                    this.city.build.pickMoveItem(view);
                else if (this.city.contractors.serviceTool)
                    this.city.contractors.click(p);
                else if (this.city.toolbar.tool === "demolish")
                    this.city.build.demolishAt(p, view);
                else if (this.city.toolbar.tool === "select")
                    this.select(view);
            }
            this.dragStart = null;
        });
        this.city.input.on(Phaser.Input.Events.GAMEOBJECT_OVER, (_p, o) => {
            if (this.city.toolbar.tool === "select" || this.city.toolbar.tool === "demolish")
                this.setHover(o.getData("view") ?? null);
        });
        this.city.input.on(Phaser.Input.Events.GAMEOBJECT_OUT, (_p, o) => {
            if (this.hovered && this.hovered.sprite === o)
                this.setHover(null);
        });
        this.city.input.on(Phaser.Input.Events.POINTER_WHEEL, (_p, _o, _dx, dy) => {
            if (dy < 0)
                this.city.camera.zoom.zoomIn();
            else if (dy > 0)
                this.city.camera.zoom.zoomOut();
        });
        this.city.input.keyboard?.on("keydown-ESC", () => {
            if (!this.city.tutorial)
                this.city.setTool("select");
        });
    }
    // Phaser also reports mouse buttons released over the page's HTML panels (window listeners); a press or release on a
    // popup, the shop or the bottom bar must not reach the map below it.
    fromCanvas(p) {
        const target = p.event?.target;
        return !target || target === this.city.game.canvas;
    }
    setHover(view) {
        if (this.hovered === view)
            return;
        this.hovered?.sprite.preFX?.clear();
        this.hovered = view;
        view?.sprite.preFX?.addGlow(HOVER_GLOW, 3, 0, false, 0.1, 10);
        this.city.mapInfo.schedule(view);
        this.updateHoverCursor();
    }
    forgetItem(view) {
        if (this.hovered === view)
            this.hovered = null;
    }
    updateHoverCursor() {
        const over = this.hovered && { kind: this.hovered.item.def.kind,
            canInstantBuild: !this.city.visitCity && this.city.builder.canInstantBuild(this.hovered.item.sid), hasGift: !!this.hovered.giftIcon,
            isForSale: !this.city.tutorial && !!this.city.rivals?.isForSale(this.hovered.item.sid) };
        const cursor = hoverCursor(over, this.city.toolbar.tool === "select" && !this.city.contractors.serviceTool && !this.city.contractors.moveTool);
        this.city.input.setDefaultCursor((cursor && this.mapCursors[cursor]) ?? "default");
    }
    select(view) {
        if (this.city.visitCity) {
            // Visitor role: houses can only be upgraded; nothing else in the owner's city reacts to clicks.
            if (view)
                this.city.visitor.click(view);
            return;
        }
        if (view && this.city.tutorial && !this.city.tutorial.allowsClick(view.item.sid))
            return;
        if (view && this.city.market.isRival(view.item.sid)) {
            this.city.panel.hide();
            this.city.rivals?.click(view.item.sid);
            return;
        }
        if (view && this.city.builder.canInstantBuild(view.item.sid)) {
            this.city.build.openInstantBuild(view);
            return;
        }
        if (view && this.city.build.finishConstruction(view))
            return;
        if (view && !this.city.state.isHqConnected(view.item.sid)) {
            // StateOnRent.doDoClick does nothing for a disconnected item.
            this.city.panel.hide();
            return;
        }
        if (view && this.city.state.hiredCrew(view.item.sid)) {
            this.city.panel.hide();
            this.city.clubs.open(view);
            return;
        }
        // MODE_GIVING_COLLECTIBLE: no clicks until the gift is in the vault.
        if (view && (this.city.collectibles?.isFlying(view.item.sid) || this.city.takeGift(view)))
            return;
        if (view && this.city.collect(view))
            return;
        const mode = view ? this.city.state.item(view.item.sid)?.state?.mode : undefined;
        if (view && signsContracts(view.item.def) && (mode === Mode.WaitingForContract || mode === Mode.Abandoned)) {
            this.city.panel.hide();
            this.city.contracts.open(view);
            return;
        }
        if (view && this.city.state.canCancelContract(view.item.sid)) {
            this.city.panel.hide();
            this.city.contracts.askCancel(view);
            return;
        }
        this.selected = view;
        if (view && view.item.def.kind === "headquarters") {
            // StateOnHeadQuarter.doClick opens PopupValue.
            this.city.panel.hide();
            this.city.openCompanyValue();
            return;
        }
        // Houses, shops, wonders and decorations are described by the map info box; the side panel is for other items.
        if (view && !hasMapInfoBox(view.item.def.kind))
            this.city.panel.show(view.item);
        else
            this.city.panel.hide();
    }
}
//# sourceMappingURL=MapInteractions.js.map