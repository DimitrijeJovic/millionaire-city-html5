import test from "node:test";
import assert from "node:assert/strict";
import { Mode, clubIncome } from "../public/js/game/economy.js";
import { GameState, SAVE_VERSION, migrateSave, validateSave } from "../public/js/game/gameState.js";
import { Builder } from "../public/js/game/construction.js";
import { parseCrews } from "../public/js/game/crew.js";
import { parseDailyRewards, birthdayReward } from "../public/js/game/dailyBonus.js";
import { earlyUnlockPrice } from "../public/js/game/earlyUnlock.js";
import { parseExpansions, plotsFromAreas } from "../public/js/game/expansions.js";
import { fencesOf } from "../public/js/game/fences.js";
import { FREE_MOVE_SKU, parseGifts, prizeAmount } from "../public/js/game/gifts.js";
import { mapInfoKind } from "../public/js/game/mapInfo.js";
import { collectEvents, itemEvents } from "../public/js/game/missionEvents.js";
import { PressRoom, newspaperExp } from "../public/js/game/press.js";
import { readBackup, writeBackup } from "../public/js/game/profileBackup.js";
import { levelForExp, parseXpTable } from "../public/js/game/progression.js";
import { emptyServices, takeExpired, buyService, parseServicesData } from "../public/js/game/services.js";
import { isSnowing, newSnowflake, stepSnow } from "../public/js/game/snow.js";
import { UpgradeStars } from "../public/js/game/upgradeStars.js";
import { composeVisitSave, mergeVisitorProgress } from "../public/js/game/visitMode.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { defs, levels, readAsset, roadRow, rules, setup, unlockRules } from "../tools/test_city.mjs";

const HOUR = 3_600_000;
const rule = (name) => readAsset(`rules/${name}.json`);
const manifest = readAsset("manifest.json");
const hasArt = (sku) => defs.has(sku) && manifest.items[sku]?.status === "ok";
const gifts = parseGifts(rule("giftDefinitions"), rule("boxPrizeDefinition"), rule("giftSequenceDefinition"), hasArt);
const crews = parseCrews(rule("crewMechanicsDefinition"));
const xpTable = parseXpTable(rule("XPTable"));
const expOf = (level) => xpTable[level - 1];
const atLevel = (level) => ({ level: () => levelForExp(xpTable, expOf(level)) });

test("early unlock: the price adds up the levels from the player to the item", () => {
  const item = (level, unlockCondition = "level") => ({ attributes: { level: String(level), unlockCondition } });
  assert.equal(earlyUnlockPrice(unlockRules, item(2), 1), 2);
  assert.equal(earlyUnlockPrice(unlockRules, item(9), 6), null, "level 6 sees one level ahead");
  assert.equal(earlyUnlockPrice(unlockRules, item(10), 7), 8);
  assert.equal(earlyUnlockPrice(unlockRules, item(11), 7), null);
  assert.equal(earlyUnlockPrice(unlockRules, item(28), 27), 14, "the last segment starts at level 27");
  assert.equal(earlyUnlockPrice(unlockRules, item(41), 31), 65, "never more than unlockMaxPrice");
  assert.equal(earlyUnlockPrice(unlockRules, item(5), 5), null, "already open");
  assert.equal(earlyUnlockPrice(unlockRules, item(2, "fan"), 1), null);
});

test("early unlock: gold opens the item for good and is asked for once", () => {
  const { game, b } = setup({ cash: 3 });
  const def = [...defs.values()].find((d) => d.attributes.level === "2" && (d.attributes.unlockCondition ?? "level") === "level");
  assert.deepEqual([b.isLocked(def), b.unlockPrice(def)], [true, 2]);
  assert.equal(b.unlock(def), null);
  assert.deepEqual([b.isLocked(def), game.data.profile.cash, game.data.unlocked], [false, 1, [def.sku]]);
  assert.equal(b.unlock(def), "unavailable");
  assert.equal(game.data.profile.cash, 1);
  const poor = setup({ cash: 1 });
  assert.equal(poor.b.unlock(def), "cash");
  assert.deepEqual([poor.game.data.profile.cash, poor.game.data.unlocked], [1, []]);
});

