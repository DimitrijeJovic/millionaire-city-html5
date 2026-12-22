import { TILE, relativeToTile } from "../game/geometry.js";
import { Traffic, parseTraffic } from "../game/traffic.js";
import { CityContext } from "./cityContext.js";

// The cars on the roads: the simulation steps with the logic clock, the sprites follow it every frame.
export class TrafficView {
  traffic: Traffic | null = null;
  private carSprites = new Map<number, Phaser.GameObjects.Sprite>();
  private roadSet = new Set<string>();

  constructor(private readonly city: CityContext) {}

  refreshRoads(): void {
    this.roadSet = new Set(this.city.state.data.roads.map(([rx, ry]) => {
      const t = relativeToTile(rx, ry);
      return `${t.x},${t.y}`;
    }));
  }

  setup(): void {
    this.refreshRoads();
    const agents = this.city.cache.json.get("rules:trafficAgents__trafficAgentDefinitions.json");
    const manager = this.city.cache.json.get("rules:trafficAgents__trafficAgentManagerDefinition.json");
    if (!agents || !manager) return;
    const { defs, manager: m } = parseTraffic(agents, manager);
    // Only vehicles whose art was exported can be spawned.
    const usable = defs.filter((d) => this.city.textures.exists("car:" + d.sku));
    this.traffic = new Traffic(usable, m, (x, y) => this.roadSet.has(`${x},${y}`),
      () => [...this.roadSet].map((k) => k.split(",").map(Number) as [number, number]));
  }

  step(dt: number): void {
    if (!this.traffic) return;
    const items = this.city.state.data.items;
    const plots = items.filter((i) => {
      const k = this.city.state.defs.get(i.sku)?.kind;
      return k === "house" || k === "commerce";
    }).length;
    this.traffic.step(dt, plots, new Set(items.map((i) => i.sku)));
  }

  draw(): void {
    if (!this.traffic) return;
    const live = new Set<number>();
    for (const a of this.traffic.agents) {
      live.add(a.id);
      let sprite = this.carSprites.get(a.id);
      const car = this.city.manifest.cars?.[a.sku];
      if (!car) continue;
      if (!sprite) {
        sprite = this.city.add.sprite(a.x, a.y, "car:" + a.sku, `${a.sku}/0`).setScale(1 / car.art_scale);
        this.carSprites.set(a.id, sprite);
      }
      // TrafficAgent.movementSetRotation: one frame per degree of heading.
      const frame = ((Math.round(a.angle) % car.frames) + car.frames) % car.frames;
      sprite.setFrame(`${a.sku}/${frame}`).setPosition(a.x, a.y).setAlpha(this.traffic.alpha(a));
      sprite.setDepth(Math.floor(a.y / TILE) * 1000 + a.x / TILE);
    }
    for (const [id, sprite] of this.carSprites) {
      if (live.has(id)) continue;
      sprite.destroy();
      this.carSprites.delete(id);
    }
  }
}
