import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { AIR_SHOW_PLANE, advisorArtSku, hqArtSku, hqCursorSymbol, knownHqSkin, knownPlane } from "../public/js/game/appearance.js";
import { importCity } from "../public/js/game/gameState.js";
import { parseCollectibles } from "../public/js/game/collectibles.js";
import { composeVisitSave, mergeVisitorProgress } from "../public/js/game/visitMode.js";
import { readAsset, setup } from "../tools/test_city.mjs";

const gifts = parseCollectibles(Object.fromEntries(Object.entries({ gifts: "collectiblesDefinitions", groups: "collectiblesGroupsDefinitions",
  rewards: "collectiblesRewardDefinitions", chances: "collectiblesChances", settings: "settings" }).map(([k, f]) => [k, readAsset(`rules/${f}.json`)])));
const SKINS = readAsset("rules/HQDecorations__skinDefinitions.json")._children.map((n) => n.sku);

function claim(game, ...groups) {
  for (const sku of groups) {
    for (const g of gifts.groups.get(sku).gifts) game.data.collectibles.counts[g.sku] = 1;
    assert.ok(game.claimGroup(sku), "group " + sku);
  }
}
const newGame = () => setup({ options: { collectibles: { rules: gifts, isUnlocked: () => true } } }).game;

test("every skin of the rules has art and a cursor", () => {
  const manifest = readAsset("manifest.json");
  const layouts = readAsset("ui_layout.json");
  assert.equal(SKINS.length, 4);
  SKINS.forEach((sku, i) => {
    assert.equal(knownHqSkin(sku), sku);
    assert.equal(manifest.items[hqArtSku(sku)].status, "ok");
    assert.equal(hqCursorSymbol(sku), `cursor_hq_0${i + 1}`);
    assert.ok(layouts[hqCursorSymbol(sku)]);
  });
});

test("unknown skins and planes fall back to the first ones", () => {
  assert.equal(knownHqSkin("HeadQuarter_09"), "HeadQuarter_01");
  assert.equal(hqArtSku("HeadQuarter_01"), "HeadQuarter");
  assert.equal(knownPlane(undefined), "plain");
  assert.equal(knownPlane("plane_03"), "plane_03");
});

test("claimed rewards change the headquarters and the plane; the last claimed is used", () => {
  const game = newGame();
  assert.deepEqual([game.data.hqSkin, game.data.planeSku], ["HeadQuarter_01", "plain"]);
  claim(game, "1", "2");
  assert.deepEqual([game.data.hqSkin, game.data.planeSku], ["HeadQuarter_02", "plane_02"]);
  claim(game, "4", "3", "6", "5");
  assert.deepEqual([game.data.hqSkin, game.data.planeSku], ["HeadQuarter_04", AIR_SHOW_PLANE]);
});

test("skins and planes cannot be claimed out of order", () => {
  const game = newGame();
  for (const sku of ["3", "4", "5", "6"]) {
    for (const g of gifts.groups.get(sku).gifts) game.data.collectibles.counts[g.sku] = 1;
    assert.equal(game.claimGroup(sku), null);
  }
  assert.deepEqual([game.data.hqSkin, game.data.planeSku], ["HeadQuarter_01", "plain"]);
});

test("a visit shows the visited city's skin and plane and leaves the own ones alone", () => {
  const game = newGame();
  claim(game, "1", "2");
  const visited = importCity({ format: "mcity-html5-city/1", profile: { planeSku: "plane_03" }, hqLevel: 0, items: [], roads: [], terrain: [] }, 0);
  const visit = composeVisitSave(game.data, visited);
  assert.deepEqual([visit.hqSkin, visit.planeSku], ["HeadQuarter_01", "plane_03"]);
  const merged = mergeVisitorProgress(game.data, visit);
  assert.deepEqual([merged.hqSkin, merged.planeSku], ["HeadQuarter_02", "plane_02"]);
});

test("the air show has a placement list for each of its 276 frames and all its parts", () => {
  const show = readAsset("manifest.json").air_show;
  const data = readAsset(show.timeline);
  const names = new Set(readAsset(show.json).textures.flatMap((t) => t.frames.map((f) => f.filename)));
  assert.equal(data.timeline.length, 276);
  for (const p of data.timeline.flat()) {
    assert.ok(names.has(`${p.part}/${p.frame}`));
    if (p.mask) assert.equal(data.masks[p.mask[0]].length, 2);
  }
  for (const image of show.images) assert.ok(existsSync(new URL(`../public/assets/atlas/${image}`, import.meta.url)));
});

test("the Cake House is built with the player's advisor (ItemDefinition.getSkuToLoad)", () => {
  const manifest = readAsset("manifest.json");
  const { houses_037_001: ronald, houses_037_001_Cindy: cindy } = manifest.items;
  assert.equal(advisorArtSku("houses_037_001", 0, manifest.items), "houses_037_001");
  assert.equal(advisorArtSku("houses_037_001", 1, manifest.items), "houses_037_001_Cindy");
  assert.equal(advisorArtSku("houses_001_001", 1, manifest.items), "houses_001_001", "other items have one art");
  assert.equal(cindy.status, "ok");
  assert.deepEqual([cindy.frames, !!cindy.icon], [ronald.frames, true]);
});
