import { SoundId } from "../audio/AudioEvents.js";
import { signsContracts } from "../game/definitions.js";
import { Mode } from "../game/economy.js";
import { TILE } from "../game/geometry.js";
import { SERVICE_SKUS, buyService, inArea, parseServices, parseServicesData, serviceActive, serviceArea, serviceIcon, serviceTimeLeft, takeExpired } from "../game/services.js";
import { safeGet, safeSet } from "../services/localSettings.js";
import { showNoticePopup } from "../ui/CityPopups.js";
import { MultifunctionBar, showServicePopup } from "../ui/Contractors.js";
import { HOVER_GLOW, ICON_DEPTH } from "./cityContext.js";
const SERVICE_ICON_REFRESH_MS = 100;
// Hired contractors: Rent Collector and Contract Renewal work on an area, the crane operator moves an item.
export class ContractorsController {
    constructor(city) {
        this.city = city;
        this.iconTimer = 0;
        // Services found expired when the city was loaded: their icons blink for a moment.
        this.expiredSince = new Map();
        // Contractors (Rent Collector, Contract Renewal): the active area tool, its pulsing area and the bought time.
        this.multiBar = null;
        this.serviceTool = null;
        this.moveTool = false;
        // The move tool uses the free moves from the storage.
        this.freeMove = false;
        this.area = null;
        this.alpha = { value: 0.1, speed: 0.01 };
        this.highlighted = [];
        this.offers = new Map();
    }
    setup() {
        this.offers = parseServices(this.city.cache.json.get("rules:servicesDefinitions.json"));
        this.services = parseServicesData(safeGet(this.city.keys.services));
        if (!this.city.visitCity)
            this.expire((sku, now) => this.expiredSince.set(sku, now));
        const layout = this.city.layouts.button_multifuncion;
        if (!layout || this.city.visitCity)
            return;
        this.multiBar = new MultifunctionBar(layout, this.city.uiFrames, this.city.lookup, (t) => this.startTool(t), true);
        this.city.toolbar.attach(this.multiBar.panel);
        this.area = this.city.add.graphics().setDepth(ICON_DEPTH - 1);
    }
    expire(onExpired) {
        const now = this.city.gameTime.now();
        const expired = takeExpired(this.services, now);
        if (!expired.length)
            return;
        for (const sku of expired)
            onExpired(sku, now);
        safeSet(this.city.keys.services, JSON.stringify(this.services));
    }
    // Profile.servicesLogicUpdate: icons with the time left, and Tool.serviceEnd when a service runs out in use.
    refreshIcons() {
        if (this.city.visitCity)
            return;
        this.expire((sku) => {
            this.city.audio.sfx(SoundId.Service);
            if (this.serviceTool === sku)
                this.city.setTool("select");
        });
        const now = this.city.gameTime.now();
        for (const sku of SERVICE_SKUS) {
            const left = serviceTimeLeft(this.services, sku, now);
            this.city.hud.setService(sku, serviceIcon(left, now, this.expiredSince.get(sku)), left);
        }
    }
    startTool(t) {
        if (t === "move") {
            this.startMoveTool();
            return;
        }
        this.city.setTool("select");
        this.serviceTool = t;
        this.multiBar?.setSelected(t);
        this.multiBar?.setOpen(false);
        const left = serviceTimeLeft(this.services, t, this.city.gameTime.now());
        this.multiBar?.panel.layer(t === "moneyCollector" ? "collector" : "contract")?.setAttribute("title", left > 0 ? `${Math.ceil(left / 3600000)} h left` : "not hired");
    }
    // ToolMove.start: STATE_WAITING_FOR_ITEM until an own movable item is clicked.
    startMoveTool() {
        this.city.setTool("select");
        this.moveTool = true;
        this.multiBar?.setSelected("move");
        this.multiBar?.setOpen(false);
    }
    // ToolMove with a stored free move.
    startFreeMove() {
        this.startMoveTool();
        this.freeMove = true;
    }
    stopTool() {
        this.moveTool = false;
        this.freeMove = false;
        this.serviceTool = null;
        this.multiBar?.setSelected(null);
        this.area?.clear();
        for (const v of this.highlighted)
            v.sprite.preFX?.clear();
        this.highlighted = [];
    }
    areaSize(t) {
        const s = this.city.cache.json.get("rules:settings.json")._children?.[0] ?? {};
        return t === "moneyCollector" ? [Number(s.moneyCollectorAreaX ?? 11), Number(s.moneyCollectorAreaY ?? 11)]
            : [Number(s.contractSignatorAreaX ?? 11), Number(s.contractSignatorAreaY ?? 11)];
    }
    // Tool.areaMove: the area follows the tile under the cursor; ToolMoneyCollector affects own items with income ready,
    // ToolContractSignator houses and clubs waiting for a contract (isIncomeReady / isContractSignReady).
    affectedBy(t, tile) {
        const [w, h] = this.areaSize(t);
        const area = serviceArea(tile.x, tile.y, w, h);
        return this.city.items.views.filter((v) => {
            if (!this.city.state.isHqConnected(v.item.sid))
                return false;
            const mode = this.city.state.item(v.item.sid)?.state?.mode;
            const ready = t === "moneyCollector" ? mode === Mode.GetRent : signsContracts(v.item.def) && mode === Mode.WaitingForContract;
            return ready && inArea(area, { x: v.item.tileX, y: v.item.tileY, w: v.item.def.baseCols, h: v.item.def.baseRows });
        });
    }
    drawArea(p) {
        const t = this.serviceTool;
        if (!t || !this.area)
            return;
        const tile = this.city.build.pointerTile(p);
        const [w, h] = this.areaSize(t);
        const a = serviceArea(tile.x, tile.y, w, h);
        const g = this.area;
        g.clear();
        // Tool.areaDraw: AREA_COLOR 0x00ff00, alpha pulsing between AREA_MIN_ALPHA 0.1 and AREA_MAX_ALPHA 0.4.
        g.fillStyle(0x00ff00, this.alpha.value).fillRect(a.x0 * TILE, a.y0 * TILE, (a.x1 - a.x0 + 1) * TILE, (a.y1 - a.y0 + 1) * TILE);
        g.lineStyle(2, 0x00ff00, Math.min(1, this.alpha.value + 0.4)).strokeRect(a.x0 * TILE, a.y0 * TILE, (a.x1 - a.x0 + 1) * TILE, (a.y1 - a.y0 + 1) * TILE);
        const affected = this.affectedBy(t, tile);
        for (const v of this.highlighted)
            if (!affected.includes(v))
                v.sprite.preFX?.clear();
        for (const v of affected)
            if (!this.highlighted.includes(v))
                v.sprite.preFX?.addGlow(HOVER_GLOW, 3, 0, false, 0.1, 10);
        this.highlighted = affected;
    }
    update(steps, delta) {
        for (let i = 0; i < steps; i++)
            this.stepAlpha();
        if (this.serviceTool)
            this.drawArea(this.city.input.activePointer);
        this.iconTimer += delta;
        if (this.iconTimer >= SERVICE_ICON_REFRESH_MS) {
            this.iconTimer = 0;
            this.refreshIcons();
        }
    }
    stepAlpha() {
        const a = this.alpha;
        a.value += a.speed;
        if (a.value >= 0.4) {
            a.value = 0.4;
            a.speed = -Math.abs(a.speed);
        }
        if (a.value <= 0.1) {
            a.value = 0.1;
            a.speed = Math.abs(a.speed);
        }
    }
    // Tool.areaClick: without hired time the contractor's popup offers the service; after hiring (or with time left)
    // the service applies to the area.
    click(p) {
        const t = this.serviceTool;
        if (!t)
            return;
        const tile = this.city.build.pointerTile(p);
        if (serviceActive(this.services, t, this.city.gameTime.now())) {
            this.apply(t, tile);
            return;
        }
        this.offer(t, () => this.apply(t, tile));
    }
    // The renewal costs less only while its offer is open (PopupRentMoneyCollector.close).
    offer(t, hired = () => undefined) {
        showServicePopup(document.getElementById("popup-host"), this.city.layouts, this.city.uiFrames, this.city.lookup, t, this.offers.get(t) ?? [], this.services, () => ({ cash: this.city.state.data.profile.cash, coins: this.city.state.data.profile.coins }), () => this.city.gameTime.now(), (offer) => {
            const wallet = { cash: this.city.state.data.profile.cash, coins: this.city.state.data.profile.coins };
            if (!buyService(this.services, offer, this.city.gameTime.now(), wallet))
                return;
            const prof = this.city.state.data.profile;
            prof.cash = wallet.cash;
            prof.coins = wallet.coins;
            safeSet(this.city.keys.services, JSON.stringify(this.services));
            this.city.audio.sfx(SoundId.Service);
            this.city.persist();
            this.city.refreshHud(false);
            this.startTool(t);
            hired();
        }, () => {
            this.city.audio.interface(SoundId.Denied);
            showNoticePopup(document.getElementById("popup-host"), this.city.layouts.popup_confirm, this.city.uiFrames, this.city.lookup("TID_NO_GOLD_TITLE", "Not Enough Gold"), this.city.lookup("TID_NO_GOLD_BODY", "You don't have enough gold."));
        }, () => this.declineRenewal(t));
    }
    declineRenewal(sku) {
        if (!this.services[sku].renewal)
            return;
        this.services[sku].renewal = false;
        safeSet(this.city.keys.services, JSON.stringify(this.services));
    }
    apply(t, tile) {
        const affected = this.affectedBy(t, tile);
        if (affected.length === 0)
            return;
        if (t === "moneyCollector") {
            // ToolMoneyCollector.areaDoClick: each item is collected as if clicked.
            for (const v of affected)
                this.city.collect(v);
            return;
        }
        // ToolContractSignator.areaApplyService: ContractBoxMultiple for the houses in the area.
        this.city.contracts.openForAll(affected);
    }
}
//# sourceMappingURL=ContractorsController.js.map