// TipBox: text on a yellow rounded box; HudOwner shows it beside a HUD icon. The colours live in game.css (.tip-box).
const OFFSET_Y = 25;

export class TipBox {
  private readonly el = document.createElement("div");

  constructor(host: HTMLElement) {
    this.el.className = "tip-box";
    this.el.hidden = true;
    host.append(this.el);
  }

  // HudOwner.setTipService and adjustTipPosition: right of the icon, moved back inside the stage.
  show(text: string, icon: DOMRect): void {
    this.el.textContent = text;
    this.el.hidden = false;
    this.el.style.left = `${tipLeft(icon.right, this.el.offsetWidth, window.innerWidth)}px`;
    this.el.style.top = `${icon.top + OFFSET_Y}px`;
  }

  hide(): void {
    this.el.hidden = true;
  }
}

export function tipLeft(x: number, width: number, stageWidth: number): number {
  return Math.max(0, Math.min(x, stageWidth - width));
}
