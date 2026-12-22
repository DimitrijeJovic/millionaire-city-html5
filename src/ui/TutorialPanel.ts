import { TextLookup } from "../game/textFormat.js";
import { addDollarBackground } from "./dollarBackground.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";

export interface TutorialText {
  title: string;
  body: string;
  // Hidden for the welcome and the end of the tutorial.
  stepLabel: string | null;
  button: string;
}

const NEXT = "OkButton";
const BACKGROUND = "#482";
// NextButtonAnim lies on the button; this is the centre of its flash.
const FLASH_CENTRE_Y = 10;

// PopupTutorial: the advisor explains the current step in the corner of the window while the map stays free.
export class TutorialPanel {
  private panel: SwfPanel | null = null;
  private flash: { panel: SwfPanel; frame: number } | null = null;

  // `layouts` and `ui` belong to the "starter" atlas.
  constructor(private readonly host: HTMLElement, private readonly layouts: Record<string, PanelLayout>, private readonly ui: UiFrames,
    private readonly text: TextLookup, private readonly onNext: () => void) {}

  show(t: TutorialText, femaleAdvisor: boolean): void {
    this.flash = null;
    const p = new SwfPanel(this.layouts[femaleAdvisor ? "popup_tutorial_02" : "popup_tutorial_01"], this.ui, new Set(t.stepLabel === null ? ["Step"] : []));
    addDollarBackground(p, this.text, BACKGROUND, "boss");
    p.setText("Tutorial", t.title, true);
    p.setText("TextInfo", t.body);
    if (t.stepLabel !== null) p.setText("Step", t.stepLabel, true);
    p.setText("OkButton/ButtonText/Caption", t.button, true);
    p.makeButton(NEXT, this.onNext);
    p.setDisabled(NEXT, true);
    p.root.style.left = `${p.minX}px`;
    p.root.style.top = `${p.minY}px`;
    p.root.classList.add("tutorial-popup");
    this.panel = p;
    this.host.replaceChildren(p.root);
    this.host.hidden = false;
  }

  enableNext(): void {
    this.panel?.setDisabled(NEXT, false);
  }

  // PopupTutorial.playAnim: the button flashes once when the task of the step is done.
  flashNext(): void {
    if (!this.panel) return;
    const panel = new SwfPanel(this.layouts.next_button_anim, this.ui);
    const [x, y] = this.panel.layout.origins![NEXT];
    panel.root.classList.add("tutorial-flash");
    this.panel.insert(panel, [x, y - FLASH_CENTRE_Y]);
    this.flash = { panel, frame: 1 };
  }

  // One 40 ms step of the flash.
  step(): void {
    if (!this.flash) return;
    const { panel } = this.flash;
    this.flash.frame++;
    if (this.flash.frame <= Object.keys(panel.layout.layers).length) {
      panel.showFrame("clip", this.flash.frame);
      return;
    }
    panel.root.remove();
    this.flash = null;
  }

  hide(): void {
    this.flash = null;
    this.panel = null;
    this.host.hidden = true;
    this.host.replaceChildren();
  }
}

// TutorialArrow: points down at a place of the page.
export class TutorialArrow {
  private readonly panel: SwfPanel;
  private readonly frames: number;
  private frame = 1;

  constructor(private readonly host: HTMLElement, layout: PanelLayout, ui: UiFrames) {
    this.panel = new SwfPanel(layout, ui);
    this.frames = Object.keys(layout.layers).length;
    Object.assign(this.panel.root.style, { left: `${this.panel.minX}px`, top: `${this.panel.minY}px` });
    host.replaceChildren(this.panel.root);
    host.hidden = true;
  }

  step(): void {
    this.frame = (this.frame % this.frames) + 1;
    this.panel.showFrame("clip", this.frame);
  }

  pointAt(target: { x: number; y: number } | null): void {
    this.host.hidden = target === null;
    if (target) this.host.style.transform = `translate(${target.x}px, ${target.y}px)`;
  }

  destroy(): void {
    this.host.hidden = true;
    this.host.replaceChildren();
  }
}
