import { useState } from "react";
import { limits, ResearchInputSchema, type ResearchInput } from "../lib/research/models";
import type { Keys } from "./KeySettings";
import Icon from "./Icon";

const examples = [
  ["stack", "Should we migrate from Next.js 14 to Next.js 15?"],
  ["compare", "LangChain vs LangGraph for a production agent?"],
  ["database", "Is Prisma ready for a high-traffic production app?"],
] as const;

type Props = {
  demo: boolean;
  limited: boolean;
  keys: Keys;
  changeKeys: (keys: Keys) => void;
  run: (input: ResearchInput) => void;
  error?: string;
  retry: boolean;
  running: boolean;
};

export default function QuestionForm({ demo, limited, keys, run, error, retry, running }: Props) {
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [options, setOptions] = useState("");
  const [expanded, setExpanded] = useState(false);
  const parsed = ResearchInputSchema.safeParse({
    question,
    context: context || undefined,
    options: options.trim() ? options.split(",") : undefined,
  });
  const invalid = (field: string) => parsed.error?.issues.some(issue => issue.path[0] === field);
  const shared = demo && keys.provider === "gemini" && !keys.modelKey && !keys.tavily;
  const ready = !limited && !running && parsed.success && (shared || keys.local || (!!keys.modelKey.trim() && !!keys.tavily.trim()));

  return (
    <>
      <form className="card composer" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        if (ready) run(parsed.data);
      }}>
        <div className="row">
          <label htmlFor="question">Decision question</label>
          <span className="counter">{question.length}/{limits.question}</span>
        </div>
        <textarea id="question" maxLength={limits.question} rows={2} required value={question}
          placeholder="What technical decision are you weighing?"
          onChange={event => setQuestion(event.target.value)} />
        {question && invalid("question") && <p role="alert">Enter a question of 1–{limits.question} characters.</p>}
        <button type="button" className="details textButton" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          <Icon name={expanded ? "down" : "plus"} /> Context and options <span>Optional</span>
        </button>
        <div hidden={!expanded}>
          <label>Context
            <textarea rows={2} maxLength={limits.context} value={context} placeholder="Your stack, deadline or constraints"
              onChange={event => setContext(event.target.value)} />
          </label>
          <span className="counter">{context.length}/{limits.context}</span>
          <label>Options to compare
            <input maxLength={limits.options * limits.option + (limits.options - 1) * 2} value={options} placeholder="Option A, Option B"
              onChange={event => setOptions(event.target.value)} />
          </label>
          <span className="counter">{options ? options.split(",").length : 0}/{limits.options} options · {limits.option} characters each</span>
        </div>
        {invalid("context") && <p role="alert">Keep context within {limits.context} characters.</p>}
        {invalid("options") && <p role="alert">Enter up to {limits.options} comma-separated options, each 1–{limits.option} characters.</p>}
      <p className="hint mt-3">Tavily receives your question and options for search. {keys.provider === "gemini" ? "Gemini" : "OpenAI"} receives the question, context, options and source snippets for writing and review. {keys.provider === "gemini" && "Google may use free-tier prompts and responses to improve its products. Avoid private material."}</p>
        {error && <p id="outcome" tabIndex={-1} role="alert">{error}</p>}
        <div className="row actions">
          <span className="hint">{!ready && !limited && (shared || keys.local ? "Question required" : "Service unavailable")}</span>
          <button className="primary" disabled={!ready}>
            {retry ? "Retry" : "Generate decision brief"} <Icon name="arrow" />
          </button>
        </div>
      </form>
      {!retry && <section className="examples">
        <h2>Try an example</h2>
        {examples.map(([icon, text]) => (
          <button type="button" key={text} onClick={() => {
            setQuestion(text);
            document.getElementById("question")?.focus();
          }}><Icon name={icon} />{text}<Icon name="link" /></button>
        ))}
      </section>}
    </>
  );
}
