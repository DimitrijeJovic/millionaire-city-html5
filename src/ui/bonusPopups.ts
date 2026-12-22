import { DailyOffer, DailyReward, LAST_STREAK_DAY } from "../game/dailyBonus.js";
import { TextLookup } from "../game/textFormat.js";
import { centred, closePopup } from "./CityPopups.js";
import { addDollarBackground } from "./dollarBackground.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";
import { IconStyle } from "./collectibleArt.js";

const BIRTHDAY_TEXT_SHIFT = -12;

// `layouts` and `ui` belong to the "daily_bonus" atlas.
export interface BonusArt {
  layouts: Record<string, PanelLayout>;
  ui: UiFrames;
  text: TextLookup;
  itemIcon: (sku: string) => IconStyle | null;
  // Profile.bossGenre 1: the popups show the female advisor.
  femaleAdvisor: boolean;
}

// PopupDailyReward: XINIT, XOFFSET and YOFFSET.
const FIRST_DAY_X = -235;
const DAY_WIDTH = 110;
const DAYS_Y = -100;
const BACKGROUND = "#47";
const FRAME = "#65";
// DailyReward and DailyBigReward: the box stands this far from its own size in the first frame.
const BOX_OFFSET: [number, number] = [7, 23];
const BIG_BOX_OFFSET: [number, number] = [10, 30];
const BIG_BOX = "Daily_Reward_special_01";
const REWARD_PICTURES: Partial<Record<DailyReward["type"], string>> = { exp: "Reward_Xp_2", coins: "Reward_coins_2", cash: "Reward_DC_cash_2" };
const ITEM_AREA: [number, number] = [90, 78];
const ITEM_CENTRE: [number, number] = [53, 67];

type DayStatus = "collected" | "current" | "pending";

export function dayStatus(day: number, streakDay: number): DayStatus {
  if (day === streakDay) return "current";
  return day < streakDay ? "collected" : "pending";
}

export function rewardAmount(reward: DailyReward, coinSymbol: string): string {
  return reward.type === "coins" ? coinSymbol + reward.amount : String(reward.amount);
}

// A gift box of the popup. It rests on its last frame and plays from the first one when it is opened.
class GiftBox {
  readonly frames: number;
  readonly panel: SwfPanel;
  private frame: number;

  constructor(layout: PanelLayout, ui: UiFrames) {
    this.frames = Object.keys(layout.layers).length;
    this.panel = new SwfPanel(layout, ui);
    this.frame = this.frames;
    this.panel.showFrame("clip", this.frame);
  }

  // Shows the next frame; false when it was the last one.
  step(): boolean {
    this.frame = (this.frame % this.frames) + 1;
    this.panel.showFrame("clip", this.frame);
    return this.frame < this.frames;
  }
}

// PopupDailyReward: the five days with the box of today, which the player opens before going on.
export class DailyRewardPopup {
  private opening: { box: GiftBox; day: SwfPanel; reward: DailyReward } | null = null;
  private panel: SwfPanel | null = null;

  constructor(private readonly host: HTMLElement, private readonly art: BonusArt, private readonly claim: () => DailyReward | null,
    // The box of today is open; `at` is the middle of the place of its button, which is free now.
    private readonly opened: (day: HTMLElement, at: [number, number]) => void = () => undefined) {}

  show(offer: DailyOffer): void {
    const { layouts, ui, text, femaleAdvisor } = this.art;
    const layout = layouts.popup_dailyreward;
    const p = new SwfPanel(layout, ui, new Set(femaleAdvisor ? ["boss"] : []));
    addDollarBackground(p, text, BACKGROUND, p.layer("boss") ? "boss" : FRAME);
    if (femaleAdvisor) p.insert(new SwfPanel(layouts.boss_02, ui), layout.origins!.boss, FRAME);
    // The window of the birthday week itself is missing from the game's files; its texts stand in the usual one.
    const isBirthday = offer.reward.date !== null;
    p.setText("Caption", isBirthday ? text("TID_BIRTHDAY_POPUP_TITLE", "Join the Party!") : text("TID_DAILY_BONUS_TITLE", "Daily Prizes!"), true);
    p.setText("TextInfo", isBirthday ? text("TID_BIRTHDAY_POPUP_BODY", "") : text("TID_DAILY_BONUS_BODY", "Better prizes each consecutive day you play!"));
    // Three lines, where the usual text has two.
    if (isBirthday) p.textElement("TextInfo")!.style.translate = `0 ${BIRTHDAY_TEXT_SHIFT}px`;
    p.setText("ConfirmButton/ButtonText/Caption", text("TID_DAILY_BONUS_BUTTON", "Play"), true);
    p.makeButton("ConfirmButton", () => closePopup(this.host));
    p.setDisabled("ConfirmButton", true);
    for (let day = 1; day <= LAST_STREAK_DAY; day++) p.insert(this.dayPanel(day, offer), [FIRST_DAY_X + (day - 1) * DAY_WIDTH, DAYS_Y]);
    this.panel = p;
    this.opening = null;
    centred(this.host, p);
  }

