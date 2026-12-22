// Stars over a house that a visitor has upgraded (ParticleUpgrade).
const STARS = 4;
const WAIT_UNIT_MS = 300;
const WAIT_UNITS_MAX = 9;
const VISIT_BURST_MS = 30000;
const VISIT_PAUSE_MS = 10000;
export class UpgradeStars {
    constructor(clipMs, random) {
        this.clipMs = clipMs;
        this.random = random;
        this.burst = true;
        this.leftMs = VISIT_BURST_MS;
        this.stars = Array.from({ length: STARS }, () => ({ waitMs: this.newWait(), ageMs: 0, x: 0, y: 0 }));
    }
    // New stars appear only during a burst; those already playing always play to the end.
    update(deltaMs) {
        this.leftMs -= deltaMs;
        if (this.leftMs <= 0) {
            this.burst = !this.burst;
            this.leftMs = this.burst ? VISIT_BURST_MS : VISIT_PAUSE_MS;
        }
        for (const star of this.stars) {
            if (star.waitMs === null) {
                star.ageMs += deltaMs;
                if (star.ageMs >= this.clipMs)
                    star.waitMs = this.newWait();
            }
            else if (this.burst) {
                star.waitMs -= deltaMs;
                if (star.waitMs <= 0)
                    Object.assign(star, { waitMs: null, ageMs: 0, x: this.random(), y: this.random() });
            }
        }
    }
    newWait() {
        return Math.trunc(this.random() * WAIT_UNITS_MAX + 1) * WAIT_UNIT_MS;
    }
}
//# sourceMappingURL=upgradeStars.js.map