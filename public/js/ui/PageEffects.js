import { DAY_CLAIMED, TROPHY_SIZE, drawConfetti, drawTrophy, goldExchanged } from "./enhancedArt.js";
const TROPHY_SCALE = 1.5;
// Below the gold and the money of the HUD.
const EXCHANGE_FROM_RIGHT_PX = 190;
const EXCHANGE_TOP_PX = 130;
const CELEBRATION_FADE_S = 0.3;
function canvasOf(width, height, scale = 1) {
    const canvas = document.createElement("canvas");
    const pixels = window.devicePixelRatio * scale;
    canvas.width = Math.round(width * pixels);
    canvas.height = Math.round(height * pixels);
    Object.assign(canvas.style, { position: "absolute", pointerEvents: "none", width: `${width * scale}px`, height: `${height * scale}px` });
    return canvas;
}
// A clean canvas whose units are the pixels of the drawing.
function context(canvas, width) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(canvas.width / width, canvas.width / width);
    return ctx;
}
// The added animations over the windows and the HUD.
export class PageEffects {
    constructor(page) {
        this.page = page;
        this.running = [];
        this.celebration = null;
    }
    goldExchanged(gold, coins) {
        this.play(goldExchanged(gold, coins), this.page.effects, [window.innerWidth - EXCHANGE_FROM_RIGHT_PX, EXCHANGE_TOP_PX], false);
    }
    // `at` is the middle of the stamp in the day's panel.
    dayClaimed(day, at) {
        this.play(DAY_CLAIMED, day, at, true);
    }
    collectionCompleted(popup) {
        this.endCelebration();
        const [w, h] = TROPHY_SIZE;
        const trophy = canvasOf(w, h, TROPHY_SCALE);
        const [x0, y0, x1] = popup.extent;
        // The popup's registration point is the middle of the window.
        trophy.style.left = `calc(50% + ${(x0 + x1) / 2 - (w * TROPHY_SCALE) / 2}px)`;
        trophy.style.top = `max(0px, calc(50% + ${y0 - (h * TROPHY_SCALE) / 2}px))`;
        this.page.overPopups.append(trophy);
        const confetti = canvasOf(window.innerWidth, window.innerHeight);
        this.page.behindPopups.append(confetti);
        this.celebration = { popup, confetti, trophy, seconds: 0, closed: 0 };
        this.drawCelebration(this.celebration);
    }
    update(seconds) {
        this.running = this.running.filter((e) => {
            e.seconds += seconds;
            if (!e.canvas.isConnected)
                return false;
            this.draw(e);
            if (e.seconds < e.art.seconds)
                return true;
            if (!e.stays)
                e.canvas.remove();
            return false;
        });
        if (this.celebration)
            this.updateCelebration(this.celebration, seconds);
    }
    close() {
        for (const e of this.running)
            e.canvas.remove();
        this.running = [];
        this.endCelebration();
    }
    play(art, host, [x, y], stays) {
        const canvas = canvasOf(art.width, art.height);
        canvas.style.left = `${x - art.anchor[0]}px`;
        canvas.style.top = `${y - art.anchor[1]}px`;
        host.append(canvas);
        const effect = { canvas, art, seconds: 0, stays };
        this.running.push(effect);
        this.draw(effect);
    }
    draw({ canvas, art, seconds }) {
        art.draw(context(canvas, art.width), Math.min(1, seconds / art.seconds));
    }
    updateCelebration(c, seconds) {
        c.seconds += seconds;
        if (!c.popup.root.isConnected)
            c.closed += seconds;
        if (c.closed >= CELEBRATION_FADE_S)
            this.endCelebration();
        else
            this.drawCelebration(c);
    }
    drawCelebration(c) {
        const { innerWidth: w, innerHeight: h } = window;
        if (parseFloat(c.confetti.style.width) !== w || parseFloat(c.confetti.style.height) !== h) {
            const resized = canvasOf(w, h);
            c.confetti.replaceWith(resized);
            c.confetti = resized;
        }
        const shown = String(1 - c.closed / CELEBRATION_FADE_S);
        c.confetti.style.opacity = shown;
        c.trophy.style.opacity = shown;
        drawConfetti(context(c.confetti, w), w, h, c.seconds);
        drawTrophy(context(c.trophy, TROPHY_SIZE[0]), c.seconds);
    }
    endCelebration() {
        this.celebration?.confetti.remove();
        this.celebration?.trophy.remove();
        this.celebration = null;
    }
}
//# sourceMappingURL=PageEffects.js.map