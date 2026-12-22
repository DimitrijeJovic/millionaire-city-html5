import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dayStatus, rewardAmount } from "../public/js/ui/bonusPopups.js";
import { readAsset } from "../tools/test_city.mjs";

const { layout, json, images } = readAsset("manifest.json").daily_bonus;
const layouts = readAsset(layout);
const names = new Set(readAsset(json).textures.flatMap((t) => t.frames.map((f) => f.filename)));

test("the days before today are taken, today is open and the rest are locked", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => dayStatus(d, 3)), ["collected", "collected", "current", "pending", "pending"]);
});

test("only dollars have a currency sign", () => {
  assert.equal(rewardAmount({ type: "coins", amount: 8000 }, "$"), "$8000");
  assert.equal(rewardAmount({ type: "exp", amount: 80 }, "$"), "80");
  assert.equal(rewardAmount({ type: "cash", amount: 2 }, "$"), "2");
});

test("the daily bonus has an atlas of its own with every popup", () => {
  for (const img of images) assert.ok(existsSync(new URL("../public/assets/atlas/" + img, import.meta.url)), img);
  for (const name of ["popup_dailyreward", "popup_box_dailyreward", "popup_box_dailyreward_lock", "popup_box_dailyreward_special",
    "popup_box_dailyreward_special_lock", "Reward_Xp_2", "Reward_coins_2", "Reward_DC_cash_2", "boss_02", "popup_stocks_background_01", "popup_stocks_background_02"]) {
    assert.ok(layouts[name], name);
  }
  for (const [name, l] of Object.entries(layouts)) for (const layer of Object.values(l.layers)) assert.ok(names.has(layer.frame), `${name}: ${layer.frame}`);
  const main = readAsset("manifest.json").ui_atlas;
  assert.equal(readAsset(main.json).textures.some((t) => t.frames.some((f) => /Daily_Reward|dailyreward/.test(f.filename))), false);
});

test("the popups have the texts and buttons that the game fills in", () => {
  const paths = (name) => new Set(layouts[name].text_fields.map((f) => f.path));
  const has = (name, ...wanted) => { for (const w of wanted) assert.ok(paths(name).has(w), `${name}: ${w}`); };
  has("popup_dailyreward", "Caption", "TextInfo", "ConfirmButton/ButtonText/Caption");
  has("popup_box_dailyreward", "mTitle", "okButton/#34/Caption");
  has("popup_box_dailyreward_lock", "mTitle", "okButton/#34/Caption");
  has("popup_box_dailyreward_special", "Caption", "okButton/#34/Caption");
  has("popup_box_dailyreward_special_lock", "Caption");
  for (const n of ["popup_stocks_background_01", "popup_stocks_background_02"]) has(n, "Caption", "Text1", "TextInfo", "Money");
});

test("each box plays 32 frames, the last day's 49, and equal frames share one picture", () => {
  for (const n of ["01", "02", "03", "04"]) assert.equal(Object.keys(layouts["Daily_Reward_" + n].layers).length, 32);
  const big = Object.values(layouts.Daily_Reward_special_01.layers).map((l) => l.frame);
  assert.equal(big.length, 49);
  assert.ok(new Set(big).size < big.length);
});
