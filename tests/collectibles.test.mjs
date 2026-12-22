import test from "node:test";
import assert from "node:assert/strict";
import { Mode } from "../public/js/game/economy.js";
import { GameState, SAVE_VERSION, importCity, migrateSave, validateSave } from "../public/js/game/gameState.js";
import { parseCollectibles, pickGift, rentGiftChance, shownGroups } from "../public/js/game/collectibles.js";
import { composeVisitSave, mergeVisitorProgress } from "../public/js/game/visitMode.js";
import { defs, readAsset, rules, setup } from "../tools/test_city.mjs";

const files = Object.fromEntries(Object.entries({ gifts: "collectiblesDefinitions", groups: "collectiblesGroupsDefinitions",
  rewards: "collectiblesRewardDefinitions", chances: "collectiblesChances", settings: "settings" }).map(([k, f]) => [k, readAsset(`rules/${f}.json`)]));
const gifts = parseCollectibles(files);
const HOUR = 3_600_000;
const HOUSE = { sid: 1, sku: "houses_001_001", x: 0, y: 0, state: {} };
const contractOf = (hours) => rules.contractsByType.get(defs.get(HOUSE.sku).attributes.contractsTypeSku)
  .find((sku) => rules.contracts.get(sku).incomeTimeMs === hours * HOUR);

// A house whose rent is ready, and a random source that always gives `roll`.
function houseWithRent(roll, { unlocked = true, visiting = false } = {}) {
  const random = { roll, calls: 0 };
  const { game } = setup({ items: [HOUSE], options: { visiting, random: () => (random.calls++, random.roll), collectibles: { rules: gifts, isUnlocked: () => unlocked } } });
  readyRent(game);
  return { game, random };
}
function readyRent(game, hours = 1) {
  game.item(1).state = { mode: Mode.GetRent, timeMs: HOUR, savedAt: 0, contractSku: contractOf(hours), cycle: `1:${Math.random()}` };
}
const own = (game, group, n = 1) => { for (const g of gifts.groups.get(group).gifts) game.data.collectibles.counts[g.sku] = n; };

test("the rules hold 15 collections of four gifts", () => {
  assert.equal(gifts.groups.size, 15);
  assert.equal(gifts.gifts.size, 60);
  for (const g of gifts.groups.values()) assert.deepEqual(g.gifts.map((x) => x.order), [1, 2, 3, 4]);
  assert.deepEqual([gifts.unlockLevel, gifts.maxUnits, gifts.shopChancePercent], [6, 99, 1]);
  assert.deepEqual(gifts.groups.get("14").reward, { sku: "luxury_collection_01", tid: "TID_COLLECTIBLES_REWARD_014", type: "set", cash: 0, coins: 55000, exp: 5000 });
});

test("a collection whose reward item has no art is left out with its gifts", () => {
  const some = parseCollectibles(files, (sku) => sku !== "houses_037_001");
  assert.equal(some.groups.has("15"), false);
  assert.equal(some.gifts.has("gift_057"), false);
  assert.equal(some.gifts.size, 56);
});

test("the chance follows the contract length", () => {
  assert.equal(rentGiftChance(gifts, 0.05 * HOUR), 1.25);
  assert.equal(rentGiftChance(gifts, HOUR), 3.75);
  assert.equal(rentGiftChance(gifts, 24 * HOUR), 20.8333);
  assert.equal(rentGiftChance(gifts, 100 * HOUR), 13.75);
  assert.equal(rentGiftChance(gifts, 1000), 0);
});

test("a rent brings a gift only when the roll is below the chance", () => {
  const lucky = houseWithRent(0.0374).game;
  assert.ok(lucky.collectRent(1, 0));
  assert.equal(lucky.item(1).state.mode, Mode.Collectible);
  assert.ok(gifts.gifts.get(lucky.pendingGift(1)).sources.has(defs.get(HOUSE.sku).attributes.contractsTypeSku));
  const unlucky = houseWithRent(0.0375).game;
  assert.ok(unlucky.collectRent(1, 0));
  assert.equal(unlucky.item(1).state.mode, Mode.WaitingForContract);
});

test("no gifts before the unlock level or in a visited city", () => {
  for (const options of [{ unlocked: false }, { visiting: true }]) {
    const { game, random } = houseWithRent(0, options);
    assert.ok(game.collectRent(1, 0));
    assert.equal(game.pendingGift(1), null);
    assert.equal(random.calls, 0);
  }
});

