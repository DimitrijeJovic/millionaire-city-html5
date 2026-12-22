// Snow above the city. The original turns it on and off by the hour of the day; here a Trainer option allows it.
export const SNOWFLAKES = 2000;
export const SNOW_COLOR = 0xd0d6ea;
// The whole snowfall is checked again this often.
const SNOW_SPELL_HOURS = 2;
const START_OFFSET = 200;
const SPREAD = 1.5;
// Two hours with snow, then two without, by the player's local time.
export function isSnowing(now) {
    return now.getHours() % (2 * SNOW_SPELL_HOURS) < SNOW_SPELL_HOURS;
}
export function newSnowflake(width, height, random) {
    return {
        x: random() * SPREAD * width - START_OFFSET, y: random() * SPREAD * height - START_OFFSET,
        radius: 1 + 2 * random(), alpha: Math.min(1, 0.1 + random()), gravity: 1 + 2 * random(), wind: 2.8 * random(),
    };
}
// One 40 ms step. A flake that has left the map on the right or below is replaced by a new one.
export function stepSnow(flakes, width, height, random) {
    flakes.forEach((flake, i) => {
        flake.x += flake.wind;
        flake.y += flake.gravity;
        if (flake.x > width || flake.y > height)
            flakes[i] = newSnowflake(width, height, random);
    });
}
//# sourceMappingURL=snow.js.map