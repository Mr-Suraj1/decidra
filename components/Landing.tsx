import { useState } from "react";
import Icon from "./Icon";
import { Summary } from "./BriefView";
import SourceList from "./SourceList";
import FlaggedClaims from "./UnsupportedClaims";
import { example } from "./example";

export const repository = "https://github.com/Mr-Suraj1/decidra";

const steps = [
  ["Ask a decision question", "Describe a technical choice and any constraints."],
  ["We search and collect sources", "Decidra searches the web and assigns each source a stable ID."],
  ["You get a cited brief", "Check citations [S1]–[S10] and see unsupported claims flagged."],
];

const questions = [
  ["How is this different from Perplexity or ChatGPT?",
    "Perplexity and ChatGPT answer a broad range of questions. Decidra focuses on one technical decision, with a recommendation, confidence level, risks and what would change the call. Each finding links to evidence, and unverified claims are flagged."],
  ["Where do the sources come from?",
    "Decidra searches the web for each question and can cite only the sources it collects, numbered [S1]–[S10]. Quality varies, so check the type badge and open the source to judge it for yourself."],
  ["Is it free?",
    "Yes. The public demo needs no account or API key. Rate limits apply, and the demo may be temporarily unavailable when free-tier quotas run out."],
];

const metrics = [
  ["20/20", "Benchmark briefs generated"],
  ["100%", "Citation resolution (135/135)"],
  ["90%", "Sampled claims fully supported in human review (36/40)"],
  ["5/5", "Pairs judged faster to verify than a plain chatbot answer in human review"],
];

export default function Landing({ active, cite }: { active: string; cite: (id: string) => void }) {
  const [preview, setPreview] = useState("");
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
            <Summary brief={example} cite={cite} preview={setPreview} />
            <FlaggedClaims brief={example} reviewed />
          </article>
          <SourceList sources={example.sources} active={active} preview={preview} />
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
      <section className="faq">
        <h2>Frequently asked questions</h2>
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}<Icon name="plus" /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </>
  );
}
