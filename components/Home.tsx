"use client";

import { useEffect, useRef, useState } from "react";
import QuestionForm from "./QuestionForm";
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
  const [formId, setFormId] = useState(0);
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

  function reset() {
    lastInput.current = null;
    setRun(undefined);
    setError("");
    setActive("");
    setFormId(id => id + 1);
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
      <header className="row">
        <div className="wordmark"><span aria-hidden="true" />Decidra</div>
        <button type="button" className="themeToggle" onClick={toggleTheme}>
          <span className="toDark"><Icon name="moon" />Dark mode</span>
          <span className="toLight"><Icon name="sun" />Light mode</span>
        </button>
      </header>
      <main className={run ? "workspace" : ""}>
        <div className="intro">
          <h1>Technical decisions,<br /> backed by <em>sources you can check.</em></h1>
          {!run && <p>Ask a question. Get a recommendation, trade-offs and the evidence behind each finding.</p>}
        </div>
        {limited && !running && <p role="status" className="notice partial">
          Demo session limit reached ({sessionLimit} runs). Refresh to start a new session.
        </p>}
        {run && <>
          <div className="row toolbar">
            <h2>{running ? "Research in progress" : run.output ? "Decision brief" : "Research stopped"}</h2>
            {running ? <button onClick={() => interrupt("Run cancelled.")}>Cancel</button>
              : <button onClick={reset}><Icon name="plus" /> New decision</button>}
          </div>
          <ProgressSteps provider="gemini" progress={run.progress} result={run.result} interrupted={run.interrupted} />
          {run.result?.status === "partial" && (
            <button disabled={limited} className="textButton" onClick={() => {
              if (lastInput.current) void start(lastInput.current);
            }}>Retry</button>
          )}
        </>}
        <div className={run ? "results" : "entry"}>
          <div className="min-w-0">
            <div hidden={!!run && !retry}>
              <QuestionForm demo={demo || local} limited={limited} key={formId} run={start}
                retry={retry} running={!!running} error={error} />
            </div>
            {run?.output && <BriefView {...run.output} cite={cite} />}
            {running && !run.output && <p className="waiting">Your brief will appear here after verification.</p>}
          </div>
          {!!run?.sources.length && <SourceList sources={run.sources} active={active} />}
        </div>
      </main>
      <footer className="row">
        <span>Decidra · Source-backed decision briefs for developers</span>
        <a href="https://github.com/Mr-Suraj1/decidra" target="_blank" rel="noopener noreferrer">
          GitHub <Icon name="link" />
        </a>
      </footer>
    </>
  );
}
