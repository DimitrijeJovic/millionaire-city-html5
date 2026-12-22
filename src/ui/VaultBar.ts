import { TextLookup } from "../game/textFormat.js";
import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";

export type VaultEntry = "storage" | "collectibles";

// VaultBar (hud.swf button_multifuncion_storage): Storage and Collectibles above the vault button. Its "alert" clip
// marks a new item in the storage and stays hidden otherwise.
export class VaultBar {
  readonly panel: SwfPanel;

  constructor(layout: PanelLayout, ui: UiFrames, private readonly text: TextLookup, private readonly unlockLevel: number,
    onChoose: (entry: VaultEntry) => void) {
    this.panel = new SwfPanel(layout, ui);
    for (const entry of ["storage", "collectibles"] as const) {
      this.panel.makeButton(entry, () => {
        this.setOpen(false);
        onChoose(entry);
      });
    }
    this.setTip("storage", text("TID_POPUP_STORAGE_TITLE", "Storage"));
    this.panel.root.classList.add("vault-bar");
    this.setOpen(false);
  }

  get open(): boolean {
    return !this.panel.root.hidden;
  }

  setOpen(on: boolean): void {
    this.panel.root.hidden = !on;
  }

  // CollectibleManager.areCollectibleAllowed.
  setLevel(level: number): void {
    const unlocked = level >= this.unlockLevel;
    this.panel.setDisabled("collectibles", !unlocked);
    this.setTip("collectibles", unlocked ? this.text("TID_HINT_MENU_BUTTON_GIFT", "Collectibles")
      : this.text("TID_UNLOCK_LEVEL_COLLECTIBLES", "Collectibles unlocked at level %U").replace("%U", String(this.unlockLevel)));
  }

  private setTip(entry: VaultEntry, tip: string): void {
    this.panel.layer(entry)?.setAttribute("title", tip);
  }
}
