// TipBox: text on a yellow rounded box; HudOwner shows it beside a HUD icon. The colours live in game.css (.tip-box).
const OFFSET_Y = 25;
export class TipBox {
    constructor(host) {
        this.el = document.createElement("div");
        this.el.className = "tip-box";
        this.el.hidden = true;
        host.append(this.el);
    }
    // HudOwner.setTipService and adjustTipPosition: right of the icon, moved back inside the stage.
    show(text, icon) {
        this.el.textContent = text;
        this.el.hidden = false;
        this.el.style.left = `${tipLeft(icon.right, this.el.offsetWidth, window.innerWidth)}px`;
        this.el.style.top = `${icon.top + OFFSET_Y}px`;
    }
    hide() {
        this.el.hidden = true;
    }
}
export function tipLeft(x, width, stageWidth) {
    return Math.max(0, Math.min(x, stageWidth - width));
}
//# sourceMappingURL=TipBox.js.map