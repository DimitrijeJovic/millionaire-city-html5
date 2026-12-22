import { Builder, itemValue, stateOfNewItem } from "./construction.js";
import { GameState, RivalItem, SavedItem } from "./gameState.js";
import { MAP_COLS } from "./geometry.js";

// StateItemObject.SELL_BAR_TIME: the bar over a building that is being bought.
export const SELL_BAR_TIME_MS = 3000;

export type RivalPurchaseError = "unknown" | "not_ready" | "coins";

// The rival's buildings (StateOnIA). They are always for sale, because RulesFacade.areRivalCompanySalesTemporal is false.
export class RivalMarket {
  constructor(private readonly game: GameState, private readonly builder: Builder, private readonly sellPricePercentage: number) {}

  private find(sid: number): RivalItem | undefined {
    return this.game.data.rivals.find((r) => r.sid === sid);
  }

  isRival(sid: number): boolean {
    return this.find(sid) !== undefined;
  }

  // ItemObject.getSellPrice: a part of the building's value and of the price of the plots under it.
  price(sid: number): number | null {
    const def = this.game.defs.get(this.find(sid)?.sku ?? "");
    if (!def) return null;
    const value = itemValue(def) + def.baseCols * def.baseRows * this.builder.terrainPrice();
    return Math.trunc((value * this.sellPricePercentage) / 100);
  }

  startPurchase(sid: number, now: number): boolean {
    const rival = this.find(sid);
    if (!rival || rival.purchase) return false;
    rival.purchase = { timeMs: SELL_BAR_TIME_MS, savedAt: now };
    return true;
  }

  // Time until the purchase can be finished with a click; null when nobody is buying the building.
  purchaseLeftMs(sid: number, now: number): number | null {
    const purchase = this.find(sid)?.purchase;
    return purchase ? Math.max(0, purchase.timeMs - Math.max(0, now - purchase.savedAt)) : null;
  }

  // NotificationSellingEnd.onAccept: the payment and the change of the owner are one change of the save.
  finishPurchase(sid: number, now: number): RivalPurchaseError | null {
    const rival = this.find(sid);
    const def = this.game.defs.get(rival?.sku ?? "");
    const price = this.price(sid);
    if (!rival || !def || price === null) return "unknown";
    if (this.purchaseLeftMs(sid, now) !== 0) return "not_ready";
    const { data } = this.game;
    if (data.profile.coins < price) return "coins";
    data.profile.coins -= price;
    data.rivals = data.rivals.filter((r) => r !== rival);
    const { sku, x, y } = rival;
    const item: SavedItem = { sid, sku, x, y, state: stateOfNewItem(sid, def, now) };
    data.items.push(item);
    this.addPlots(item, def.baseCols, def.baseRows);
    this.game.mapChanged();
    return null;
  }

  private addPlots({ x, y }: SavedItem, cols: number, rows: number): void {
    const { terrain } = this.game.data;
    const owned = new Set(terrain.map(([tx, ty]) => ty * MAP_COLS + tx));
    for (let i = 0; i < cols * rows; i++) {
      const [tx, ty] = [x + (i % cols), y + Math.floor(i / cols)];
      if (!owned.has(ty * MAP_COLS + tx)) terrain.push([tx, ty]);
    }
  }
}
