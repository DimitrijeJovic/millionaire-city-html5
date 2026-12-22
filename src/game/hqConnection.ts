import { ItemDefinition } from "./definitions.js";
import { Footprint } from "./economy.js";
import { MAP_COLS, isInsideMap, relativeToTile } from "./geometry.js";

// ItemDefinition.needsHQConnection: everything except the headquarters and decorations.
export function needsHqConnection(def: ItemDefinition): boolean {
  return def.kind !== "headquarters" && def.kind !== "decoration";
}

const tileKey = (x: number, y: number) => y * MAP_COLS + x;

// Road tiles touching a side of the base; the four diagonal corner tiles do not count.
function adjacentRoads(f: Footprint, roads: ReadonlySet<number>): number[] {
  const out: number[] = [];
  const add = (x: number, y: number) => {
    if (isInsideMap(x, y) && roads.has(tileKey(x, y))) out.push(tileKey(x, y));
  };
  for (let dx = 0; dx < f.def.baseCols; dx++) {
    add(f.tileX + dx, f.tileY - 1);
    add(f.tileX + dx, f.tileY + f.def.baseRows);
  }
  for (let dy = 0; dy < f.def.baseRows; dy++) {
    add(f.tileX - 1, f.tileY + dy);
    add(f.tileX + f.def.baseCols, f.tileY + dy);
  }
  return out;
}

function roadsReachableFrom(start: number[], roads: ReadonlySet<number>): Set<number> {
  const reached = new Set(start);
  const pending = [...reached];
  while (pending.length) {
    const tile = pending.pop()!;
    const x = tile % MAP_COLS;
    const y = Math.floor(tile / MAP_COLS);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const next = tileKey(nx, ny);
      if (!isInsideMap(nx, ny) || !roads.has(next) || reached.has(next)) continue;
      reached.add(next);
      pending.push(next);
    }
  }
  return reached;
}

// ItemObject.isHQConnected for every item at once: the original searches a path per item (four directions, road
// tiles only); one flood fill from the headquarters gives the same answer. Roads are in saved (relative) coordinates.
// A city without headquarters has no disconnected items, so that saves without one stay playable (local decision).
export function disconnectedItems(all: Footprint[], savedRoads: Array<[number, number]>): Set<number> {
  const headquarters = all.filter((f) => f.def.kind === "headquarters");
  if (headquarters.length === 0) return new Set();
  const roads = new Set(savedRoads.map(([rx, ry]) => {
    const t = relativeToTile(rx, ry);
    return tileKey(t.x, t.y);
  }));
  const reachable = roadsReachableFrom(headquarters.flatMap((hq) => adjacentRoads(hq, roads)), roads);
  return new Set(all.filter((f) => needsHqConnection(f.def) && !adjacentRoads(f, roads).some((tile) => reachable.has(tile)))
    .map((f) => f.sid));
}
