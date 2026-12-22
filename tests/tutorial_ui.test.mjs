import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { hoverCursor } from "../public/js/ui/mapCursor.js";
import { readAsset } from "../tools/test_city.mjs";

const { layout, json, images } = readAsset("manifest.json").starter;
const layouts = readAsset(layout);
const names = new Set(readAsset(json).textures.flatMap((t) => t.frames.map((f) => f.filename)));
const texts = readAsset("locale/en.json");

test("the starter atlas has every symbol of the tutorial and of the rival's buildings", () => {
  for (const img of images) assert.ok(existsSync(new URL("../public/assets/atlas/" + img, import.meta.url)), img);
  for (const name of ["popup_tutorial_01", "popup_tutorial_02", "popup_select_advisor", "tutorial_arrow", "next_button_anim", "for_sale", "cursor_buy", "Bar_sell"]) {
    assert.ok(layouts[name], name);
  }
  for (const [name, l] of Object.entries(layouts)) for (const layer of Object.values(l.layers)) assert.ok(names.has(layer.frame), `${name}: ${layer.frame}`);
  assert.deepEqual(["tutorial_arrow", "next_button_anim"].map((n) => Object.keys(layouts[n].layers).length), [30, 31]);
});

test("the popups have the texts and layers that the game uses", () => {
  const paths = (name) => new Set(layouts[name].text_fields.map((f) => f.path));
  for (const name of ["popup_tutorial_01", "popup_tutorial_02"]) {
    for (const path of ["Tutorial", "TextInfo", "Step", "OkButton/ButtonText/Caption"]) assert.ok(paths(name).has(path), `${name}: ${path}`);
    for (const layer of ["#482", "boss", "OkButton"]) assert.ok(layouts[name].layers[layer], `${name}: ${layer}`);
    assert.ok(layouts[name].origins.OkButton);
  }
  for (const path of ["Caption", "select_boss_01/#209/Text1", "select_boss_02/#213/Text1"]) assert.ok(paths("popup_select_advisor").has(path), path);
  for (const path of ["TopText", "prize"]) assert.ok(paths("for_sale").has(path), path);
});

test("every step has its original texts", () => {
  for (let step = 1; step <= 9; step++) for (const tid of [`TID_TUTORIAL_TITLE_${step}`, `TID_TUTORIAL_${step}`]) assert.ok(texts[tid], tid);
  for (const tid of ["TID_TUTORIAL_END", "TID_TUTORIAL_STEP", "TID_TUTORIAL_SELECT_ADVISOR", "TID_BUY_FOR", "TID_PANEL_FOR_SALE"]) assert.ok(texts[tid], tid);
});

test("a building for sale has the buy cursor", () => {
  const over = { kind: "house", canInstantBuild: false, hasGift: false, isForSale: true };
  assert.equal(hoverCursor(over, true), "buy");
  assert.notEqual(hoverCursor(over, false), "buy");
});
