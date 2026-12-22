import { SwfPanel } from "./SwfPanel.js";
const ADVISORS = [
    { layer: "select_boss_01", label: "select_boss_01/#209/Text1", tid: "TID_RONALD_NAME", name: "Ronald Goldtooth" },
    { layer: "select_boss_02", label: "select_boss_02/#213/Text1", tid: "TID_CINDY_NAME", name: "Cindy Jewels" },
];
const FRAME_MS = 40;
// popup_select_advisor_boss_01 and _02: the chosen advisor comes to the centre and grows, the other one goes behind and
// fades out, and at the end the chosen one disappears as well. Offsets are frames of the 66 of the clip.
const FRAMES = 66;
const MEET_FRAME = 20;
const LEAVE_FRAME = 55;
const CAPTION_GONE_FRAME = 10;
const CHOSEN_SCALE = 1.5;
const OTHER_SCALE = 0.5;
const CHOSEN_END_SCALE = 0.2;
const at = (frame) => frame / FRAMES;
// PopupSelectAdvisor. `choose` runs with the click, `closed` when the closing animation is over.
export class AdvisorPanel {
    constructor(host, layouts, ui, text) {
        this.host = host;
        this.layouts = layouts;
        this.ui = ui;
        this.text = text;
    }
    show(choose, closed) {
        const p = new SwfPanel(this.layouts.popup_select_advisor, this.ui);
        p.setText("Caption", this.text("TID_TUTORIAL_SELECT_ADVISOR", "Select Advisor"), true);
        let chosen = false;
        ADVISORS.forEach((advisor, genre) => {
            p.setText(advisor.label, this.text(advisor.tid, advisor.name));
            p.makeButton(advisor.layer, () => {
                if (chosen)
                    return;
                chosen = true;
                choose(genre);
                void this.playClosing(p, genre).then(() => {
                    this.host.hidden = true;
                    this.host.replaceChildren();
                    closed();
                });
            });
        });
        p.root.style.left = `${p.minX}px`;
        p.root.style.top = `${p.minY}px`;
        this.host.replaceChildren(p.root);
        this.host.hidden = false;
    }
    async playClosing(p, chosen) {
        const timing = { duration: FRAMES * FRAME_MS, fill: "forwards" };
        const animations = [];
        const animate = (el, frames) => {
            if (el)
                animations.push(el.animate(frames, timing));
        };
        ADVISORS.forEach(({ layer, label }, genre) => {
            const box = p.layout.layers[layer];
            const toCentre = `translate(${-(box.x + box.w / 2)}px, ${-(box.y + box.h / 2)}px)`;
            p.layer(layer).style.zIndex = genre === chosen ? "1" : "0";
            animate(p.textElement(label), [{ opacity: 1 }, { opacity: 0, offset: at(CAPTION_GONE_FRAME) }, { opacity: 0 }]);
            animate(p.layer(layer), genre === chosen
                ? [{ transform: "none", opacity: 1 }, { transform: `${toCentre} scale(${CHOSEN_SCALE})`, offset: at(MEET_FRAME) },
                    { transform: `${toCentre} scale(${CHOSEN_SCALE})`, opacity: 1, offset: at(LEAVE_FRAME) },
                    { transform: `${toCentre} scale(${CHOSEN_END_SCALE})`, opacity: 0 }]
                : [{ transform: "none", opacity: 1 }, { transform: `${toCentre} scale(${OTHER_SCALE})`, opacity: 1, offset: at(MEET_FRAME) },
                    { transform: `${toCentre} scale(${OTHER_SCALE})`, opacity: 0, offset: at(LEAVE_FRAME) }, { transform: toCentre, opacity: 0 }]);
        });
        animate(p.textElement("Caption"), [{ transform: "none", opacity: 1 }, { transform: "scale(0)", opacity: 0, offset: at(CAPTION_GONE_FRAME) },
            { transform: "scale(0)", opacity: 0 }]);
        animate(p.root.querySelector('[data-layer^="#"]') ?? undefined, [{ opacity: 1 }, { opacity: 1, offset: at(LEAVE_FRAME) }, { opacity: 0 }]);
        // A finished animation resolves; one that was cancelled with its element must not stop the tutorial either.
        await Promise.allSettled(animations.map((a) => a.finished));
    }
}
//# sourceMappingURL=AdvisorPanel.js.map