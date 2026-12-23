import { useState } from "react";
import { limits, ResearchInputSchema, type ResearchInput } from "../lib/research/models";
import Icon from "./Icon";

const examples = [
  ["stack", "Next.js 14 to 15 migration?", "Should we migrate from Next.js 14 to Next.js 15?"],
  ["compare", "LangChain vs LangGraph?", "LangChain vs LangGraph for a production agent?"],
  ["database", "PostgreSQL with pgvector or a separate vector store?", "Should a small SaaS use PostgreSQL with pgvector instead of a separate vector store?"],
] as const;

export function Privacy() {
  return (
    <p className="hint privacy"><Icon name="verify" /><span>Tavily receives your question and options. Gemini receives these, your context and source snippets.
        Google may use free-tier prompts and responses to improve its products. Avoid private material.</span></p>
  );
}

type Props = {
  initialQuestion?: string;
  demo: boolean;
  limited: boolean;
  run: (input: ResearchInput) => void;
  error?: string;
  retry: boolean;
  locked: boolean;
};

export default function QuestionForm({ initialQuestion = "", demo, limited, run, error, retry, locked }: Props) {
  const [question, setQuestion] = useState(initialQuestion);
  const [context, setContext] = useState("");
  const [options, setOptions] = useState("");
  const [expanded, setExpanded] = useState(false);
  const parsed = ResearchInputSchema.safeParse({
    question,
    context: context || undefined,
    options: options.trim() ? options.split(",") : undefined,
  });
  const invalid = (field: string) => parsed.error?.issues.some(issue => issue.path[0] === field);
  const ready = demo && !limited && !locked && parsed.success;

  return (
    <>
      <form className="composer" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        if (ready) run(parsed.data);
      }}>
        <fieldset disabled={locked}>
          <label className="sr-only" htmlFor="question">Decision question</label>
          <textarea id="question" autoFocus={!!initialQuestion} maxLength={limits.question} rows={2} required value={question}
            placeholder="Ask a technical decision question..."
            onChange={event => setQuestion(event.target.value)} />
          {question && invalid("question") && <p role="alert">Enter a question of 1–{limits.question} characters.</p>}
          <div className="row">
            <button type="button" className="details" aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}>
              <Icon name={expanded ? "down" : "plus"} /> Add context (optional)
            </button>
            <span className="counter">{question.length}/{limits.question}</span>
          </div>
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

          {error && <p id="outcome" tabIndex={-1} role="alert">{error}</p>}
          {!demo && !limited && <span className="hint">Service unavailable</span>}
          <div className="row actions">
            {!retry && (
              <div className="examples" role="group" aria-label="Example questions">
                {examples.map(([icon, label, text]) => (
                  <button type="button" key={text} title={text} onClick={() => {
                    setQuestion(text);
                    document.getElementById("question")?.focus();
                  }}><Icon name={icon} />{label}</button>
                ))}
              </div>
            )}
            <button className="primary" disabled={!ready}>
              {retry ? "Retry" : "Generate brief"} <Icon name="arrow" />
            </button>
          </div>
        </fieldset>
      </form>
      <Privacy />
    </>
  );
}
