import { test } from "node:test";
import assert from "node:assert/strict";
import { Mode } from "../public/js/game/economy.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { wonderEffects } from "../public/js/game/wonders.js";
import { defs, roadRow, rules, setup } from "../tools/test_city.mjs";

const HQ = { sid: 1, sku: "HeadQuarter", x: 0, y: 0 };
const HOUSE = { sid: 2, sku: "houses_001_001", x: 6, y: 4 };
const wonder = (sid, sku, x) => ({ sid, sku, x, y: -20 });
const T = (x, y) => Object.values(relativeToTile(x, y));

// Headquarters, a house with rent ready and the given wonders on one road.
function city(wonders = [], options = {}) {
  const roads = [...roadRow(-1, 40, 3), ...Array.from({ length: 19 }, (_, i) => [-1, 2 - i]), ...roadRow(-1, 40, -16)]
    .filter(([x, y], i, all) => all.findIndex(([a, b]) => a === x && b === y) === i);
  const { game, b } = setup({ items: [HQ, HOUSE, ...wonders], roads, options });
  const contractSku = game.contractsFor(2)[0];
  game.item(2).state = { mode: Mode.GetRent, timeMs: 1e9, savedAt: 0, contractSku, cycle: "c" };
  return { game, b, base: rules.contracts.get(contractSku).incomeCoins };
}

test("effects of every wonder type add up by target", () => {
  const effects = wonderEffects(["wonder_statue_of_money", "wonder_discovery", "wonder_eiffel_tower", "wonder_npc_Ronald", "wonder_npc_Cindy",
    "wonder_statue_of_liberty", "wonder_clock_tower", "wonder_dollars_bin"].map((sku) => defs.get(sku)));
  assert.deepEqual(effects, { houseIncomePercent: 7, shopIncomePercent: 2, rentMultiplierChancePercent: 3,
    npcDailyBonus: { Ronald: 5000, Cindy: 5000, Advisor: 10000 } });
});

test("every wonder in the rules has an effect", () => {
  const none = JSON.stringify(wonderEffects([]));
  for (const def of defs.values()) if (def.kind === "wonder") assert.notEqual(JSON.stringify(wonderEffects([def])), none, def.sku);
});

test("a house wonder raises rents by its percentage, on top of decorations", () => {
  const { game, base } = city([wonder(3, "wonder_statue_of_money", 4), { sid: 4, sku: "decorations_tree_01", x: 8, y: 4 }]);
  assert.equal(game.incomeFor(2).coins, base + Math.trunc((base * 7) / 100));
  assert.equal(game.houseInfluencePercent(game.footprints().find((f) => f.sid === 2), game.footprints()), 7);
});

test("a shop wonder raises shop income only", () => {
  const shop = { sid: 5, sku: "commerce_pizza", x: 9, y: 4 };
  const plain = city([shop]), improved = city([shop, wonder(3, "wonder_eiffel_tower", 4)]);
  const before = plain.game.shopIncomeFor(5).coins;
  assert.ok(before > 0);
  assert.equal(improved.game.shopIncomeFor(5).coins, before + Math.trunc((before * 2) / 100));
  assert.equal(improved.game.incomeFor(2).coins, plain.game.incomeFor(2).coins);
});

test("a wonder works only once built and while a road joins it to the headquarters", () => {
  const { game, b } = city([wonder(3, "wonder_statue_of_money", 4)]);
  assert.equal(game.wonderEffects().houseIncomePercent, 5);
  b.removeRoad(...T(-1, -10));
  assert.equal(game.wonderEffects().houseIncomePercent, 0);
  b.buildRoad(...T(-1, -10));
  assert.equal(game.wonderEffects().houseIncomePercent, 5);
  game.item(3).construction = { timeMs: 1000, savedAt: 0 };
  game.mapChanged();
  assert.equal(game.wonderEffects().houseIncomePercent, 0);
  assert.ok(b.finishConstruction(3, 1000));
  assert.equal(game.wonderEffects().houseIncomePercent, 5);
  b.demolish(3);
  assert.equal(game.wonderEffects().houseIncomePercent, 0);
});

test("a rent is doubled when the drawn number is below the wonders' chance; experience is not", () => {
  const wonders = [wonder(3, "wonder_clock_tower", 4), wonder(4, "wonder_dollars_bin", 12)];
  for (const [random, doubled] of [[0, true], [0.0299, true], [0.03, false], [0.99, false]]) {
    const { game, base } = city(wonders, { random: () => random });
    const xp = game.incomeFor(2).xp;
    const coins = game.data.profile.coins;
    const reward = game.collect(2, 1);
    assert.deepEqual(reward, doubled ? { coins: base * 2, xp, multiplied: true } : { coins: base, xp }, `random ${random}`);
    assert.equal(game.data.profile.coins, coins + reward.coins);
  }
});

test("without such a wonder no number is drawn", () => {
  const { game } = city([], { random: () => assert.fail("random was called") });
  assert.equal(game.collect(2, 1).multiplied, undefined);
});
