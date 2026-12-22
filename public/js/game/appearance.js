// What collection rewards change in the city: the skin of the headquarters and the banner plane.
export const DEFAULT_HQ_SKIN = "HeadQuarter_01";
export const DEFAULT_PLANE = "plain";
export const AIR_SHOW_PLANE = "plane_04";
// skinDefinitions.xml, in the order of Cursor.CURSOR_HQ_01 + skin index.
const HQ_SKINS = [DEFAULT_HQ_SKIN, "HeadQuarter_02", "HeadQuarter_03", "HeadQuarter_04"];
const PLANES = [DEFAULT_PLANE, "plane_02", "plane_03", AIR_SHOW_PLANE];
export function knownHqSkin(sku) {
    return sku !== undefined && HQ_SKINS.includes(sku) ? sku : DEFAULT_HQ_SKIN;
}
export function knownPlane(sku) {
    return sku !== undefined && PLANES.includes(sku) ? sku : DEFAULT_PLANE;
}
// The first skin is the art of the HeadQuarter item itself.
export function hqArtSku(skin) {
    return knownHqSkin(skin) === DEFAULT_HQ_SKIN ? "HeadQuarter" : skin;
}
// ItemDefinition.getSkuToLoad: an item with useAdvisor has one art per advisor. The first advisor's is the item's own.
export function advisorArtSku(sku, bossGenre, art) {
    const cindy = sku + "_Cindy";
    return bossGenre === 1 && cindy in art ? cindy : sku;
}
// A club stands under a cover until it is opened.
export function coveredArtSku(sku) {
    return sku + "_covered";
}
export function hqCursorSymbol(skin) {
    return "cursor_hq_" + knownHqSkin(skin).slice(-2);
}
//# sourceMappingURL=appearance.js.map