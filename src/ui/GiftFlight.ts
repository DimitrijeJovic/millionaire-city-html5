import { SwfPanel } from "./SwfPanel.js";

export interface Point {
  x: number;
  y: number;
}

export interface Motion extends Point {
  vx: number;
  vy: number;
}

const START_SPEED = 3;
const PULL = 0.5;
const MAX_PULL = 60;
const STOP_SPEED = 0.1;

export function startMotion(from: Point, target: Point): Motion {
  const d = Math.hypot(target.x - from.x, target.y - from.y) || 1;
  return { ...from, vx: ((target.x - from.x) / d) * START_SPEED, vy: ((target.y - from.y) / d) * START_SPEED };
}

// StateOnRent.moveCollectible and getVelocity, once per 40 ms step: slow at first, then pulled to the vault. Returns
// false when the gift has arrived.
export function moveGift(m: Motion, target: Point, totalDistance: number): boolean {
  const dx = target.x - m.x, dy = target.y - m.y;
  const distance = Math.hypot(dx, dy);
  const keep = totalDistance > 0 ? Math.min(1, (0.98 * distance) / totalDistance + 0.01) : 0;
  const pull = Math.min(PULL, distance > 0 ? MAX_PULL / distance : PULL);
  m.vx = m.vx * keep + dx * pull * (1 - keep);
  m.vy = m.vy * keep + dy * pull * (1 - keep);
  m.x += m.vx;
  m.y += m.vy;
  return m.y < target.y && Math.hypot(m.vx, m.vy) >= STOP_SPEED;
}

// [scale, x, y, alpha] of the gift in every frame of new_gift_XXX (manifest gift_reveal).
export type RevealFrame = [number, number, number, number];

// A kept gift: it pops out of the box over its house, then flies over the HUD to the vault button.
export class GiftFlight {
  private frame = 0;
  private motion: Motion | null = null;
  private distance = 0;
  private scale = 1;

  constructor(host: HTMLElement, private readonly picture: SwfPanel, private readonly reveal: RevealFrame[],
    private readonly source: () => Point & { zoom: number }, private readonly target: () => Point, readonly sid: number, private readonly arrived: () => void) {
    host.append(picture.root);
    this.step();
  }

  // One 40 ms step; false once the gift is in the vault.
  step(): boolean {
    if (this.frame < this.reveal.length) {
      const [scale, x, y, alpha] = this.reveal[this.frame++];
      const from = this.source();
      this.scale = scale * from.zoom;
      this.draw(from.x + x * from.zoom, from.y + y * from.zoom, alpha);
      return true;
    }
    const target = this.target();
    if (!this.motion) {
      const [, x, y] = this.reveal[this.reveal.length - 1];
      const from = this.source();
      this.motion = startMotion({ x: from.x + x * from.zoom, y: from.y + y * from.zoom }, target);
      this.distance = Math.hypot(target.x - this.motion.x, target.y - this.motion.y);
    }
    const flying = moveGift(this.motion, target, this.distance);
    this.draw(this.motion.x, this.motion.y, 1);
    if (flying) return true;
    this.remove();
    this.arrived();
    return false;
  }

  remove(): void {
    this.picture.root.remove();
  }

  private draw(x: number, y: number, alpha: number): void {
    const p = this.picture;
    p.root.style.left = `${x + p.minX}px`;
    p.root.style.top = `${y + p.minY}px`;
    p.root.style.opacity = String(alpha);
    p.setScale(this.scale);
  }
}
