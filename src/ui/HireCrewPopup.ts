import { CrewRules } from "../game/crew.js";
import { closePopup } from "./CityPopups.js";
import { IconStyle } from "./collectibleArt.js";
import { SwfPanel } from "./SwfPanel.js";
import { ExtrasArt } from "./extraPopups.js";

export interface ScalableWindow {
  file: string;
  // Layout size of the whole picture.
  size: [number, number];
  // The parts that keep their size: top, right, bottom, left, in pixels of the picture.
  edges: [number, number, number, number];
  art_scale: number;
}

export interface CrewWindowArt extends ExtrasArt {
  frame: ScalableWindow;
  frameUrl: string;
  clubIcon: IconStyle;
}

export interface CrewWindowActions {
  hire(places: "all" | number): void;
  complete(): void;
}

// PopupHireCrew.MARGIN and ITEMS_PER_ROW.
const MARGIN = 10;
const ITEMS_PER_ROW = 4;
const TITLE_SIZE = 32;
const DESCRIPTION_SIZE = 14;
const BUTTON_FRAMES = [1, 2, 3];

function element(className: string, style: Partial<CSSStyleDeclaration>, text = ""): HTMLDivElement {
  const e = document.createElement("div");
  e.className = className;
  e.textContent = text;
  Object.assign(e.style, style);
  return e;
}

const px = (n: number) => `${n}px`;

// A button of the common library, whose Up, Over and Down states are separate symbols. It is centred on its own origin.
function libraryButton(art: ExtrasArt, symbol: string, label: string | null, onClick: () => void): HTMLElement {
  const states = BUTTON_FRAMES.map((n) => {
    const p = new SwfPanel(art.layouts[`${symbol}_${n}`], art.ui);
    if (label !== null) p.setText("ButtonText/Caption", label, true);
    Object.assign(p.root.style, { left: px(p.minX), top: px(p.minY), pointerEvents: "none" });
    return p;
  });
  const [x0, y0, x1, y1] = states[0].extent;
  const root = element("library-button", {});
  const target = element("swf-button", { position: "absolute", left: px(x0), top: px(y0), width: px(x1 - x0), height: px(y1 - y0) });
  const show = (state: number) => states.forEach((p, i) => (p.root.hidden = i !== state));
  target.addEventListener("pointerenter", () => show(1));
  target.addEventListener("pointerleave", () => show(0));
  target.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    show(2);
  });
  target.addEventListener("pointerup", (e) => {
    e.stopPropagation();
    show(1);
    onClick();
  });
  show(0);
  root.append(...states.map((p) => p.root), target);
  return root;
}

function placed(e: HTMLElement, x: number, y: number): HTMLElement {
  Object.assign(e.style, { left: px(x), top: px(y) });
  return e;
}