test("the three decorations of other games are open", () => {
  const { b } = setup();
  for (const sku of ["decorations_special_32", "decorations_special_39", "decorations_special_84"]) {
    assert.equal(b.isLocked(defs.get(sku)), false, sku);
    assert.ok(hasArt(sku), sku);
  }
});

const X = 0, Y = 0;
const CLUB = { sid: 50, sku: "club_001", x: X, y: Y };
const plot = (x, y, w, h) => Array.from({ length: w * h }, (_, i) => [x + (i % w), y + Math.floor(i / w)]);

function clubCity({ level = 10, cash = 10, items = [] } = {}) {
  const options = { crews, ...atLevel(level) };
  return setup({ cash, exp: expOf(level), terrain: plot(X, Y, 5, 3), items, options });
}

test("club: the site looks for three members, each for 2 gold, and then waits for the opening click", () => {
  const { game, b } = clubCity({ cash: 5 });
  const at = relativeToTile(X, Y);
  const sid = b.place("club_001", at.x, at.y, 0);
  assert.deepEqual([game.hiredCrew(sid), b.constructionLeftMs(sid), b.isMovable(sid)], [[], null, true]);
  assert.equal(game.hireCrew(sid, "all"), 1, "one bar short, nothing is hired");
  assert.deepEqual([game.data.profile.cash, game.hiredCrew(sid)], [5, []]);
  assert.equal(game.hireCrew(sid, 1), null);
  assert.equal(game.hireCrew(sid, 1), null, "a taken place costs nothing");
  assert.deepEqual([game.data.profile.cash, game.hiredCrew(sid)], [3, [1]]);
  assert.equal(game.completeCrew(sid, 0), false);
  game.data.profile.cash = 4;
  assert.equal(game.hireCrew(sid, "all"), null);
  assert.equal(game.data.profile.cash, 0);
  assert.equal(game.completeCrew(sid, 0), true);
  assert.deepEqual([game.hiredCrew(sid), b.constructionLeftMs(sid)], [null, 0]);
  assert.equal(b.finishConstruction(sid, 0), true);
  assert.equal(game.item(sid).state.mode, Mode.WaitingForContract);
  assert.deepEqual(game.contractsFor(sid), ["300", "301", "302"]);
});

test("club: a city has only one", () => {
  const { b } = clubCity({ items: [CLUB] });
  const at = relativeToTile(X, Y);
  assert.equal(b.canPlace("club_001", at.x + 5, at.y), "locked");
});

test("club: every tenant pays the fee and a bonus for the player's level", () => {
  const club = defs.get("club_001");
  assert.deepEqual(clubIncome(club, rules.contracts.get("301"), 10, 8), { coins: 785 * 10 + 4 * 10, xp: 7 });
  assert.deepEqual(clubIncome(club, rules.contracts.get("300"), 3, 1), { coins: Math.trunc(87 * 3 + 1.5), xp: 1 });
  assert.equal(clubIncome(club, rules.contracts.get("301"), 0, 8).coins, 0);
});

const HOUSE = { sid: 1, sku: "houses_001_001", x: X + 6, y: Y };
const renting = (contractSku, timeMs) => ({ mode: Mode.Renting, timeMs, savedAt: 0, contractSku, cycle: "test:" + contractSku });
const tenants = Number(defs.get(HOUSE.sku).attributes.tenants);
const houseContract = rules.contractsByType.get(defs.get(HOUSE.sku).attributes.contractsTypeSku)[0];

function openClub(houseMs) {
  const { game, b } = clubCity({ items: [{ ...CLUB, state: {} }, { ...HOUSE, state: {} }] });
  game.item(50).state = renting("301", HOUR);
  game.item(1).state = renting(houseContract, houseMs);
  return { game, b };
}

