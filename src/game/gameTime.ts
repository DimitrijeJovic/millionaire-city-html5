// The time the city lives in: the computer's clock plus the hours skipped in the Trainer. Every timer of a profile reads
// it, so contracts, buildings, services and the daily bonus all move by the same amount.
export class GameTime {
  constructor(private offset = 0, private readonly clock: () => number = Date.now) {}

  now(): number {
    return this.clock() + this.offset;
  }

  get offsetMs(): number {
    return this.offset;
  }

  skip(ms: number): void {
    if (ms > 0) this.offset += ms;
  }
}
