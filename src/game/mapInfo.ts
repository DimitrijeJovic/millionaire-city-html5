import { Mode } from "./economy.js";
import { TextLookup, convertNumberToString, convertTimeToString, localeTimeUnits } from "./textFormat.js";

// Map info boxes: InfoBoxHouse, InfoBoxCommerce, InfoBoxWonder (name and description), InfoBoxDecoration and
// InfoBoxAbandoned.
export type TimedInfoKind = "house" | "commerce";
export type MapInfoKind = TimedInfoKind | "wonder" | "decoration" | "disconnected";

export interface MapInfoItem {
  kind: string;
  mode: number | undefined;
  hqConnected: boolean;
  underConstruction: boolean;
  // A club that is looking for members.
  hiring?: boolean;
}

// StateOnRent.doDoMouseOver opens a box only in the modes of isInfoBoxAllowed, so an abandoned house and one with rent
// to collect have none, connected or not; doInfoBoxGetBox then picks the box. Wonders and decorations are StateOnBuilt.
export function mapInfoKind(item: MapInfoItem): MapInfoKind | null {
  if (item.underConstruction) return null;
  if (item.kind === "wonder" || item.kind === "decoration") return item.kind;
  // StateOnHireCrewOwner.doDoMouseOver.
  if (item.hiring) return item.hqConnected ? "wonder" : null;
  if (item.kind !== "house" && item.kind !== "commerce" && item.kind !== "club") return null;
  if (item.mode !== Mode.Renting && item.mode !== Mode.WaitingForContract) return null;
  if (!item.hqConnected) return "disconnected";
  // ItemDefinition.TYPE_INFO_BOX: a club has the box of a shop.
  if (item.kind !== "house") return "commerce";
  return item.mode === Mode.WaitingForContract ? "wonder" : "house";
}

// Items whose data is in a map info box instead of the side panel.
export function hasMapInfoBox(kind: string): boolean {
  return kind === "house" || kind === "commerce" || kind === "club" || kind === "wonder" || kind === "decoration";
}

export interface TextInfoData {
  kind: "wonder" | "disconnected";
  title: string;
  text: string;
}

export interface TimedInfoData {
  kind: TimedInfoKind;
  title: string;
  // The running period (contract income time for houses, the shop's income time) and what is left of it.
  periodMs: number;
  leftMs: number;
  income: number;
  xp: number;
  // ItemObject.getPopulation: a rented house's tenants; for a shop the tenants of its customer houses.
  attendance: number;
}

export interface DecorationInfoData {
  kind: "decoration";
  title: string;
  // influenceValue: percent added to the rent of the houses around it.
  bonusPercent: number;
}

export type MapInfoData = TextInfoData | TimedInfoData | DecorationInfoData;

export interface MapInfoView {
  texts: Record<string, string>;
  // InfoBoxAbandoned: the first sentence of Text is drawn in red.
  redPrefix?: string;
  colors: Record<string, string>;
  // DCFillBar value / max value: the elapsed part of the period.
  fill: number;
}

const RED = "#ff0000";
const GREEN = "#00ff00";

export function mapInfoView(d: MapInfoData, t: TextLookup): MapInfoView {
  if (d.kind === "house" || d.kind === "commerce") return timedInfoView(d, t);
  if (d.kind === "decoration") {
    return { texts: { TopText: d.title, DailyIncome: t("TID_DECORATION_INFO_HOUSES_BONUS", "Houses Bonus:"),
      DailyIncomeMoney: t("TID_GEN_PERCENTAGE", "%U%").replace("%U", "+" + convertNumberToString(d.bonusPercent, null, 0)) }, colors: {}, fill: 0 };
  }
  if (d.kind === "wonder") return { texts: { TopText: d.title, Text: d.text }, colors: {}, fill: 0 };
  return { texts: { TopText: d.title, Text: "\n" + t("TID_DISCONNECTED_SOLUTION", "Build roads to connect.") }, colors: {}, fill: 0,
    redPrefix: t("TID_DISCONNECTED_HOUSE", "This building is not connected to the Headquarters.") };
}

function timedInfoView(d: TimedInfoData, t: TextLookup): MapInfoView {
  const u = localeTimeUnits(t);
  const left = Math.max(0, Math.min(d.leftMs, d.periodMs));
  const fill = d.periodMs > 0 ? (d.periodMs - left) / d.periodMs : 0;
  const money = t("TID_COIN_SYMBOL", "$") + convertNumberToString(d.income, "thousand", 6);
  const colors: Record<string, string> = {};
  if (d.kind === "house") {
    // InfoBoxHouse: setTimer(convertTimeToString(t, false, true)); zero XP is red, zero income and tenants green.
    if (d.xp === 0) colors.DailyXP = RED;
    if (d.income === 0) colors.DailyIncomeMoney = GREEN;
    if (d.attendance === 0) colors.attendance_number = GREEN;
    return {
      texts: {
        TopText: d.title, Status: t("TID_CURRENT_STATUS", "Tenants:"), IncomeIn: convertTimeToString(left, u, true, false),
        DailyXP: t("TID_POINTS_XP", "%U XP").replace("%U", String(d.xp)), DailyIncomeMoney: money, attendance_number: String(d.attendance),
      },
      colors, fill,
    };
  }
  // InfoBoxCommerce: setTimer(convertTimeToString(t, false)); zero income and zero customers are red.
  if (d.income === 0) colors.DailyIncomeMoney = RED;
  if (d.attendance === 0) colors.attendance_number = RED;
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
export function mapInfoAnchor(item: { left: number; right: number; top: number; bottom: number }, rightBoxWidth: number,
  stageWidth: number): { side: "left" | "right"; x: number; y: number } {
  const y = (item.top + item.bottom) / 2;
  if (item.right + rightBoxWidth > stageWidth) return { side: "left", x: item.left, y };
  return { side: "right", x: item.right, y };
}

// StateItemObject.mInfoBoxTimer.
export const INFO_BOX_DELAY_MS = 400;
