"use client";

import { useEffect, useRef, useState } from "react";
import type { Keys } from "../components/KeySettings";
import QuestionForm from "../components/QuestionForm";
import ProgressSteps, { type Progress } from "../components/ProgressSteps";
import SourceList from "../components/SourceList";
import BriefView from "../components/BriefView";
import Icon from "../components/Icon";
import { readEvents } from "../components/stream";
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

export default function Home() {
  const [keys, setKeys] = useState<Keys>({ provider: "gemini", modelKey: "", tavily: "" });
  const [run, setRun] = useState<Run>();
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const [formId, setFormId] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const lastInput = useRef<ResearchInput | null>(null);
  const running = run && !run.result && !run.interrupted;
  const retry = run?.result?.status === "failed" || !!run?.interrupted;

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
    if (pending.current) return;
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
          "x-model-provider": keys.provider,
          ...(keys.local ? { "x-use-local-keys": "1" } : {
            [`x-${keys.provider}-key`]: keys.modelKey.trim(),
            "x-tavily-key": keys.tavily.trim(),
          }),
        },
        body: JSON.stringify(input),
      });
      if (controller.signal.aborted) return;
      if (!response.ok || !response.body) {
        const issue = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        setError(response.status === 413 ? "Request too large. Shorten your context or options."
          : issue?.errorCode === "missing_api_key" && keys.local ? "Check both keys in .env.local and restart the local server."
          : issue?.errorCode === "missing_api_key" ? "Enter both your model provider and Tavily API keys."
          : response.status === 400 ? "Check your question, context and options."
          : "Could not start research. Please try again.");
        setRun(undefined);
        return;
      }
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
        <a href="https://github.com/Mr-Suraj1/decidra" target="_blank" rel="noopener noreferrer">
          GitHub <Icon name="link" />
        </a>
      </header>
      <main className={run ? "workspace" : ""}>
        <div className="intro">
          <h1>Technical decisions,<br /> backed by <em>sources you can check.</em></h1>
          {!run && <p>Bring a Gemini or OpenAI key and a Tavily key. Decidra searches the web, drafts a cited decision brief and checks each finding against its sources.</p>}
        </div>
        {run && <>
          <div className="row toolbar">
            <h2>{running ? "Research in progress" : run.output ? "Decision brief" : "Research stopped"}</h2>
            {running ? <button onClick={() => interrupt("Run cancelled.")}>Cancel</button>
              : <button onClick={reset}><Icon name="plus" /> New decision</button>}
          </div>
          <ProgressSteps provider={keys.provider} progress={run.progress} result={run.result} interrupted={run.interrupted} />
          {run.result?.status === "partial" && (
            <button className="textButton" onClick={() => {
              if (lastInput.current) void start(lastInput.current);
            }}>Retry</button>
          )}
        </>}
        <div className={run ? "results" : "entry"}>
          <div className="min-w-0">
            <div hidden={!!run && !retry}>
              <QuestionForm key={formId} keys={keys} changeKeys={setKeys} run={start}
                retry={retry} running={!!running} error={error} />
            </div>
            {run?.output && <BriefView {...run.output} cite={cite} />}
            {running && !run.output && <p className="waiting">Your brief will appear here after verification.</p>}
          </div>
          {!!run?.sources.length && <SourceList sources={run.sources} active={active} />}
        </div>
      </main>
    </>
  );
}
