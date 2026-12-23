"use client";

import { useEffect, useRef, useState } from "react";
import Landing, { repository } from "./Landing";
import QuestionForm, { Privacy } from "./QuestionForm";
import ProgressSteps, { type Progress } from "./ProgressSteps";
import SourceList from "./SourceList";
import BriefView from "./BriefView";
import Icon from "./Icon";
import { readEvents } from "./stream";
import type { RunEvent } from "../lib/research/events";
import type { ResearchInput, SourceRecord } from "../lib/research/models";

type Run = {
  progress: Progress;
  sources: SourceRecord[];
  output?: Extract<RunEvent, { type: "brief_ready" }>;
  result?: Extract<RunEvent, { status: string }>;
  interrupted?: string;
};

function update(current: Run, event: RunEvent): Run {
  switch (event.type) {
    case "run_started": return current;
    case "stage_started":
    case "stage_completed":
      return { ...current, progress: { ...current.progress,
        [event.stage]: event.type === "stage_started" ? "running" : event.durationMs } };
    case "sources_found": return { ...current, sources: event.sources };
    case "brief_ready": return { ...current, output: event, sources: event.brief.sources };
    case "run_completed": return { ...current, result: event };
    case "run_failed":
      return { ...current, result: event, sources: event.sources ?? current.sources,
        progress: { ...current.progress, [event.stage]: "failed" } };
  }
}

function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  try { localStorage.setItem("decidra-theme", theme); }
  catch { /* The current page can still switch when storage is disabled. */ }
}

const sessionLimit = 10;

export default function Home({ demo = false, local = false }: { demo?: boolean; local?: boolean }) {
  const [runs, setRuns] = useState(0);
  const limited = runs >= sessionLimit;
  const [run, setRun] = useState<Run>();
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const [form, setForm] = useState({ id: 0, question: "" });
  const pending = useRef<AbortController | null>(null);
  const lastInput = useRef<ResearchInput | null>(null);
  const running = run && !run.result && !run.interrupted;
  const retry = run?.result?.status === "failed" || !!run?.interrupted;

  const terminal = !!(run?.result || run?.interrupted);
  useEffect(() => {
    if (terminal || error) document.getElementById("outcome")?.focus();
  }, [terminal, error]);
  useEffect(() => () => pending.current?.abort(), []);

  function interrupt(message: string) {
    pending.current?.abort();
    pending.current = null;
    setRun(current => {
      if (!current) return current;
      const progress = { ...current.progress };
      for (const stage of ["search", "synthesis", "verification"] as const) {
        if (progress[stage] === "running") progress[stage] = "failed";
      }
      return { ...current, interrupted: message, progress };
    });
  }

  async function start(input: ResearchInput) {
    if (pending.current || limited) return;
    const controller = new AbortController();
    pending.current = controller;
    lastInput.current = input;
    setRun({ progress: {}, sources: [] });
    setActive("");
    setError("");
    try {
      const response = await fetch("/api/research", {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-model-provider": "gemini",
          ...(local ? { "x-use-local-keys": "1" } : {}),
        },
        body: JSON.stringify(input),
      });
      if (controller.signal.aborted) return;
      if (!response.ok || !response.body) {
        const issue = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        const wait = Number(response.headers.get("retry-after"));
        setError(response.status === 429 ? `Run limit reached. Try again in ${wait || 120} seconds.`
          : issue?.errorCode === "invalid_api_key" ? "Check your key lengths (maximum 512 characters)."
          : response.status === 413 ? "Request too large. Shorten your context or options."
          : issue?.errorCode === "missing_api_key" && local ? "Check both keys in .env.local and restart the local server."
          : issue?.errorCode === "missing_api_key" ? "Service unavailable. Please try again later."
          : response.status === 400 ? "Check your question, context and options."
          : "Could not start research. Please try again.");
        setRun(undefined);
        return;
      }
      setRuns(count => count + 1);
      for await (const event of readEvents(response.body)) {
        if (controller.signal.aborted) return;
        setRun(current => current && update(current, event));
        if ("status" in event) return;
      }
      if (!controller.signal.aborted) interrupt("The stream ended before the run finished.");
    } catch {
      if (!controller.signal.aborted) interrupt("Connection lost. Check your connection and retry.");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  function reset(question = "") {
    lastInput.current = null;
    setRun(undefined);
    setError("");
    setActive("");
    setForm(previous => ({ id: previous.id + 1, question }));
    window.scrollTo(0, 0);
  }

  function cite(id: string) {
    setActive(id);
    const source = document.getElementById(id);
    source?.focus({ preventScroll: true });
    source?.scrollIntoView({ block: "center" });
  }

  return (
    <>
      <header>
        <div className="row containerInner">
          <div className="wordmark"><span aria-hidden="true">D</span>Decidra</div>
          <div className="row headerTools">
            <a href={repository} target="_blank" rel="noopener noreferrer">
              GitHub <Icon name="link" />
            </a>
            <button type="button" className="themeToggle" onClick={toggleTheme}>
              <span className="toDark"><Icon name="moon" /><span className="sr-only">Dark mode</span></span>
              <span className="toLight"><Icon name="sun" /><span className="sr-only">Light mode</span></span>
            </button>
          </div>
        </div>
      </header>
      <main className={run ? "workspace" : ""}>
        {!run && <div className="intro">
          <p className="eyebrow">For developers making technical decisions</p>
          <h1>Technical decisions, backed by sources you can check.</h1>
          <p>Type an architecture or migration question and Decidra searches the web to produce a cited brief with unsupported claims visibly flagged.</p>
        </div>}
        {limited && !running && <p role="status" className="notice partial">
          Demo session limit reached ({sessionLimit} runs). Refresh to start a new session.
        </p>}
        <div className="entry">
          <QuestionForm demo={demo || local} limited={limited} key={form.id}
            initialQuestion={form.question} run={start} retry={retry} locked={!!run && !retry} error={error} />
        </div>
        {run && (
          <div className="row toolbar">
            <h1>{running ? "Research in progress" : run.output ? "Decision brief" : "Research stopped"}</h1>
            {running ? <button onClick={() => interrupt("Run cancelled.")}>Cancel</button>
              : <button onClick={() => reset()}><Icon name="plus" /> New decision</button>}
          </div>
        )}
        {run ? <>
          <ProgressSteps provider="gemini" progress={run.progress} result={run.result} interrupted={run.interrupted} />
          {run.result?.status === "partial" && (
            <button disabled={limited} className="textButton" onClick={() => {
              if (lastInput.current) void start(lastInput.current);
            }}>Retry</button>
          )}
          {(run.output || run.sources.length > 0) && (
            <div className="results">
              {run.output && <BriefView {...run.output} cite={cite} followUp={running || limited ? undefined : reset} />}
              {!!run.sources.length && <SourceList sources={run.sources} active={active} />}
            </div>
          )}
        </> : <Landing active={active} cite={cite} />}
      </main>
      <footer>
        <div className="containerInner">
          <div className="row">
            <strong>Decidra — Technical decisions, backed by sources you can check.</strong>
            <a href={repository} target="_blank" rel="noopener noreferrer">GitHub <Icon name="link" /></a>
          </div>
          <Privacy />
        </div>
      </footer>
    </>
  );
}
