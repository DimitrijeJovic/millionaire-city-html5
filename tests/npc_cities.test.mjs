import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Mode } from "../public/js/game/economy.js";
import { GameState, importCity } from "../public/js/game/gameState.js";
import { starterCity } from "../public/js/game/starterCity.js";
import { composeVisitSave, isUpgradable, rentOutHouses } from "../public/js/game/visitMode.js";
import { defs, readAsset, rules } from "../tools/test_city.mjs";

const data = (p) => JSON.parse(readFileSync(new URL(`../public/data/${p}.json`, import.meta.url)));
const manifest = readAsset("manifest.json");
const CITIES = [["npc_advisor", 362, 524, 983, 52], ["npc_boss", 483, 645, 1521, 129]];
const isHouse = (i) => defs.get(i.sku).kind === "house";

test("the cities are the layouts of the original server, with a definition and art for every item", () => {
  for (const [name, items, roads, terrain, houses] of CITIES) {
    const city = data(name);
    assert.deepEqual([city.items.length, city.roads.length, city.terrain.length, city.items.filter(isHouse).length], [items, roads, terrain, houses], name);
    assert.equal(new Set(city.items.map((i) => i.sid)).size, items, "sids are unique");
    for (const { sku } of city.items) if (defs.get(sku).kind !== "headquarters") assert.equal(manifest.items[sku]?.status, "ok", sku);
  }
});

test("the headquarters have the skin of the owner", () => {
  assert.deepEqual(data("npc_advisor").hqSkins, { Ronald: "HeadQuarter_02", Cindy: "HeadQuarter_03" });
  assert.deepEqual(data("npc_boss").hqSkins, { Sheik: "HeadQuarter_04" });
});

test("every house is on rent during a visit, so that all of them can be upgraded", () => {
  for (const [name, , , , houses] of CITIES) {
    const now = 1_000_000;
    const imported = importCity(data(name), now);
    const city = rentOutHouses(imported, defs, rules, now);
    const rented = city.items.filter((i) => isUpgradable(defs.get(i.sku), i.state?.mode));
    assert.equal(rented.length, houses, name);
    assert.ok(rented.every((i) => rules.contracts.has(i.state.contractSku) && i.state.timeMs > 0));
    assert.deepEqual(city.items.filter((i) => !isHouse(i)), imported.items.filter((i) => !isHouse(i)), "shops and the rest stay as they are");
  }
});

test("a long visit does not end the rents of the visited city", () => {
  const now = 1_000_000;
  const own = importCity(starterCity(), now);
  const visited = rentOutHouses(importCity(data("npc_advisor"), now), defs, rules, now);
  const game = new GameState(composeVisitSave(own, visited), defs, rules, { visiting: true });
  game.advance(now + 30 * 86_400_000);
  const houses = game.data.items.filter(isHouse);
  assert.ok(houses.every((i) => i.state.mode === Mode.Renting));
});

test("a visit does not change the advisor or the tutorial of the visitor", () => {
  const own = { ...importCity(starterCity(), 0), bossGenre: 1, tutorial: null };
  const visit = composeVisitSave(own, importCity(data("npc_boss"), 0));
  assert.deepEqual([visit.bossGenre, visit.tutorial, visit.rivals], [1, null, []]);
});
