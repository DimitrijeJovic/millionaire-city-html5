import test from "node:test";
import assert from "node:assert/strict";
import { calendarDay, drawDailyReward, parseDailyRewards, streakDay } from "../public/js/game/dailyBonus.js";
import { GameState, SAVE_VERSION, migrateSave, validateSave } from "../public/js/game/gameState.js";
import { composeVisitSave, mergeVisitorProgress } from "../public/js/game/visitMode.js";
import { defs, readAsset, rules, setup } from "../tools/test_city.mjs";

const node = readAsset("rules/dailyRewardsDefinitions.json");
const rewards = parseDailyRewards(node);
// Noon of local calendar day `n`, whatever the time zone of the computer.
const noon = (n) => new Date(2026, 0, n, 12).getTime();
const HOUR = 3_600_000;

function player(options = {}) {
  const random = { roll: 0, calls: 0 };
  const { game } = setup({ options: { dailyRewards: rewards, random: () => (random.calls++, random.roll), ...options } });
  return { game, random };
}
const reload = (game, options = {}) => new GameState(migrateSave(JSON.parse(JSON.stringify(game.snapshot()))), defs, rules, { dailyRewards: rewards, random: () => 0.99, ...options });
function take(game, day) {
  const offer = game.openDailyBonus(noon(day));
  assert.ok(offer, `an offer on day ${day}`);
  assert.equal(game.claimDailyBonus(), offer.reward);
  return offer;
}

test("the rules hold 15 rewards for the five days and eight dated ones", () => {
  const all = [...rewards.values()];
  assert.equal(all.length, 23);
  assert.deepEqual([1, 2, 3, 4, 5].map((g) => all.filter((r) => r.group === g && r.date === null).length), [3, 3, 3, 3, 3]);
  assert.equal(all.filter((r) => r.group === 6 && r.date !== null).length, 8);
  assert.deepEqual(rewards.get("reward_05"), { sku: "reward_05", type: "coins", amount: 20000, itemSku: null, group: 2, chance: 25, date: null });
  assert.equal(rewards.get("reward_16").itemSku, "commerce_honey");
  assert.equal(parseDailyRewards(node, (sku) => sku !== "commerce_honey").has("reward_16"), false);
});

test("a reward is drawn by its chance from the group of the day", () => {
  assert.deepEqual([0, 0.199, 0.2, 0.599, 0.6, 0.999].map((r) => drawDailyReward(rewards, 1, () => r).sku),
    ["reward_01", "reward_01", "reward_02", "reward_02", "reward_03", "reward_03"]);
  assert.deepEqual([0.4, 0.7].map((r) => drawDailyReward(rewards, 5, () => r).sku), ["reward_14", "reward_15"]);
});

test("dated rewards are loaded but never drawn", () => {
  assert.equal(drawDailyReward(rewards, 6, () => 0), null);
});

test("the calendar day follows local midnight, not 24 hours", () => {
  const utc = Date.UTC(2026, 0, 10, 23, 30);
  assert.equal(calendarDay(utc, -60), calendarDay(utc, 0) + 1);
  assert.equal(calendarDay(utc, 300), calendarDay(utc, 0));
  assert.equal(calendarDay(new Date(2026, 0, 11, 0, 1).getTime()), calendarDay(new Date(2026, 0, 10, 23, 59).getTime()) + 1);
});

test("five days in a row give days 1 to 5 and then the cycle repeats", () => {
  const { game } = player();
  const seen = [1, 2, 3, 4, 5, 6, 7].map((d) => take(game, d));
  assert.deepEqual(seen.map((o) => o.streakDay), [1, 2, 3, 4, 5, 1, 2]);
  assert.deepEqual(seen.map((o) => o.reward.group), [1, 2, 3, 4, 5, 1, 2]);
  assert.deepEqual(seen.map((o) => o.collected.length), [0, 1, 2, 3, 4, 0, 1]);
});

test("a missed day starts the streak again", () => {
  const { game } = player();
  take(game, 1);
  take(game, 2);
  const offer = take(game, 4);
  assert.deepEqual([offer.streakDay, offer.collected], [1, []]);
  assert.equal(take(game, 5).streakDay, 2);
});

test("a reward is paid once a day, also after a reload", () => {
  const { game } = player();
  const coins = game.data.profile.coins, exp = game.data.profile.exp;
  assert.equal(game.claimDailyBonus(), null);
  take(game, 1);
  assert.equal(game.data.profile.exp, exp + 80);
  assert.equal(game.claimDailyBonus(), null);
  assert.equal(game.openDailyBonus(noon(1) + 11 * HOUR), null);
  const again = reload(game);
  assert.equal(again.openDailyBonus(noon(1) + HOUR), null);
  assert.equal(again.claimDailyBonus(), null);
  assert.deepEqual([again.data.profile.coins, again.data.profile.exp], [coins, exp + 80]);
});

