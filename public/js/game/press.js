// The newspaper about a rising player and the magazine about the first million (Profile.set exp, NewsPaper). Each comes once.
export const PRESS = ["newspaper", "magazine"];
const NEWSPAPER_LEVEL = 6;
export const MAGAZINE_COMPANY_VALUE = 1000000;
export function isPressList(data) {
    return Array.isArray(data) && data.every((p) => PRESS.includes(p));
}
// Halfway from level 6 to level 7. `levelExp` holds the experience of each level, from the first.
export function newspaperExp(levelExp) {
    const [from, to] = [levelExp[NEWSPAPER_LEVEL - 1], levelExp[NEWSPAPER_LEVEL]];
    return from + (to - from) / 2;
}
export class PressRoom {
    constructor(save, newspaperAt) {
        this.save = save;
        this.newspaperAt = newspaperAt;
        this.newspaperIsDue = false;
        this.lastExp = save.profile.exp;
    }
    // What there is to show now. A city that was already past the newspaper when it was opened does not get it.
    due() {
        const { press, profile } = this.save;
        if (this.lastExp < this.newspaperAt && profile.exp >= this.newspaperAt)
            this.newspaperIsDue = true;
        this.lastExp = profile.exp;
        if (this.newspaperIsDue && !press.includes("newspaper"))
            return "newspaper";
        return profile.companyValue >= MAGAZINE_COMPANY_VALUE && !press.includes("magazine") ? "magazine" : null;
    }
    shown(issue) {
        if (!this.save.press.includes(issue))
            this.save.press.push(issue);
    }
}
//# sourceMappingURL=press.js.map