test("club: the fees are collected like rent, once, and a new contract is chosen", () => {
  const { game } = openClub(HOUR * 5);
  game.advance(HOUR);
  assert.equal(game.item(50).state.mode, Mode.GetRent);
  const before = game.data.profile.coins;
  const expected = 785 * tenants + 5 * tenants;
  assert.equal(game.collect(50, HOUR).coins, expected);
  assert.equal(game.data.profile.coins, before + expected);
  assert.equal(game.collect(50, HOUR), null);
  assert.equal(game.item(50).state.mode, Mode.WaitingForContract);
  assert.equal(game.signContract(50, "302", HOUR), true);
});

test("club: without tenants around it the contract is lost", () => {
  const { game } = openClub(HOUR * 5);
  game.item(1).state = { mode: Mode.WaitingForContract, timeMs: 0, savedAt: 0 };
  assert.deepEqual(game.advance(HOUR), [50]);
  assert.equal(game.item(50).state.mode, Mode.Abandoned);
  assert.equal(game.signContract(50, "300", HOUR), true, "an abandoned club takes a new contract");
});

test("club: a running contract can be cancelled and part of its price comes back", () => {
  const { game } = openClub(HOUR * 5);
  assert.equal(game.cancelContract(50, 0), true);
  const before = game.data.profile.coins;
  game.advance(3000);
  assert.equal(game.item(50).state.mode, Mode.WaitingForContract);
  assert.equal(game.data.profile.coins - before, Math.trunc((750 * rules.settings.cancelRefundPercentage) / 100));
});

test("club: it needs a road like a house, reports as a club and has the info box of a shop", () => {
  const hq = { sid: 9, sku: "HeadQuarter", x: X - 10, y: Y };
  const cut = clubCity({ items: [CLUB, hq] }).game;
  assert.equal(cut.isHqConnected(50), false);
  cut.data.roads.push(...roadRow(X - 10, X, Y + defs.get("HeadQuarter").baseRows));
  assert.deepEqual(itemEvents("buy", defs.get("club_001")), [["buy", "Clubs"], ["buy", "club_001"]]);
  assert.deepEqual(collectEvents(defs.get("club_001"), "1"), [["collect", "Clubs%1"], ["collect", "Clubs"], ["collect", "club_001"]]);
  const info = (o) => mapInfoKind({ kind: "club", mode: Mode.Renting, hqConnected: true, underConstruction: false, ...o });
  assert.deepEqual([info({}), info({ mode: Mode.WaitingForContract }), info({ hqConnected: false }), info({ mode: Mode.GetRent }), info({ hiring: true, mode: undefined }),
    info({ hiring: true, hqConnected: false })], ["commerce", "commerce", "disconnected", null, "wonder", null]);
});

test("gifts: four boxes, the free move and the 15 decorations that have art", () => {
  const types = [...gifts.gifts.values()].map((g) => g.type);
  assert.equal(types.filter((t) => t === "item").length, 15);
  assert.deepEqual(types.filter((t) => t !== "item").sort(), ["birthday_box", "briefcase", "move", "platinum_safe", "safe_box"]);
  assert.deepEqual([...gifts.sequences.values()].map((s) => s.length), [50, 40, 40, 40]);
});

test("gifts: the storage takes no more than the most allowed", () => {
  const { game } = setup({ options: { gifts } });
  const box = [...gifts.gifts.values()].find((g) => g.type === "platinum_safe");
  for (let i = 0; i < box.maxAmount; i++) assert.equal(game.addToStorage(box.sku), true);
  assert.equal(game.addToStorage(box.sku), false);
  const tree = [...gifts.gifts.values()].find((g) => g.itemSku === "decorations_tree_25");
  assert.equal(game.addToStorage(tree.sku), true);
  assert.equal(game.data.storage.at(-1), "decorations_tree_25", "a decoration is stored as the item it is");
  assert.equal(game.addToStorage("fgift_011"), false, "a decoration without art is not a gift");
});

