import { test } from "node:test";
import assert from "node:assert/strict";
import { Mode } from "../public/js/game/economy.js";
import { Builder } from "../public/js/game/construction.js";
import { GameState, SAVE_VERSION, importCity, migrateSave, validateSave } from "../public/js/game/gameState.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { RivalMarket, SELL_BAR_TIME_MS } from "../public/js/game/rivals.js";
import { beginsWithStarterCity, starterCity } from "../public/js/game/starterCity.js";
import { defs, levels, readAsset, rules } from "../tools/test_city.mjs";

const PIZZA = 2001;
const HOUSE = 2002;
const TOWNHOUSE = 2003;
const T = (x, y) => Object.values(relativeToTile(x, y));

function start(data = importCity(starterCity(), 0)) {
  const game = new GameState(data, defs, rules);
  const b = new Builder(game, levels, { itemProfitPercentage: 35, terrainProfitPercentage: 100 });
  return { game, b, market: new RivalMarket(game, b, 20) };
}

test("the starter city: 380 000 dollars, no headquarters, 61 decorations and four rival buildings", () => {
  const { game } = start();
  const { data } = game;
  assert.deepEqual([data.profile.coins, data.profile.cash, data.profile.exp, data.profile.cityName], [380_000, 0, 0, "Chocolate Fields"]);
  assert.equal(data.items.length, 61);
  assert.ok(data.items.every((i) => defs.get(i.sku).kind === "decoration"));
  assert.deepEqual(data.rivals.map((r) => r.sku), ["commerce_pizza", "houses_002_001", "houses_002_002", "houses_001_002"]);
  assert.deepEqual(data.tutorial, { step: -1 });
  assert.equal(validateSave(data), true);
});

test("everything in the starter city has art, and new items do not take the sid of a rival building", () => {
  const { items } = readAsset("manifest.json");
  const city = starterCity();
  for (const { sku } of [...city.items, ...city.rivals]) assert.equal(items[sku]?.status, "ok", sku);
  const { data } = start().game;
  assert.ok(data.nextSid > Math.max(...[...data.items, ...data.rivals].map((i) => i.sid)));
});

test("only a further profile without a save begins with the starter city", () => {
  assert.equal(beginsWithStarterCity(null, "anna", false), true);
  assert.equal(beginsWithStarterCity(null, "anna", true), false, "an existing city stays");
  assert.equal(beginsWithStarterCity(null, "", false), false, "the first profile has the converted city");
  assert.equal(beginsWithStarterCity("test", "anna", false), false);
  assert.equal(beginsWithStarterCity("starter", "", true), true);
});

test("nothing can be built on a rival building", () => {
  const { b, game } = start();
  game.data.terrain.push([-3, 2]);
  assert.equal(b.canPlace("decorations_tree_01", ...T(-3, 2)), "occupied");
});

test("a rival building costs 20 % of its value with the plots under it", () => {
  const { market, b } = start();
  const def = defs.get("commerce_pizza");
  const plots = def.baseCols * def.baseRows * b.terrainPrice();
  assert.equal(market.price(PIZZA), Math.trunc((Number(def.attributes.constructionCoins) + plots) * 0.2));
  assert.equal(market.price(1001), null, "the player's own items have no price");
});

test("a purchase: three seconds of the bar, then a click that pays and changes the owner once", () => {
  const { game, market } = start();
  const price = market.price(TOWNHOUSE);
  assert.equal(market.finishPurchase(TOWNHOUSE, 0), "not_ready");
  assert.equal(market.startPurchase(TOWNHOUSE, 1000), true);
  assert.equal(market.startPurchase(TOWNHOUSE, 2000), false, "a second click does not start it again");
  assert.equal(market.purchaseLeftMs(TOWNHOUSE, 2000), SELL_BAR_TIME_MS - 1000);
  assert.equal(market.finishPurchase(TOWNHOUSE, 3999), "not_ready");
  assert.equal(game.data.profile.coins, 380_000);
  assert.equal(market.finishPurchase(TOWNHOUSE, 4000), null);
  assert.equal(game.data.profile.coins, 380_000 - price);
  assert.equal(game.data.profile.exp, 0, "buying gives no experience");
  assert.equal(game.item(TOWNHOUSE).state.mode, Mode.WaitingForContract);
  assert.equal(market.finishPurchase(TOWNHOUSE, 5000), "unknown");
  assert.equal(game.data.profile.coins, 380_000 - price);
  assert.ok(game.data.terrain.some(([x, y]) => x === 10 && y === -2), "the tile that was grass is a plot now");
  assert.equal(new Set(game.data.terrain.map(String)).size, game.data.terrain.length);
});

test("a bought shop starts to work, and without money nothing changes", () => {
  const rich = start();
  rich.market.startPurchase(PIZZA, 0);
  assert.equal(rich.market.finishPurchase(PIZZA, 3000), null);
  assert.equal(rich.game.item(PIZZA).state.mode, Mode.Renting);
  const poor = start();
  poor.game.data.profile.coins = 10;
  poor.market.startPurchase(HOUSE, 0);
  assert.equal(poor.market.finishPurchase(HOUSE, 3000), "coins");
  assert.equal(poor.game.data.profile.coins, 10);
  assert.equal(poor.market.isRival(HOUSE), true);
});

test("a purchase survives a reload", () => {
  const { game, market } = start();
  market.startPurchase(HOUSE, 0);
  const again = start(migrateSave(JSON.parse(JSON.stringify(game.snapshot()))));
  assert.equal(again.market.purchaseLeftMs(HOUSE, 10_000), 0);
  assert.equal(again.market.finishPurchase(HOUSE, 10_000), null);
});

test("a version 5 save keeps its city, has the tutorial behind it and no rival buildings", () => {
  const { bossGenre, tutorial, rivals, ...rest } = start().game.snapshot();
  assert.ok(tutorial && rivals.length === 4);
  const migrated = migrateSave({ ...rest, version: 5 });
  assert.deepEqual(migrated, { ...rest, version: SAVE_VERSION, bossGenre, tutorial: null, rivals: [] });
  for (const bad of [{ tutorial: { step: 10 } }, { tutorial: { step: "1" } }, { bossGenre: "1" }, { rivals: [{ sid: 1 }] }]) {
    assert.equal(validateSave({ ...migrated, ...bad }), false, JSON.stringify(bad));
  }
});
