import { PlotType, plotRect } from "./expansions.js";
import { TILE } from "./geometry.js";
// Plots stand in five columns and five rows; the middle row is the one of the first plot of the player.
const FENCE_PREFIX = "fence_";
const PLOTS_PER_ROW = 5;
const CENTRAL_ROW = 2;
// The fences between the player's land and the plots that are not owned (Background.createExpansions). `names` lists the
// drawings: one for a plot, which stands until the plot is bought, or a joint, which stands until both of its plots are.
export function fencesOf(names, rules, plots) {
    const byIndex = new Map(rules.map((rule) => [rule.index, rule]));
    return names.flatMap((name) => {
        const indices = name.slice(FENCE_PREFIX.length).split("_").map(Number);
        const rule = byIndex.get(indices[0]);
        if (!rule || indices.every((i) => plots[i] === PlotType.Full))
            return [];
        const plot = plotRect(rule);
        const y = plot.y + (Math.floor(indices[0] / PLOTS_PER_ROW) > CENTRAL_ROW ? plot.h : 0);
        return [{ name, x: plot.x, y, tileX: Math.floor(plot.x / TILE), tileY: Math.floor(y / TILE) }];
    });
}
//# sourceMappingURL=fences.js.map