// PopupHireCrew on the window that grows with its content (PopupStandard).
export function showHireCrewPopup(host: HTMLElement, art: CrewWindowArt, title: string, crew: CrewRules, taken: readonly number[], actions: CrewWindowActions): void {
  const { layouts, ui, text, frame } = art;
  const base = layouts.popup_standard.bounds;
  const isComplete = taken.length >= crew.jobTids.length;
  const boxes = crew.jobTids.map((tid, place) => crewBox(art, crew, text(tid, ""), taken.includes(place), () => actions.hire(place)));
  const [bx0, by0, bx1, by1] = boxes[0].extent;
  const [boxW, boxH] = [bx1 - bx0, by1 - by0];
  const contentW = Math.min(boxes.length, ITEMS_PER_ROW) * (boxW + MARGIN);
  const root = element("crew-window", {});
  const description = element("crew-description", { width: px(contentW), fontSize: px(DESCRIPTION_SIZE) },
    text(isComplete ? "TID_CREW_01_HIRE_ACHIEVED" : "TID_CREW_01_HIRE_DESCRIPTION", "").replace(/\uFFFD([^\uFFFD]*)\uFFFD/g, "\u201C$1\u201D"));
  root.append(description);
  host.replaceChildren(root);
  host.hidden = false;
  const descriptionH = description.offsetHeight;
  const rows = Math.ceil(boxes.length / ITEMS_PER_ROW);
  const contentH = descriptionH + rows * (boxH + MARGIN);
  const [frameX, frameY, frameW, frameH] = base.popup_base!;
  const [bodyX, bodyY, bodyW, bodyH] = base.body!;
  const growX = Math.max(0, contentW + 2 * MARGIN - bodyW), growY = Math.max(0, contentH + 2 * MARGIN - bodyH);
  const [w, h] = [frameW + growX, frameH + growY];
  Object.assign(root.style, { width: px(w), height: px(h), left: px(-w / 2), top: px(-h / 2) });
  // Parts keep their distance from the edge or the middle that they belong to.
  const fromLeft = (x: number) => x - frameX, fromTop = (y: number) => y - frameY;
  const fromRight = (x: number) => w - (frameX + frameW - x), fromBottom = (y: number) => h - (frameY + frameH - y);
  const fromMiddle = (x: number) => w / 2 + x - (frameX + frameW / 2);
  const widths = frame.edges.map((edge) => px(edge / frame.art_scale)).join(" ");
  root.prepend(element("crew-frame", { borderImage: `url("${art.frameUrl}") ${frame.edges.join(" ")} fill / ${widths} stretch` }));
  const contentX = fromLeft(bodyX) + (bodyW + growX - contentW) / 2, contentY = fromTop(bodyY) + (bodyH + growY - contentH) / 2;
  placed(description, contentX, contentY);
  boxes.forEach((box, i) => {
    const x = contentX + MARGIN / 2 + (boxW + MARGIN) * (i % ITEMS_PER_ROW) - bx0;
    const y = contentY + descriptionH + MARGIN / 2 + (boxH + MARGIN) * Math.floor(i / ITEMS_PER_ROW) - by0;
    root.append(placed(box.root, x + box.minX, y + box.minY));
  });
  const [, headerY, headerW, headerH] = base.header!;
  const caption = new SwfPanel(layouts.popup_standard_title, ui).textElement("caption")!;
  caption.textContent = title;
  Object.assign(caption.style, { left: px(w / 2 - (headerW + growX) / 2), top: px(fromTop(headerY)), width: px(headerW + growX), height: px(headerH),
    lineHeight: px(headerH), fontSize: px(TITLE_SIZE), textAlign: "center" });
  root.append(caption);
  const decoration = new SwfPanel({ ...layouts.popup_standard, order: ["decoration"] }, ui);
  const clip = layouts.popup_standard.layers.decoration;
  root.append(placed(decoration.root, fromMiddle(clip.x) - (clip.x - decoration.minX), fromTop(clip.y) - (clip.y - decoration.minY)));
  const iconAt = base.icon!;
  const icon = element("shop-icon", art.clubIcon);
  root.append(placed(icon, fromLeft(iconAt[0]) - parseFloat(String(art.clubIcon.width)) / 3, fromTop(iconAt[1]) - parseFloat(String(art.clubIcon.height)) / 3));
  const closeAt = base.button_close!;
  root.append(placed(libraryButton(art, "button_close", null, () => closePopup(host)), fromRight(closeAt[0] + closeAt[2] / 2), fromTop(closeAt[1] + closeAt[3] / 2)));
  const footer = base.buttons_footer!;
  const button = isComplete ? libraryButton(art, "button_possitive", text("TID_COMPLETE", "Complete"), actions.complete)
    : libraryButton(art, "button_gold_icon", String((crew.jobTids.length - taken.length) * crew.goldPrice), () => actions.hire("all"));
  root.append(placed(button, w / 2, fromBottom(footer[1] + footer[3] / 2)));
}

// CrewItemContent: a job with the member who does it, or with the price of one.
function crewBox(art: ExtrasArt, crew: CrewRules, job: string, isTaken: boolean, hire: () => void): SwfPanel {
  const L = art.layouts.crew_box;
  const p = new SwfPanel(L, art.ui, new Set(["avatar", "footer"]));
  p.setText("caption", job, true);
  const face = new SwfPanel(art.layouts[isTaken ? "profesional" : "crew_silhouette"], art.ui);
  const [, , w, h] = L.bounds.avatar!;
  const [x0, y0, x1, y1] = face.extent;
  p.insert(face, L.origins!.avatar);
  Object.assign(face.root.style, { transformOrigin: `${-face.minX}px ${-face.minY}px`, transform: `scale(${w / (x1 - x0)}, ${h / (y1 - y0)})` });
  if (isTaken) p.setText("friend_name", art.text(crew.workerTid, ""), true);
  else {
    const [x, y] = L.origins!.footer;
    p.root.append(placed(libraryButton(art, "button_gold_icon", String(crew.goldPrice), hire), x - p.minX, y - p.minY));
  }
  return p;
}
