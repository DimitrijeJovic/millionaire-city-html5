import { test } from "node:test";
import assert from "node:assert/strict";
import { Mode } from "../public/js/game/economy.js";
import { GameState, importCity, migrateSave } from "../public/js/game/gameState.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { composeVisitSave } from "../public/js/game/visitMode.js";
import { defs, roadRow, rules, setup } from "../tools/test_city.mjs";

const HQ = { sid: 1, sku: "HeadQuarter", x: 0, y: 0 }; // 4 x 3 tiles: x 0..3, y 0..2
const house = (sid, x, y) => ({ sid, sku: "houses_001_001", x, y }); // 2 x 2 tiles
const HOUSE_COST = Number(defs.get("houses_001_001").attributes.constructionCoins);
const T = (x, y) => Object.values(relativeToTile(x, y));

test("a road along a side of the headquarters and of the item connects them", () => {
  const { game } = setup({ items: [HQ, house(2, 8, 4)], roads: roadRow(0, 9, 3) });
  assert.ok(game.isHqConnected(2));
  assert.ok(game.isHqConnected(1), "the headquarters needs no road");
});

test("a road that only touches a corner does not connect, neither at the item nor at the headquarters", () => {
  // The road ends at (7, 3), diagonal to the house base that starts at (8, 4).
  assert.equal(setup({ items: [HQ, house(2, 8, 4)], roads: roadRow(0, 7, 3) }).game.isHqConnected(2), false);
  // The road starts at (4, 3), diagonal to the headquarters' last tile (3, 2).
  assert.equal(setup({ items: [HQ, house(2, 8, 4)], roads: roadRow(4, 9, 3) }).game.isHqConnected(2), false);
});

test("diagonal road tiles are not a path", () => {
  const roads = [...roadRow(0, 5, 3), ...roadRow(6, 9, 4)];
  const { game } = setup({ items: [HQ, house(2, 8, 5)], roads });
  assert.equal(game.isHqConnected(2), false);
  const joined = setup({ items: [HQ, house(2, 8, 5)], roads: [...roads, [5, 4]] });
  assert.ok(joined.game.isHqConnected(2));
});

test("decorations need no road; houses, commerces and wonders do", () => {
  const { game } = setup({ items: [HQ, { sid: 2, sku: "decorations_tree_01", x: 10, y: 10 }, house(3, 12, 12),
    { sid: 4, sku: "commerce_pizza", x: 16, y: 12 }, { sid: 5, sku: "wonder_statue_of_money", x: 20, y: 12 }] });
  assert.deepEqual([2, 3, 4, 5].map((sid) => game.isHqConnected(sid)), [true, false, false, false]);
});

test("a city without headquarters has no disconnected items", () => {
  assert.ok(setup({ items: [house(2, 8, 4)] }).game.isHqConnected(2));
});

test("removing, building and moving through the Builder update the connection at once", () => {
  const plots = [];
  for (let x = 8; x < 14; x++) for (let y = 4; y < 10; y++) plots.push([x, y]);
  const { game, b } = setup({ items: [HQ, house(2, 8, 4)], roads: roadRow(0, 9, 3), terrain: plots });
  assert.ok(game.isHqConnected(2));
  assert.ok(b.removeRoad(...T(5, 3)));
  assert.equal(game.isHqConnected(2), false);
  assert.ok(b.buildRoad(...T(5, 3)));
  assert.ok(game.isHqConnected(2));
  game.item(2).state = { mode: Mode.WaitingForContract, timeMs: 0, savedAt: 0 };
  assert.equal(b.move(2, ...T(11, 7), true), null);
  assert.equal(game.isHqConnected(2), false);
  const placed = b.place("houses_001_001", ...T(8, 4), 0);
  assert.ok(placed !== null && game.isHqConnected(placed));
  assert.equal(game.data.profile.coins, 1_000_000 - HOUSE_COST);
});

test("a disconnected house cannot sign, collect or cancel; its timers go on", () => {
  const { game, b } = setup({ items: [HQ, house(2, 8, 4)], roads: roadRow(0, 9, 3) });
  game.item(2).state = { mode: Mode.WaitingForContract, timeMs: 0, savedAt: 0 };
  const sku = game.contractsFor(2)[0];
  const contract = rules.contracts.get(sku);
  b.removeRoad(...T(5, 3));
  assert.equal(game.signContract(2, sku, 0), false);
  b.buildRoad(...T(5, 3));
  assert.ok(game.signContract(2, sku, 0));
  game.advance(5000);
  b.removeRoad(...T(5, 3));
  assert.equal(game.canCancelContract(2), false);
  assert.equal(game.cancelContract(2, 6000), false);
  const ready = 3000 + contract.incomeTimeMs + 1000;
  const coins = game.data.profile.coins;
  game.advance(ready);
  assert.equal(game.collect(2, ready), null);
  assert.equal(game.item(2).state.mode, Mode.GetRent, "the contract ran out while disconnected");
  assert.equal(game.data.profile.coins, coins);
  b.buildRoad(...T(5, 3));
  assert.ok(game.collect(2, ready + 1));
});

test("a disconnected house is no customer, and a disconnected shop cannot be collected", () => {
  const { game, b } = setup({ items: [HQ, house(2, 8, 4), { sid: 3, sku: "commerce_pizza", x: 11, y: 4 }], roads: roadRow(0, 12, 3) });
  game.item(2).state = { mode: Mode.Renting, timeMs: 1e9, savedAt: 0, contractSku: game.contractsFor(2)[0] };
  game.item(3).state = { mode: Mode.GetRent, timeMs: 0, savedAt: 0, cycle: "c" };
  assert.deepEqual(game.customerSids(3), [2]);
  b.removeRoad(...T(5, 3));
  assert.deepEqual(game.customerSids(3), []);
  assert.equal(game.collect(3, 0), null);
});

test("a visitor's city is never suspended, and the connection is not part of the save", () => {
  const { game } = setup({ items: [HQ, house(2, 8, 4)] });
  assert.equal(game.isHqConnected(2), false);
  const saved = JSON.parse(JSON.stringify(game.snapshot()));
  assert.equal(new GameState(migrateSave(saved), defs, rules).isHqConnected(2), false);
  assert.ok(new GameState(composeVisitSave(saved, saved), defs, rules, { visiting: true }).isHqConnected(2));
});

test("original cities: every house and shop of the player's city is connected", async () => {
  const { readFileSync } = await import("node:fs");
  const file = JSON.parse(readFileSync(new URL("../public/data/city.json", import.meta.url)));
  const game = new GameState(importCity(file, 0), defs, rules);
  const cut = game.data.items.filter((it) => ["house", "commerce"].includes(defs.get(it.sku)?.kind) && !game.isHqConnected(it.sid));
  assert.deepEqual(cut.map((it) => it.sid), []);
});
