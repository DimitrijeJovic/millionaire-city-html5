// Stars over a house that a visitor has upgraded (ParticleUpgrade).
const STARS = 4;
const WAIT_UNIT_MS = 300;
const WAIT_UNITS_MAX = 9;
const VISIT_BURST_MS = 30_000;
const VISIT_PAUSE_MS = 10_000;

export interface Star {
  // Time until the star appears; null while it is playing.
  waitMs: number | null;
  ageMs: number;
  // Position within the house, from 0 to 1.
  x: number;
  y: number;
}

export class UpgradeStars {
  readonly stars: Star[];
  private burst = true;
  private leftMs = VISIT_BURST_MS;

  constructor(private readonly clipMs: number, private readonly random: () => number) {
    this.stars = Array.from({ length: STARS }, () => ({ waitMs: this.newWait(), ageMs: 0, x: 0, y: 0 }));
  }

  // New stars appear only during a burst; those already playing always play to the end.
  update(deltaMs: number): void {
    this.leftMs -= deltaMs;
    if (this.leftMs <= 0) {
      this.burst = !this.burst;
      this.leftMs = this.burst ? VISIT_BURST_MS : VISIT_PAUSE_MS;
    }
    for (const star of this.stars) {
      if (star.waitMs === null) {
        star.ageMs += deltaMs;
        if (star.ageMs >= this.clipMs) star.waitMs = this.newWait();
      } else if (this.burst) {
        star.waitMs -= deltaMs;
        if (star.waitMs <= 0) Object.assign(star, { waitMs: null, ageMs: 0, x: this.random(), y: this.random() });
      }
    }
  }

  private newWait(): number {
    return Math.trunc(this.random() * WAIT_UNITS_MAX + 1) * WAIT_UNIT_MS;
  }
}
