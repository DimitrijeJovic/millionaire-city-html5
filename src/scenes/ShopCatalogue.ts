import { advisorArtSku } from "../game/appearance.js";
import { ItemDefinition } from "../game/definitions.js";
import { SpecialTab, isAllowedInShop, shopAvailability, specialTabItems } from "../game/shop.js";
import { ShopEntry } from "../ui/ShopPanel.js";
import { StorageEntry } from "../ui/StoragePanel.js";
import { UiAtlas, UiFrames } from "../ui/SwfPanel.js";
import { IconStyle } from "../ui/collectibleArt.js";
import { giftPicture } from "./GiftsController.js";
import { ASSETS, CityContext } from "./cityContext.js";

// What the shop and the storage offer.
export class ShopCatalogue {
  private iconFrames: UiFrames | null = null;

  constructor(private readonly city: CityContext) {}

  itemIcon(sku: string): IconStyle | null {
    const gift = this.city.gifts.gifts.get(sku);
    if (gift) return giftPicture(gift);
    const name = this.city.manifest.items[advisorArtSku(sku, this.city.bossGenre(), this.city.manifest.items)]?.icon;
    const icons = this.city.cache.json.get("shop_icons") as UiAtlas | undefined;
    if (!icons || !name) return null;
    this.iconFrames ??= new UiFrames(icons, ASSETS + "atlas/");
    const el = document.createElement("div");
    if (!this.iconFrames.apply(el, name)) return null;
    const { backgroundImage, backgroundSize, backgroundPosition, width, height } = el.style;
    return { backgroundImage, backgroundSize, backgroundPosition, width, height };
  }

  // StorageManager: one entry per stored sku with the number of units, in the order they were received. Of a gift the
  // storage also shows how many it can hold.
  storageEntries(): StorageEntry[] {
    const counts = new Map<string, number>();
    for (const sku of this.city.state.data.storage) counts.set(sku, (counts.get(sku) ?? 0) + 1);
    return [...counts].flatMap(([sku, count]) => {
      const gift = this.city.gifts.gifts.get(sku);
      if (gift) return [{ sku, name: this.city.lookup(gift.tid, sku).trim(), count: `${count}/${gift.maxAmount}` }];
      const def = this.city.state.defs.get(sku);
      if (!def || this.city.manifest.items[sku]?.status !== "ok") return [];
      return [{ sku, name: this.city.lookup(def.tid, def.name).trim(), count: `x${count}` }];
    });
  }

  // Items the original still sells first, then the limited-time items whose offer has ended. Those stay locked
  // unless the option to offer expired items is on (Trainer), which stands for the original local server: it removed the end dates.
  // The club is offered with the houses (its shopTab) while the option is on and the city has none.
  shopEntries(kind: ItemDefinition["kind"]): ShopEntry[] {
    const now = this.city.gameTime.now();
    const hasClub = this.city.state.data.items.some((i) => this.city.state.defs.get(i.sku)?.kind === "club");
    const clubs = kind === "house" && this.city.preferences.options.club && !this.city.tutorial && !hasClub ? this.shopEntries("club") : [];
    const art = [...this.city.state.defs.values()].filter((d) => d.kind === kind && this.city.manifest.items[d.sku]?.status === "ok");
    const available = art.filter((d) => shopAvailability(d, now) === "available").map((def) => this.shopEntry(def));
    const expired = art.filter((d) => shopAvailability(d, now) === "expired").map((def) => this.shopEntry(def, !this.city.preferences.options.expiredOffers));
    return [...clubs, ...available, ...expired];
  }

  private shopEntry(def: ItemDefinition, expired = false): ShopEntry {
    const p = this.city.state.data.profile;
    const locked = expired || this.city.builder.isLocked(def);
    const cond = def.attributes.unlockCondition ?? "level";
    return {
      def, locked, lockReason: !locked ? null : expired ? "expired" : cond === "level" ? "level" : cond === "fan" ? "fan" : "other",
      unlockPrice: expired || this.city.tutorial ? null : this.city.builder.unlockPrice(def),
      affordable: p.coins >= Number(def.attributes.constructionCoins ?? 0) && p.cash >= Number(def.attributes.constructionCash ?? 0),
    };
  }

  // Specials (featured="1") follow the normal shop rules. Skyscraper Week (shopTab="new_items") items carry an end
  // date; once it has passed they stay listed but cannot be bought.
  specialEntries(tab: SpecialTab): ShopEntry[] {
    const now = this.city.gameTime.now();
    const art = specialTabItems(this.city.state.defs, tab).filter((d) => this.city.manifest.items[d.sku]?.status === "ok");
    if (tab === "featured") return art.filter((d) => isAllowedInShop(d, now)).map((d) => this.shopEntry(d));
    const offerExpired = this.city.preferences.options.expiredOffers;
    return art.map((d) => this.shopEntry(d, !offerExpired && !isAllowedInShop(d, now)));
  }
}
