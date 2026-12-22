import { SoundId } from "../audio/AudioEvents.js";
import { FREE_MOVE_SKU, Gift } from "../game/gifts.js";
import { OpenedBox } from "../game/gameState.js";
import { IconStyle } from "../ui/collectibleArt.js";
import { showPrizePopup } from "../ui/extraPopups.js";
import { ASSETS, CityContext } from "./cityContext.js";

const GIFT_PICTURE = [125, 105];
const PRIZE_PICTURE = [199, 165];

function picture(name: string, [width, height]: number[]): IconStyle {
  return { backgroundImage: `url("${ASSETS}icons/gifts/${name}.png")`, backgroundSize: "contain", backgroundRepeat: "no-repeat", width: `${width}px`, height: `${height}px` };
}

export function giftPicture(gift: Gift): IconStyle {
  return picture(gift.type, GIFT_PICTURE);
}

// Using what waits in the storage.
export class GiftsController {
  constructor(private readonly city: CityContext) {}

  use(sku: string): void {
    const gift = this.city.gifts.gifts.get(sku);
    if (sku === FREE_MOVE_SKU) this.city.contractors.startFreeMove();
    else if (gift) this.open(sku);
    else void this.city.build.startPlacement(sku, true);
  }

  private open(sku: string): void {
    const opened = this.city.state.openBox(sku);
    if (!opened) return;
    this.city.audio.sfx(SoundId.PrizeBox);
    this.city.afterProgress(true);
    this.city.storage.show();
    const { prize } = opened;
    showPrizePopup(document.getElementById("popup-host")!, this.city.extrasArt(), picture(prize.picture, PRIZE_PICTURE),
      prize.itemSku === null ? null : this.city.itemIcon(prize.itemSku), this.caption(opened));
  }

  private caption({ prize, amount }: OpenedBox): string {
    const { lookup, state } = this.city;
    if (prize.type === "cash") return lookup(prize.tid, "$") + amount.toLocaleString("en-US");
    if (prize.type === "exp") return lookup("TID_COLLECTIBLES_REWARD_EXP", "%U XP").replace("%U", amount.toLocaleString("en-US"));
    if (prize.type === "gold") return `${amount} ${lookup(prize.tid, "Gold")}`;
    if (prize.type === "move") return lookup(prize.tid, "%U free moves").replace("%U", String(amount));
    const def = state.defs.get(prize.itemSku!)!;
    return lookup(def.tid, def.name).trim();
  }
}
