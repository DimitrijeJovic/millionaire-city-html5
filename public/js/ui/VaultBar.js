import { SwfPanel } from "./SwfPanel.js";
// VaultBar (hud.swf button_multifuncion_storage): Storage and Collectibles above the vault button. Its "alert" clip
// marks a new item in the storage and stays hidden otherwise.
export class VaultBar {
    constructor(layout, ui, text, unlockLevel, onChoose) {
        this.text = text;
        this.unlockLevel = unlockLevel;
        this.panel = new SwfPanel(layout, ui);
        for (const entry of ["storage", "collectibles"]) {
            this.panel.makeButton(entry, () => {
                this.setOpen(false);
                onChoose(entry);
            });
        }
        this.setTip("storage", text("TID_POPUP_STORAGE_TITLE", "Storage"));
        this.panel.root.classList.add("vault-bar");
        this.setOpen(false);
    }
    get open() {
        return !this.panel.root.hidden;
    }
    setOpen(on) {
        this.panel.root.hidden = !on;
    }
    // CollectibleManager.areCollectibleAllowed.
    setLevel(level) {
        const unlocked = level >= this.unlockLevel;
        this.panel.setDisabled("collectibles", !unlocked);
        this.setTip("collectibles", unlocked ? this.text("TID_HINT_MENU_BUTTON_GIFT", "Collectibles")
            : this.text("TID_UNLOCK_LEVEL_COLLECTIBLES", "Collectibles unlocked at level %U").replace("%U", String(this.unlockLevel)));
    }
    setTip(entry, tip) {
        this.panel.layer(entry)?.setAttribute("title", tip);
    }
}
//# sourceMappingURL=VaultBar.js.map