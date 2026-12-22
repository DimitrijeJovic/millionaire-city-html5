// Makes public/data/npc_advisor.json and npc_boss.json from the NPC cities of the original local server
// (saveDefaults/neighbors.js with ronaldLayout.js and sheikLayout.js). The server's files are only read.
//
// Usage: node tools/convert_npc_layouts.mjs "<apps/server/dist>" [output directory]
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ADVISOR_USER = 100;
const SHEIK_USER = 101;
const MALE = 0;
const FEMALE = 1;
const DEFAULT_OUT = fileURLToPath(new URL("../public/data/", import.meta.url));

const [server, out = DEFAULT_OUT] = process.argv.slice(2);
if (!server) {
  console.error('usage: node tools/convert_npc_layouts.mjs "<apps/server/dist>" [output directory]');
  process.exit(1);
}

// An element is { <tag>: [children], ...attributes }.
const childrenOf = (element, tag) => element[tag] ?? [];
const child = (elements, tag) => elements.find((e) => Array.isArray(e[tag]));
const tiles = (map, tag) => child(childrenOf(map, "Map"), tag).chunk.split(",").map((t) => t.split(":").map(Number));

function convert(document, source) {
  const profile = child(document.universe, "Profile");
  const world = childrenOf(child(document.universe, "World"), "World");
  const company = world.find((e) => Array.isArray(e.Company) && e.whose === "0");
  const map = child(world, "Map");
  const headquarters = company.Company.find((e) => e.sku === "HeadQuarter");
  return {
    format: "mcity-html5-city/1",
    source: { file: source, tag: "original local server" },
    profile: { exp: profile.exp, DCCoins: profile.DCCoins, DCCash: profile.DCCash, cityname: profile.cityname,
      companyValue: profile.companyValue, tutorialEnd: profile.tutorialEnd, planeSku: profile.planeSku, isFan: "0", hqSkin: skinOf(headquarters) },
    hqSkins: { [profile.userName]: skinOf(headquarters) },
    hqLevel: Number(company.HQLevel),
    items: company.Company.filter((e) => Array.isArray(e.Item)).map((item) => {
      const { State: _, ...state } = child(item.Item, "State");
      return { sid: Number(item.sid), sku: item.sku, x: Number(item.x), y: Number(item.y), state };
    }),
    roads: tiles(map, "Road"),
    terrain: tiles(map, "Terrain"),
  };
}

function skinOf(headquarters) {
  return child(headquarters.Item, "Decorations").Decorations[0].currentSku;
}

const { createNeighborUniverse } = createRequire(import.meta.url)(path.resolve(server, "saveDefaults", "neighbors.js"));
const ronald = convert(createNeighborUniverse(ADVISOR_USER, MALE), "saveDefaults/ronaldLayout.js");
const cindy = convert(createNeighborUniverse(ADVISOR_USER, FEMALE), "saveDefaults/ronaldLayout.js");
const cities = {
  npc_advisor: { ...ronald, hqSkins: { ...ronald.hqSkins, ...cindy.hqSkins } },
  npc_boss: convert(createNeighborUniverse(SHEIK_USER, MALE), "saveDefaults/sheikLayout.js"),
};
mkdirSync(out, { recursive: true });
for (const [name, city] of Object.entries(cities)) {
  writeFileSync(path.join(out, name + ".json"), JSON.stringify(city, null, 1));
  console.log(name, city.profile.cityname, "items", city.items.length, "roads", city.roads.length, "terrain", city.terrain.length, city.hqSkins);
}
