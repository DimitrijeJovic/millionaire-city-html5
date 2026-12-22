import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildDefinitions, definitionFiles } from "../public/js/game/definitions.js";
import { Mode } from "../public/js/game/economy.js";
import { NpcVisit, parseVisitLedger } from "../public/js/game/visitMode.js";
import { parseSocialRules } from "../public/js/game/visits.js";

const read = (p) => JSON.parse(readFileSync(new URL("../public/assets/" + p, import.meta.url)));
const defs = buildDefinitions(Object.fromEntries(definitionFiles().map((f) => [f, read("rules/" + f)])));
const social = parseSocialRules(read("rules/social.json"));
const house = defs.get("houses_001_001");
const target = { ownerId: "npc", cityName: "C", isRonald: false, isPartner: false };
// Local wall clock time, so that the tests hold in every time zone.
const at = (day, hour, minute = 0) => new Date(2026, 5, day, hour, minute).getTime();
const visit = (city, ledger = {}) => new NpcVisit(city, target, social, ledger);
const upgrade = (v, sid, now) => v.upgrade(sid, house, Mode.Renting, now);
const reload = (v) => visit(v.city, parseVisitLedger(JSON.stringify(v.ledger)));

function usedUp(city, now) {
  const v = visit(city);
  for (let sid = 1; sid <= 5; sid++) assert.ok(upgrade(v, sid, now));
  return v;
}

test("five upgrades a day, each house once", () => {
  const v = visit("npc_boss");
  assert.equal(v.remaining(at(1, 9)), 5);
  assert.ok(upgrade(v, 1, at(1, 9)));
  assert.equal(upgrade(v, 1, at(1, 22)), null);
  assert.equal(v.check(1, house, Mode.Renting, at(1, 22)), "already_upgraded");
  for (let sid = 2; sid <= 5; sid++) assert.ok(upgrade(v, sid, at(1, 10)));
  assert.equal(v.remaining(at(1, 23, 59)), 0);
  assert.equal(v.check(6, house, Mode.Renting, at(1, 23, 59)), "day_limit");
});

test("leaving the city and coming back does not give new upgrades", () => {
  const again = reload(usedUp("npc_advisor", at(1, 9)));
  assert.equal(again.remaining(at(1, 20)), 0);
  assert.equal(upgrade(again, 6, at(1, 20)), null);
});

test("the upgrades return at local midnight, not after 24 hours", () => {
  const v = reload(usedUp("npc_boss", at(1, 23, 50)));
  assert.equal(v.remaining(at(1, 23, 59)), 0);
  assert.equal(v.remaining(at(2, 0)), 5);
  assert.ok(upgrade(v, 1, at(2, 0, 1)), "the same house can be upgraded again on a new day");
});

test("every city has its own limit", () => {
  const { ledger } = usedUp("npc_boss", at(1, 9));
  const other = visit("npc_advisor", ledger);
  assert.equal(other.remaining(at(1, 9)), 5);
  assert.ok(upgrade(other, 1, at(1, 9)));
  assert.equal(visit("npc_boss", other.ledger).remaining(at(1, 9)), 0);
});

test("setting the clock back gives nothing, and the city opens again at the next midnight", () => {
  const v = reload(usedUp("npc_boss", at(10, 9)));
  assert.equal(v.remaining(at(8, 9)), 0);
  assert.equal(upgrade(v, 6, at(8, 9)), null);
  assert.equal(v.remaining(at(9, 0)), 5, "a clock that ran ahead does not close the city for days");
});

test("a damaged ledger or one of an older version counts as unused", () => {
  for (const raw of [null, "null", "{broken", "[]", '{"day":"2026-6-1","today":5,"houses":{}}', '{"npc_boss":{"day":"1","sids":[]}}', '{"npc_boss":{"day":1}}']) {
    assert.deepEqual(parseVisitLedger(raw), {}, String(raw));
  }
  assert.deepEqual(parseVisitLedger('{"npc_boss":{"day":1,"sids":[3,"x",null]}}'), { npc_boss: { day: 1, sids: [3] } });
});
