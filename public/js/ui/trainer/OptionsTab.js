import { button, el, note, section } from "./elements.js";
const SHOP = [
    { id: "expiredOffers", title: "Istekle ponude u prodavnici", text: "Predmeti ograničenog trajanja mogu da se kupe, kao u staroj lokalnoj verziji." },
    { id: "club", title: "Country Club", text: "Prvi u kartici Houses, od nivoa 3. Grad može da ima jedan klub, a tri člana se zapošljavaju za po 2 zlatne poluge." },
];
const REWARDS = [
    { id: "birthdayRewards", title: "Daily Bonus, rođendanske nagrade", text: "Osam nagrada iz rođendanske nedelje, po jedna dnevno. Posle osme se vraćaju obične." },
];
const EFFECTS = [
    { id: "enhancedEffects", title: "Enhanced SFX & Animacije", text: "Dodatni zvukovi i animacije. Isključeno znači samo originalne." },
    { id: "snow", title: "Sneg", text: "Pada iznad grada dva sata, pa prestaje na dva sata. Počinje u 0, 4, 8, 12, 16 i 20 h." },
];
export class OptionsTab {
    constructor(actions, window) {
        this.actions = actions;
        this.window = window;
        this.switches = new Map();
        this.boxes = el("ul", { className: "trainer-gifts" });
        this.decorations = el("div", { className: "trainer-decorations" });
        this.root = el("div", {}, section("Prodavnica", ...SHOP.map((o) => this.optionRow(o))), section("Nagrade", ...REWARDS.map((o) => this.optionRow(o))), section("Zvuk i animacije", ...EFFECTS.map((o) => this.optionRow(o))), note("Opcije se pamte posebno za svaki profil."), section("Pokloni za skladište", note("Čekaju u igri, pod Storage. Kutije se tamo otvaraju, a dekoracije postavljaju."), this.boxes, el("h4", { textContent: "Dekoracije" }), this.decorations));
    }
    open() {
        for (const [id, input] of this.switches)
            input.checked = this.actions.preferences.options[id];
        this.showGifts();
    }
    refresh() {
        this.showGifts();
    }
    optionRow({ id, title, text }) {
        const input = el("input", { type: "checkbox", className: "trainer-switch" });
        input.setAttribute("role", "switch");
        input.addEventListener("change", () => {
            if (this.window.attempt(() => this.actions.setOption(id, input.checked)))
                this.window.show(`${title}: ${input.checked ? "uključeno" : "isključeno"}.`);
            this.open();
        });
        this.switches.set(id, input);
        return el("label", { className: "trainer-option" }, el("span", {}, el("b", { textContent: title }), el("small", { textContent: text })), input);
    }
    showGifts() {
        const focused = this.root.querySelector("[data-gift]:focus")?.dataset.gift;
        const gifts = this.actions.gifts();
        this.boxes.replaceChildren(...gifts.filter((g) => g.kind !== "item").map((g) => {
            const add = button("Dodaj", () => this.add(g));
            this.prepare(add, g);
            return el("li", {}, this.picture(g), el("span", {}, el("b", { textContent: g.name }), el("small", { textContent: this.amount(g) })), add);
        }));
        this.decorations.replaceChildren(...gifts.filter((g) => g.kind === "item").map((g) => {
            const add = el("button", { type: "button", className: "trainer-decoration", title: `${g.name}, ${this.amount(g)}` }, this.picture(g), el("small", { textContent: `${g.stored}/${g.maxAmount}` }));
            add.addEventListener("click", () => this.add(g));
            this.prepare(add, g);
            return add;
        }));
        if (focused)
            this.root.querySelector(`[data-gift="${focused}"]`)?.focus();
    }
    prepare(add, gift) {
        add.dataset.gift = gift.sku;
        add.disabled = gift.stored >= gift.maxAmount;
        add.setAttribute("aria-label", `Dodaj ${gift.name}, ${this.amount(gift)}`);
    }
    amount(gift) {
        return `u skladištu ${gift.stored} od najviše ${gift.maxAmount}`;
    }
    picture({ icon }) {
        const frame = el("span", { className: "trainer-gift-picture" });
        if (!icon)
            return frame;
        const image = el("span", {});
        Object.assign(image.style, icon);
        const scale = Math.min(1, 56 / parseFloat(String(icon.width)), 48 / parseFloat(String(icon.height)));
        image.style.transform = `translate(-50%, -50%) scale(${scale})`;
        frame.append(image);
        return frame;
    }
    add(gift) {
        if (this.actions.addGift(gift.sku))
            this.window.show(`${gift.name}: dodato u skladište.`);
        else
            this.window.fail(`${gift.name}: skladište već ima najviše dozvoljenih.`);
        this.showGifts();
    }
}
//# sourceMappingURL=OptionsTab.js.map