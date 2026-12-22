export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export type ButtonLook = "primary" | "plain" | "danger";

export function button(text: string, onClick: () => void, look: ButtonLook = "plain"): HTMLButtonElement {
  const b = el("button", { type: "button", className: `trainer-button ${look}`, textContent: text });
  b.addEventListener("click", onClick);
  return b;
}

export function field(label: string, control: HTMLElement): HTMLLabelElement {
  return el("label", { className: "trainer-field" }, el("span", { textContent: label }), control);
}

export function section(title: string, ...content: Array<Node | string>): HTMLElement {
  return el("section", { className: "trainer-section" }, el("h3", { textContent: title }), ...content);
}

export function note(text: string): HTMLParagraphElement {
  return el("p", { className: "trainer-note", textContent: text });
}

export function row(...content: Array<Node | string>): HTMLDivElement {
  return el("div", { className: "trainer-row" }, ...content);
}

// Runs the first action on Enter and the second on Escape, which then does not close the whole panel.
export function onEnterAndEscape(target: HTMLElement, enter: () => void, escape: () => void): void {
  target.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    e.stopPropagation();
    (e.key === "Enter" ? enter : escape)();
  });
}

const NUMBER = new Intl.NumberFormat("sr-Latn-RS");

export function formatAmount(n: number): string {
  return NUMBER.format(Math.trunc(n));
}

// The form of a noun that Serbian uses after a number: 1 grad, 2 grada, 5 gradova.
export function plural(n: number, one: string, few: string, many: string): string {
  const tens = n % 100, units = n % 10;
  const form = tens > 10 && tens < 20 ? many : units === 1 ? one : units > 1 && units < 5 ? few : many;
  return `${formatAmount(n)} ${form}`;
}
