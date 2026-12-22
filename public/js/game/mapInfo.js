import { Mode } from "./economy.js";
import { convertNumberToString, convertTimeToString, localeTimeUnits } from "./textFormat.js";
// StateOnRent.doDoMouseOver opens a box only in the modes of isInfoBoxAllowed, so an abandoned house and one with rent
// to collect have none, connected or not; doInfoBoxGetBox then picks the box. Wonders and decorations are StateOnBuilt.
export function mapInfoKind(item) {
    if (item.underConstruction)
        return null;
    if (item.kind === "wonder" || item.kind === "decoration")
        return item.kind;
    // StateOnHireCrewOwner.doDoMouseOver.
    if (item.hiring)
        return item.hqConnected ? "wonder" : null;
    if (item.kind !== "house" && item.kind !== "commerce" && item.kind !== "club")
        return null;
    if (item.mode !== Mode.Renting && item.mode !== Mode.WaitingForContract)
        return null;
    if (!item.hqConnected)
        return "disconnected";
    // ItemDefinition.TYPE_INFO_BOX: a club has the box of a shop.
    if (item.kind !== "house")
        return "commerce";
    return item.mode === Mode.WaitingForContract ? "wonder" : "house";
}
// Items whose data is in a map info box instead of the side panel.
export function hasMapInfoBox(kind) {
    return kind === "house" || kind === "commerce" || kind === "club" || kind === "wonder" || kind === "decoration";
}
const RED = "#ff0000";
const GREEN = "#00ff00";
export function mapInfoView(d, t) {
    if (d.kind === "house" || d.kind === "commerce")
        return timedInfoView(d, t);
    if (d.kind === "decoration") {
        return { texts: { TopText: d.title, DailyIncome: t("TID_DECORATION_INFO_HOUSES_BONUS", "Houses Bonus:"),
                DailyIncomeMoney: t("TID_GEN_PERCENTAGE", "%U%").replace("%U", "+" + convertNumberToString(d.bonusPercent, null, 0)) }, colors: {}, fill: 0 };
    }
    if (d.kind === "wonder")
        return { texts: { TopText: d.title, Text: d.text }, colors: {}, fill: 0 };
    return { texts: { TopText: d.title, Text: "\n" + t("TID_DISCONNECTED_SOLUTION", "Build roads to connect.") }, colors: {}, fill: 0,
        redPrefix: t("TID_DISCONNECTED_HOUSE", "This building is not connected to the Headquarters.") };
}
function timedInfoView(d, t) {
    const u = localeTimeUnits(t);
    const left = Math.max(0, Math.min(d.leftMs, d.periodMs));
    const fill = d.periodMs > 0 ? (d.periodMs - left) / d.periodMs : 0;
    const money = t("TID_COIN_SYMBOL", "$") + convertNumberToString(d.income, "thousand", 6);
    const colors = {};
    if (d.kind === "house") {
        // InfoBoxHouse: setTimer(convertTimeToString(t, false, true)); zero XP is red, zero income and tenants green.
        if (d.xp === 0)
            colors.DailyXP = RED;
        if (d.income === 0)
            colors.DailyIncomeMoney = GREEN;
        if (d.attendance === 0)
            colors.attendance_number = GREEN;
        return {
            texts: {
                TopText: d.title, Status: t("TID_CURRENT_STATUS", "Tenants:"), IncomeIn: convertTimeToString(left, u, true, false),
                DailyXP: t("TID_POINTS_XP", "%U XP").replace("%U", String(d.xp)), DailyIncomeMoney: money, attendance_number: String(d.attendance),
            },
            colors, fill,
        };
    }
    // InfoBoxCommerce: setTimer(convertTimeToString(t, false)); zero income and zero customers are red.
    if (d.income === 0)
        colors.DailyIncomeMoney = RED;
    if (d.attendance === 0)
        colors.attendance_number = RED;
    return {
        texts: {
            TopText: d.title, Income_Bonus: t("TID_SHOP_RENT", "Income"), attendance: t("TID_ATTENDANCE", "Customers:"),
            IncomeIn: convertTimeToString(left, u, false, false), DailyIncomeMoney: money, attendance_number: String(d.attendance),
        },
        colors, fill,
    };
}
// InfoBox.show: the box opens at the item's right edge (vertical centre) unless the right box would leave the
// stage; then the left box opens at the item's left edge.
export function mapInfoAnchor(item, rightBoxWidth, stageWidth) {
    const y = (item.top + item.bottom) / 2;
    if (item.right + rightBoxWidth > stageWidth)
        return { side: "left", x: item.left, y };
    return { side: "right", x: item.right, y };
}
// StateItemObject.mInfoBoxTimer.
export const INFO_BOX_DELAY_MS = 400;
//# sourceMappingURL=mapInfo.js.map