  // One 40 ms step of the opening box.
  step(): void {
    if (!this.opening || this.opening.box.step()) return;
    const { box, day, reward } = this.opening;
    this.opening = null;
    box.panel.root.remove();
    this.addReward(day, reward);
    this.panel?.setDisabled("ConfirmButton", false);
    const button = day.layout.layers.okButton;
    this.opened(day.root, [button.x + button.w / 2 - day.minX, button.y + button.h / 2 - day.minY]);
  }

  private dayPanel(day: number, offer: DailyOffer): SwfPanel {
    const { layouts, ui, text } = this.art;
    const status = dayStatus(day, offer.streakDay);
    const big = day === LAST_STREAK_DAY;
    const p = new SwfPanel(layouts[`popup_box_dailyreward${big ? "_special" : ""}${status === "pending" ? "_lock" : ""}`], ui,
      new Set(status === "collected" ? ["okButton"] : []));
    p.setText(big ? "Caption" : "mTitle", text("TID_DAILY_BONUS_DAY", "Day %U").replace("%U", String(day)), true);
    p.setText("okButton/#34/Caption", text("TID_BUTTON_OK", "Ok"), true);
    const taken = status === "collected" ? offer.collected[day - 1] : null;
    if (taken) {
      this.addReward(p, taken);
      return p;
    }
    const boxLayout = layouts[big ? BIG_BOX : `Daily_Reward_0${day}`];
    const box = new GiftBox(boxLayout, ui);
    const [dx, dy] = big ? BIG_BOX_OFFSET : BOX_OFFSET;
    p.insert(box.panel, [boxLayout.layers.clip.w + dx, boxLayout.layers.clip.h + dy]);
    if (status === "pending") p.setDisabled("okButton", true);
    else p.makeButton("okButton", () => this.open(p, box));
    return p;
  }

  // The reward is paid with the click; the animation only shows it.
  private open(day: SwfPanel, box: GiftBox): void {
    if (this.opening) return;
    const reward = this.claim();
    if (!reward) return;
    day.setVisible("okButton", false);
    this.opening = { box, day, reward };
  }

  private addReward(day: SwfPanel, reward: DailyReward): void {
    const name = REWARD_PICTURES[reward.type];
    if (name) {
      const picture = new SwfPanel(this.art.layouts[name], this.art.ui);
      picture.setText("TextInfo", rewardAmount(reward, this.art.text("TID_COIN_SYMBOL", "$")), true);
      day.insert(picture, [0, 0]);
    } else if (reward.itemSku !== null) this.addItem(day, reward.itemSku);
  }

  private addItem(day: SwfPanel, sku: string): void {
    const style = this.art.itemIcon(sku);
    if (!style) return;
    const [w, h] = [parseFloat(String(style.width)), parseFloat(String(style.height))];
    const el = document.createElement("div");
    el.className = "shop-icon";
    Object.assign(el.style, style, { left: `${ITEM_CENTRE[0] - day.minX - w / 2}px`, top: `${ITEM_CENTRE[1] - day.minY - h / 2}px`,
      transform: `scale(${Math.min(1, ITEM_AREA[0] / w, ITEM_AREA[1] / h)})` });
    day.root.append(el);
  }
}

// PopupDailyIncome: what an NPC pays for a visit; `accept` runs when the player closes it.
export function showNpcIncome(host: HTMLElement, art: BonusArt, coins: number, accept: () => void): void {
  const p = new SwfPanel(art.layouts[art.femaleAdvisor ? "popup_stocks_background_02" : "popup_stocks_background_01"], art.ui);
  p.setText("Caption", art.text("TID_POPUP_LEVEL_TITLE", "Congratulations!"), true);
  p.setText("Text1", art.text("TID_POPUP_DAILY_BONUS_TEXT_1", "Today's Daily Bonus"), true);
  p.setText("TextInfo", art.text("TID_POPUP_DAILY_BONUS_TEXT_2", "Come back every day to get your daily bonus!"));
  p.setText("Money", art.text("TID_COIN_SYMBOL", "$") + coins, true);
  p.makeButton("OkButton", () => {
    closePopup(host);
    accept();
  });
  centred(host, p);
}