test("prize boxes: each kind follows its own fixed order, also after loading the game", () => {
  const options = { gifts, ...atLevel(3) };
  const start = setup({ options }).game;
  const briefcase = [...gifts.gifts.values()].find((g) => g.type === "briefcase").sku;
  const order = gifts.sequences.get("briefcase");
  assert.equal(start.openBox(briefcase), null, "there is no box");
  let game = start;
  for (let i = 0; i < order.length + 2; i++) {
    game.data.storage = [briefcase];
    const before = { ...game.data.profile };
    const { prize, amount } = game.openBox(briefcase);
    assert.equal(prize, order[i % order.length]);
    if (prize.type === "cash") assert.equal(game.data.profile.coins - before.coins, prize.value * 3);
    if (prize.type === "move") assert.deepEqual(game.data.storage, Array(amount).fill(FREE_MOVE_SKU));
    game = new GameState(migrateSave(game.snapshot()), defs, rules, options);
  }
  assert.deepEqual(game.data.boxPositions, { briefcase: 2 });
});

test("prize boxes: experience is a share of the level, an item goes to the storage", () => {
  const prizes = [...gifts.sequences.values()].flat();
  const exp = prizes.find((p) => p.type === "exp");
  assert.equal(prizeAmount(exp, { level: 4, levelStartExp: 1000, nextLevelExp: 2010, progress: 0 }), Math.trunc(exp.value / 100 * 1010));
  assert.equal(prizeAmount(exp, { level: 99, levelStartExp: 1000, nextLevelExp: null, progress: 1 }), 0, "the last level has no next one");
  assert.ok(prizes.filter((p) => p.type === "item").every((p) => hasArt(p.itemSku)));
});

test("a free move costs nothing and is used up only by a move that succeeds", () => {
  const { game, b } = setup({ coins: 0, items: [{ sid: 1, sku: "decorations_tree_25", x: 0, y: 0 }] });
  const at = relativeToTile(4, 4);
  assert.equal(b.moveWithGift(1, at.x, at.y), "unknown");
  game.data.storage.push(FREE_MOVE_SKU, FREE_MOVE_SKU);
  assert.equal(b.moveWithGift(1, relativeToTile(0, 0).x, relativeToTile(0, 0).y), "same");
  assert.equal(game.data.storage.length, 2);
  assert.equal(b.moveWithGift(1, at.x, at.y), null);
  assert.deepEqual([game.data.storage, game.item(1).x, game.item(1).y], [[FREE_MOVE_SKU], 4, 4]);
});

test("birthday week: eight rewards in the order of their dates, then the usual ones", () => {
  const daily = parseDailyRewards(rule("dailyRewardsDefinitions"), hasArt);
  const week = Array.from({ length: 9 }, (_, i) => birthdayReward(daily, i)?.sku ?? null);
  assert.deepEqual(week, ["reward_16", "reward_17", "reward_18", "reward_19", "reward_20", "reward_21", "reward_22", "reward_23", null]);
  let on = true;
  const { game } = setup({ coins: 0, options: { dailyRewards: daily, birthdayRewards: () => on, random: () => 0, ...atLevel(4) } });
  const noon = (d) => new Date(2026, 5, d, 12).getTime();
  const given = [];
  for (let d = 1; d <= 9; d++) {
    const offer = game.openDailyBonus(noon(d));
    const before = game.data.profile.coins;
    const reward = game.claimDailyBonus();
    assert.deepEqual(reward, offer.reward);
    if (reward.sku === "reward_17") assert.equal(game.data.profile.coins - before, 15000 * 4, "dollars for each level");
    given.push(reward.sku);
  }
  assert.deepEqual(given.slice(0, 8), week.slice(0, 8));
  assert.equal(daily.get(given[8]).date, null);
  on = false;
  assert.equal(daily.get(game.openDailyBonus(noon(10)).reward.sku).date, null);
  assert.equal(game.data.dailyBonus.birthday, 0, "switched on again, the week starts from the beginning");
});

test("newspaper: once, when the experience passes the middle of level 6", () => {
  const at = newspaperExp(xpTable);
  assert.equal(at, (expOf(6) + expOf(7)) / 2);
  const save = { press: [], profile: { exp: at - 1, companyValue: 0 } };
  const room = new PressRoom(save, at);
  assert.equal(room.due(), null);
  save.profile.exp = at;
  assert.equal(room.due(), "newspaper");
  assert.equal(room.due(), "newspaper", "it waits until it can be shown");
  room.shown("newspaper");
  assert.equal(room.due(), null);
  save.profile.exp = 0;
  room.due();
  save.profile.exp = at;
  assert.equal(room.due(), null, "the Trainer can take experience away and give it back");
  assert.equal(new PressRoom({ press: [], profile: { exp: at + 5, companyValue: 0 } }, at).due(), null, "an older city is already past it");
});

