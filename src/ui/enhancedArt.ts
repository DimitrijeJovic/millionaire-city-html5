// The animations added to the original ones, drawn as in the samples they were chosen from. Each is drawn on a canvas of
// its own; `progress` goes from 0 to 1.
type Ctx = CanvasRenderingContext2D;

export interface EffectArt {
  readonly seconds: number;
  readonly width: number;
  readonly height: number;
  // The point of the drawing that lies on the place of the effect.
  readonly anchor: readonly [number, number];
  draw(ctx: Ctx, progress: number): void;
}

const FULL_CIRCLE = Math.PI * 2;
const FONT = '"Segoe UI", sans-serif';
const WIDTH = 320;
const HEIGHT = 172;
const CENTRE_X = WIDTH / 2;
// The middle of the building's base.
const BASE_Y = 110;
const ON_BUILDING = { width: WIDTH, height: HEIGHT, anchor: [CENTRE_X, BASE_Y] } as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
export function easeOutBack(t: number): number {
  const x = clamp01(t) - 1;
  return 1 + 2.70158 * x ** 3 + 1.70158 * x ** 2;
}
// 1 until `from`, then down to 0 at the end.
const fadeAfter = (from: number, p: number) => 1 - Math.max(0, (p - from) / (1 - from));

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, FULL_CIRCLE);
  ctx.fill();
}

function star(ctx: Ctx, x: number, y: number, r: number, rotation: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const reach = i % 2 === 0 ? r : r * 0.36;
    ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function bill(ctx: Ctx, x: number, y: number, rotation: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#48b85a";
  ctx.strokeStyle = "#1d5c29";
  ctx.lineWidth = 1.2;
  ctx.fillRect(-10, -5, 20, 10);
  ctx.strokeRect(-10, -5, 20, 10);
  ctx.fillStyle = "#e6ffcf";
  circle(ctx, 0, 0, 2.8);
  ctx.restore();
}

function outlined(ctx: Ctx, text: string, x: number, y: number, size: number, outline: { color: string; width: number }, color: string): void {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.lineWidth = outline.width;
  ctx.strokeStyle = outline.color;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

interface BadgeColors {
  fill: string;
  border: string;
  text: string;
}
const GOLD_BADGE: BadgeColors = { fill: "#b57612", border: "#fff0a8", text: "#ffffff" };
const GREEN_BADGE: BadgeColors = { fill: "#1f7a44", border: "#ffe066", text: "#fff8d6" };

function badge(ctx: Ctx, x: number, y: number, text: string, colors: BadgeColors, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.font = `800 15px ${FONT}`;
  const w = ctx.measureText(text).width + 24;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -16, w, 32, 9);
  ctx.fillStyle = colors.fill;
  ctx.fill();
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = colors.text;
  ctx.fillText(text, 0, 5);
  ctx.restore();
}

// Clouds of dust that drift apart and a star over the roof.
export const INSTANT_BUILD: EffectArt = { ...ON_BUILDING, seconds: 1.25, draw(ctx, p) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * FULL_CIRCLE, d = 16 + easeOut(p) * 44;
    ctx.fillStyle = `rgba(252,248,236,${0.75 * (1 - p)})`;
    circle(ctx, CENTRE_X + Math.cos(a) * d, BASE_Y + Math.sin(a) * d * 0.52, 12 * (1 - p * 0.4));
  }
  if (p > 0.2) star(ctx, CENTRE_X, BASE_Y - 56, 14 * Math.sin(clamp01((p - 0.2) / 0.8) * Math.PI), p * 4, "#ffe35e");
} };

// Two streams of bank notes that wind upwards.
export const DOUBLE_RENT: EffectArt = { ...ON_BUILDING, seconds: 1.35, draw(ctx, p) {
  const base = BASE_Y - 10;
  ctx.globalAlpha = fadeAfter(0.7, p);
  for (let i = 0; i < 6; i++) {
    const t = clamp01(p * 1.25 - i * 0.08), angle = t * 5 + (i % 2) * Math.PI;
    bill(ctx, CENTRE_X + Math.cos(angle) * 24 * (1 - t * 0.3), base - t * 86, Math.sin(angle) * 0.5, 0.95);
  }
  outlined(ctx, "DOUBLE RENT!", CENTRE_X, base - 34 - p * 34, 17, { color: "#144722", width: 4 }, "#baff75");
} };

// The contract, torn in two halves, and the part of its price that is paid back.
export const contractCancelled = (refundPercent: number): EffectArt => ({ ...ON_BUILDING, seconds: 1.25, draw(ctx, p) {
  const y = BASE_Y - 34;
  ctx.globalAlpha = fadeAfter(0.6, p);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(CENTRE_X + side * (4 + p * 26), y + p * 18);
    ctx.rotate(side * (0.1 + p * 0.65));
    ctx.fillStyle = "#fff9e6";
    ctx.strokeStyle = "#8a7a58";
    ctx.fillRect(-10, -13, 20, 26);
    ctx.strokeRect(-10, -13, 20, 26);
    ctx.restore();
  }
  outlined(ctx, `+${refundPercent}% REFUND`, CENTRE_X, y - 18 - p * 24, 15, { color: "#184722", width: 3.5 }, "#a8ff78");
} });