test("the gift the player has fewest of is chosen, with gifts waiting in the city counted", () => {
  const source = "1";
  const first = pickGift(gifts, source, 1, () => 0);
  assert.equal(pickGift(gifts, source, 1, () => 0), first);
  assert.notEqual(pickGift(gifts, source, 1, (sku) => (sku === first ? 1 : 0)), first);
  assert.equal(pickGift(gifts, source, 1, (sku) => (sku === "gift_003" ? 0 : 5)), "gift_003");
  assert.equal(pickGift(gifts, "no such type", 1, () => 0), null);
});

test("a shop holds a gift of its own collection and starts its next period when the gift is taken", () => {
  const gift = [...gifts.gifts.values()].find((g) => g.group === "10");
  const shop = [...gift.sources].map((sku) => defs.get(sku)).find(Boolean);
  const { game } = setup({ items: [{ sid: 1, sku: shop.sku, x: 0, y: 0, state: {} }, { ...HOUSE, sid: 2, x: shop.baseCols, y: 0 }],
    options: { random: () => 0.0099, collectibles: { rules: gifts, isUnlocked: () => true } } });
  game.item(1).state = { mode: Mode.GetRent, timeMs: 0, savedAt: 0 };
  game.item(2).state = { mode: Mode.Renting, timeMs: 10 * HOUR, savedAt: 0, contractSku: contractOf(1) };
  assert.ok(game.collect(1, 1000));
  assert.ok(gifts.gifts.get(game.pendingGift(1)).sources.has(shop.sku));
  assert.deepEqual(game.advance(HOUR), []);
  assert.ok(game.keepGift(1, HOUR));
  assert.deepEqual([game.item(1).state.mode, game.item(1).state.timeMs, game.item(1).state.savedAt], [Mode.Renting, 180_000, HOUR]);
});

test("KEEP: one drop is kept once, and blocks the next contract until then", () => {
  const { game } = houseWithRent(0);
  game.collectRent(1, 0);
  const sku = game.pendingGift(1);
  assert.equal(game.signContract(1, contractOf(1), 0), false);
  assert.equal(game.collectRent(1, 0), null);
  assert.deepEqual(game.keepGift(1, 5), { sku, completedGroup: null });
  assert.equal(game.keepGift(1, 5), null);
  assert.equal(game.sellGift(1, 5), null);
  assert.equal(game.giftCount(sku), 1);
  assert.equal(game.signContract(1, contractOf(1), 5), true);
});

test("SELL: a gift over the limit cannot be kept and is paid once", () => {
  const { game } = houseWithRent(0);
  for (const sku of gifts.gifts.keys()) game.data.collectibles.counts[sku] = 99;
  game.collectRent(1, 0);
  const sku = game.pendingGift(1);
  const coins = game.data.profile.coins;
  assert.equal(game.keepGift(1, 5), null);
  assert.equal(game.pendingGift(1), sku);
  assert.equal(game.sellGift(1, 5), gifts.gifts.get(sku).sellCoins);
  assert.equal(game.sellGift(1, 5), null);
  assert.equal(game.data.profile.coins, coins + gifts.gifts.get(sku).sellCoins);
  assert.equal(game.giftCount(sku), 99);
});

test("BUY: costs gold, up to the limit, and not in a locked collection", () => {
  const { game } = houseWithRent(1);
  assert.equal(game.canBuyGift("gift_002"), "cash");
  assert.equal(game.buyGift("gift_002"), null);
  game.data.profile.cash = 100;
  assert.deepEqual(game.buyGift("gift_002"), { sku: "gift_002", completedGroup: null });
  assert.equal(game.data.profile.cash, 85);
  game.data.collectibles.counts.gift_002 = 99;
  assert.equal(game.canBuyGift("gift_002"), "full");
  assert.equal(game.canBuyGift(gifts.groups.get("3").gifts[0].sku), "locked");
  assert.equal(game.canBuyGift("gift_999"), "unknown");
});

test("the gift that completes a collection is reported once", () => {
  const { game } = houseWithRent(1);
  game.data.profile.cash = 1000;
  own(game, "1");
  delete game.data.collectibles.counts.gift_001;
  assert.equal(game.groupState("1"), "incomplete");
  assert.deepEqual(game.buyGift("gift_001"), { sku: "gift_001", completedGroup: "1" });
  assert.equal(game.groupState("1"), "ready");
  assert.equal(game.buyGift("gift_001").completedGroup, null);
});

test("GET_REWARD: one-time rewards are given once", () => {
  const { game } = houseWithRent(1);
  assert.equal(game.claimGroup("7"), null);
  own(game, "7", 2);
  assert.equal(game.claimGroup("7").sku, "decorations_christmas_07");
  assert.equal(game.groupState("7"), "completed");
  assert.equal(game.claimGroup("7"), null);
  assert.deepEqual(game.data.storage, ["decorations_christmas_07"]);
  assert.equal(game.giftCount(gifts.groups.get("7").gifts[0].sku), 2);
});

