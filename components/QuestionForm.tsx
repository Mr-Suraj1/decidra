import { useState } from "react";
import { ResearchInputSchema, type ResearchInput } from "../lib/research/models";
import KeySettings, { type Keys } from "./KeySettings";
import Icon from "./Icon";

const examples = [
  ["stack", "Should we migrate from Next.js 14 to Next.js 15?"],
  ["compare", "LangChain vs LangGraph for a production agent?"],
  ["database", "Is Prisma ready for a high-traffic production app?"],
] as const;

type Props = {
  keys: Keys;
  changeKeys: (keys: Keys) => void;
  run: (input: ResearchInput) => void;
  error?: string;
  retry: boolean;
  running: boolean;
};

export default function QuestionForm({ keys, changeKeys, run, error, retry, running }: Props) {
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [options, setOptions] = useState("");
  const [expanded, setExpanded] = useState(false);
  const parsed = ResearchInputSchema.safeParse({
    question,
    context: context.trim() || undefined,
    options: options.trim() ? options.split(",") : undefined,
  });
  const invalid = (field: string) => parsed.error?.issues.some(issue => issue.path[0] === field);
  const ready = !running && parsed.success && (keys.local || (!!keys.modelKey.trim() && !!keys.tavily.trim()));

  return (
    <>
      <form className="card composer" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        if (ready) run(parsed.data);
      }}>
        <div className="row">
          <label htmlFor="question">Decision question</label>
          <span className="counter">{question.trim().length}/300</span>
        </div>
        <textarea id="question" rows={2} required value={question}
          placeholder="What technical decision are you weighing?"
          onChange={event => setQuestion(event.target.value)} />
        {question && invalid("question") && <p role="alert">Enter a question of 1–300 characters.</p>}
        <button type="button" className="details textButton" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          <Icon name={expanded ? "down" : "plus"} /> Context and options <span>Optional</span>
        </button>
        <div hidden={!expanded}>
          <label>Context
            <textarea rows={2} value={context} placeholder="Your stack, deadline or constraints"
              onChange={event => setContext(event.target.value)} />
          </label>
          <label>Options to compare
            <input value={options} placeholder="Option A, Option B"
              onChange={event => setOptions(event.target.value)} />
          </label>
        </div>
        {invalid("context") && <p role="alert">Keep context within 2,000 characters.</p>}
        {invalid("options") && <p role="alert">Enter up to five comma-separated options, each 1–60 characters.</p>}
        <KeySettings keys={keys} change={changeKeys} />
        {error && <p role="alert">{error}</p>}
        <div className="row actions">
          <span className="hint">{!ready && "Question and both keys required"}</span>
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
