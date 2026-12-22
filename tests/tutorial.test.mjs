import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder } from "../public/js/game/construction.js";
import { Mode } from "../public/js/game/economy.js";
import { GameState, importCity, migrateSave } from "../public/js/game/gameState.js";
import { relativeToTile } from "../public/js/game/geometry.js";
import { Missions, parseMissionRules } from "../public/js/game/missions.js";
import { starterCity } from "../public/js/game/starterCity.js";
import { Tutorial, TutorialStep } from "../public/js/game/tutorial.js";
import { defs, levels, readAsset, rules } from "../tools/test_city.mjs";

const missionRules = parseMissionRules(readAsset("rules/missionDefinitions.json"));
const T = (x, y) => Object.values(relativeToTile(x, y));
const DAY = 86_400_000;

// A session of the game; `reload` continues from the stored save, as after a restart.
function play(data = importCity(starterCity(), 0)) {
  const game = new GameState(data, defs, rules);
  const b = new Builder(game, levels, { itemProfitPercentage: 35, terrainProfitPercentage: 100 });
  const missions = new Missions(missionRules, game.data.missions, () => game.data.tutorial === null);
  return { game, b, missions, tutorial: new Tutorial(game), reload: () => play(migrateSave(JSON.parse(JSON.stringify(game.snapshot())))) };
}

const bungalow = ({ game }) => game.data.items.find((i) => i.sku === "houses_001_001");

// What the player does in each step; the mission events are the ones the scene sends.
const DO = {
  [TutorialStep.SelectAdvisor]: (p) => p.tutorial.chooseAdvisor(1),
  [TutorialStep.PlaceHeadquarters]: (p) => assert.ok(p.b.place("HeadQuarter", ...T(-1, -3), 0)),
  [TutorialStep.BuyPlots]: (p) => [[5, 2], [5, 3]].forEach(([x, y]) => assert.ok(p.b.buyTerrain(...T(x, y)))),
  [TutorialStep.BuildHouse]: (p) => {
    assert.ok(p.b.place("houses_001_001", ...T(4, 2), 0));
    p.missions.register("build", "houses_001_001");
  },
  [TutorialStep.BuildRoad]: (p) => [[3, 4], [4, 4]].forEach(([x, y]) => assert.ok(p.b.buildRoad(...T(x, y)))),
  [TutorialStep.InstantBuild]: (p) => {
    assert.equal(p.b.instantBuild(bungalow(p).sid, 0), null);
    p.missions.register("instantBuild");
    assert.ok(p.b.finishConstruction(bungalow(p).sid, 0));
  },
  [TutorialStep.SignContract]: (p) => assert.ok(p.game.signContract(bungalow(p).sid, p.game.contractsFor(bungalow(p).sid)[0], 0)),
  [TutorialStep.Decorate]: (p) => {
    assert.ok(p.b.place("decorations_tree_01", ...T(4, 1), 0));
    p.missions.register("build", "Decorations_tree");
    p.missions.check("checkInfluence", "houses_001", 100);
  },
  [TutorialStep.CollectRent]: (p) => assert.ok(p.game.collectRent(bungalow(p).sid, 0)),
};

function playUntil(p, step) {
  while (p.tutorial.step !== null && p.tutorial.step < step) {
    const current = p.tutorial.step;
    if (!p.tutorial.isTaskDone()) DO[current]?.(p);
    if (current !== TutorialStep.SelectAdvisor) assert.ok(p.tutorial.next(0), `step ${current}`);
  }
  return p;
}

test("every step waits for its own task", () => {
  const p = play();
  assert.equal(p.tutorial.next(0), false, "first the advisor");
  for (let step = TutorialStep.PlaceHeadquarters; step <= TutorialStep.CollectRent; step++) {
    playUntil(p, step);
    assert.equal(p.tutorial.isTaskDone(), false, `step ${step}`);
    assert.equal(p.tutorial.next(0), false);
    assert.equal(p.tutorial.step, step);
    DO[step](p);
    assert.equal(p.tutorial.isTaskDone(), true, `step ${step}`);
  }
});

test("the advisor is chosen once and stays in the save", () => {
  const p = play();
  assert.equal(p.tutorial.chooseAdvisor(1), true);
  assert.equal(p.tutorial.chooseAdvisor(0), false);
  assert.equal(p.reload().game.data.bossGenre, 1);
});

test("the tutorial goes on after a reload in every step, before and after its task", () => {
  for (let step = TutorialStep.Welcome; step <= TutorialStep.End; step++) {
    const before = playUntil(play(), step).reload();
    assert.equal(before.tutorial.step, step);
    DO[step]?.(before);
    const after = before.reload();
    assert.equal(after.tutorial.isTaskDone(), true, `step ${step}`);
    assert.equal(after.tutorial.next(0), true, `step ${step}`);
  }
});

test("plots and roads: one tile is not enough", () => {
  const p = playUntil(play(), TutorialStep.BuyPlots);
  assert.deepEqual(p.tutorial.openTiles(), [[5, 2], [5, 3]]);
  p.b.buyTerrain(...T(5, 3));
  assert.deepEqual(p.tutorial.openTiles(), [[5, 2]]);
  assert.equal(p.tutorial.isTaskDone(), false);
});

test("the last task finds the rent ready, even a month later", () => {
  const p = playUntil(play(), TutorialStep.CollectRent);
  assert.equal(bungalow(p).state.mode, Mode.GetRent);
  const later = p.reload();
  later.game.advance(30 * DAY);
  later.tutorial.prepareRent(30 * DAY);
  assert.equal(bungalow(later).state.mode, Mode.GetRent);
  const { coins } = later.game.data.profile;
  assert.ok(later.game.collectRent(bungalow(later).sid, 30 * DAY));
  assert.ok(later.game.data.profile.coins > coins);
  assert.equal(later.tutorial.isTaskDone(), true);
  assert.equal(later.tutorial.prepareRent(30 * DAY), false, "the rent is paid once");
});

test("missions: the tutorial counts and pays nothing, afterwards each mission is paid once", () => {
  const p = playUntil(play(), TutorialStep.End);
  assert.deepEqual(p.missions.evaluate(1), []);
  assert.deepEqual(p.game.data.missions, { up: [], reached: [], given: [], counts: {} });
  assert.equal(p.tutorial.next(0), true);
  assert.equal(p.tutorial.step, null);

  p.missions.evaluate(1);
  const { up, reached, given, counts } = p.game.data.missions;
  for (const sku of [1, 2, 5, 10]) assert.ok(up.includes(sku), `mission ${sku} is open`);
  assert.deepEqual([reached, given, counts], [[], [], {}]);
  assert.equal(p.missions.claim(5), null, "the instant build of the tutorial is not paid");

  p.missions.register("instantBuild");
  p.missions.evaluate(1);
  assert.equal(p.missions.claim(5).coins, 40_000);
  assert.equal(p.missions.claim(5), null);
  const again = p.reload();
  again.missions.register("instantBuild");
  again.missions.evaluate(1);
  assert.equal(again.missions.claim(5), null, "neither after a reload");
});

test("a city without a tutorial has no steps", () => {
  const p = playUntil(play(), 10);
  assert.deepEqual([p.tutorial.step, p.tutorial.task, p.tutorial.taskItem(), p.tutorial.isTaskDone(), p.tutorial.next(0)], [null, null, null, false, false]);
  assert.equal(p.reload().game.data.tutorial, null);
});
