import type { DecisionBrief, Finding } from "../lib/research/models";
import UnsupportedClaims from "./UnsupportedClaims";
import Icon from "./Icon";

function download(markdown: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "decidra-brief.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BriefView({ brief, markdown, cite }: {
  brief: DecisionBrief; markdown: string; cite: (id: string) => void;
}) {
  function findings(items: Finding[]) {
    return <ul>{items.map(({ text, sourceIds }, index) => (
      <li key={index}>{text} {sourceIds.map(id => (
        <button className="badge citation" key={id} onClick={() => cite(id)}>[{id}]</button>
      ))}</li>
    ))}</ul>;
  }
  return (
    <article className="card brief">
      <h2>{brief.question}</h2>
      <section className="recommendation">
        <h3>Recommendation <span className="badge">{brief.confidence} confidence</span></h3>
        <p>{brief.recommendation}</p>
      </section>
      <h3>Key reasons</h3>{findings(brief.reasons)}
      <h3>Risks and trade-offs</h3>{findings(brief.risks)}
      <h3>What would change this recommendation</h3>
      <ul>{brief.changeConditions.map((text, i) => <li key={i}>{text}</li>)}</ul>
      <h3>Suggested next steps</h3>
      <ol>{brief.nextSteps.map((text, i) => <li key={i}>{text}</li>)}</ol>
      <UnsupportedClaims claims={brief.unsupportedClaims} />
      <button className="primary" onClick={() => download(markdown)}>
        <Icon name="download" /> Download Markdown
      </button>
    </article>
  );
}
