export function parseCrews(root) {
    return new Map((root._children ?? []).map((n) => [String(n.sku), {
            jobTids: String(n.jobs ?? "").split(",").filter(Boolean), workerTid: String(n.workerTID ?? ""), goldPrice: Math.trunc(Number(n.goldPrice)) || 0,
        }]));
}
//# sourceMappingURL=crew.js.map