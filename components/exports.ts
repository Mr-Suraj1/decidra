import type { DecisionBrief, Finding } from "../lib/research/models";

function cited(item: Finding) {
  return [item.text, ...item.sourceIds.map(id => `[${id}]`)].join(" ");
}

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

export function sections(brief: DecisionBrief, reviewed: boolean) {
  const { count, clear } = claimSummary(brief, reviewed);
  return [
    { heading: "Recommendation", text: brief.recommendation, items: [`Confidence: ${brief.confidence}`] },
    { heading: "Key reasons", items: brief.reasons.map(cited) },
    { heading: "Risks and trade-offs", items: brief.risks.map(cited) },
    { heading: "What would change this", items: brief.changeConditions },
    { heading: "Suggested next steps", items: brief.nextSteps },
    { heading: "Flagged claims", text: count, items: clear ? [clear] : brief.unsupportedClaims },
  ];
}

export function sourceLink(url: string) {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Invalid source link");
  return parsed.href;
}
