import test from "node:test";
import assert from "node:assert/strict";
import { RENEWABLE_SKUS } from "../public/js/game/services.js";
import { PRESS } from "../public/js/game/press.js";
import { BOX_TYPES } from "../public/js/game/gifts.js";
import { shopInfoSymbol, shopInfoTexts } from "../public/js/ui/shopInfo.js";
import { defs, readAsset } from "../tools/test_city.mjs";

const manifest = readAsset("manifest.json");
const extras = readAsset(manifest.extras.layout);
const windows = readAsset("ui_layout.json");
const locale = readAsset("locale/en.json");
const text = (tid, fallback) => locale[tid] ?? fallback;
const paths = (layout) => layout.text_fields.map((f) => f.path);

function assertHas(layouts, name, layers, texts = []) {
  const layout = layouts[name];
  assert.ok(layout, name);
  for (const layer of layers) assert.ok(layer in layout.layers, `${name}: ${layer}`);
  for (const path of texts) assert.ok(paths(layout).includes(path), `${name}: ${path}`);
}

test("the added windows have every button and text that the game fills in", () => {
  assertHas(extras, "popup_Unlock", ["skipButton", "actionButton"], ["Title", "TextInfo", "actionButton/ButtonText/Caption"]);
  for (const card of ["unlock_item", "unlock_item_wonder"]) assertHas(extras, card, ["gold@2", "icon_XP"], ["mTitle", "Xp", "mPrize"]);
  assertHas(extras, "popup_new_item", ["mClose", "go_to_the_shop"], ["Caption", "TextInfo", "gift/mTitle", "go_to_the_shop/ButtonText/Caption"]);
  for (const sku of RENEWABLE_SKUS) assertHas(extras, "expired_" + sku, ["AcceptButton", "CancelButton"], ["Caption", "TextInfo", "AcceptButton/ButtonText/Caption"]);
  assertHas(extras, "popup_box_open", ["mClose"], ["Title", "Caption"]);
  assertHas(extras, "crew_box", [], ["caption", "friend_name"]);
  assertHas(extras, "popup_standard_title", [], ["caption"]);
  assertHas(windows, "shop_box_locked", ["fan"], ["fan/ButtonText/Caption"]);
  for (const box of ["popup_collect_box_offer", "popup_contract_box_offer"]) assertHas(windows, box, ["ContractButton", "gold@2"], ["days", "mPrize", "mPrize_old"]);
});

test("the newspaper and the magazine have a page, a window and a flight", () => {
  assertHas(extras, "newspaper_page", [], ["text"]);
  for (const issue of PRESS) {
    assertHas(extras, `${issue}_page`, []);
    assertHas(extras, `${issue}_window`, ["Done"]);
    assert.ok(manifest.press_motion[issue].length > 20, "closing starts at frame 20");
    assert.ok(manifest.press_motion[issue].every((m) => m.length === 6 && m.every(Number.isFinite)));
  }
});

test("the window of a new club stretches only between its edges", () => {
  const { size, edges: [top, right, bottom, left], art_scale } = manifest.scalable_window;
  assert.ok(left + right < size[0] * art_scale && top + bottom < size[1] * art_scale);
  assert.ok(top < bottom + size[1], "the drawn sheet, which is most of the height, is what stretches");
});

test("the club's shop tooltip and contract tooltip", () => {
  const club = defs.get("club_001");
  assert.equal(shopInfoSymbol(club), "popup_info_box_club_");
  const t = shopInfoTexts(club, text);
  assert.equal(t.plots, "5x3");
  assert.equal(t.Influence, "17x15", "5x3 base plus influenceRatio 6 on each side");
  for (const side of ["left", "right"]) {
    assertHas(windows, "popup_info_box_club_" + side, [], ["plots", "Influence"]);
    assertHas(windows, "contract_info_club_" + side, [], ["Income_Number", "DailyXP"]);
  }
});

test("every gift has a name", () => {
  const gifts = readAsset("rules/giftDefinitions.json")._children.filter((g) => BOX_TYPES.includes(g.giftType));
  assert.equal(gifts.length, 4);
  for (const g of gifts) assert.ok(locale[g.tid], g.sku);
});
