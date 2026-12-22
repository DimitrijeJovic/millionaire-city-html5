import { Mode, abandonTimeMs } from "./economy.js";
// Tutorial.smTutorialStep; the choice of the advisor comes before the first step.
export const TutorialStep = {
    SelectAdvisor: -1, Welcome: 0, PlaceHeadquarters: 1, BuyPlots: 2, BuildHouse: 3, BuildRoad: 4, InstantBuild: 5, SignContract: 6,
    Decorate: 7, CollectRent: 8, End: 9,
};
export function newTutorial() {
    return { step: TutorialStep.SelectAdvisor };
}
export function isTutorialSave(data) {
    const step = data?.step;
    return typeof step === "number" && Number.isInteger(step) && step >= TutorialStep.SelectAdvisor && step <= TutorialStep.End;
}
const HOUSE = "houses_001_001";
// rules/TutorialHQPositions.xml, relative to the centre of the map.
const HOUSE_AT = [4, 2];
const CLICK_HOUSE = { kind: "house", sku: HOUSE, at: HOUSE_AT };
const TASKS = {
    [TutorialStep.PlaceHeadquarters]: { kind: "place", sku: "HeadQuarter", at: [-1, -3] },
    [TutorialStep.BuyPlots]: { kind: "paint", tool: "terrain", tiles: [[5, 2], [5, 3]] },
    [TutorialStep.BuildHouse]: { kind: "place", sku: HOUSE, at: HOUSE_AT },
    [TutorialStep.BuildRoad]: { kind: "paint", tool: "road", tiles: [[3, 4], [4, 4]] },
    [TutorialStep.InstantBuild]: CLICK_HOUSE,
    [TutorialStep.SignContract]: CLICK_HOUSE,
    [TutorialStep.Decorate]: { kind: "place", sku: "decorations_tree_01", at: [4, 1] },
    [TutorialStep.CollectRent]: CLICK_HOUSE,
};
const RENT_COLLECTED = new Set([Mode.WaitingForContract, Mode.Collectible]);
// The tutorial of a new city. Only the step is saved; whether its task is done follows from the city itself, so that the
// tutorial goes on after a reload at any moment.
export class Tutorial {
    constructor(game) {
        this.game = game;
    }
    // Null once the tutorial is over.
    get step() {
        return this.game.data.tutorial?.step ?? null;
    }
    get task() {
        return this.step === null ? null : TASKS[this.step] ?? null;
    }
    chooseAdvisor(bossGenre) {
        if (this.step !== TutorialStep.SelectAdvisor)
            return false;
        this.game.data.bossGenre = bossGenre;
        this.game.data.tutorial = { step: TutorialStep.Welcome };
        return true;
    }
    // Tiles that the current step still wants to be painted.
    openTiles() {
        const task = this.task;
        if (task?.kind !== "paint")
            return [];
        const painted = task.tool === "road" ? this.game.data.roads : this.game.data.terrain;
        return task.tiles.filter(([x, y]) => !painted.some(([px, py]) => px === x && py === y));
    }
    isTaskDone() {
        const task = this.task;
        if (!task)
            return this.step !== null && this.step !== TutorialStep.SelectAdvisor;
        if (task.kind === "paint")
            return this.openTiles().length === 0;
        const item = this.itemOf(task);
        if (!item || task.kind === "place")
            return !!item;
        if (this.step === TutorialStep.InstantBuild)
            return !item.construction;
        if (this.step === TutorialStep.SignContract)
            return item.state?.mode !== Mode.WaitingForContract;
        return RENT_COLLECTED.has(item.state?.mode);
    }
    // The item of the current task once it stands in the city.
    taskItem() {
        const task = this.task;
        return task && task.kind !== "paint" ? this.itemOf(task) ?? null : null;
    }
    itemOf({ sku, at }) {
        return this.game.data.items.find((i) => i.sku === sku && i.x === at[0] && i.y === at[1]);
    }
    // Goes on to the next step; after the last one the tutorial is over.
    next(now) {
        if (this.step === null || !this.isTaskDone())
            return false;
        this.game.data.tutorial = this.step === TutorialStep.End ? null : { step: (this.step + 1) };
        this.prepareRent(now);
        return true;
    }
    // The last task finds the rent ready, however much of the contract is left and even if the tenants have gone since.
    prepareRent(now) {
        if (this.step !== TutorialStep.CollectRent)
            return false;
        const state = this.taskItem()?.state;
        if (!state || state.mode === Mode.GetRent || RENT_COLLECTED.has(state.mode))
            return false;
        const contract = this.game.rules.contracts.get(state.contractSku ?? "");
        Object.assign(state, { mode: Mode.GetRent, timeMs: abandonTimeMs(this.game.rules, contract, contract?.incomeTimeMs ?? 0), savedAt: now });
        return true;
    }
}
//# sourceMappingURL=tutorial.js.map