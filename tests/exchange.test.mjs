import { test } from "node:test";
import assert from "node:assert/strict";
import { exchangeGold, goldForShortfall } from "../public/js/game/exchange.js";
import { companyValueParts } from "../public/js/game/companyValue.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { parseRules } from "../public/js/game/economy.js";
import { defs, readAsset, rules, setup } from "../tools/test_city.mjs";

const RATE = rules.settings.cashToCoins;

test("the rate is read from settings.xml", () => {
  assert.equal(RATE, Number(readAsset("rules/settings.json")._children[0].cashToCoins));
  const other = parseRules({ _children: [] }, { _children: [] }, { _children: [{ cashToCoins: "250" }] });
  assert.equal(other.settings.cashToCoins, 250);
  assert.equal(goldForShortfall(1000, 0, other.settings.cashToCoins), 4);
});

test("the missing dollars are rounded up to whole gold bars", () => {
  assert.equal(goldForShortfall(RATE, 0, RATE), 1);
  assert.equal(goldForShortfall(RATE + 1, 0, RATE), 2);
  assert.equal(goldForShortfall(RATE + 500, 499, RATE), 2);
  assert.equal(goldForShortfall(RATE + 500, 500, RATE), 1);
  assert.equal(goldForShortfall(10, 10, RATE), 0);
  assert.equal(goldForShortfall(10, 50, RATE), 0);
  assert.equal(goldForShortfall(10, 0, 0), null, "no rate, no exchange");
});

test("an exchange moves gold to dollars, keeps the surplus and refuses what the player does not have", () => {
  const wallet = { coins: 100, cash: 3 };
  assert.ok(exchangeGold(wallet, 2, RATE));
  assert.deepEqual(wallet, { coins: 100 + 2 * RATE, cash: 1 });
  for (const gold of [2, 0, -1, 0.5, NaN]) assert.equal(exchangeGold(wallet, gold, RATE), false, String(gold));
  assert.equal(exchangeGold(wallet, 1, 0), false);
  assert.deepEqual(wallet, { coins: 100 + 2 * RATE, cash: 1 });
});

test("the exchange itself does not change the company value", () => {
  const { game } = setup({ coins: 100, cash: 5 });
  const value = () => companyValueParts({ coins: game.data.profile.coins, cash: game.data.profile.cash, cashToCoins: RATE,
    items: [{ companyValue: 1000, contractCost: 50, underConstruction: false }], terrainTiles: 3, terrainPrice: 200, expansionCash: [], expansionsBought: 0 }).total;
  const total = value();
  const stored = (game.data.profile.companyValue = total);
  assert.ok(exchangeGold(game.data.profile, 2, RATE));
  assert.equal(value(), total);
  assert.equal(game.data.profile.companyValue, stored);
});

test("a purchase that was short goes through after the exchange", () => {
  const { game, b } = setup({ coins: 1000, cash: 2, terrain: [[0, 0], [1, 0], [0, 1], [1, 1]] });
  const { x, y } = relativeToTile(0, 0);
  const price = Number(defs.get("houses_001_001").attributes.constructionCoins);
  assert.equal(b.canPlace("houses_001_001", x, y), "coins");
  assert.ok(exchangeGold(game.data.profile, goldForShortfall(price, 1000, RATE), RATE));
  assert.ok(b.place("houses_001_001", x, y, 0));
  assert.deepEqual([game.data.profile.coins, game.data.profile.cash], [1000 + RATE - price, 1]);
});
