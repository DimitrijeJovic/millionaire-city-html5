// The time the city lives in: the computer's clock plus the hours skipped in the Trainer. Every timer of a profile reads
// it, so contracts, buildings, services and the daily bonus all move by the same amount.
export class GameTime {
    constructor(offset = 0, clock = Date.now) {
        this.offset = offset;
        this.clock = clock;
    }
    now() {
        return this.clock() + this.offset;
    }
    get offsetMs() {
        return this.offset;
    }
    skip(ms) {
        if (ms > 0)
            this.offset += ms;
    }
}
//# sourceMappingURL=gameTime.js.map