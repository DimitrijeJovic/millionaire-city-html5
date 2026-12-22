import { Mode, abandonTimeMs } from "./economy.js";
import { GameState, SavedItem } from "./gameState.js";

// Tutorial.smTutorialStep; the choice of the advisor comes before the first step.
export const TutorialStep = {
  SelectAdvisor: -1, Welcome: 0, PlaceHeadquarters: 1, BuyPlots: 2, BuildHouse: 3, BuildRoad: 4, InstantBuild: 5, SignContract: 6,
  Decorate: 7, CollectRent: 8, End: 9,
} as const;
export type TutorialStep = (typeof TutorialStep)[keyof typeof TutorialStep];

export interface TutorialSave {
  step: TutorialStep;
}

export function newTutorial(): TutorialSave {
  return { step: TutorialStep.SelectAdvisor };
}

export function isTutorialSave(data: unknown): data is TutorialSave {
  const step = (data as TutorialSave | null)?.step;
  return typeof step === "number" && Number.isInteger(step) && step >= TutorialStep.SelectAdvisor && step <= TutorialStep.End;
}

type Tile = readonly [number, number];

export type TutorialTask =
  | { kind: "place"; sku: string; at: Tile }
  | { kind: "paint"; tool: "terrain" | "road"; tiles: readonly Tile[] }
  // A click on the house: to build it at once, to sign a contract or to collect the rent.
  | { kind: "house"; sku: string; at: Tile };

const HOUSE = "houses_001_001";
// rules/TutorialHQPositions.xml, relative to the centre of the map.
const HOUSE_AT: Tile = [4, 2];
const CLICK_HOUSE: TutorialTask = { kind: "house", sku: HOUSE, at: HOUSE_AT };

const TASKS: Partial<Record<TutorialStep, TutorialTask>> = {
  [TutorialStep.PlaceHeadquarters]: { kind: "place", sku: "HeadQuarter", at: [-1, -3] },
  [TutorialStep.BuyPlots]: { kind: "paint", tool: "terrain", tiles: [[5, 2], [5, 3]] },
  [TutorialStep.BuildHouse]: { kind: "place", sku: HOUSE, at: HOUSE_AT },
  [TutorialStep.BuildRoad]: { kind: "paint", tool: "road", tiles: [[3, 4], [4, 4]] },
  [TutorialStep.InstantBuild]: CLICK_HOUSE,
  [TutorialStep.SignContract]: CLICK_HOUSE,
  [TutorialStep.Decorate]: { kind: "place", sku: "decorations_tree_01", at: [4, 1] },
  [TutorialStep.CollectRent]: CLICK_HOUSE,
};

const RENT_COLLECTED: ReadonlySet<number | undefined> = new Set([Mode.WaitingForContract, Mode.Collectible]);

// The tutorial of a new city. Only the step is saved; whether its task is done follows from the city itself, so that the
// tutorial goes on after a reload at any moment.
export class Tutorial {
  constructor(private readonly game: GameState) {}

  // Null once the tutorial is over.
  get step(): TutorialStep | null {
    return this.game.data.tutorial?.step ?? null;
  }

  get task(): TutorialTask | null {
    return this.step === null ? null : TASKS[this.step] ?? null;
  }

  chooseAdvisor(bossGenre: number): boolean {
    if (this.step !== TutorialStep.SelectAdvisor) return false;
    this.game.data.bossGenre = bossGenre;
    this.game.data.tutorial = { step: TutorialStep.Welcome };
    return true;
  }

  // Tiles that the current step still wants to be painted.
  openTiles(): Tile[] {
    const task = this.task;
    if (task?.kind !== "paint") return [];
    const painted = task.tool === "road" ? this.game.data.roads : this.game.data.terrain;
    return task.tiles.filter(([x, y]) => !painted.some(([px, py]) => px === x && py === y));
  }

  isTaskDone(): boolean {
    const task = this.task;
    if (!task) return this.step !== null && this.step !== TutorialStep.SelectAdvisor;
    if (task.kind === "paint") return this.openTiles().length === 0;
    const item = this.itemOf(task);
    if (!item || task.kind === "place") return !!item;
    if (this.step === TutorialStep.InstantBuild) return !item.construction;
    if (this.step === TutorialStep.SignContract) return item.state?.mode !== Mode.WaitingForContract;
    return RENT_COLLECTED.has(item.state?.mode);
  }

  // The item of the current task once it stands in the city.
  taskItem(): SavedItem | null {
    const task = this.task;
    return task && task.kind !== "paint" ? this.itemOf(task) ?? null : null;
  }

  private itemOf({ sku, at }: { sku: string; at: Tile }): SavedItem | undefined {
    return this.game.data.items.find((i) => i.sku === sku && i.x === at[0] && i.y === at[1]);
  }

  // Goes on to the next step; after the last one the tutorial is over.
  next(now: number): boolean {
    if (this.step === null || !this.isTaskDone()) return false;
    this.game.data.tutorial = this.step === TutorialStep.End ? null : { step: (this.step + 1) as TutorialStep };
    this.prepareRent(now);
    return true;
  }

  // The last task finds the rent ready, however much of the contract is left and even if the tenants have gone since.
  prepareRent(now: number): boolean {
    if (this.step !== TutorialStep.CollectRent) return false;
    const state = this.taskItem()?.state;
    if (!state || state.mode === Mode.GetRent || RENT_COLLECTED.has(state.mode)) return false;
    const contract = this.game.rules.contracts.get(state.contractSku ?? "");
    Object.assign(state, { mode: Mode.GetRent, timeMs: abandonTimeMs(this.game.rules, contract, contract?.incomeTimeMs ?? 0), savedAt: now });
    return true;
  }
}
