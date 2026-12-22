import { signsContracts } from "../game/definitions.js";
import { itemIncomeTimeMs } from "../game/economy.js";
import { INFO_BOX_DELAY_MS, mapInfoKind } from "../game/mapInfo.js";
import { MapInfoBox } from "../ui/MapInfoBox.js";
import { itemDescription } from "../ui/shopInfo.js";
const MAP_INFO_REFRESH_MS = 250;
// The info box of the item under the pointer.
export class MapInfoController {
    constructor(city) {
        this.city = city;
        this.shownFor = null;
        this.shownKind = null;
        this.timer = 0;
        this.sinceRefresh = 0;
    }
    setup() {
        this.box = new MapInfoBox(document.getElementById("map-info"), this.city.layouts, this.city.uiFrames, this.city.lookup);
    }
    kindOf(view) {
        const { sid, def } = view.item;
        if (this.city.market.isRival(sid))
            return "wonder";
        return mapInfoKind({ kind: def.kind, mode: this.city.state.item(sid)?.state?.mode, hqConnected: this.city.state.isHqConnected(sid),
            underConstruction: this.city.builder.constructionLeftMs(sid) !== null, hiring: this.city.state.hiredCrew(sid) !== null });
    }
    dataOf(view) {
        const kind = this.kindOf(view);
        if (!kind)
            return null;
        const title = (this.city.texts[view.item.def.tid] ?? view.item.def.name).trim();
        if (kind === "decoration")
            return { kind, title, bonusPercent: Number(view.item.def.attributes.influenceValue ?? 0) || 0 };
        if (kind === "wonder" || kind === "disconnected")
            return { kind, title, text: itemDescription(view.item.def, this.city.lookup) };
        const it = this.city.state.item(view.item.sid);
        if (!it?.state)
            return null;
        const s = it.state;
        const elapsed = Math.max(0, this.city.gameTime.now() - s.savedAt);
        const tenantsOf = (sku) => Math.trunc(Number(this.city.state.defs.get(sku ?? "")?.attributes.tenants ?? 0)) || 0;
        if (signsContracts(view.item.def)) {
            const contract = s.contractSku ? this.city.rules.contracts.get(s.contractSku) : undefined;
            const period = contract?.incomeTimeMs ?? 0;
            const left = Math.max(0, s.timeMs - elapsed);
            const income = this.city.state.incomeFor(it.sid);
            return { kind, title, periodMs: period, leftMs: left, income: income?.coins ?? 0, xp: income?.xp ?? 0,
                attendance: kind === "commerce" ? this.city.state.tenantsAround(it.sid) : contract ? tenantsOf(it.sku) : 0 };
        }
        const period = itemIncomeTimeMs(view.item.def);
        const left = Math.max(0, s.timeMs - elapsed);
        const income = this.city.state.shopIncomeFor(it.sid);
        return { kind, title, periodMs: period, leftMs: left, income: income?.coins ?? 0, xp: income?.xp ?? 0, attendance: this.city.state.tenantsAround(it.sid) };
    }
    itemScreenRect(view) {
        const b = view.sprite.getBounds();
        const cam = this.city.cameras.main;
        const sx = (x) => ((x - cam.worldView.x) * cam.zoom) / this.city.dpr;
        const sy = (y) => ((y - cam.worldView.y) * cam.zoom) / this.city.dpr;
        return { left: sx(b.left), right: sx(b.right), top: sy(b.top), bottom: sy(b.bottom) };
    }
    // StateItemObject: the info box opens INFO_BOX_DELAY_MS after the pointer rests on an item and closes when it leaves.
    schedule(view) {
        window.clearTimeout(this.timer);
        if (this.shownFor !== view) {
            this.box.hide();
            this.shownFor = null;
        }
        if (!view || this.city.build.placement || !this.kindOf(view))
            return;
        this.timer = window.setTimeout(() => {
            const data = this.city.interactions.hovered === view ? this.dataOf(view) : null;
            if (!data)
                return;
            this.shownFor = view;
            this.shownKind = data.kind;
            this.box.show(data, this.itemScreenRect(view));
        }, INFO_BOX_DELAY_MS);
    }
    close() {
        window.clearTimeout(this.timer);
        this.box?.hide();
    }
    refresh(delta) {
        if (!this.shownFor)
            return;
        this.sinceRefresh += delta;
        if (this.sinceRefresh < MAP_INFO_REFRESH_MS)
            return;
        this.sinceRefresh = 0;
        const data = this.dataOf(this.shownFor);
        if (data && data.kind === this.shownKind)
            this.box.update(data);
        // Another state has another box, which opens after the usual delay.
        else
            this.reopen(this.shownFor);
    }
    reopen(view) {
        this.schedule(null);
        this.schedule(view);
    }
}
//# sourceMappingURL=MapInfoController.js.map