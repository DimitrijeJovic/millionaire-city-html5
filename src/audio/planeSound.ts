export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// One second from silence to full volume, in 40 ms steps.
export const PLANE_FADE_STEP = 0.04;

// How much of a plane is in the view, from 0 to 1: it is heard as it comes in and fades as it leaves. A plane wider than
// the view counts as fully seen when it fills it.
export function visibleShare(plane: Box, view: Box): number {
  const across = Math.min(plane.x + plane.w, view.x + view.w) - Math.max(plane.x, view.x);
  const down = Math.min(plane.y + plane.h, view.y + view.h) - Math.max(plane.y, view.y);
  if (across <= 0 || down <= 0) return 0;
  return Math.min(1, across / Math.min(plane.w, view.w));
}

export function approach(current: number, target: number, step: number): number {
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}
