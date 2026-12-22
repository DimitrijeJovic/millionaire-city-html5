// Map layout of the original client (MapDefinition + Map.setTileData): 6x6 expansion areas of 15x10 tiles.
export const TILE = 32;
export const AREA_COLS = 15;
export const AREA_ROWS = 10;
export const AREAS_PER_SIDE = 6;
export const MAP_COLS = AREA_COLS * AREAS_PER_SIDE;
export const MAP_ROWS = AREA_ROWS * AREAS_PER_SIDE;

export interface TilePoint {
  x: number;
  y: number;
}

// Saves store positions relative to the map centre (Map.getTileRelativeXToTile / ...YToTile).
export function relativeToTile(rx: number, ry: number): TilePoint {
  return { x: rx + (MAP_COLS >> 1), y: ry + (MAP_ROWS >> 1) };
}

export function tileToRelative(tx: number, ty: number): TilePoint {
  return { x: tx - (MAP_COLS >> 1), y: ty - (MAP_ROWS >> 1) };
}

export function isInsideMap(tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < MAP_COLS && ty < MAP_ROWS;
}

export function worldToTile(wx: number, wy: number): TilePoint {
  return { x: Math.floor(wx / TILE), y: Math.floor(wy / TILE) };
}

export function areaIndex(tx: number, ty: number): number {
  return Math.floor(ty / AREA_ROWS) * AREAS_PER_SIDE + Math.floor(tx / AREA_COLS);
}

// The tile of an item's base that stays under the cursor while the item is being placed.
export function grabbedTile(cols: number, rows: number): [number, number] {
  return [Math.floor((cols - 1) / 2), Math.floor((rows - 1) / 2)];
}
