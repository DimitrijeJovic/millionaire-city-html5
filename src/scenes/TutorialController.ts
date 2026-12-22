import { ItemKind } from "../game/definitions.js";
import { TextLookup } from "../game/textFormat.js";
import { Tutorial, TutorialStep } from "../game/tutorial.js";
import { AdvisorPanel } from "../ui/AdvisorPanel.js";
import { ContractBox } from "../ui/ContractBox.js";
import { NoteRainView } from "../ui/NoteRainView.js";
import { ShopPanel } from "../ui/ShopPanel.js";
import { PanelLayout, UiFrames } from "../ui/SwfPanel.js";
import { Tool, Toolbar } from "../ui/Toolbar.js";
import { TutorialArrow, TutorialPanel } from "../ui/TutorialPanel.js";
import { grabbedTile } from "../game/geometry.js";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Tiles relative to the centre of the map, as in saves.
type Tiles = Rect;

export interface TutorialDeps {
  tutorial: Tutorial;
  toolbar: Toolbar;
  shop: ShopPanel;
  contracts: ContractBox;
  rain: NoteRainView;
  // Layouts and frames of the "starter" atlas.
  layouts: Record<string, PanelLayout>;
  ui: UiFrames;
  text: TextLookup;
  hosts: { advisor: HTMLElement; panel: HTMLElement; arrow: HTMLElement; popup: HTMLElement };
  now(): number;
  bossGenre(): number;
  baseSize(sku: string): { cols: number; rows: number };
  itemKind(sku: string): ItemKind;
  // The tiles on the page.
  screenRect(tiles: Tiles): Rect;
  // Marks tiles that the player has to paint.
  highlight(tiles: ReadonlyArray<readonly [number, number]>): void;
  // The item attached to the cursor.
  placing(): string | null;
  attachItem(sku: string): void;
  selectTool(tool: Tool): void;
  saved(): void;
  advisorChosen(): void;
  finished(): void;
}

type Target = { tiles: Tiles } | { element: HTMLElement };

const FEMALE_BOSS = 1;
const HEADQUARTERS = "HeadQuarter";
// PopupTutorial.showPopUp counts the steps up to 8; the welcome and the end have no number.
const COUNTED_STEPS = 8;

const plainText = (text: string) => text.replace(/\\n/g, "\n").trim();

// Guides the player through the first city: one step at a time, only the step's tool works and an arrow shows the next
// click. What has to be done and whether it is done comes from the Tutorial.
export class TutorialController {
  private readonly panel: TutorialPanel;
  private readonly arrow: TutorialArrow;
  private working = false;
  private target: Target | null = null;
  private highlighted = 0;

  constructor(private readonly d: TutorialDeps) {
    this.panel = new TutorialPanel(d.hosts.panel, d.layouts, d.ui, d.text, () => this.next());
    this.arrow = new TutorialArrow(d.hosts.arrow, d.layouts.tutorial_arrow, d.ui);
  }

  // Begins the tutorial or goes on with the saved step.
  start(): void {
    this.lockTools([]);
    if (this.d.tutorial.step !== TutorialStep.SelectAdvisor) {
      this.openStep();
      return;
    }
    new AdvisorPanel(this.d.hosts.advisor, this.d.layouts, this.d.ui, this.d.text).show((bossGenre) => {
      if (!this.d.tutorial.chooseAdvisor(bossGenre)) return;
      this.d.saved();
      this.d.advisorChosen();
    }, () => this.openStep());
  }

  allowsPlacement(sku: string, x: number, y: number): boolean {
    const { task } = this.d.tutorial;
    return this.working && task?.kind === "place" && task.sku === sku && task.at[0] === x && task.at[1] === y;
  }

  allowsTile(x: number, y: number): boolean {
    return this.working && this.d.tutorial.openTiles().some(([tx, ty]) => tx === x && ty === y);
  }

  allowsClick(sid: number): boolean {
    const { tutorial } = this.d;
    return this.working && tutorial.task?.kind === "house" && tutorial.taskItem()?.sid === sid;
  }

  // One 40 ms step.
  step(): void {
    this.arrow.step();
    this.panel.step();
    if (!this.working) return;
    if (this.d.tutorial.prepareRent(this.d.now())) this.d.saved();
    if (this.d.tutorial.isTaskDone()) {
      this.finishTask();
      return;
    }
    this.highlight();
    this.target = this.nextTarget();
  }