test("the drawn reward stays the same after a reload on the same day and is drawn again on another", () => {
  const { game, random } = player();
  assert.equal(game.openDailyBonus(noon(1)).reward.sku, "reward_01");
  assert.equal(game.openDailyBonus(noon(1)).reward.sku, "reward_01");
  assert.equal(random.calls, 1);
  assert.equal(reload(game).openDailyBonus(noon(1) + HOUR).reward.sku, "reward_01");
  assert.equal(reload(game).openDailyBonus(noon(2)).reward.sku, "reward_03");
});

test("a reward opened before midnight and taken after it belongs to the first day", () => {
  const { game } = player();
  game.openDailyBonus(new Date(2026, 0, 1, 23, 59).getTime());
  assert.ok(game.claimDailyBonus());
  assert.equal(game.openDailyBonus(new Date(2026, 0, 2, 0, 1).getTime()).streakDay, 2);
});

test("a clock set back gives no second reward and does not break the streak", () => {
  const { game } = player();
  take(game, 10);
  take(game, 11);
  assert.equal(game.openDailyBonus(noon(9)), null);
  assert.equal(game.openDailyBonus(noon(9)), null);
  assert.equal(game.claimDailyBonus(), null);
  assert.equal(take(game, 10).streakDay, 3);
});

test("a corrected clock does not lock the bonus until the wrong date", () => {
  const { game } = player();
  take(game, 5000);
  assert.equal(game.openDailyBonus(noon(20)), null);
  assert.equal(game.openDailyBonus(noon(21)).streakDay, 2);
});

test("every kind of reward reaches the profile or the storage", () => {
  const give = (bonusType, bonusValue) => {
    const only = parseDailyRewards({ _tag: "", _children: [{ _tag: "", sku: "r", bonusType, bonusValue, group: "1", chances: "1" }] });
    const { game } = player({ dailyRewards: only });
    const { coins, cash, exp } = game.data.profile;
    game.openDailyBonus(noon(1));
    assert.ok(game.claimDailyBonus());
    assert.equal(game.claimDailyBonus(), null);
    const p = game.data.profile;
    return [p.coins - coins, p.cash - cash, p.exp - exp, game.data.storage];
  };
  assert.deepEqual(give("coins", "8000"), [8000, 0, 0, []]);
  assert.deepEqual(give("cash", "3"), [0, 3, 0, []]);
  assert.deepEqual(give("exp", "80"), [0, 0, 80, []]);
  assert.deepEqual(give("item", "commerce_honey"), [0, 0, 0, ["commerce_honey"]]);
});

test("there is no daily bonus without its rules or in a visited city", () => {
  assert.equal(player({ dailyRewards: undefined }).game.openDailyBonus(noon(1)), null);
  assert.equal(player({ visiting: true }).game.openDailyBonus(noon(1)), null);
});

test("a taken reward that left the rules still counts for the streak", () => {
  const { game } = player();
  take(game, 1);
  game.data.dailyBonus.collected = ["reward_99"];
  const offer = game.openDailyBonus(noon(2));
  assert.deepEqual([offer.streakDay, offer.collected], [2, [null]]);
});

test("a version 4 save gains an unused daily bonus and keeps everything else", () => {
  const { dailyBonus, npcIncome, bossGenre, tutorial, rivals, ...rest } = player().game.snapshot();
  const migrated = migrateSave({ ...rest, version: 4 });
  assert.deepEqual(migrated, { ...rest, version: SAVE_VERSION, dailyBonus, npcIncome, bossGenre, tutorial, rivals });
  assert.deepEqual([dailyBonus, npcIncome], [{ lastDay: null, collected: [], offer: null, birthday: 0 }, {}]);
  for (const bad of [{ lastDay: "1", collected: [], offer: null }, { lastDay: null, collected: [3], offer: null }, { lastDay: null, collected: [], offer: {} }]) {
    assert.equal(validateSave({ ...migrated, dailyBonus: bad }), false);
  }
});

test("a visit leaves the daily bonus of the own city alone", () => {
  const { game } = player();
  take(game, 1);
  game.openDailyBonus(noon(2));
  const own = game.snapshot();
  const visit = composeVisitSave(own, setup().game.snapshot());
  assert.deepEqual(mergeVisitorProgress(own, visit).dailyBonus, own.dailyBonus);
});

test("the day after the last one is not today", () => {
  const save = { lastDay: 100, collected: ["a", "b", "c", "d", "e"], offer: null };
  assert.deepEqual([99, 100, 101, 102].map((d) => streakDay(save, d)), [null, null, 1, 1]);
});
