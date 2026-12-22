import { TRAINER_TABS, TrainerTab } from "../game/trainerPreferences.js";
import { TrainerActions, TrainerWindow, TrainerTabView } from "./trainer/actions.js";
import { BackupTab } from "./trainer/BackupTab.js";
import { OptionsTab } from "./trainer/OptionsTab.js";
import { ProfilesTab } from "./trainer/ProfilesTab.js";
import { ResourcesTab } from "./trainer/ResourcesTab.js";
import { el } from "./trainer/elements.js";
import { errorText } from "./trainer/messages.js";

// The launcher remembered whether the panel was open under this key.
const VISIBLE_KEY = "mcity.localProfileSettingsVisible";
const TITLES: Record<TrainerTab, string> = { profiles: "Profili", resources: "Resursi & Grad", options: "Opcije & DLC", backup: "Backup" };

function readVisible(): boolean {
  try {
    return localStorage.getItem(VISIBLE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeVisible(on: boolean): void {
  try {
    localStorage.setItem(VISIBLE_KEY, on ? "1" : "0");
  } catch {
    // Storage can be unavailable; the panel then simply starts closed next time.
  }
}

// The Trainer (the launcher's "Local Profile Settings", moved into the game window): a labelled button at the top of the
// screen opens a window with the local profiles, the totals of the city, the local options and backups.
export class ProfilePanel implements TrainerWindow {
  private readonly toggle = el("button", { className: "profile-toggle", type: "button", textContent: "Trainer" });
  private readonly status = el("div", { className: "trainer-status" });
  private readonly tabs = new Map<TrainerTab, { button: HTMLButtonElement; page: HTMLElement; view: TrainerTabView }>();
  private readonly panel: HTMLElement;

  constructor(host: HTMLElement, private readonly actions: TrainerActions) {
    const views: Record<TrainerTab, TrainerTabView> = {
      profiles: new ProfilesTab(actions, this), resources: new ResourcesTab(actions, this),
      options: new OptionsTab(actions, this), backup: new BackupTab(actions, this),
    };
    for (const id of TRAINER_TABS) this.tabs.set(id, this.buildTab(id, views[id]));
    const built = [...this.tabs.values()];
    const tabList = el("div", { className: "trainer-tabs" }, ...built.map((t) => t.button));
    tabList.setAttribute("role", "tablist");
    tabList.addEventListener("keydown", (e) => this.moveWithArrows(e));
    const close = el("button", { type: "button", className: "trainer-close", title: "Zatvori" });
    close.setAttribute("aria-label", "Zatvori Trainer");
    close.addEventListener("click", () => this.close());
    this.status.setAttribute("role", "status");
    this.panel = el("section", { className: "profile-panel", hidden: true },
      el("header", { className: "trainer-header" }, el("h2", { textContent: "Trainer" }), close), tabList, ...built.map((t) => t.page), this.status);
    this.panel.setAttribute("aria-label", "Trainer");
    this.toggle.addEventListener("click", () => this.setOpen(!this.open));
    // Keys typed into the panel must not reach the game (ESC closes only the panel).
    this.panel.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") this.close();
    });
    for (const e of [this.toggle, this.panel]) for (const t of ["pointerdown", "pointerup", "wheel"]) e.addEventListener(t, (ev) => ev.stopPropagation());
    host.append(this.toggle, this.panel);
    this.setOpen(readVisible());
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  // Called after any change of the totals.
  refresh(): void {
    if (this.open) this.current.view.refresh();
  }

  show(text: string): void {
    this.setStatus(text, false);
  }

  fail(text: string): void {
    this.setStatus(text, true);
  }

  attempt(action: () => void): boolean {
    try {
      action();
      return true;
    } catch (e) {
      const text = errorText(e);
      if (text === null) throw e;
      this.fail(text);
      return false;
    }
  }

  close(): void {
    this.setOpen(false);
    this.toggle.focus();
  }

  private get current() {
    return this.tabs.get(this.actions.preferences.tab)!;
  }

  private setOpen(on: boolean): void {
    this.panel.hidden = !on;
    this.toggle.setAttribute("aria-expanded", String(on));
    this.toggle.classList.toggle("active", on);
    writeVisible(on);
    if (on) this.showTab(this.actions.preferences.tab);
  }

  private buildTab(id: TrainerTab, view: TrainerTabView) {
    const button = el("button", { type: "button", id: `trainer-tab-${id}`, textContent: TITLES[id] });
    const page = el("div", { className: "trainer-page", id: `trainer-page-${id}`, hidden: true }, view.root);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", page.id);
    page.setAttribute("role", "tabpanel");
    page.setAttribute("aria-labelledby", button.id);
    button.addEventListener("click", () => this.chooseTab(id));
    return { button, page, view };
  }

  private chooseTab(id: TrainerTab): void {
    this.actions.preferences.tab = id;
    this.show("");
    this.attempt(() => this.actions.savePreferences());
    this.showTab(id);
  }

  private showTab(id: TrainerTab): void {
    for (const [tab, { button, page }] of this.tabs) {
      button.setAttribute("aria-selected", String(tab === id));
      button.tabIndex = tab === id ? 0 : -1;
      page.hidden = tab !== id;
    }
    this.current.view.open();
  }

  private moveWithArrows(e: KeyboardEvent): void {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    const at = TRAINER_TABS.indexOf(this.actions.preferences.tab);
    this.chooseTab(TRAINER_TABS[(at + step + TRAINER_TABS.length) % TRAINER_TABS.length]);
    this.current.button.focus();
  }

  private setStatus(text: string, error: boolean): void {
    this.status.textContent = text;
    this.status.classList.toggle("error", error);
  }
}
