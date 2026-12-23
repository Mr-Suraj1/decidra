import type { DecisionBrief } from "../lib/research/models";

export function claimSummary(brief: Pick<DecisionBrief, "reasons" | "risks" | "unsupportedClaims">, reviewed: boolean) {
  const flagged = brief.unsupportedClaims.length;
  const total = brief.reasons.length + brief.risks.length + flagged;
  const complete = reviewed && total > 0;
  return {
    complete,
    count: `${complete ? total + (total === 1 ? " claim" : " claims") + " checked" : "Review incomplete"} · ${flagged} flagged`,
    clear: complete && !flagged ? "All claims checked against their sources — nothing flagged." : "",
  };
}