test("GET_REWARD: a trade-in costs one of each gift and can be repeated", () => {
  const { game } = houseWithRent(1);
  own(game, "10", 2);
  const { coins, exp } = game.data.profile;
  assert.ok(game.claimGroup("10"));
  assert.equal(game.groupState("10"), "ready");
  assert.ok(game.claimGroup("10"));
  assert.equal(game.groupState("10"), "incomplete");
  assert.equal(game.claimGroup("10"), null);
  assert.deepEqual([game.data.profile.coins - coins, game.data.profile.exp - exp], [20000, 500]);
});

test("a collection stays locked until the one it requires is claimed", () => {
  const { game } = houseWithRent(1);
  own(game, "3");
  assert.equal(game.groupState("3"), "locked");
  assert.equal(game.claimGroup("3"), null);
  own(game, "1");
  assert.equal(game.groupState("3"), "locked");
  game.claimGroup("1");
  assert.equal(game.groupState("3"), "ready");
});

test("the window lists open, then locked, then completed collections", () => {
  const { game } = houseWithRent(1);
  const order = (commerce) => shownGroups(gifts, game.data.collectibles, commerce).map((g) => g.sku);
  assert.deepEqual(order(false), ["15", "1", "2", "9", "8", "7", "3", "4", "5", "6"]);
  own(game, "1");
  game.claimGroup("1");
  assert.deepEqual(order(false), ["15", "2", "3", "9", "8", "7", "4", "5", "6", "1"]);
  assert.deepEqual(order(true), ["10", "11", "12", "13", "14"]);
});

test("a gift waiting on a house and the collections survive save and load", () => {
  const { game } = houseWithRent(0);
  game.data.collectibles.counts.gift_009 = 3;
  game.data.collectibles.claimed.push("7");
  game.collectRent(1, 0);
  const sku = game.pendingGift(1);
  const saved = migrateSave(JSON.parse(JSON.stringify(game.snapshot())));
  const again = new GameState(saved, defs, rules, { collectibles: { rules: gifts, isUnlocked: () => true } });
  again.advance(48 * HOUR);
  assert.equal(again.pendingGift(1), sku);
  assert.deepEqual(again.data.collectibles, { counts: { gift_009: 3 }, claimed: ["7"] });
  assert.ok(again.keepGift(1, 48 * HOUR));
  const reloaded = new GameState(again.snapshot(), defs, rules, { collectibles: { rules: gifts, isUnlocked: () => true } });
  assert.equal(reloaded.keepGift(1, 48 * HOUR), null);
  assert.equal(reloaded.giftCount(sku), 1 + (sku === "gift_009" ? 3 : 0));
});

test("a version 3 save gains empty collections and keeps everything else", () => {
  const { game } = houseWithRent(0);
  const { collectibles, hqSkin, planeSku, dailyBonus, npcIncome, bossGenre, tutorial, rivals, ...rest } = game.snapshot();
  const migrated = migrateSave({ ...rest, version: 3 });
  assert.deepEqual(migrated, { ...rest, version: SAVE_VERSION, collectibles, hqSkin, planeSku, dailyBonus, npcIncome, bossGenre, tutorial, rivals });
  assert.equal(validateSave({ ...migrated, collectibles: { counts: { gift_001: -1 }, claimed: [] } }), false);
});

test("a gift mode without a known gift is released on load", () => {
  for (const state of [{ mode: 14, timeMs: 0, savedAt: 0 }, { mode: 14, timeMs: 0, savedAt: 0, gift: "gift_999" }, { mode: 15, timeMs: 0, savedAt: 0 }]) {
    const { game } = houseWithRent(0);
    const data = game.snapshot();
    data.items[0].state = state;
    const loaded = new GameState(data, defs, rules, { collectibles: { rules: gifts, isUnlocked: () => true } });
    assert.equal(loaded.item(1).state.mode, Mode.WaitingForContract);
  }
});

test("a visit keeps the visitor's collections", () => {
  const { game } = houseWithRent(0);
  game.data.collectibles.counts.gift_001 = 4;
  const visited = importCity({ format: "mcity-html5-city/1", profile: {}, hqLevel: 0, items: [], roads: [], terrain: [] }, 0);
  const visit = composeVisitSave(game.data, visited);
  assert.deepEqual(visit.collectibles.counts, { gift_001: 4 });
  assert.notEqual(visit.collectibles, game.data.collectibles);
  assert.deepEqual(mergeVisitorProgress(game.data, visit).collectibles.counts, { gift_001: 4 });
});
