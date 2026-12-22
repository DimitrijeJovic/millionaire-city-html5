// Shared set-up for simulation tests on the original rules. Coordinates are relative to the map centre, as in saves.
import { readFileSync } from "node:fs";
import { buildDefinitions } from "../public/js/game/definitions.js";
import { parseRules } from "../public/js/game/economy.js";
import { GameState, importCity } from "../public/js/game/gameState.js";
import { Builder, parseLevels } from "../public/js/game/construction.js";
import { parseUnlockRules } from "../public/js/game/earlyUnlock.js";

export const readAsset = (p) => JSON.parse(readFileSync(new URL("../public/assets/" + p, import.meta.url)));
export const defs = buildDefinitions(Object.fromEntries(
  ["itemDefinitions.json", "commerceDefinitions.json", "decorationDefinitions.json", "wonderDefinitions.json", "clubDefinitions.json"].map((f) => [f, readAsset("rules/" + f)])));
export const rules = parseRules(readAsset("rules/contracts.json"), readAsset("rules/contractsTypes.json"), readAsset("rules/settings.json"));
export const unlockRules = parseUnlockRules(readAsset("rules/unlockSegmentsCash.json"), readAsset("rules/unlockSegmentsVisibility.json"), readAsset("rules/settings.json"));
export const levels = parseLevels(readAsset("rules/XPTable.json"));

export function setup({ coins = 1_000_000, cash = 0, exp = 0, terrain = [], roads = [], items = [], options = {} } = {}) {
  const file = { format: "mcity-html5-city/1", profile: { DCCoins: String(coins), DCCash: String(cash), exp: String(exp), cityname: "T", companyValue: "0" },
    hqLevel: 0, items, roads, terrain };
  const game = new GameState(importCity(file, 0), defs, rules, options);
  return { game, b: new Builder(game, levels, { itemProfitPercentage: 35, terrainProfitPercentage: 100 }, undefined, undefined, unlockRules) };
}

// A straight road of tiles from (x0, y) to (x1, y).
export const roadRow = (x0, x1, y) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y]);
