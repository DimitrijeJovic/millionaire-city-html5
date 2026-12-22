import { describeCity } from "./ProfilesTab.js";
import { button, el, note, plural, row, section } from "./elements.js";
const BACKUP_MAX_MB = 50;
const profileCount = (n) => plural(n, "profil", "profila", "profila");
export class BackupTab {
    constructor(actions, window) {
        this.actions = actions;
        this.window = window;
        this.file = el("input", { type: "file", accept: ".json,application/json", className: "trainer-file" });
        this.found = el("div", { className: "trainer-found" });
        this.all = button("", () => this.save("all"));
        this.file.addEventListener("change", () => void this.read());
        this.root = el("div", {}, section("Izvoz", note("Backup sadrži grad, resurse, misije, skladište, Manager usluge i podešavanja profila."), row(button("Izvezi aktivni profil", () => this.save("active"), "primary"), this.all)), section("Uvoz", note("Profili iz fajla se dodaju kao novi. Postojeći gradovi se ne menjaju."), row(el("label", { className: "trainer-button plain" }, "Izaberi backup fajl", this.file)), this.found));
    }
    open() {
        this.all.textContent = `Izvezi sve (${profileCount(this.actions.profiles().length)})`;
    }
    refresh() { }
    save(which) {
        this.window.attempt(() => {
            const { fileName, text } = this.actions.backup(which);
            download({ fileName, text });
            this.window.show(`Backup je napravljen: ${fileName}`);
        });
    }
    async read() {
        const file = this.file.files?.[0];
        this.file.value = "";
        this.found.replaceChildren();
        if (!file)
            return;
        if (file.size > BACKUP_MAX_MB * 1024 * 1024) {
            this.window.fail(`Fajl je veći od ${BACKUP_MAX_MB} MB, pa nije backup ove igre.`);
            return;
        }
        const text = await file.text().catch(() => "");
        this.window.attempt(() => {
            const profiles = this.actions.readBackup(text);
            this.found.replaceChildren(el("ul", { className: "trainer-profiles" }, ...profiles.map(({ backup, city }) => el("li", {}, el("div", { className: "trainer-profile-text" }, el("b", { textContent: backup.name }), el("div", { className: "trainer-profile-city", textContent: describeCity(city) }))))), row(button(`Uvezi ${profileCount(profiles.length)}`, () => this.restore(profiles.map((p) => p.backup)), "primary"), button("Odustani", () => this.found.replaceChildren())));
            this.window.show(`Fajl je ispravan. Pronađeno: ${profileCount(profiles.length)}.`);
        });
    }
    restore(profiles) {
        this.window.attempt(() => {
            const names = this.actions.restore(profiles);
            this.found.replaceChildren();
            this.open();
            this.window.show(`Uvezeno: ${names.join(", ")}. Otvori ih u tabu Profili.`);
        });
    }
}
function download({ fileName, text }) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = el("a", { href: url, download: fileName });
    link.click();
    // The browser reads the file after the click has been handled.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
//# sourceMappingURL=BackupTab.js.map