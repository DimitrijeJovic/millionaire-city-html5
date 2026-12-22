import { addDollarBackground } from "./dollarBackground.js";
import { SwfPanel } from "./SwfPanel.js";
const NEXT = "OkButton";
const BACKGROUND = "#482";
// NextButtonAnim lies on the button; this is the centre of its flash.
const FLASH_CENTRE_Y = 10;
// PopupTutorial: the advisor explains the current step in the corner of the window while the map stays free.
export class TutorialPanel {
    // `layouts` and `ui` belong to the "starter" atlas.
    constructor(host, layouts, ui, text, onNext) {
        this.host = host;
        this.layouts = layouts;
        this.ui = ui;
        this.text = text;
        this.onNext = onNext;
        this.panel = null;
        this.flash = null;
    }
    show(t, femaleAdvisor) {
        this.flash = null;
        const p = new SwfPanel(this.layouts[femaleAdvisor ? "popup_tutorial_02" : "popup_tutorial_01"], this.ui, new Set(t.stepLabel === null ? ["Step"] : []));
        addDollarBackground(p, this.text, BACKGROUND, "boss");
        p.setText("Tutorial", t.title, true);
        p.setText("TextInfo", t.body);
        if (t.stepLabel !== null)
            p.setText("Step", t.stepLabel, true);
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
    enableNext() {
        this.panel?.setDisabled(NEXT, false);
    }
    // PopupTutorial.playAnim: the button flashes once when the task of the step is done.
    flashNext() {
        if (!this.panel)
            return;
        const panel = new SwfPanel(this.layouts.next_button_anim, this.ui);
        const [x, y] = this.panel.layout.origins[NEXT];
        panel.root.classList.add("tutorial-flash");
        this.panel.insert(panel, [x, y - FLASH_CENTRE_Y]);
        this.flash = { panel, frame: 1 };
    }
    // One 40 ms step of the flash.
    step() {
        if (!this.flash)
            return;
        const { panel } = this.flash;
        this.flash.frame++;
        if (this.flash.frame <= Object.keys(panel.layout.layers).length) {
            panel.showFrame("clip", this.flash.frame);
            return;
        }
        panel.root.remove();
        this.flash = null;
    }
    hide() {
        this.flash = null;
        this.panel = null;
        this.host.hidden = true;
        this.host.replaceChildren();
    }
}
// TutorialArrow: points down at a place of the page.
export class TutorialArrow {
    constructor(host, layout, ui) {
        this.host = host;
        this.frame = 1;
        this.panel = new SwfPanel(layout, ui);
        this.frames = Object.keys(layout.layers).length;
        Object.assign(this.panel.root.style, { left: `${this.panel.minX}px`, top: `${this.panel.minY}px` });
        host.replaceChildren(this.panel.root);
        host.hidden = true;
    }
    step() {
        this.frame = (this.frame % this.frames) + 1;
        this.panel.showFrame("clip", this.frame);
    }
    pointAt(target) {
        this.host.hidden = target === null;
        if (target)
            this.host.style.transform = `translate(${target.x}px, ${target.y}px)`;
    }
    destroy() {
        this.host.hidden = true;
        this.host.replaceChildren();
    }
}
//# sourceMappingURL=TutorialPanel.js.map