// Unnamed text fields of a popup are the dollar signs of its background.
const BACKGROUND_TEXT = /^#\d+$/;
// Shows them under the layer `below`, cut off at the edge of the `background` layer as by the mask of the symbol.
export function addDollarBackground(p, text, background, below) {
    const fields = p.layout.text_fields.filter((f) => BACKGROUND_TEXT.test(f.path));
    for (const f of fields) {
        p.setText(f.path, text("TID_COIN_SYMBOL", "$"));
        p.textElement(f.path).style.opacity = String(f.alpha ?? 1);
    }
    const { x, y, w, h } = p.layout.layers[background];
    p.maskTexts(fields.map((f) => f.path), [x, y, w, h], below);
}
//# sourceMappingURL=dollarBackground.js.map