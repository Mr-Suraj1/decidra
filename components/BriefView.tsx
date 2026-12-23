import Download from "./Download";
import type { DecisionBrief, Finding } from "../lib/research/models";
import FlaggedClaims from "./UnsupportedClaims";
import Icon from "./Icon";

function Summary({ brief, cite }: {
  brief: Pick<DecisionBrief, "recommendation" | "confidence" | "reasons" | "risks">;
  cite: (id: string) => void;
}) {
  function findings(items: Finding[], icon: "check" | "risk") {
    return <ul className="findings">{items.map(({ text, sourceIds }, index) => (
      <li key={index}><Icon name={icon} /><div>{text} {sourceIds.map(id => (
        <button className="badge citation" key={id} onClick={() => cite(id)}>[{id}]</button>
      ))}</div></li>
    ))}</ul>;
  }
  return (
    <>
      <section className="recommendation">
        <h3>Recommendation <span className="badge">{brief.confidence} confidence</span></h3>
        <p>{brief.recommendation}</p>
      </section>
      <h3>Key reasons</h3>{findings(brief.reasons, "check")}
      <h3>Risks and trade-offs</h3>{findings(brief.risks, "risk")}
    </>
  );
}

export default function BriefView({ brief, markdown, cite, reviewed }: {
  brief: DecisionBrief; markdown: string; cite: (id: string) => void;
  reviewed: boolean;
}) {
  return (
    <article className="brief">
      <Summary brief={brief} cite={cite} />
      <h3>What would change this</h3>
      <ul>{brief.changeConditions.map((text, i) => <li key={i}>{text}</li>)}</ul>
      <h3>Suggested next steps</h3>
      <ol>{brief.nextSteps.map((text, i) => <li key={i}>{text}</li>)}</ol>
      <FlaggedClaims brief={brief} reviewed={reviewed} />
      <Download brief={brief} markdown={markdown} reviewed={reviewed} />
    </article>
  );
}