  // The arrow follows the map while it is dragged or zoomed.
  draw(): void {
    this.arrow.pointAt(this.target && this.arrowPlace(this.target));
  }

  private arrowPlace(target: Target): { x: number; y: number } {
    if ("tiles" in target) {
      const r = this.d.screenRect(target.tiles);
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }
    const r = target.element.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 4 };
  }

  private openStep(): void {
    const { tutorial, text } = this.d;
    const step = tutorial.step!;
    const isEnd = step === TutorialStep.End;
    const advisor = this.d.bossGenre() === FEMALE_BOSS ? text("TID_CINDY_NAME", "Cindy") : text("TID_RONALD_NAME", "Ronald");
    this.panel.show({
      title: isEnd ? text("TID_POPUP_LEVEL_TITLE", "Congratulations!") : text(`TID_TUTORIAL_TITLE_${step + 1}`, ""),
      body: plainText(isEnd ? text("TID_TUTORIAL_END", "") : text(`TID_TUTORIAL_${step + 1}`, "").replace("%U", advisor)),
      stepLabel: step === TutorialStep.Welcome || isEnd ? null
        : text("TID_TUTORIAL_STEP", "Step %U / %U1").replace("%U1", String(COUNTED_STEPS)).replace("%U", String(step)),
      button: step >= TutorialStep.CollectRent ? text("TID_BUTTON_DONE", "Done") : text("TID_BUTTON_NEXT", "Next"),
    }, this.d.bossGenre() === FEMALE_BOSS);
    if (isEnd) this.d.rain.start();
    if (tutorial.isTaskDone()) this.panel.enableNext();
    else this.beginTask();
  }

  private beginTask(): void {
    const { task } = this.d.tutorial;
    if (!task) return;
    this.working = true;
    if (task.kind === "paint") this.lockTools([task.tool]);
    else if (task.kind === "house") this.lockTools(["select"]);
    else if (task.sku === HEADQUARTERS) this.d.attachItem(task.sku);
    else {
      this.lockTools(["build"]);
      this.d.shop.setOnly({ kind: this.d.itemKind(task.sku), sku: task.sku });
    }
  }

  // Tutorial.activeOkButton: back to the Select tool, and the button flashes.
  private finishTask(): void {
    this.working = false;
    this.target = null;
    this.highlight();
    this.d.shop.setOnly(null);
    this.lockTools([]);
    this.d.selectTool("select");
    this.panel.enableNext();
    this.panel.flashNext();
  }

  private next(): void {
    const { tutorial } = this.d;
    const wasEnd = tutorial.step === TutorialStep.End;
    if (!tutorial.next(this.d.now())) return;
    this.d.saved();
    if (!wasEnd) {
      this.openStep();
      return;
    }
    this.d.rain.stop();
    this.panel.hide();
    this.arrow.destroy();
    this.lockTools(null);
    this.d.finished();
  }

  private lockTools(allowed: Tool[] | null): void {
    this.d.toolbar.setEnabled(allowed);
  }

  private highlight(): void {
    const tiles = this.working ? this.d.tutorial.openTiles() : [];
    if (tiles.length === this.highlighted) return;
    this.highlighted = tiles.length;
    this.d.highlight(tiles);
  }

  private nextTarget(): Target | null {
    const { task } = this.d.tutorial;
    const { toolbar, shop, contracts } = this.d;
    if (!task || !this.d.hosts.popup.hidden) return null;
    if (task.kind === "paint") {
      if (toolbar.tool !== task.tool) return elementTarget(toolbar.button(task.tool));
      const [x, y] = this.d.tutorial.openTiles()[0];
      return { tiles: { x, y, w: 1, h: 1 } };
    }
    if (task.kind === "house" && contracts.open) return elementTarget(contracts.firstContract);
    if (task.kind === "place" && this.d.placing() !== task.sku) return elementTarget(shop.open ? shop.onlyTarget : toolbar.button("build"));
    const { cols, rows } = this.d.baseSize(task.sku);
    const [x, y] = task.at;
    if (task.kind === "place") {
      const [dx, dy] = grabbedTile(cols, rows);
      return { tiles: { x: x + dx, y: y + dy, w: 1, h: 1 } };
    }
    return { tiles: { x, y, w: cols, h: rows } };
  }
}

function elementTarget(element: HTMLElement | null): Target | null {
  return element && { element };
}
