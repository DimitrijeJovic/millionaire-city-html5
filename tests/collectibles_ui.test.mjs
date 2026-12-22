import test from "node:test";
import assert from "node:assert/strict";
import { hasMapInfoBox, mapInfoKind, mapInfoView } from "../public/js/game/mapInfo.js";
import { firstShownRow, unitCount } from "../public/js/ui/CollectiblesPanel.js";
import { moveGift, startMotion } from "../public/js/ui/GiftFlight.js";
import { hoverCursor } from "../public/js/ui/mapCursor.js";
import { readAsset } from "../tools/test_city.mjs";

const text = (_tid, fallback) => fallback;

test("the list moves two collections at a time and its last page is full", () => {
  assert.deepEqual([0, 1, 2].map((page) => firstShownRow(page, 5)), [0, 2, 3]);
  assert.deepEqual([0, 4].map((page) => firstShownRow(page, 10)), [0, 8]);
  assert.equal(firstShownRow(0, 1), 0);
});

test("the number of gifts has at least two digits and is hidden for none", () => {
  assert.deepEqual([0, 1, 9, 10, 99].map(unitCount), ["", "x01", "x09", "x10", "x99"]);
});

test("a gift flies from its house to the vault and stops there", () => {
  for (const [from, target] of [[{ x: 100, y: 80 }, { x: 700, y: 560 }], [{ x: 900, y: 500 }, { x: 640, y: 560 }], [{ x: 640, y: 100 }, { x: 640, y: 560 }]]) {
    const m = startMotion(from, target);
    const distance = Math.hypot(target.x - from.x, target.y - from.y);
    let steps = 0;
    while (moveGift(m, target, distance)) assert.ok(++steps < 200, "still flying");
    assert.ok(steps > 5);
    assert.ok(Math.hypot(target.x - m.x, target.y - m.y) < 60, `ended at ${m.x}, ${m.y}`);
  }
});

test("a gift that starts at the vault arrives at once", () => {
  const at = { x: 10, y: 10 };
  assert.equal(moveGift(startMotion(at, at), at, 0), false);
});

test("a decoration shows its bonus for the houses in a map info box", () => {
  const item = { kind: "decoration", mode: undefined, hqConnected: true, underConstruction: false };
  assert.equal(mapInfoKind(item), "decoration");
  assert.equal(mapInfoKind({ ...item, underConstruction: true }), null);
  assert.equal(hasMapInfoBox("decoration"), true);
  const view = mapInfoView({ kind: "decoration", title: "Fountain", bonusPercent: 5 }, text);
  assert.deepEqual(view.texts, { TopText: "Fountain", DailyIncome: "Houses Bonus:", DailyIncomeMoney: "+5%" });
});

test("a gift has its own cursor for houses and shops, only with the select tool", () => {
  const over = (kind) => ({ kind, canInstantBuild: false, hasGift: true });
  assert.equal(hoverCursor(over("house"), true), "gift");
  assert.equal(hoverCursor(over("commerce"), true), "shopGift");
  assert.equal(hoverCursor(over("house"), false), null);
});

test("the collection atlas has the windows, every gift and every reward that is not an item", () => {
  const { layout, json } = readAsset("manifest.json").collectables;
  const layouts = readAsset(layout);
  const names = new Set(readAsset(json).textures.flatMap((t) => t.frames.map((f) => f.filename)));
  const rewards = readAsset("rules/collectiblesRewardDefinitions.json")._children.filter((r) => r.rewardType !== "item").map((r) => r.sku);
  const gifts = readAsset("rules/collectiblesDefinitions.json")._children.flatMap((g) => [g.sku, "coll_" + g.sku]);
  const windows = ["popup_background_collectables", "collectableItemGroup", "collectable_unit", "collectable_unit_owned", "collectable_reward",
    "collectable_reward_locked", "popup_new_gift_found", "popup_celebrate_building", "popup_help_01", "help_text", "popup_confirm_sell", "popup_found_gift"];
  for (const symbol of [...windows, ...gifts, ...rewards]) {
    assert.ok(layouts[symbol], symbol);
    for (const l of Object.values(layouts[symbol].layers)) assert.ok(names.has(l.frame), l.frame);
  }
});

test("the gifts are not in the main UI atlas", () => {
  const ui = readAsset("ui_layout.json");
  assert.deepEqual(Object.keys(ui).filter((k) => /gift_\d/.test(k)), []);
  for (const symbol of ["button_multifuncion_storage", "button_gifts", "popup_info_decorations_left", "popup_info_decorations_right", "cursor_gift", "cursor_gift_commerce"]) {
    assert.ok(ui[symbol], symbol);
  }
});

test("the gift effects and the reveal of the gift have the same length", () => {
  const m = readAsset("manifest.json");
  assert.equal(m.fx["collectables.new_gift_001"].frames, m.gift_reveal.length);
  for (const fx of ["gift_event.Event", "gift_event.Event_commerce", "houses_info.Event_Contract_anim_ok_superupgrade"]) assert.ok(m.fx[fx].frames > 1, fx);
});
