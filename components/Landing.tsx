import { Summary } from "./BriefView";
import SourceList from "./SourceList";
import UnsupportedClaims from "./UnsupportedClaims";
import { example } from "./example";

export const repository = "https://github.com/Mr-Suraj1/decidra";

const steps = [
  ["Ask a decision question", "Describe a technical choice and any constraints."],
  ["We search and collect sources", "Decidra searches the web and assigns each source a stable ID."],
  ["You get a cited brief", "Check citations [S1]–[S10] and see unsupported claims flagged."],
];

const metrics = [
  ["20/20", "Benchmark briefs generated"],
  ["100%", "Citation resolution (135/135)"],
  ["90%", "Sampled claims fully supported in human review (36/40)"],
  ["5/5", "Pairs judged faster to verify than a plain chatbot answer in human review"],
];

export default function Landing({ active, cite }: { active: string; cite: (id: string) => void }) {
  return (
    <>
      <section className="how">
        <h2>How it works</h2>
        <ol>
          {steps.map(([title, detail], i) => (
            <li key={title}>
              <span aria-hidden="true">{i + 1}</span>
              <div><h3>{title}</h3><p>{detail}</p></div>
            </li>
          ))}
        </ol>
      </section>
      <section className="sample">
        <p className="eyebrow">Example decision brief</p>
        <h2>{example.question}</h2>
        <div className="results">
          <article className="brief">
            <Summary brief={example} cite={cite} />
            <UnsupportedClaims claims={example.unsupportedClaims} />
          </article>
          <SourceList sources={example.sources} active={active} />
        </div>
      </section>
      <section className="metrics" aria-label="Benchmark results">
        <dl>
          {metrics.map(([number, label]) => (
            <div key={number}><dt>{label}</dt><dd>{number}</dd></div>
          ))}
        </dl>
        <p>Measured on a 20-question benchmark. Full methodology in the <a href={repository + "#evaluation"}>README</a>.</p>
      </section>
    </>
  );
}