const LANDED_AT = 0.22;
// The ring of dust under a building that was put down.
export const LANDING_DUST: EffectArt = { ...ON_BUILDING, seconds: 0.95, draw(ctx, p) {
  if (p <= LANDED_AT) return;
  const t = (p - LANDED_AT) / (1 - LANDED_AT);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * FULL_CIRCLE;
    ctx.fillStyle = `rgba(244,238,220,${0.75 * (1 - t)})`;
    circle(ctx, CENTRE_X + Math.cos(a) * (24 + t * 34), BASE_Y + 17 + Math.sin(a) * (12 + t * 18), 9 * (1 - t * 0.4));
  }
} };

// The building itself during LANDING_DUST: it comes down and gives a little. `lift` is in the pixels of the drawing.
export function landing(p: number): { lift: number; scale: number } {
  if (p < 0.25) return { lift: 26 * (1 - p / 0.25), scale: 1 };
  return { lift: 0, scale: p < 0.55 ? 1 + Math.sin(((p - 0.25) / 0.3) * Math.PI) * 0.08 : 1 };
}

// A flash over the whole plot and the message. `ratio` is the height of the plot for its width.
export const landUnlocked = (ratio: number): EffectArt => {
  const height = WIDTH * ratio;
  return { seconds: 1.4, width: WIDTH, height, anchor: [CENTRE_X, height / 2], draw(ctx, p) {
    ctx.fillStyle = `rgba(255,255,235,${Math.max(0, 0.55 - p * 0.9)})`;
    ctx.fillRect(0, 0, WIDTH, height);
    ctx.globalAlpha = fadeAfter(0.65, p);
    badge(ctx, CENTRE_X, height / 2 - p * 14, "NEW LAND UNLOCKED", GOLD_BADGE, 0.92);
  } };
};

const EXCHANGE_GAP = 21;
export const goldExchanged = (gold: number, coins: number): EffectArt => ({ seconds: 1.3, width: 420, height: 110, anchor: [210, 75], draw(ctx, p) {
  const paid = `-${gold} GOLD`, received = `+$${coins.toLocaleString("en-US")}`;
  ctx.globalAlpha = fadeAfter(0.68, p);
  ctx.font = `800 17px ${FONT}`;
  const [paidWidth, receivedWidth] = [paid, received].map((text) => ctx.measureText(text).width);
  const left = 210 - (paidWidth + EXCHANGE_GAP + receivedWidth) / 2;
  outlined(ctx, paid, left + paidWidth / 2, 75 - p * 26, 17, { color: "#4d2f00", width: 4 }, "#ffd944");
  outlined(ctx, received, left + paidWidth + EXCHANGE_GAP + receivedWidth / 2, 87 - p * 34, 17, { color: "#164220", width: 4 }, "#8cff78");
} });

// The stamp stays on the day.
export const DAY_CLAIMED: EffectArt = { seconds: 1.35, width: 150, height: 50, anchor: [75, 25], draw(ctx, p) {
  badge(ctx, 75, 25, "DAY CLAIMED", GREEN_BADGE, 0.8 * easeOutBack(p / 0.3));
} };

// The celebration of a complete collection goes on while its window is open, so it is drawn by time, not by progress.
const CONFETTI_COLORS = ["#ffd944", "#fff0a8", "#5ce07a", "#5cb8ff", "#ff8c59"];
const CONFETTI_PER_PX = 22 / (WIDTH * HEIGHT);
const CONFETTI_MAX = 260;
const CONFETTI_FALL_PX_S = 143;
const SAMPLE_SECONDS = 1.5;

export function drawConfetti(ctx: Ctx, w: number, h: number, seconds: number): void {
  const p = seconds / SAMPLE_SECONDS;
  ctx.fillStyle = "rgba(18,22,28,0.38)";
  ctx.fillRect(0, 0, w, h);
  const count = Math.min(CONFETTI_MAX, Math.round(w * h * CONFETTI_PER_PX));
  for (let i = 0; i < count; i++) {
    // Steps by irrational parts of the width and the height spread the pieces evenly in a window of any size.
    const x = ((i * 0.618034) % 1) * (w - 16) + 8 + Math.sin(p * 6 + i) * 9;
    const y = ((seconds * CONFETTI_FALL_PX_S + ((i * 0.754878) % 1) * (h + 32)) % (h + 32)) - 16;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p * 7 + i);
    ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
}

export const TROPHY_SIZE = [220, 120] as const;
export function drawTrophy(ctx: Ctx, seconds: number): void {
  const p = seconds / SAMPLE_SECONDS;
  const x = TROPHY_SIZE[0] / 2, y = TROPHY_SIZE[1] / 2;
  badge(ctx, x, y, "SET COMPLETE!", GOLD_BADGE, easeOutBack(p / 0.3));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * FULL_CIRCLE + p * 1.5;
    star(ctx, x + Math.cos(a) * 76, y + Math.sin(a) * 38, 7 * (0.5 + 0.5 * Math.sin(p * 8 + i)), a, "#ffd94a");
  }
}
