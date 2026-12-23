import { claimSummary } from "./exports";
import type { DecisionBrief } from "../lib/research/models";
import Icon from "./Icon";

export default function FlaggedClaims({ brief, reviewed }: {
  brief: Pick<DecisionBrief, "reasons" | "risks" | "unsupportedClaims">;
  reviewed: boolean;
}) {
  // Flagged findings are removed from the reasons and risks shown in the brief.
  const flags = brief.unsupportedClaims;
  const { complete, count, clear } = claimSummary(brief, reviewed);
  const state = flags.length ? "warning" : complete ? "clear" : "incomplete";

  return (
    <section className={`notice claims ${state}`}>
      <div className="row">
        <h3>{flags.length > 0 && <Icon name="risk" />}Flagged claims</h3>
        <span>{count}</span>
      </div>
      {flags.length > 0
        ? <ul>{flags.map((claim, index) => <li key={index}>{claim}</li>)}</ul>
        : complete && <p><Icon name="check" />{clear}</p>}
    </section>
  );
}
