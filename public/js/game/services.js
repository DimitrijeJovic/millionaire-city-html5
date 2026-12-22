export const SERVICE_SKUS = ["moneyCollector", "contractSignator", "move"];
const HOUR = 3600000;
export function parseServices(root) {
    const out = new Map();
    for (const n of root._children ?? []) {
        const sku = String(n.sku);
        if (!SERVICE_SKUS.includes(sku))
            continue;
        const list = out.get(sku) ?? [];
        list.push({
            sku: sku, contractId: list.length, tid: String(n.tid ?? ""), hours: Number(n.timeDuration) || 0,
            priceCash: Math.trunc(Number(n.priceCash) || 0), priceCoins: Math.trunc(Number(n.priceCoins) || 0),
            renewalCash: Math.trunc(Number(n.offerPriceCash) || 0), waitHours: Math.trunc(Number(n.timeExpired) || 0),
        });
        out.set(sku, list);
    }
    return out;
}
export function emptyServices() {
    const idle = () => ({ until: 0, waitUntil: {}, renewal: false });
    return { moneyCollector: idle(), contractSignator: idle(), move: idle() };
}
export function parseServicesData(raw) {
    const out = emptyServices();
    try {
        const v = JSON.parse(raw ?? "{}");
        for (const sku of SERVICE_SKUS) {
            const s = v?.[sku];
            if (!s)
                continue;
            if (typeof s.until === "number" && Number.isFinite(s.until))
                out[sku].until = s.until;
            out[sku].renewal = s.renewal === true;
            for (const [k, t] of Object.entries(s.waitUntil ?? {}))
                if (typeof t === "number" && Number.isFinite(t))
                    out[sku].waitUntil[k] = t;
        }
    }
    catch {
        // A damaged entry means no service time.
    }
    return out;
}
export function serviceActive(data, sku, now) {
    return data[sku].until > now;
}
export function serviceTimeLeft(data, sku, now) {
    return Math.max(0, data[sku].until - now);
}
// Profile.SERVICES_TIME_WARNING_ABOUT_TO_EXPIRE / _HAS_EXPIRED and HudOwner.BLINK_TIMER.
export const SERVICE_EXPIRY_WARNING_MS = 5000;
export const SERVICE_EXPIRED_BLINK_MS = 2000;
const BLINK_MS = 400;
// Profile.servicesLogicUpdate: the HUD icon of a hired service is shown, blinks for its last 5 s and disappears.
// `expiredSince` is set for a service found expired when the city was loaded; its icon blinks for 2 s.
export function serviceIcon(leftMs, now, expiredSince) {
    const blinking = leftMs > 0 ? leftMs < SERVICE_EXPIRY_WARNING_MS : expiredSince !== undefined && now - expiredSince < SERVICE_EXPIRED_BLINK_MS;
    if (!blinking)
        return { visible: leftMs > 0, blinking };
    return { visible: Math.floor(now / BLINK_MS) % 2 === 0, blinking };
}
export const RENEWABLE_SKUS = ["moneyCollector", "contractSignator"];
// Services that ran out since they were last looked at. Their time is cleared, so each is reported once.
export function takeExpired(data, now) {
    const expired = SERVICE_SKUS.filter((sku) => data[sku].until > 0 && data[sku].until <= now);
    for (const sku of expired) {
        data[sku].until = 0;
        data[sku].renewal = RENEWABLE_SKUS.includes(sku);
    }
    return expired;
}
export function goldPrice(data, offer) {
    return data[offer.sku].renewal ? offer.renewalCash : offer.priceCash;
}
export function offerAvailable(data, offer, now) {
    return (data[offer.sku].waitUntil[String(offer.contractId)] ?? 0) <= now;
}
export function canBuy(data, offer, now, cash, coins) {
    if (!offerAvailable(data, offer, now))
        return "waiting";
    if (cash < goldPrice(data, offer))
        return "no_gold";
    if (coins < offer.priceCoins)
        return "no_coins";
    return null;
}
// Profile.servicesContract: the service runs from now for the offer's hours; the wait of a trial starts now.
export function buyService(data, offer, now, wallet) {
    if (canBuy(data, offer, now, wallet.cash, wallet.coins) !== null)
        return false;
    wallet.cash -= goldPrice(data, offer);
    wallet.coins -= offer.priceCoins;
    const s = data[offer.sku];
    s.until = now + offer.hours * HOUR;
    s.renewal = false;
    if (offer.waitHours > 0)
        s.waitUntil[String(offer.contractId)] = now + offer.waitHours * HOUR;
    return true;
}
// Tool.areaSetSize / areaMove: start = -(w >> 1), one tile further for an odd size, end = -start, and the tiles
// start <= t < end around the tile under the cursor (11 -> -6..5). Returns the inclusive tile range.
export function serviceArea(tileX, tileY, w, h) {
    const sx = -(w >> 1) - (w % 2 !== 0 ? 1 : 0);
    const sy = -(h >> 1) - (h % 2 !== 0 ? 1 : 0);
    return { x0: tileX + sx, y0: tileY + sy, x1: tileX - sx - 1, y1: tileY - sy - 1 };
}
// Tool.areaMove: an item is in the area when any tile of its base is.
export function inArea(area, f) {
    return f.x <= area.x1 && f.x + f.w - 1 >= area.x0 && f.y <= area.y1 && f.y + f.h - 1 >= area.y0;
}
//# sourceMappingURL=services.js.map