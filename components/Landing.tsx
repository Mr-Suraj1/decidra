"use client";

import Link from "next/link";
import Header, { GitHub, LandingLinks, repository } from "./Header";
import { Privacy } from "./QuestionForm";
import ProductDemo from "./ProductDemo";
import DecisionStory from "./DecisionStory";
import Icon from "./Icon";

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

export default function Landing({ pixel }: { pixel: string }) {
  return (
    <>
      <Header />
      <main className="landing">
        <div className="intro">
          <p className="eyebrow">Decision briefs for engineers</p>
          <h1>Make the call. Check the evidence.</h1>
          <p className="heroDescription">Ask a migration, library, or architecture question. Decidra searches current sources, builds a recommendation with citations, and flags the claims it cannot verify.</p>
          <div className="heroActions">
            <Link className="primary" href="/app" prefetch={false}>Start a decision <Icon name="arrow" /></Link>
            <a className="quietAction" href="#how-it-works">See how it works <Icon name="down" /></a>
          </div>
        </div>
        <ProductDemo />
        <DecisionStory />
        <section className="metrics" id="benchmark" tabIndex={-1} aria-label="Benchmark results">
          <dl>
            {metrics.map(([number, label]) => (
              <div key={number}><dt>{label}</dt><dd>{number}</dd></div>
            ))}
          </dl>
          <p>Measured on a 20-question benchmark. Full methodology in the <a href={repository + "#evaluation"}>README</a>.</p>
        </section>
        <section className="faq" id="faq" tabIndex={-1}>
          <h2>Frequently asked questions</h2>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<Icon name="plus" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      </main>
      <footer>
        <div className="containerInner">
          <strong>Make the call. Check the evidence.</strong>
          <Privacy footer={<><LandingLinks /><GitHub /></>} />
          <div className={`footerMark ${pixel}`} aria-hidden="true" onPointerMove={event => {
            if (event.pointerType !== "mouse") return;
            const el = event.currentTarget;
            const rect = el.getBoundingClientRect();
            el.style.setProperty("--x", `${event.clientX - rect.left}px`);
            el.style.setProperty("--y", `${event.clientY - rect.top}px`);
          }}>Decidra</div>
        </div>
      </footer>
    </>
  );
}