test("magazine: once, for the first million", () => {
  const save = { press: [], profile: { exp: 0, companyValue: 999_999 } };
  const room = new PressRoom(save, 100);
  assert.equal(room.due(), null);
  save.profile.companyValue = 1_000_000;
  assert.equal(room.due(), "magazine");
  room.shown("magazine");
  assert.deepEqual([room.due(), save.press], [null, ["magazine"]]);
});

test("contractors: only those that say goodbye offer to come back, until they are hired", () => {
  const services = emptyServices();
  for (const s of Object.values(services)) s.until = 10;
  assert.deepEqual(takeExpired(services, 20), ["moneyCollector", "contractSignator", "move"]);
  assert.deepEqual(Object.values(services).map((s) => s.renewal), [true, true, false]);
  assert.equal(parseServicesData(JSON.stringify(services)).moneyCollector.renewal, true);
  assert.equal(parseServicesData('{"moneyCollector":{"until":5,"waitUntil":{}}}').moneyCollector.renewal, false, "stored by an older version");
  const wallet = { cash: 20, coins: 0 };
  buyService(services, { sku: "moneyCollector", contractId: 0, tid: "", hours: 1, priceCash: 9, priceCoins: 0, renewalCash: 7, waitHours: 0 }, 20, wallet);
  assert.deepEqual([services.moneyCollector.renewal, wallet.cash], [false, 13], "a renewal costs less");
});

test("fences: a plot has its fence until it is bought, a joint until both plots are", () => {
  const { rules: plots } = parseExpansions(rule("expansions"), rule("expansionsPrices"));
  const owned = (areas) => fencesOf(["fence_7", "fence_9_14", "fence_17"], plots, plotsFromAreas(plots, areas)).map((f) => f.name);
  assert.deepEqual(owned([14, 15, 20, 21]), ["fence_7", "fence_9_14", "fence_17"]);
  const areasOf = (...indices) => [14, 15, 20, 21, ...plots.filter((p) => indices.includes(p.index)).flatMap((p) => p.areas)];
  assert.deepEqual(owned(areasOf(7, 9)), ["fence_9_14", "fence_17"]);
  assert.deepEqual(owned(areasOf(7, 9, 14)), ["fence_17"]);
  const [above, , below] = fencesOf(["fence_7", "fence_9_14", "fence_17"], plots, plotsFromAreas(plots, []));
  assert.ok(above.y < below.y);
  assert.deepEqual([below.tileX, below.tileY], [below.x / 32, below.y / 32]);
});

test("every fence drawing belongs to a plot", () => {
  const { rules: plots } = parseExpansions(rule("expansions"), rule("expansionsPrices"));
  const names = manifest.fences.names;
  assert.equal(names.length, 24 + 8);
  assert.equal(fencesOf(names, plots, []).length, names.length);
});

test("upgrade stars: they play to the end and pause between two bursts", () => {
  const stars = new UpgradeStars(1500, () => 0.5);
  assert.deepEqual(stars.stars.map((s) => s.waitMs), [1500, 1500, 1500, 1500]);
  for (let t = 0; t < 1480; t += 40) stars.update(40);
  assert.ok(stars.stars.every((s) => s.waitMs !== null));
  stars.update(40);
  assert.deepEqual([stars.stars[0].waitMs, stars.stars[0].x], [null, 0.5]);
  let played = 0;
  for (let t = 1520; t < 30_000 + 1600; t += 40) stars.update(40);
  for (let t = 0; t < 6000; t += 40) {
    stars.update(40);
    played += stars.stars.filter((s) => s.waitMs === null).length;
  }
  assert.equal(played, 0, "nothing starts in the pause");
});

