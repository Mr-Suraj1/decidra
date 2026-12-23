import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { limits, ResearchInputSchema, type ResearchInput, type DecisionBrief } from "../lib/research/models";
import Icon from "./Icon";

const examples = [
  ["stack", "Next.js 14 to 15 migration?", "Should we migrate from Next.js 14 to Next.js 15?"],
  ["compare", "LangChain vs LangGraph?", "LangChain vs LangGraph for a production agent?"],
  ["database", "PostgreSQL with pgvector or a separate vector store?", "Should a small SaaS use PostgreSQL with pgvector instead of a separate vector store?"],
] as const;

export function Privacy({ footer }: { footer?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {footer && <nav aria-label="Footer">{footer}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Privacy</button>
      </nav>}
      <div className="hint privacy">
        <p>Your question is sent to search and AI providers to build the brief. Don&apos;t share private code or secrets.{" "}
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Privacy</button>
        </p>
        {open && <p className="disclosure">Tavily receives your question and options. Gemini receives these, your context and source snippets.
        Google may use free-tier prompts and responses to improve its products. Avoid private material.</p>}
      </div>
    </>
  );
}

type Props = {
  initial?: ResearchInput;
  followUp?: React.Ref<(text: string) => void>;
  demo: boolean;
  limited: boolean;
  run: (input: ResearchInput) => void;
  error?: string;
  retry: boolean;
  locked: boolean;
};

export default function QuestionForm({ initial, followUp, demo, limited, run, error, retry, locked }: Props) {
  const [question, setQuestion] = useState(initial?.question ?? "");
  const [context, setContext] = useState(initial?.context ?? "");
  const [options, setOptions] = useState(initial?.options?.join(", ") ?? "");
  const [expanded, setExpanded] = useState(!!(initial?.options || initial?.context));
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const input = field.current!;
    function fit() {
      input.style.height = "auto";
      input.style.height = `${input.scrollHeight}px`;
    }
    if (locked) return;
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [question, locked]);

  const id = followUp ? "follow-up" : "question";
  useImperativeHandle(followUp, () => (text: string) => {
    setQuestion(text);
    field.current?.focus({ preventScroll: true });
  }, []);

  function fill(text: string) {
    setQuestion(text);
    field.current?.focus({ preventScroll: true });
    field.current?.scrollIntoView?.({ block: "nearest" });
  }

  const parsed = ResearchInputSchema.safeParse({
    question,
    context: context || undefined,
    options: options.trim() ? options.split(",") : undefined,
  });
  const invalid = (field: string) => parsed.error?.issues.some(issue => issue.path[0] === field);
  const ready = demo && !limited && !locked && parsed.success;

  return (
    <>
      <form className={followUp ? "composer nextComposer" : "composer"} autoComplete="off" onSubmit={event => {
        event.preventDefault();
        if (ready) run(parsed.data);
      }}>
        <fieldset disabled={locked}>
          <label className="sr-only" htmlFor={id}>{followUp ? "Follow-up question" : "Decision question"}</label>
          <div className="questionBar">
            <textarea ref={field} id={id} className="questionInput" maxLength={limits.question} rows={1}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  if (ready && !event.repeat) event.currentTarget.form?.requestSubmit();
                }
              }}
              required value={question} placeholder={followUp ? "Ask a follow-up question..." : "Ask a technical decision question..."}
              onChange={event => setQuestion(event.target.value)} />
            <span className="sendWrap" title={retry ? "Retry" : "Generate brief"}>
              <button className={retry ? "primary retry" : "primary send"} disabled={!ready}
                aria-label={retry ? "Retry" : "Generate brief"}>
                {retry ? "Retry" : <Icon name="up" />}
              </button>
            </span>
          </div>
          {question && invalid("question") && <p role="alert">Enter a question of 1–{limits.question} characters.</p>}
          <div className="row">
            <button type="button" className="details" aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}>
              <Icon name={expanded ? "down" : "plus"} /> Add context
            </button>
            {question && <span className="counter">{question.length}/{limits.question}</span>}
          </div>
          <div hidden={!expanded} className="contextFields">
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
          {!followUp && !retry && !locked && (
            <div className="examples" role="group" aria-label="Example questions">
              <span>Try:</span>
              {examples.map(([icon, label, text]) => (
                <button type="button" key={text} title={text} onClick={() => fill(text)}><Icon name={icon} />{label}</button>
              ))}
            </div>
          )}
        </fieldset>
      </form>
      {!followUp && <Privacy />}
    </>
  );
}

export function Suggestions({ brief, onAsk }: { brief: DecisionBrief; onAsk: (question: string) => void }) {
  const suggestions = [...new Set([
    brief.changeConditions[0], brief.nextSteps[0], brief.changeConditions[1], brief.nextSteps[1],
  ].filter(Boolean))].slice(0, 3);
  if (!suggestions.length) return null;
  return (
    <section className="followUps">
      <h3>Ask next</h3>
      {suggestions.map(text => (
        <button type="button" key={text} onClick={() => {
          const next = `${brief.question} How would this affect the decision? ${text}`;
          onAsk(next.length <= limits.question ? next : text.slice(0, limits.question));
        }}>{text}<Icon name="link" /></button>
      ))}
    </section>
  );
}
