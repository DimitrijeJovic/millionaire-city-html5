import { test } from "node:test";
import assert from "node:assert/strict";
import { Mode } from "../public/js/game/economy.js";
import { CONTRACT_CANCEL_TIME_MS, GameState } from "../public/js/game/gameState.js";
import { hasMapInfoBox, mapInfoKind, mapInfoView } from "../public/js/game/mapInfo.js";
import { parseServicesData, serviceIcon, takeExpired } from "../public/js/game/services.js";
import { contractBarScale, contractProgress, fillBarWidth } from "../public/js/ui/ContractBar.js";
import { hoverCursor } from "../public/js/ui/mapCursor.js";
import { itemDescription } from "../public/js/ui/shopInfo.js";
import { textShadow } from "../public/js/ui/SwfPanel.js";
import { tipLeft } from "../public/js/ui/TipBox.js";
import { defs, readAsset, roadRow, rules, setup } from "../tools/test_city.mjs";

const locale = readAsset("locale/en.json");
const t = (tid, fallback) => locale[tid] ?? fallback;
const layouts = readAsset("ui_layout.json");
const kindOf = (kind, mode, over = {}) => mapInfoKind({ kind, mode, hqConnected: true, underConstruction: false, ...over });

test("a connected item has a box only while it rents or waits for a contract (StateOnRent.isInfoBoxAllowed)", () => {
  assert.equal(kindOf("house", Mode.Renting), "house");
  assert.equal(kindOf("commerce", Mode.Renting), "commerce");
  assert.equal(kindOf("house", Mode.WaitingForContract), "wonder");
  for (const mode of [Mode.Abandoned, Mode.GetRent, Mode.SigningContract, Mode.CancelingContract, undefined]) assert.equal(kindOf("house", mode), null);
  assert.equal(kindOf("commerce", Mode.GetRent), null);
});

test("a disconnected item has the red box in the same modes, so an abandoned house has none", () => {
  const off = { hqConnected: false };
  assert.equal(kindOf("house", Mode.Renting, off), "disconnected");
  assert.equal(kindOf("house", Mode.WaitingForContract, off), "disconnected");
  assert.equal(kindOf("commerce", Mode.Renting, off), "disconnected");
  assert.equal(kindOf("house", Mode.Abandoned, off), null);
  assert.equal(kindOf("commerce", Mode.GetRent, off), null);
});

test("wonders have the description box once built; other items have none", () => {
  assert.equal(kindOf("wonder", undefined), "wonder");
  assert.equal(kindOf("wonder", undefined, { underConstruction: true }), null);
  assert.equal(kindOf("headquarters", undefined), null);
  assert.deepEqual(["house", "commerce", "wonder", "headquarters"].map(hasMapInfoBox), [true, true, true, false]);
});

test("texts of the description box and of the disconnected box", () => {
  assert.deepEqual(mapInfoView({ kind: "wonder", title: "Townhouse", text: "A house." }, t).texts, { TopText: "Townhouse", Text: "A house." });
  const v = mapInfoView({ kind: "disconnected", title: "Townhouse", text: "" }, t);
  assert.equal(v.redPrefix + v.texts.Text, "This building is not connected to the Headquarters.\nBuild roads to connect.");
});

test("every house has a description; a wonder describes its effect with its value", () => {
  const houses = [...defs.values()].filter((d) => d.kind === "house");
  assert.ok(houses.length > 0);
  assert.deepEqual(houses.filter((d) => !itemDescription(d, t)).map((d) => d.sku), []);
  for (const d of [...defs.values()].filter((x) => x.kind === "wonder")) assert.ok(!itemDescription(d, t).includes("%U"), d.sku);
});

test("the contract bars fill over 3 s from the start of the mode", () => {
  const signing = { mode: Mode.SigningContract, timeMs: 3000, savedAt: 1000 };
  assert.deepEqual(contractProgress(signing, 1000), { kind: "sign", periodMs: 3000, elapsedMs: 0 });
  assert.deepEqual(contractProgress(signing, 2500), { kind: "sign", periodMs: 3000, elapsedMs: 1500 });
  assert.equal(contractProgress(signing, 99_000).elapsedMs, 3000);
  assert.equal(contractProgress({ ...signing, mode: Mode.Renting }, 1000), null);
  assert.equal(contractProgress(undefined, 1000), null);
  assert.deepEqual([0, 1500, 3000, 9000].map((ms) => fillBarWidth(ms, 3000, 95)), [1, 48, 95, 95]);
  assert.equal(contractBarScale(100, 50), 0.5);
  assert.equal(contractBarScale(100, 200), 1);
});

