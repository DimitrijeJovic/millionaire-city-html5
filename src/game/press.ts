// The newspaper about a rising player and the magazine about the first million (Profile.set exp, NewsPaper). Each comes once.
export const PRESS = ["newspaper", "magazine"] as const;
export type Press = (typeof PRESS)[number];

const NEWSPAPER_LEVEL = 6;
export const MAGAZINE_COMPANY_VALUE = 1_000_000;

export function isPressList(data: unknown): data is Press[] {
  return Array.isArray(data) && data.every((p) => (PRESS as readonly unknown[]).includes(p));
}

// Halfway from level 6 to level 7. `levelExp` holds the experience of each level, from the first.
export function newspaperExp(levelExp: number[]): number {
  const [from, to] = [levelExp[NEWSPAPER_LEVEL - 1], levelExp[NEWSPAPER_LEVEL]];
  return from + (to - from) / 2;
}

interface PressSave {
  press: Press[];
  profile: { exp: number; companyValue: number };
}

export class PressRoom {
  private lastExp: number;
  private newspaperIsDue = false;

  constructor(private readonly save: PressSave, private readonly newspaperAt: number) {
    this.lastExp = save.profile.exp;
  }

  // What there is to show now. A city that was already past the newspaper when it was opened does not get it.
  due(): Press | null {
    const { press, profile } = this.save;
    if (this.lastExp < this.newspaperAt && profile.exp >= this.newspaperAt) this.newspaperIsDue = true;
    this.lastExp = profile.exp;
    if (this.newspaperIsDue && !press.includes("newspaper")) return "newspaper";
    return profile.companyValue >= MAGAZINE_COMPANY_VALUE && !press.includes("magazine") ? "magazine" : null;
  }

  shown(issue: Press): void {
    if (!this.save.press.includes(issue)) this.save.press.push(issue);
  }
}
