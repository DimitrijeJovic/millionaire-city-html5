import test from "node:test";
import assert from "node:assert/strict";
import { GameState, migrateSave, validateSave } from "../public/js/game/gameState.js";
import { npcIncomeCoins } from "../public/js/game/npcIncome.js";
import { composeVisitSave, mergeVisitorProgress } from "../public/js/game/visitMode.js";
import { defs, roadRow, rules, setup } from "../tools/test_city.mjs";

const HOUR = 3_600_000;
const RONALD = { name: "Ronald", isAdvisor: true };
const SHEIK = { name: "Sheik", isAdvisor: false };
const BASIC = rules.settings.npcIncomeCoins;

test("the settings give 5000 dollars every 24 hours", () => {
  assert.deepEqual([BASIC, rules.settings.npcIncomePeriodMs], [5000, 24 * HOUR]);
});

test("an advisor pays the basic bonus and what the wonders add", () => {
  assert.equal(npcIncomeCoins(RONALD, BASIC, {}), 5000);
  assert.equal(npcIncomeCoins(RONALD, BASIC, { Ronald: 5000 }), 10000);
  assert.equal(npcIncomeCoins(RONALD, BASIC, { Ronald: 5000, Advisor: 10000 }), 20000);
  assert.equal(npcIncomeCoins(RONALD, BASIC, { Cindy: 5000 }), 5000);
});

test("another NPC pays only for a wonder of its own", () => {
  assert.equal(npcIncomeCoins(SHEIK, BASIC, { Ronald: 5000, Advisor: 10000 }), 0);
  assert.equal(npcIncomeCoins(SHEIK, BASIC, { Sheik: 5000 }), 5000);
});

test("no wonder of the original rules is for the Sheik", () => {
  const targets = [...defs.values()].filter((d) => d.kind === "wonder" && d.attributes.subtype === "npcIncome").map((d) => d.attributes.target);
  assert.deepEqual(targets.sort(), ["Advisor", "Cindy", "Ronald"]);
});

test("the wonder counts when it is built in the visitor's own city", () => {
  const { game } = setup({ roads: roadRow(-6, 12, 3), items: [{ sid: 1, sku: "HeadQuarter", x: 0, y: 0, state: {} }, { sid: 2, sku: "wonder_npc_Ronald", x: 5, y: 1, state: {} }] });
  assert.equal(game.isHqConnected(2), true);
  assert.equal(npcIncomeCoins(RONALD, BASIC, game.wonderEffects().npcDailyBonus), 10000);
});

test("each NPC pays once in 24 hours", () => {
  const { game } = setup();
  const coins = game.data.profile.coins;
  assert.equal(game.openNpcIncome("Ronald", 0), true);
  assert.equal(game.claimNpcIncome("Ronald", 5000, 0), true);
  assert.equal(game.claimNpcIncome("Ronald", 5000, 0), false);
  assert.equal(game.claimNpcIncome("Ronald", 5000, 24 * HOUR - 1), false);
  assert.equal(game.claimNpcIncome("Sheik", 5000, 0), true);
  assert.equal(game.data.profile.coins, coins + 10000);
  assert.equal(game.claimNpcIncome("Ronald", 5000, 24 * HOUR), true);
});

test("a visit without a payment does not start the 24 hours", () => {
  const { game } = setup();
  assert.equal(game.claimNpcIncome("Sheik", 0, 0), false);
  assert.equal(game.openNpcIncome("Sheik", 1), true);
});

test("a clock set back pays nothing and waits 24 hours at most", () => {
  const { game } = setup();
  game.claimNpcIncome("Ronald", 5000, 1000 * HOUR);
  assert.equal(game.openNpcIncome("Ronald", 10 * HOUR), false);
  assert.equal(game.openNpcIncome("Ronald", 33 * HOUR), false);
  assert.equal(game.openNpcIncome("Ronald", 34 * HOUR), true);
});

test("a payment made in the visited city is kept in the player's own save", () => {
  const own = setup().game.snapshot();
  const visit = new GameState(composeVisitSave(own, setup({ coins: 7 }).game.snapshot()), defs, rules, { visiting: true });
  assert.equal(visit.claimNpcIncome("Ronald", 5000, 50), true);
  const merged = migrateSave(JSON.parse(JSON.stringify(mergeVisitorProgress(own, visit.snapshot()))));
  assert.deepEqual([merged.npcIncome, merged.profile.coins], [{ Ronald: 50 }, own.profile.coins + 5000]);
  assert.deepEqual(own.npcIncome, {});
  assert.equal(new GameState(composeVisitSave(merged, own), defs, rules, { visiting: true }).openNpcIncome("Ronald", 60), false);
  assert.equal(validateSave({ ...merged, npcIncome: { Ronald: "50" } }), false);
});
