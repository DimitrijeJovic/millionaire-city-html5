import { PROFILE_NAME_MAX } from "../../game/localProfile.js";
import { button, el, field, formatAmount, note, onEnterAndEscape, row, section } from "./elements.js";
const STARTS = [
    { id: "new", title: "Novi grad od nule", text: "Počinje tutorijalom." },
    { id: "copy", title: "Kopija trenutnog profila", text: "Isti grad, novac i podešavanja." },
];
export function describeCity(city) {
    if (!city)
        return "Grad još nije otvoren";
    return `${city.cityName || "Grad bez imena"} · nivo ${city.level} · $${formatAmount(city.coins)} · zlato ${formatAmount(city.cash)}`;
}
export class ProfilesTab {
    constructor(actions, window) {
        this.actions = actions;
        this.window = window;
        this.list = el("ul", { className: "trainer-profiles" });
        this.name = el("input", { type: "text", maxLength: PROFILE_NAME_MAX, id: "trainer-new-name", autocomplete: "off" });
        this.activeCity = null;
        this.start = "new";
        const choices = STARTS.map(({ id, title, text }) => {
            const radio = el("input", { type: "radio", name: "trainer-start", checked: id === this.start });
            radio.addEventListener("change", () => (this.start = id));
            return el("label", { className: "trainer-choice" }, radio, el("span", {}, el("b", { textContent: title }), el("small", { textContent: text })));
        });
        const create = () => this.create();
        onEnterAndEscape(this.name, create, () => (this.name.value = ""));
        this.root = el("div", {}, section("Moji profili", this.list, note("Svaki profil ima svoj grad i podešavanja. Aktivan profil može da se obriše tek kada se otvori drugi.")), section("Novi profil", field("Ime profila", this.name), el("fieldset", { className: "trainer-choices" }, el("legend", { textContent: "Početak" }), ...choices), row(button("Napravi i otvori", create, "primary"))));
    }
    open() {
        this.list.replaceChildren(...this.actions.profiles().map((p) => this.profileRow(p)));
    }
    refresh() {
        if (this.activeCity)
            this.activeCity.textContent = describeCity(this.actions.city());
    }
    create() {
        this.goTo(() => {
            if (this.start === "copy")
                this.actions.copyProfile(this.name.value);
            else
                this.actions.createProfile(this.name.value);
        });
    }
    goTo(openCity) {
        if (this.window.attempt(openCity))
            this.window.close();
    }
    profileRow(profile) {
        const city = el("div", { className: "trainer-profile-city", textContent: describeCity(profile.city) });
        if (profile.active)
            this.activeCity = city;
        const item = el("li", { className: profile.active ? "active" : "" });
        const name = el("b", { textContent: profile.name });
        const rename = button("Preimenuj", () => this.askName(item, profile));
        const badge = el("span", { className: "trainer-badge", textContent: "Aktivan" });
        const buttons = profile.active ? [rename] : [
            button("Otvori", () => this.goTo(() => this.actions.openProfile(profile.id)), "primary"), rename,
            button("Obriši", () => this.askDeletion(item, profile)),
        ];
        for (const b of buttons)
            b.setAttribute("aria-label", `${b.textContent} profil ${profile.name}`);
        item.append(el("div", { className: "trainer-profile-text" }, el("div", {}, name, ...(profile.active ? [badge] : [])), city), row(...buttons));
        return item;
    }
    askName(item, profile) {
        const input = el("input", { type: "text", maxLength: PROFILE_NAME_MAX, value: profile.name });
        const save = () => {
            if (!this.window.attempt(() => this.actions.renameProfile(profile.id, input.value)))
                return;
            this.window.show("Ime profila je promenjeno.");
            this.open();
        };
        this.ask(item, field("Novo ime profila", input), button("Sačuvaj ime", save, "primary"), save);
        input.select();
    }
    askDeletion(item, profile) {
        const text = el("p", { textContent: `Obrisati profil „${profile.name}“ i ceo njegov grad? Ovo ne može da se poništi.` });
        const remove = () => {
            if (!this.window.attempt(() => this.actions.deleteProfile(profile.id)))
                return;
            this.window.show(`Profil „${profile.name}“ je obrisan.`);
            this.open();
        };
        this.ask(item, text, button("Obriši zauvek", remove, "danger"), null);
    }
    // Replaces the row of a profile by a question about it.
    ask(item, question, confirm, enter) {
        const cancel = () => this.open();
        const cancelButton = button("Odustani", cancel);
        const form = el("div", { className: "trainer-question" }, question, row(confirm, cancelButton));
        onEnterAndEscape(form, enter ?? cancel, cancel);
        item.replaceChildren(form);
        (form.querySelector("input") ?? cancelButton).focus();
    }
}
//# sourceMappingURL=ProfilesTab.js.map