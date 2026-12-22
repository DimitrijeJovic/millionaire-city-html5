import { CityFile } from "./city.js";

// The city of a new player, as the original server created it (saveDefaults starter.js and starterDecorations.js).
// Coordinates are relative to the centre of the map.
export const STARTER_CITY = "starter";

// Whether a city begins with the starter city: every additional local profile without a save does, and so does the test
// city of that name. The first profile keeps the converted city of the original game.
export function beginsWithStarterCity(cityName: string | null, profile: string, hasSave: boolean): boolean {
  return cityName === STARTER_CITY || (!cityName && profile !== "" && !hasSave);
}

type Tile = [number, number];

const STARTER_COINS = 380_000;
const STARTER_COMPANY_VALUE = 720_000;

function rect(x0: number, y0: number, cols: number, rows: number): Tile[] {
  return Array.from({ length: cols * rows }, (_, i): Tile => [x0 + (i % cols), y0 + Math.floor(i / cols)]);
}

function uniqueTiles(tiles: Tile[]): Tile[] {
  return [...new Map(tiles.map((t) => [t.join(":"), t])).values()];
}

// The tile left out under the townhouse of the rival is grass, as in the original; buying the house makes it a plot.
const TERRAIN: Tile[] = [
  ...rect(-13, 1, 2, 2), ...rect(-7, -2, 3, 2), ...rect(-1, -3, 4, 3), ...rect(-4, 1, 3, 3),
  ...rect(9, -3, 3, 3).filter(([x, y]) => x !== 10 || y !== -2), ...rect(4, 2, 1, 2),
];
const ROADS: Tile[] = uniqueTiles([...rect(-7, 0, 19, 1), ...rect(-1, 1, 1, 3), ...rect(2, 1, 1, 4), ...rect(-1, 4, 3, 1)]);

type Placed = [sid: number, sku: string, x: number, y: number];

const RIVALS: Placed[] = [
  [2001, "commerce_pizza", -7, -3], [2002, "houses_002_001", -4, 1], [2003, "houses_002_002", 9, -3], [2004, "houses_001_002", -13, 1],
];

const DECORATIONS: Placed[] = [
  [1001, "decorations_tree_05", 0, 1], [1002, "decorations_font_02", 0, 2], [2087, "decorations_tree_03", 27, 27],
  [2088, "decorations_tree_03", 24, 28], [2090, "decorations_tree_01", -28, 26], [2091, "decorations_tree_02", 7, -25],
  [2093, "decorations_tree_03", 29, 24], [2098, "decorations_tree_02", 3, 6], [2101, "decorations_tree_02", 14, 7],
  [2102, "decorations_tree_01", 12, 6], [2103, "decorations_tree_01", 8, 8], [2104, "decorations_tree_03", 28, 21],
  [2105, "decorations_tree_03", 24, 21], [2106, "decorations_tree_03", 23, 23], [2107, "decorations_tree_03", 30, 15],
  [2108, "decorations_tree_03", 30, 17], [2109, "decorations_tree_03", 33, -17], [2116, "decorations_tree_01", -42, 26],
  [2117, "decorations_tree_01", -33, 15], [2118, "decorations_tree_02", -35, -7], [2121, "decorations_tree_01", -26, -26],
  [2123, "decorations_tree_03", 24, 17], [2124, "decorations_tree_03", 26, 14], [2125, "decorations_tree_03", 28, 11],
  [2126, "decorations_tree_03", 33, 5], [2127, "decorations_tree_03", 32, 3], [2128, "decorations_tree_03", 30, 4],
  [2129, "decorations_tree_03", 28, 3], [2130, "decorations_tree_03", 30, -1], [2131, "decorations_tree_03", 27, -2],
  [2132, "decorations_tree_03", 27, -5], [2133, "decorations_tree_03", 30, -7], [2134, "decorations_tree_03", 27, -14],
  [2135, "decorations_tree_03", 29, -18], [2139, "decorations_tree_02", 12, -8], [2140, "decorations_tree_01", 9, -7],
  [2141, "decorations_tree_01", 1, -7], [2142, "decorations_tree_01", -21, -10], [2143, "decorations_tree_01", -15, -4],
  [2144, "decorations_tree_01", -17, 1], [2145, "decorations_tree_02", -29, 2], [2146, "decorations_tree_01", -6, 7],
  [2147, "decorations_tree_02", 19, -4], [2148, "decorations_tree_02", 8, -16], [2149, "decorations_tree_02", 17, -17],
  [2150, "decorations_tree_02", -9, -16], [2151, "decorations_tree_02", -28, -18], [2152, "decorations_tree_01", 12, 13],
  [2153, "decorations_tree_02", -11, 7], [2154, "decorations_tree_02", -6, 15], [2155, "decorations_tree_02", -18, 13],
  [2156, "decorations_tree_02", -41, 7], [2157, "decorations_tree_02", 9, 22], [2158, "decorations_tree_03", 31, -22],
  [2159, "decorations_tree_03", 29, -24], [2160, "decorations_tree_03", 32, -26], [2161, "decorations_tree_02", -41, -23],
  [2162, "decorations_tree_01", -42, -17], [2163, "decorations_tree_01", -11, -23], [2166, "decorations_tree_02", 18, -25],
  [2169, "decorations_tree_01", -34, -2],
];

export function starterCity(): CityFile {
  const item = ([sid, sku, x, y]: Placed) => ({ sid, sku, x, y, state: {} });
  return {
    format: "mcity-html5-city/1",
    profile: { exp: "0", DCCoins: String(STARTER_COINS), DCCash: "0", cityname: "Chocolate Fields", companyValue: String(STARTER_COMPANY_VALUE),
      tutorialEnd: "0", bossGenre: "0", planeSku: "plain", userName: "Mayor", isFan: "0" },
    hqLevel: 0,
    items: DECORATIONS.map(item),
    rivals: RIVALS.map(item),
    roads: ROADS.map((t): Tile => [...t]),
    terrain: TERRAIN.map((t): Tile => [...t]),
  };
}
