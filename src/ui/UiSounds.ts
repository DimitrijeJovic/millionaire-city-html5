import { InterfaceSound, SoundId } from "../audio/AudioEvents.js";

// The elements of #ui that open and close as windows.
const WINDOWS = "#popup-host, #bonus-popup, #level-popup, #contract-panel, #shop-panel, #storage-panel, #collectibles-panel, .profile-panel";
// SwfPanel buttons act on pointerup, the page's own controls on click.
const DRAWN_BUTTONS = ".swf-button, .friend-box";
const PAGE_CONTROLS = "button, input[type=checkbox], input[type=radio]";
const INACTIVE = ".swf-disabled, .tool-disabled, .locked, :disabled";

// What a window did between two looks at it. One that was closed and opened again at once shows something new.
export function windowSound(wasOpen: boolean, isOpen: boolean, wasClosedMeanwhile: boolean): InterfaceSound | null {
  if (isOpen) return !wasOpen || wasClosedMeanwhile ? SoundId.WindowOpened : null;
  return wasOpen ? SoundId.WindowClosed : null;
}

// Listens to the whole interface, so that the panels need not know about sounds.
export class UiSounds {
  private readonly open = new Map<HTMLElement, boolean>();
  private readonly observer = new MutationObserver((records) => this.windowsChanged(records));

  constructor(private readonly ui: HTMLElement, private readonly play: (sound: InterfaceSound) => void) {
    for (const el of Array.from(ui.querySelectorAll<HTMLElement>(WINDOWS))) {
      this.open.set(el, !el.hidden);
      this.observer.observe(el, { attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
    }
    // Capturing, because the panels stop these events.
    ui.addEventListener("pointerup", this.pointerUp, true);
    ui.addEventListener("click", this.clicked, true);
  }

  close(): void {
    this.observer.disconnect();
    this.ui.removeEventListener("pointerup", this.pointerUp, true);
    this.ui.removeEventListener("click", this.clicked, true);
  }

  private readonly pointerUp = (e: Event): void => this.pressed(e, DRAWN_BUTTONS);
  private readonly clicked = (e: Event): void => this.pressed(e, PAGE_CONTROLS);

  private pressed(e: Event, controls: string): void {
    const control = (e.target as Element | null)?.closest?.(controls);
    if (control && !control.matches(INACTIVE)) this.play(SoundId.Click);
  }

  private windowsChanged(records: MutationRecord[]): void {
    for (const el of new Set(records.map((r) => r.target as HTMLElement))) {
      const wasClosed = records.some((r) => r.target === el && r.oldValue !== null);
      const sound = windowSound(this.open.get(el) ?? false, !el.hidden, wasClosed);
      this.open.set(el, !el.hidden);
      if (sound) this.play(sound);
    }
  }
}
