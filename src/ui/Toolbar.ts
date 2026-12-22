import { PanelLayout, SwfPanel, UiFrames } from "./SwfPanel.js";

export type Tool = "select" | "terrain" | "build" | "road" | "demolish" | "storage";
export type ToolbarAction = "multifunction" | "invest" | "home";

// tool_panel buttons the client uses; their positions are the original ones (stage bottom = 594).
const BUTTONS: Record<string, Tool> = {
  SelectButton: "select", BuyButton: "terrain", BuildButton: "build", RoadButton: "road", DemolitionButton: "demolish",
  VaultButton: "storage",
};
// ToolsBar: SpecialButton is the multifunction button (move, money collector and contract signator services) and
// InvestButton opens the investments. Both depend on the original server, so they only report that.
const ACTIONS: Record<string, ToolbarAction> = { SpecialButton: "multifunction", InvestButton: "invest" };
// Visitor role (ToolsBar for ROLE_VISITOR): Select, Go Home and the upgrade counter (UpgradeButton, the remaining
// upgrades of this city).
const VISITOR_BUTTONS: Record<string, Tool> = { SelectButton: "select" };
const VISITOR_ACTIONS: Record<string, ToolbarAction> = { GohomeButton: "home" };
const VISITOR_INFO = ["UpgradeButton"];

export class Toolbar {
  private panel: SwfPanel;
  private current: Tool = "select";

  constructor(host: HTMLElement, layout: PanelLayout, ui: UiFrames, freeLabel: string, private readonly onTool: (t: Tool) => void,
    onAction: (a: ToolbarAction) => void, private readonly visitor = false) {
    const buttons = visitor ? VISITOR_BUTTONS : BUTTONS;
    const actions = visitor ? VISITOR_ACTIONS : ACTIONS;
    const centred = [...Object.keys(buttons), ...Object.keys(actions)].filter((n) => layout.layers[n]);
    const shown = [...centred, ...(visitor ? VISITOR_INFO : [])].filter((n) => layout.layers[n]);
    const skip = new Set(layout.order.filter((n) => !n.includes("@") && !shown.includes(n)));
    this.panel = new SwfPanel(layout, ui, skip);
    for (const [name, tool] of Object.entries(buttons)) this.panel.makeButton(name, () => this.onTool(tool));
    for (const [name, action] of Object.entries(actions)) this.panel.makeButton(name, () => onAction(action));
    for (const f of layout.text_fields) if (f.layer === "RoadButton") this.panel.setText(f.path, freeLabel, true);
    const root = this.panel.root;
    root.classList.add("toolbar");
    // ToolsBar.resize: x = (stageWidth - width) / 2 with the width of the visible buttons, y = stageHeight.
    const left = Math.min(...centred.map((n) => layout.layers[n].x));
    const right = Math.max(...centred.map((n) => layout.layers[n].x + layout.layers[n].w));
    root.style.left = `calc(50% - ${(right - left) / 2 + left - this.panel.minX}px)`;
    root.style.top = `calc(100% + ${this.panel.minY}px)`;
    host.append(root);
    this.select("select");
  }

  select(tool: Tool): void {
    this.current = tool;
    for (const [name, t] of Object.entries(this.visitor ? VISITOR_BUTTONS : BUTTONS)) this.panel.setSelected(name, t === tool);
  }

  // Puts a panel on the tool bar; the bars over a button (MultifunctionBar, VaultBar) share its registration point.
  attach(child: SwfPanel, at: [number, number] = [0, 0]): void {
    this.panel.placeChild(child, at);
    this.panel.root.append(child.root);
  }

  // Centre of the vault button on the page, where kept gifts fly to.
  vaultPosition(): { x: number; y: number } {
    const r = this.panel.layer("VaultButton")?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight };
  }

  // ToolsBar.disableButton for every button that is not in `tools`; null enables all of them.
  setEnabled(tools: readonly Tool[] | null): void {
    const allowed = (tool?: Tool) => tools === null || (tool !== undefined && tools.includes(tool));
    for (const [name, tool] of Object.entries(BUTTONS)) this.panel.layer(name)?.classList.toggle("tool-disabled", !allowed(tool));
    for (const name of Object.keys(ACTIONS)) this.panel.layer(name)?.classList.toggle("tool-disabled", !allowed());
  }

  button(tool: Tool): HTMLElement | null {
    const name = Object.keys(BUTTONS).find((n) => BUTTONS[n] === tool);
    return (name && this.panel.layer(name)) || null;
  }

  // UpgradeButton caption: upgrades left today in this city.
  setUpgradesLeft(n: number): void {
    this.panel.setText("UpgradeButton/ButtonText/Caption", String(n), true);
  }

  get tool(): Tool {
    return this.current;
  }
}
