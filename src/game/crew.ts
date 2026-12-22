import { RulesNode } from "./definitions.js";

// The members of a club (crewMechanicsDefinition.xml). Friends could join for free; here each of them is hired for gold.
export interface CrewRules {
  jobTids: string[];
  workerTid: string;
  goldPrice: number;
}

export function parseCrews(root: RulesNode): Map<string, CrewRules> {
  return new Map((root._children ?? []).map((n) => [String(n.sku), {
    jobTids: String(n.jobs ?? "").split(",").filter(Boolean), workerTid: String(n.workerTID ?? ""), goldPrice: Math.trunc(Number(n.goldPrice)) || 0,
  }]));
}
