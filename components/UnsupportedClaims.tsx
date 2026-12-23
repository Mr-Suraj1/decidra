import type { DecisionBrief } from "../lib/research/models";
import Icon from "./Icon";

export default function FlaggedClaims({ brief, reviewed }: {
  brief: Pick<DecisionBrief, "reasons" | "risks" | "unsupportedClaims">;
  reviewed: boolean;
}) {
  // Flagged findings are removed from the reasons and risks shown in the brief.
  const flags = brief.unsupportedClaims;
  const total = brief.reasons.length + brief.risks.length + flags.length;
  const complete = reviewed && total > 0;
  const state = flags.length ? "warning" : complete ? "clear" : "incomplete";

  return (
    <section className={`notice claims ${state}`}>
      <div className="row">
        <h3>Flagged claims</h3>
        <span>{complete ? `${total} claim${total === 1 ? "" : "s"} checked` : "Review incomplete"} · {flags.length} flagged</span>
      </div>
      {flags.length > 0
        ? <ul>{flags.map((claim, index) => <li key={index}>{claim}</li>)}</ul>
        : complete && <p><Icon name="check" />All claims checked against their sources — nothing flagged.</p>}
    </section>
  );
}
