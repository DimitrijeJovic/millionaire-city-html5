import { closePopup } from "./CityPopups.js";
import { SwfPanel } from "./SwfPanel.js";
// NewsPaper: the window comes up 15 frames before the end, and closing goes back from frame 20.
const WINDOW_FRAMES = 15;
const CLOSING_FRAME = 20;
// A newspaper or magazine flies in, opens its window and flies away when it is closed.
export class PressWindow {
    constructor(host, art, motions) {
        this.host = host;
        this.art = art;
        this.motions = motions;
        this.page = null;
        this.window = null;
        this.motion = [];
        // From 1, as in the clip.
        this.frame = 0;
        this.direction = 1;
    }
    // `picture` is the player's own, if there is one; otherwise the page keeps its grey figure.
    show(issue, playerName, picture) {
        const { layouts, ui } = this.art;
        this.motion = this.motions[issue];
        this.frame = 1;
        this.direction = 1;
        this.window = new SwfPanel(layouts[`${issue}_window`], ui, new Set(["ShareSuccess"]));
        this.window.root.hidden = true;
        this.window.makeButton("Done", () => this.close());
        this.window.setDisabled("Done", true);
        this.page = new SwfPanel(layouts[`${issue}_page`], ui);
        this.page.setText("text", playerName, true);
        const photo = this.page.layer("foto");
        if (photo && picture)
            Object.assign(photo.style, { background: `no-repeat center / cover url("${picture}")` });
        for (const p of [this.window, this.page])
            Object.assign(p.root.style, { left: `${p.minX}px`, top: `${p.minY}px` });
        this.page.root.style.transformOrigin = `${-this.page.minX}px ${-this.page.minY}px`;
        this.page.root.style.pointerEvents = "none";
        this.draw();
        this.host.replaceChildren(this.window.root, this.page.root);
        this.host.hidden = false;
    }
    // One 40 ms step, a frame of the clip.
    step() {
        if (!this.page || !this.window)
            return;
        const last = this.motion.length;
        if (this.direction === 1 && this.frame === last)
            return;
        this.frame += this.direction;
        if (this.direction === 1 && this.frame === last - WINDOW_FRAMES)
            this.window.root.hidden = false;
        if (this.direction === 1 && this.frame === last)
            this.window.setDisabled("Done", false);
        if (this.direction === -1 && this.frame === 1) {
            this.page = this.window = null;
            closePopup(this.host);
            return;
        }
        this.draw();
    }
    close() {
        if (this.direction === -1)
            return;
        this.window.root.hidden = true;
        this.direction = -1;
        this.frame = CLOSING_FRAME;
        this.draw();
    }
    draw() {
        this.page.root.style.transform = `matrix(${this.motion[this.frame - 1].join(",")})`;
    }
}
//# sourceMappingURL=PressWindow.js.map