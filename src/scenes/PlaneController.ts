import { SoundId } from "../audio/AudioEvents.js";
import { PLANE_FADE_STEP, approach, visibleShare } from "../audio/planeSound.js";
import { AIR_SHOW_PLANE, DEFAULT_PLANE, knownPlane } from "../game/appearance.js";
import { MAP_ROWS, TILE } from "../game/geometry.js";
import { PanelLayout } from "../ui/SwfPanel.js";
import { ASSETS, CityContext, ICON_DEPTH } from "./cityContext.js";
import { AirShow, AirShowTimeline, BannerPlane, FlyingPlane } from "./planes.js";

// Atlases loaded for one flight of a plane.
const PLANES_TEXTURE = "planes";
const AIR_SHOW_TEXTURE = "air_show";
const AIR_SHOW_TIMELINE = "air_show_timeline";

// The plane that crosses the map with the name of a city.
export class PlaneController {
  plane: FlyingPlane | null = null;
  private request = 0;
  private volume = 0;

  constructor(private readonly city: CityContext) {}

  // Plane.start: the plane the player has, or the visited city's plane. Its art is loaded for the flight and removed
  // afterwards.
  async start(text: string): Promise<void> {
    this.end();
    const { request } = this;
    const sku = knownPlane(this.city.state.data.planeSku);
    if (!(await this.loadArt(sku)) || request !== this.request) return;
    const depth = ICON_DEPTH + 5;
    if (sku === AIR_SHOW_PLANE) {
      this.plane = new AirShow(this.city, this.city.cache.json.get(AIR_SHOW_TIMELINE) as AirShowTimeline, AIR_SHOW_TEXTURE, text, depth);
      return;
    }
    const art = sku === DEFAULT_PLANE ? { layout: this.city.layouts.plain, texture: "ui" }
      : { layout: (this.city.cache.json.get("planes_layout") as Record<string, PanelLayout>)[sku], texture: PLANES_TEXTURE };
    // Half of Map.getBottomY.
    this.plane = new BannerPlane(this.city, art, text, this.city.cameras.main.worldView.right, ((MAP_ROWS - 3) * TILE) / 2, depth);
  }

  private loadArt(sku: string): Promise<boolean> {
    const { air_show: show, planes } = this.city.manifest;
    if (sku === DEFAULT_PLANE) return Promise.resolve(true);
    const texture = sku === AIR_SHOW_PLANE ? AIR_SHOW_TEXTURE : PLANES_TEXTURE;
    if (this.city.textures.exists(texture)) return Promise.resolve(true);
    if (sku === AIR_SHOW_PLANE) this.city.load.json(AIR_SHOW_TIMELINE, ASSETS + show.timeline);
    else this.city.load.json("planes_layout", ASSETS + planes.layout);
    this.city.load.multiatlas(texture, ASSETS + (sku === AIR_SHOW_PLANE ? show.json : planes.json), ASSETS + "atlas/");
    return new Promise((resolve) => {
      this.city.load.once(Phaser.Loader.Events.COMPLETE, () => resolve(this.city.textures.exists(texture)));
      this.city.load.start();
    });
  }

  end(): void {
    this.request++;
    this.plane?.destroy();
    this.plane = null;
    for (const key of [PLANES_TEXTURE, AIR_SHOW_TEXTURE]) if (this.city.textures.exists(key)) this.city.textures.remove(key);
    for (const key of ["planes_layout", AIR_SHOW_TIMELINE]) if (this.city.cache.json.exists(key)) this.city.cache.json.remove(key);
  }

  step(): void {
    if (this.plane && !this.plane.step(this.city.cameras.main.worldView.left)) this.end();
    this.updateSound();
  }

  // The sound goes on for a moment after the plane has left or was looked away from.
  private updateSound(): void {
    if (!this.plane && this.volume === 0) return;
    const { x, y, width, height } = this.city.cameras.main.worldView;
    const target = this.plane ? visibleShare(this.plane.box, { x, y, w: width, h: height }) : 0;
    this.volume = approach(this.volume, target, PLANE_FADE_STEP);
    this.city.audio.sustain(SoundId.Plane, this.volume);
  }
}
