import { LocalResource, PROFILE_NAME_MAX, parseAmount } from "../../game/localProfile.js";
import { TrainerActions, TrainerWindow, TrainerTabView } from "./actions.js";
import { button, el, field, formatAmount, note, onEnterAndEscape, plural, row, section } from "./elements.js";

interface ResourceRow {
  id: LocalResource;
  label: string;
  total: "coins" | "cash" | "exp";
  unit: string;
  presets: Array<[label: string, amount: number]>;
}

const RESOURCES: ResourceRow[] = [
  { id: "money", label: "Novac", total: "coins", unit: "$", presets: [["+10K", 10_000], ["+100K", 100_000], ["+1M", 1_000_000], ["+10M", 10_000_000]] },
  { id: "gold", label: "Zlato", total: "cash", unit: "", presets: [["+10", 10], ["+100", 100], ["+1K", 1_000]] },
  { id: "xp", label: "XP", total: "exp", unit: "", presets: [["+100", 100], ["+1K", 1_000], ["+10K", 10_000]] },
];
const HOUR_MS = 3_600_000;
const TIME_SKIPS = [1, 3, 24];
const PICTURE_MAX_KB = 512;
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export class ResourcesTab implements TrainerTabView {
  readonly root: HTMLElement;
  private readonly totals = new Map<ResourceRow, HTMLElement>();
  private readonly clock = note("");
  private readonly userName = el("input", { type: "text", maxLength: PROFILE_NAME_MAX, autocomplete: "off" });
  private readonly cityName = el("input", { type: "text", maxLength: PROFILE_NAME_MAX, autocomplete: "off" });
  private readonly pictureFile = el("input", { type: "file", accept: PICTURE_TYPES.join(","), className: "trainer-file" });
  private readonly preview = el("div", { className: "trainer-picture" });
  private readonly removePicture = button("Ukloni sliku", () => this.choosePicture(null));
  private readonly saveState = el("span", { className: "trainer-save-state" });
  private readonly save: HTMLButtonElement;
  private picture: string | null = null;
  private unsaved = false;

  constructor(private readonly actions: TrainerActions, private readonly window: TrainerWindow) {
    this.save = button("Sačuvaj podatke", () => this.saveNames(), "primary");
    for (const input of [this.userName, this.cityName]) {
      input.addEventListener("input", () => this.setUnsaved(true));
      onEnterAndEscape(input, () => this.saveNames(), () => this.showNames());
    }
    this.pictureFile.addEventListener("change", () => this.loadPicture());
    const chooseFile = el("label", { className: "trainer-button plain" }, "Izaberi sliku", this.pictureFile);
    this.root = el("div", {},
      section("Resursi", ...RESOURCES.map((r) => this.resourceRow(r))),
      section("Vreme igre", row(...TIME_SKIPS.map((hours) => button(`+${hours} h`, () => this.skip(hours)))), this.clock),
      section("Igrač i grad",
        el("div", { className: "trainer-identity" }, this.preview, el("div", {}, field("Ime igrača", this.userName), field("Ime grada", this.cityName))),
        row(chooseFile, this.removePicture),
        row(this.save, this.saveState)));
  }

  open(): void {
    if (!this.unsaved) this.showNames();
    this.refresh();
  }

  refresh(): void {
    const city = this.actions.city();
    for (const [r, total] of this.totals) total.textContent = r.unit + formatAmount(city[r.total]) + (r.id === "xp" ? ` (nivo ${city.level})` : "");
    const ahead = Math.round(this.actions.preferences.clockOffsetMs / HOUR_MS);
    this.clock.textContent = ahead === 0 ? "Preskače vreme za ugovore, gradnju, Manager usluge i Daily Bonus."
      : `Igra je ${plural(ahead, "sat", "sata", "sati")} ispred stvarnog vremena.`;
  }

  private resourceRow(r: ResourceRow): HTMLElement {
    const { amounts } = this.actions.preferences;
    const total = el("output", { className: "trainer-total" });
    this.totals.set(r, total);
    const amount = el("input", { type: "text", inputMode: "numeric", maxLength: 16, value: amounts[r.id], autocomplete: "off" });
    amount.setAttribute("aria-label", `${r.label}, iznos`);
    amount.addEventListener("input", () => {
      amounts[r.id] = amount.value;
      amount.removeAttribute("aria-invalid");
      this.window.attempt(() => this.actions.savePreferences());
    });
    const withAmount = (use: (n: number) => void, allowZero = false) => {
      const n = parseAmount(amount.value);
      const usable = n !== null && (n > 0 || allowZero);
      amount.setAttribute("aria-invalid", String(!usable));
      if (usable) use(n);
      else this.window.fail("Upiši ceo broj do 999.999.999, na primer 2500, 250K ili 10M.");
    };
    const add = () => withAmount((n) => this.change(r, n));
    onEnterAndEscape(amount, add, () => amount.blur());
    const named = (b: HTMLButtonElement) => {
      b.setAttribute("aria-label", `${r.label}: ${b.textContent}`);
      return b;
    };
    return el("div", { className: "trainer-resource" },
      el("div", { className: "trainer-resource-head" }, el("i", { className: `trainer-icon ${r.id}` }), el("b", { textContent: r.label }), total),
      el("div", { className: "trainer-presets" }, ...r.presets.map(([label, n]) => named(button(label, () => this.change(r, n))))),
      row(amount, named(button("Dodaj", add)), named(button("Oduzmi", () => withAmount((n) => this.change(r, -n)))),
        named(button("Postavi tačno", () => withAmount((n) => this.set(r, n), true)))));
  }

  private change(r: ResourceRow, delta: number): void {
    this.actions.changeResource(r.id, delta);
    this.window.show(`${r.label}: ${delta > 0 ? "dodato" : "oduzeto"} ${formatAmount(Math.abs(delta))}. Sačuvano.`);
  }

  private set(r: ResourceRow, total: number): void {
    this.actions.setResource(r.id, total);
    this.window.show(`${r.label}: postavljeno na ${formatAmount(total)}. Sačuvano.`);
  }

  private skip(hours: number): void {
    if (!this.window.attempt(() => this.actions.skipTime(hours * HOUR_MS))) return;
    this.refresh();
    this.window.show(`Vreme igre je pomereno za ${plural(hours, "sat", "sata", "sati")}.`);
  }

  private showNames(): void {
    const city = this.actions.city();
    this.userName.value = city.userName;
    this.cityName.value = city.cityName;
    this.picture = city.picture;
    this.pictureFile.value = "";
    this.showPicture();
    this.setUnsaved(false);
  }

  private saveNames(): void {
    if (!this.window.attempt(() => this.actions.saveNames(this.userName.value, this.cityName.value, this.picture))) return;
    this.showNames();
    this.window.show("Podaci igrača i grada su sačuvani.");
  }

  private setUnsaved(on: boolean): void {
    this.unsaved = on;
    this.save.disabled = !on;
    this.saveState.textContent = on ? "Izmene nisu sačuvane" : "Sačuvano";
    this.saveState.classList.toggle("unsaved", on);
  }

  private choosePicture(picture: string | null): void {
    this.picture = picture;
    this.showPicture();
    this.setUnsaved(true);
  }

  private showPicture(): void {
    this.preview.replaceChildren(this.picture ? el("img", { src: this.picture, alt: "Slika igrača" }) : "Bez slike");
    this.removePicture.disabled = !this.picture;
  }

  private loadPicture(): void {
    const file = this.pictureFile.files?.[0];
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type) || file.size > PICTURE_MAX_KB * 1024) {
      this.pictureFile.value = "";
      this.window.fail(`Izaberi PNG, JPEG, GIF ili WebP sliku do ${PICTURE_MAX_KB} KB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.choosePicture(String(reader.result));
    reader.onerror = () => this.window.fail("Slika nije mogla da se pročita. Izaberi drugu.");
    reader.readAsDataURL(file);
  }
}