test("snow: two hours on, two hours off; flakes that leave the map come back", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 13, 14].map((h) => isSnowing(new Date(2026, 0, 1, h, 30))), [true, true, false, false, true, true, false]);
  const flakes = [newSnowflake(100, 100, () => 0.99), newSnowflake(1000, 1000, () => 0.5)];
  assert.ok(flakes.every((f) => f.alpha <= 1));
  const [, kept] = flakes;
  flakes[0].x = 101;
  stepSnow(flakes, 1000, 1000, () => 0);
  assert.equal(flakes[1], kept);
  flakes[0].x = 1001;
  stepSnow(flakes, 1000, 1000, () => 0);
  assert.deepEqual([flakes[0].x, flakes[0].y], [-200, -200]);
});

const NEW_FIELDS = ["unlocked", "press", "boxPositions", "newItemsSeen"];
function version6() {
  const { game } = setup({ cash: 7, items: [{ ...HOUSE, state: {} }] });
  game.data.storage.push("decorations_tree_25");
  game.data.dailyBonus = { lastDay: 20000, collected: ["reward_01"], offer: null, birthday: 0 };
  const old = { ...game.snapshot(), version: 6 };
  for (const field of NEW_FIELDS) delete old[field];
  delete old.dailyBonus.birthday;
  return old;
}

test("a version 6 save keeps everything and gains the fields of the new content", () => {
  const old = version6();
  const untouched = structuredClone(old);
  const migrated = migrateSave(old);
  assert.deepEqual(old, untouched);
  assert.deepEqual(migrated, { ...old, version: SAVE_VERSION, dailyBonus: { ...old.dailyBonus, birthday: 0 }, unlocked: [], press: [], boxPositions: {}, newItemsSeen: 0 });
  for (const bad of [{ unlocked: [1] }, { press: ["radio"] }, { boxPositions: { briefcase: -1 } }, { boxPositions: null }, { newItemsSeen: "1" }, { dailyBonus: old.dailyBonus },
    { items: [{ ...CLUB, crew: ["0"] }] }]) assert.equal(validateSave({ ...migrated, ...bad }), false, JSON.stringify(bad));
});

test("a backup made by version 0.9 is restored with everything in it", () => {
  const [profile] = readBackup(writeBackup([{ name: "Stari", city: version6(), services: { moneyCollector: { until: 5, waitUntil: {} } } }], new Date(0)));
  assert.deepEqual([profile.city.version, profile.city.profile.cash, profile.city.storage, profile.city.dailyBonus.lastDay], [SAVE_VERSION, 7, ["decorations_tree_25"], 20000]);
  assert.deepEqual([profile.services.moneyCollector.until, profile.trainer.options.club], [5, false]);
});

test("a city with a club that hires survives saving, a backup and loading", () => {
  const { game, b } = clubCity();
  const at = relativeToTile(X, Y);
  const sid = b.place("club_001", at.x, at.y, 0);
  game.hireCrew(sid, 2);
  game.data.boxPositions.briefcase = 3;
  const [{ city }] = readBackup(writeBackup([{ name: "Klub", city: game.snapshot() }], new Date(0)));
  assert.deepEqual(city, game.snapshot());
  const loaded = new GameState(city, defs, rules, { crews, ...atLevel(10) });
  assert.deepEqual(loaded.hiredCrew(sid), [2]);
  assert.equal(new Builder(loaded, levels, { itemProfitPercentage: 35, terrainProfitPercentage: 100 }).demolish(sid), 0);
});

test("a visit takes the papers along and leaves the rest of the new content at home", () => {
  const own = setup({ cash: 1 }).game.snapshot();
  own.unlocked = ["houses_002_001"];
  own.press = ["newspaper"];
  const visit = composeVisitSave(own, setup().game.snapshot());
  assert.deepEqual([visit.press, visit.unlocked], [["newspaper"], []]);
  visit.press.push("magazine");
  const back = mergeVisitorProgress(own, visit);
  assert.deepEqual([back.press, back.unlocked], [["newspaper", "magazine"], ["houses_002_001"]]);
});
