import test from "node:test";
import assert from "node:assert/strict";
import { CityNavigator } from "../public/js/services/CityNavigator.js";
import { cityFileOf, cityKeys, homeSearch, parseCityAddress, startedSearch, visitSearch } from "../public/js/services/cityAddress.js";

test("the address names the visited city, the test city, a fresh start and the view", () => {
  assert.deepEqual(parseCityAddress("?visit=npc_boss&city=lab&fresh=1&view=10,20", "ana"),
    { visit: "npc_boss", cityName: "lab", fresh: true, view: [10, 20], profile: "ana", search: "?visit=npc_boss&city=lab&fresh=1&view=10,20" });
  const plain = parseCityAddress("?visit=../save&view=1,x", "");
  assert.equal(plain.visit, null, "only the known NPC cities can be visited");
  assert.equal(plain.view, null);
  assert.equal(cityFileOf(parseCityAddress("?visit=npc_boss&city=lab", "")), "data/npc_boss.json");
  assert.equal(cityFileOf(parseCityAddress("?city=lab", "")), "data/city_lab.json");
  assert.equal(cityFileOf(parseCityAddress("", "")), "data/city.json");
});

test("the storage keys are those of earlier versions, for every profile and test city", () => {
  assert.deepEqual(cityKeys({ profile: "", cityName: null }),
    { save: "mcity.save.v1", services: "mcity.services.v1", visits: "mcity.visits.v1", profile: "mcity.localProfile.v1" });
  assert.deepEqual(cityKeys({ profile: "ana", cityName: "lab" }),
    { save: "mcity.save.v1.p_ana.lab", services: "mcity.services.v1.p_ana.lab", visits: "mcity.visits.v1.p_ana.lab", profile: "mcity.localProfile.v1.p_ana" });
});

test("addresses of a visit, of the way home and of a city that has begun", () => {
  assert.equal(visitSearch("?fresh=1&view=1,2", "npc_boss"), "?visit=npc_boss");
  assert.equal(visitSearch("?city=lab&visit=npc_boss", "npc_advisor"), "?city=lab&visit=npc_advisor");
  assert.equal(homeSearch("?city=lab&visit=npc_boss&view=1,2"), "?city=lab");
  assert.equal(homeSearch("?visit=npc_boss"), "");
  assert.equal(startedSearch("?fresh=1&city=lab"), "?city=lab");
  assert.equal(startedSearch("?view=1,2"), "?view=1,2", "an address without fresh stays exactly as it is");
});

// A browser history and a stage that finishes closing and loading only when told to.
function world(first = "", { allowed = () => true } = {}) {
  const entries = [first];
  let at = 0;
  const log = [];
  const waiting = [];
  const stage = {
    onStage: null, covered: false, message: null,
    cover() { this.covered = true; },
    uncover() { this.covered = false; },
    explain(m) { this.message = m; },
    close(closed) {
      const done = () => { if (this.onStage !== null) log.push("close " + this.onStage); this.onStage = null; closed(); };
      if (this.onStage === null) done();
      else waiting.push(done);
    },
    open(search, notice) {
      assert.equal(this.onStage, null, "the previous city is closed first");
      this.onStage = search;
      log.push("open " + search + (notice ? ` (${notice})` : ""));
    },
  };
  const navigator = new CityNavigator({
    search: () => entries[at],
    push: (s) => { entries.splice(++at, Infinity, s); },
    replace: (s) => { entries[at] = s; },
  }, stage, allowed);
  return { navigator, stage, log, entries, closed: () => waiting.splice(0).forEach((f) => f()),
    travel: (steps) => { at += steps; navigator.addressChanged(); },
    settle() { this.closed(); navigator.opened(); } };
}

test("a visit and the way home are entries of the history; each city is closed before the next one opens", () => {
  const w = world();
  w.navigator.start();
  assert.ok(w.stage.covered);
  w.navigator.opened();
  assert.ok(!w.stage.covered);
  w.navigator.go("?visit=npc_boss");
  assert.ok(w.stage.covered, "the loading page appears at once");
  w.settle();
  w.navigator.go("");
  w.settle();
  assert.deepEqual(w.entries, ["", "?visit=npc_boss", ""]);
  assert.deepEqual(w.log, ["open ", "close ", "open ?visit=npc_boss", "close ?visit=npc_boss", "open "]);
});

test("Back and Forward open the city of the address; an unchanged address does nothing", () => {
  const w = world();
  w.navigator.start();
  w.navigator.opened();
  w.navigator.go("?visit=npc_boss");
  w.settle();
  w.travel(-1);
  w.settle();
  assert.equal(w.stage.onStage, "");
  w.travel(1);
  w.settle();
  assert.equal(w.stage.onStage, "?visit=npc_boss");
  const before = w.log.length;
  w.navigator.addressChanged();
  assert.equal(w.log.length, before);
  assert.ok(!w.stage.covered);
});

test("while a city is being opened, clicks do nothing and Back is followed afterwards", () => {
  const w = world();
  w.navigator.start();
  w.navigator.opened();
  w.navigator.go("?visit=npc_boss");
  w.navigator.go("?visit=npc_advisor");
  assert.deepEqual(w.entries, ["", "?visit=npc_boss"]);
  w.closed();
  w.travel(-1);
  assert.equal(w.stage.onStage, "?visit=npc_boss", "a city that is loading is not interrupted");
  w.navigator.opened();
  w.settle();
  assert.equal(w.stage.onStage, "");
  assert.ok(!w.stage.covered);
});

test("Back during the closing of the old city opens only the last address", () => {
  const w = world();
  w.navigator.start();
  w.navigator.opened();
  w.navigator.go("?visit=npc_boss");
  w.travel(-1);
  w.settle();
  assert.deepEqual(w.log, ["open ", "close ", "open "]);
});

test("another profile opens the same address again without a new history entry", () => {
  const w = world();
  w.navigator.start();
  w.navigator.opened();
  w.navigator.go("");
  w.settle();
  assert.deepEqual(w.entries, [""]);
  assert.deepEqual(w.log, ["open ", "close ", "open "]);
});

test("leaving a fresh city: Back returns to it instead of starting it again", () => {
  const w = world("?fresh=1&city=lab");
  w.navigator.start();
  w.navigator.opened();
  w.navigator.go("?city=lab&visit=npc_boss");
  w.settle();
  assert.deepEqual(w.entries, ["?city=lab", "?city=lab&visit=npc_boss"]);
});

test("a visit that is not allowed yet opens the own city in its place", () => {
  const w = world("?visit=npc_boss", { allowed: (s) => !s.includes("visit") });
  w.navigator.start();
  assert.deepEqual(w.entries, [""]);
  assert.deepEqual(w.log, ["open "]);
});

test("a missing NPC city leads home with a message; a missing own city explains itself on the loading page", () => {
  const w = world();
  w.navigator.start();
  w.navigator.opened();
  w.navigator.go("?visit=npc_boss");
  w.closed();
  w.navigator.failed("no file");
  w.settle();
  assert.deepEqual(w.entries, ["", ""]);
  assert.equal(w.log.at(-1), "open  (no file)");
  assert.equal(w.stage.message, null);

  const lone = world("?city=lab");
  lone.navigator.start();
  lone.navigator.failed("no file");
  assert.equal(lone.stage.message, "no file");
  assert.equal(lone.log.length, 1, "it is not tried over and over");
});
