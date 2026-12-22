import { CONTRACT_SIGN_TIME_MS, Mode } from "../game/economy.js";
import { CONTRACT_CANCEL_TIME_MS } from "../game/gameState.js";
// Computed from the saved time left, so a bar goes on where it was after the city is loaded again.
export function contractProgress(state, now) {
    const kind = state?.mode === Mode.SigningContract ? "sign" : state?.mode === Mode.CancelingContract ? "cancel" : null;
    if (!state || !kind)
        return null;
    const periodMs = kind === "sign" ? CONTRACT_SIGN_TIME_MS : CONTRACT_CANCEL_TIME_MS;
    return { kind, periodMs, elapsedMs: Math.min(periodMs, periodMs - state.timeMs + Math.max(0, now - state.savedAt)) };
}
const SYMBOLS = { sign: "Bar_contract", cancel: "Bar_contract_broken", sell: "Bar_sell" };
const TEXTURES = { sign: "ui", cancel: "ui", sell: "starter" };
const BAR = "FillBar/bar";
const BAR_SIZE = "FillBar/bar_size";
// DCFillBar.MIN_WIDTH.
const BAR_MIN_WIDTH = 1;
// Atlas pages are rendered at 2x.
const ATLAS_SCALE = 2;
// StateOnRent.contractLoad: a bar wider than the item's base is scaled down to it.
export function contractBarScale(clipWidth, baseWidth) {
    return clipWidth > baseWidth ? baseWidth / clipWidth : 1;
}
// DCFillBar.setValue for the elapsed part of the period.
export function fillBarWidth(elapsedMs, periodMs, fullWidth) {
    const value = Math.min(periodMs, Math.max(0, elapsedMs));
    return BAR_MIN_WIDTH + (value * (fullWidth - BAR_MIN_WIDTH)) / periodMs;
}
// The bar over a house in MODE_SIGNING_CONTRACT or MODE_CANCELING_CONTRACT.
export class ContractBar {
    constructor(scene, layouts, kind, at, baseWidth, depth) {
        this.kind = kind;
        const layout = layouts[SYMBOLS[kind]];
        const image = (name) => {
            const l = layout.layers[name];
            return scene.add.image(l.x, l.y, TEXTURES[kind], l.frame).setOrigin(0, 0).setScale(1 / ATLAS_SCALE);
        };
        this.fill = image(BAR);
        this.fullWidth = layout.bounds[BAR_SIZE][2];
        // The gloss of the bar lies over it, the icon of the clip over both.
        const inBar = layout.order.filter((n) => n.startsWith("FillBar/") && n !== BAR).map(image);
        const icons = layout.order.filter((n) => !n.startsWith("FillBar")).map(image);
        const boxes = layout.order.map((n) => layout.layers[n]);
        const width = Math.max(...boxes.map((l) => l.x + l.w)) - Math.min(...boxes.map((l) => l.x));
        this.root = scene.add.container(at[0], at[1], [image("FillBar"), this.fill, ...inBar, ...icons])
            .setScale(contractBarScale(width, baseWidth)).setDepth(depth);
    }
    update(p) {
        this.fill.displayWidth = fillBarWidth(p.elapsedMs, p.periodMs, this.fullWidth);
    }
    setVisible(visible) {
        this.root.setVisible(visible);
    }
    destroy() {
        this.root.destroy();
    }
}
//# sourceMappingURL=ContractBar.js.map