test("a cancel bar goes on where it was after the city is loaded again", () => {
  const { game } = setup({ items: [{ sid: 1, sku: "HeadQuarter", x: 0, y: 0 }, { sid: 2, sku: "houses_001_001", x: 8, y: 4 }], roads: roadRow(0, 9, 3) });
  const contract = [...rules.contracts.keys()].find((sku) => game.signContract(2, sku, 0));
  assert.ok(contract);
  game.advance(3000);
  assert.ok(game.cancelContract(2, 10_000));
  const loaded = new GameState(JSON.parse(JSON.stringify(game.snapshot())), defs, rules);
  loaded.advance(11_000);
  assert.deepEqual(contractProgress(loaded.item(2).state, 11_200), { kind: "cancel", periodMs: CONTRACT_CANCEL_TIME_MS, elapsedMs: 1200 });
});

test("a service icon shows the hired time, blinks for the last 5 s and then disappears", () => {
  assert.deepEqual(serviceIcon(60_000, 0), { visible: true, blinking: false });
  assert.deepEqual(serviceIcon(5000, 0), { visible: true, blinking: false });
  assert.deepEqual(serviceIcon(4999, 0), { visible: true, blinking: true });
  assert.deepEqual(serviceIcon(4599, 400), { visible: false, blinking: true });
  assert.deepEqual(serviceIcon(0, 0), { visible: false, blinking: false });
});

test("a service that ran out while the game was closed blinks for 2 s and is reported once", () => {
  const data = parseServicesData(JSON.stringify({ move: { until: 500, waitUntil: {} }, moneyCollector: { until: 9000, waitUntil: {} } }));
  assert.deepEqual(takeExpired(data, 1000), ["move"]);
  assert.deepEqual(takeExpired(data, 1000), []);
  assert.equal(data.moneyCollector.until, 9000);
  assert.equal(serviceIcon(0, 2999, 1000).blinking, true);
  assert.deepEqual(serviceIcon(0, 3000, 1000), { visible: false, blinking: false });
});

test("the tip of a service icon stays inside the stage", () => {
  assert.equal(tipLeft(100, 60, 760), 100);
  assert.equal(tipLeft(740, 60, 760), 700);
});

test("map cursors appear only with the select tool", () => {
  assert.equal(hoverCursor({ kind: "headquarters", canInstantBuild: false }, true), "headquarters");
  assert.equal(hoverCursor({ kind: "headquarters", canInstantBuild: false }, false), null);
  assert.equal(hoverCursor({ kind: "house", canInstantBuild: true }, true), "instantBuild");
  assert.equal(hoverCursor({ kind: "house", canInstantBuild: false }, true), null);
  assert.equal(hoverCursor(null, true), null);
});

test("the active shop tab changes only the colour of its caption's shadow", () => {
  const filters = layouts.shop.text_fields.find((f) => f.layer === "Houses").filters;
  assert.equal(textShadow(filters, "#2b428a"), textShadow(filters).replaceAll("rgb(0,102,0)", "#2b428a"));
  assert.ok(layouts.shop.layers["Houses@3"], "DownState frame");
});

test("the exported symbols have the parts the boxes and bars are built from", () => {
  for (const side of ["left", "right"]) {
    for (const kind of ["house", "commerce"]) assert.ok(layouts[`popup_info_${kind}_${side}`].layers["FillBar/#123"], "gloss over the time bar");
    for (const symbol of [`popup_info_wonder_${side}`, `popup_info_house_${side}_empty`]) {
      assert.deepEqual(layouts[symbol].text_fields.map((f) => f.path).sort(), ["Text", "TopText"]);
    }
  }
  for (const symbol of ["Bar_contract", "Bar_contract_broken"]) {
    for (const part of ["FillBar", "FillBar/bar", "FillBar/#1164"]) assert.ok(layouts[symbol].layers[part], `${symbol} ${part}`);
    assert.ok(layouts[symbol].bounds["FillBar/bar_size"][2] > 90);
  }
  for (const n of [1, 2, 3, 4]) assert.ok(layouts[`cursor_hq_0${n}`].order.length > 0);
});
