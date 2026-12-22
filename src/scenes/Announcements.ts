import { SoundId } from "../audio/AudioEvents.js";
import { Press, PressRoom, newspaperExp } from "../game/press.js";
import { RENEWABLE_SKUS } from "../game/services.js";
import { PressWindow } from "../ui/PressWindow.js";
import { showNewItemsPopup, showRenewalPopup } from "../ui/extraPopups.js";
import { CityContext } from "./cityContext.js";

const WINDOWS = ["popup-host", "bonus-popup", "level-popup", "contract-panel", "shop-panel", "storage-panel", "collectibles-panel"];

// Windows that open by themselves: the notices after a city has loaded (WelcomeProgress), then the newspaper and the
// magazine. Each waits until nothing else is open.
export class Announcements {
  private notices: Array<() => void> = [];
  private room!: PressRoom;
  private pressWindow!: PressWindow;

  constructor(private readonly city: CityContext) {}

  setup(levelExp: number[]): void {
    this.room = new PressRoom(this.city.state.data, newspaperExp(levelExp));
    this.pressWindow = new PressWindow(this.host, this.city.extrasArt(), this.city.manifest.press_motion);
    if (this.city.visitCity) return;
    if (this.city.hasNewItems()) this.notices.push(() => showNewItemsPopup(this.host, this.city.extrasArt(), () => this.city.setTool("build")));
    const { contractors } = this.city;
    for (const sku of RENEWABLE_SKUS.filter((s) => contractors.services[s].renewal)) {
      this.notices.push(() => showRenewalPopup(this.host, this.city.extrasArt(), sku, () => contractors.offer(sku), () => contractors.declineRenewal(sku)));
    }
  }

  // One 40 ms step.
  step(): void {
    this.pressWindow.step();
    if (!this.isQuiet()) return;
    const notice = this.notices.shift();
    if (notice) {
      notice();
      return;
    }
    const issue = this.room.due();
    if (issue) this.publish(issue);
  }

  private get host(): HTMLElement {
    return document.getElementById("popup-host")!;
  }

  private publish(issue: Press): void {
    const { userName, picture } = this.city.player();
    this.room.shown(issue);
    this.city.persist();
    this.city.audio.sfx(SoundId.Newspaper);
    this.pressWindow.show(issue, userName, picture);
  }

  private isQuiet(): boolean {
    return !this.city.tutorial && !this.city.build.placement && WINDOWS.every((id) => document.getElementById(id)!.hidden);
  }
}
