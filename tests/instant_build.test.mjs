import { test } from "node:test";
import assert from "node:assert/strict";
import { Missions, parseMissionRules } from "../public/js/game/missions.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { GameState, migrateSave } from "../public/js/game/gameState.js";
import { Builder } from "../public/js/game/construction.js";
import { defs, levels, readAsset, roadRow, rules, setup } from "../tools/test_city.mjs";

const MIN = 60_000;
const HQ = { sid: 1, sku: "HeadQuarter", x: 0, y: 0 };
const T = (x, y) => Object.values(relativeToTile(x, y));
const DEF = defs.get("houses_001_001").attributes; // 10 minutes, factor 0.1875
const COST = Number(DEF.constructionCoins);

function site(coins = 1_000_000) {
  const { game, b } = setup({ coins, items: [HQ], roads: roadRow(0, 9, 3), terrain: [[8, 4], [9, 4], [8, 5], [9, 5]] });
  const sid = b.place("houses_001_001", ...T(8, 4), 0);
  assert.ok(sid);
  return { game, b, sid };
}

test("price = the level's timePrice x minutes left x instantBuildFactor, truncated, and falls with time", () => {
  const { b, sid } = site();
  const price = (minutes) => Math.trunc(levels[0].timePrice * minutes * Number(DEF.instantBuildFactor));
  assert.equal(b.instantBuildPrice(sid, 0), price(10));
  assert.equal(b.instantBuildPrice(sid, 0), 468);
  assert.equal(b.instantBuildPrice(sid, 4 * MIN), price(6));
  assert.equal(b.instantBuildPrice(sid, 10 * MIN), 0);
  assert.equal(b.instantBuildPrice(1, 0), null, "a built item has no price");
});

test("paying ends the timer; the finishing click still completes the house", () => {
  const { game, b, sid } = site();
  assert.ok(b.canInstantBuild(sid));
  assert.equal(b.instantBuild(sid, 5 * MIN), null);
  assert.equal(game.data.profile.coins, 1_000_000 - COST - 234);
  assert.equal(b.constructionLeftMs(sid), 0);
  assert.equal(b.canInstantBuild(sid), false);
  assert.equal(b.instantBuild(sid, 5 * MIN), "not_building", "it cannot be paid twice");
  assert.equal(game.data.profile.coins, 1_000_000 - COST - 234);
  assert.ok(b.finishConstruction(sid, 5 * MIN));
  assert.equal(b.instantBuild(sid, 5 * MIN), "not_building");
});

test("too little money or no road to the headquarters refuses and changes nothing", () => {
  const poor = site(COST + 100);
  assert.equal(poor.b.instantBuild(poor.sid, 0), "coins");
  assert.equal(poor.game.data.profile.coins, 100);
  assert.equal(poor.b.constructionLeftMs(poor.sid), 10 * MIN);
  const cut = site();
  cut.b.removeRoad(...T(5, 3));
  assert.equal(cut.b.canInstantBuild(cut.sid), false);
  assert.equal(cut.b.instantBuild(cut.sid, 0), "disconnected");
  assert.equal(cut.game.data.profile.coins, 1_000_000 - COST);
});

test("a paid site survives a save", () => {
  const { game, b, sid } = site();
  b.instantBuild(sid, 1000);
  const restored = new GameState(migrateSave(JSON.parse(JSON.stringify(game.snapshot()))), defs, rules);
  const b2 = new Builder(restored, levels, { itemProfitPercentage: 35, terrainProfitPercentage: 100 });
  assert.equal(b2.constructionLeftMs(sid), 0);
  assert.ok(b2.finishConstruction(sid, 1000));
});

test("the instantBuild event counts for the missions that wait for it", () => {
  const missionRules = parseMissionRules(readAsset("rules/missionDefinitions.json"));
  assert.ok(missionRules.some((r) => r.type === "instantBuild" && r.eventSku === "instantBuild"));
  const missions = new Missions(missionRules, { up: [], reached: [], given: [], counts: {} });
  assert.ok(missions.register("instantBuild", ""));
  assert.equal(missions.save.counts.instantBuild, 1);
});
