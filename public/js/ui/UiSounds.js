import { SoundId } from "../audio/AudioEvents.js";
// The elements of #ui that open and close as windows.
const WINDOWS = "#popup-host, #bonus-popup, #level-popup, #contract-panel, #shop-panel, #storage-panel, #collectibles-panel, .profile-panel";
// SwfPanel buttons act on pointerup, the page's own controls on click.
const DRAWN_BUTTONS = ".swf-button, .friend-box";
const PAGE_CONTROLS = "button, input[type=checkbox], input[type=radio]";
const INACTIVE = ".swf-disabled, .tool-disabled, .locked, :disabled";
// What a window did between two looks at it. One that was closed and opened again at once shows something new.
export function windowSound(wasOpen, isOpen, wasClosedMeanwhile) {
    if (isOpen)
        return !wasOpen || wasClosedMeanwhile ? SoundId.WindowOpened : null;
    return wasOpen ? SoundId.WindowClosed : null;
}
// Listens to the whole interface, so that the panels need not know about sounds.
export class UiSounds {
    constructor(ui, play) {
        this.ui = ui;
        this.play = play;
        this.open = new Map();
        this.observer = new MutationObserver((records) => this.windowsChanged(records));
        this.pointerUp = (e) => this.pressed(e, DRAWN_BUTTONS);
        this.clicked = (e) => this.pressed(e, PAGE_CONTROLS);
        for (const el of Array.from(ui.querySelectorAll(WINDOWS))) {
            this.open.set(el, !el.hidden);
            this.observer.observe(el, { attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
        }
        // Capturing, because the panels stop these events.
        ui.addEventListener("pointerup", this.pointerUp, true);
        ui.addEventListener("click", this.clicked, true);
    }
    close() {
        this.observer.disconnect();
        this.ui.removeEventListener("pointerup", this.pointerUp, true);
        this.ui.removeEventListener("click", this.clicked, true);
    }
    pressed(e, controls) {
        const control = e.target?.closest?.(controls);
        if (control && !control.matches(INACTIVE))
            this.play(SoundId.Click);
    }
    windowsChanged(records) {
        for (const el of new Set(records.map((r) => r.target))) {
            const wasClosed = records.some((r) => r.target === el && r.oldValue !== null);
            const sound = windowSound(this.open.get(el) ?? false, !el.hidden, wasClosed);
            this.open.set(el, !el.hidden);
            if (sound)
                this.play(sound);
        }
    }
}
//# sourceMappingURL=UiSounds.js.map