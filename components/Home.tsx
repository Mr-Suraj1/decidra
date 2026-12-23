"use client";

import { useEffect, useRef, useState } from "react";
import Header from "./Header";
import QuestionForm, { Suggestions } from "./QuestionForm";
import ProgressSteps, { type Progress } from "./ProgressSteps";
import SourceList from "./SourceList";
import BriefView from "./BriefView";
import { readEvents } from "./stream";
import type { RunEvent } from "../lib/research/events";
import type { ResearchInput, SourceRecord } from "../lib/research/models";

type Run = {
  question: string;
  progress: Progress;
  sources: SourceRecord[];
  found?: number;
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
    case "sources_found": return { ...current, sources: event.sources, found: event.sources.length };
    case "brief_ready": return { ...current, output: event, sources: event.brief.sources };
    case "run_completed": return { ...current, result: event };
    case "run_failed":
      return { ...current, result: event, sources: event.sources ?? current.sources,
        progress: { ...current.progress, [event.stage]: "failed" } };
  }
}

const sessionLimit = 10;

export default function Home({ demo = false, local = false }: { demo?: boolean; local?: boolean }) {
  const [runs, setRuns] = useState(0);
  const limited = runs >= sessionLimit;
  const [run, setRun] = useState<Run>();
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const [form, setForm] = useState<{ id: number; input?: ResearchInput }>({ id: 0 });
  const followUp = useRef<(text: string) => void>(null);
  const conversation = useRef<HTMLDivElement>(null);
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
    if (conversation.current) conversation.current.scrollTop = 0;
    setRun({ question: input.question, progress: {}, sources: [] });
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

  function askNext(input: ResearchInput) {
    setForm(previous => ({ id: previous.id + 1, input }));
    void start(input);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function reset() {
    pending.current?.abort();
    pending.current = null;
    lastInput.current = null;
    setRun(undefined);
    setError("");
    setActive("");
    setForm(previous => ({ id: previous.id + 1 }));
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
      <Header app reset={run && !running ? reset : undefined} />
      <main className={run ? "workspace" : "appEmpty"}>
        <div ref={conversation} className="conversation">
          {!run && <h1>What decision are you making?</h1>}
          {limited && !running && <p role="status" className="notice partial">
            Demo session limit reached ({sessionLimit} runs). Refresh to start a new session.
          </p>}
          {run && <div className="questionBubble">{run.question}</div>}
          <div className="entry" hidden={!!run && !retry}>
            <QuestionForm demo={demo || local} limited={limited} key={form.id}
              initial={form.input} run={start} retry={retry} locked={!!run && !retry} error={error} />
          </div>
          {run && (
            <div className="results">
              <div className="document">
                {running && <button className="cancel quietAction" onClick={() => interrupt("Run cancelled.")}>Cancel</button>}
                <ProgressSteps progress={run.progress} result={run.result} found={run.found}
                  interrupted={run.interrupted} hasBrief={!!run.output} />
                {run.result?.status === "partial" && (
                  <button disabled={limited} className="textButton" onClick={() => {
                    if (lastInput.current) void start(lastInput.current);
                  }}>Retry</button>
                )}
                {run.output && <BriefView {...run.output} cite={cite}
                  reviewed={run.result?.status === "success" ||
                    (run.result?.status === "partial" && run.result.errorCode === "insufficient_evidence")} />}
                {run.output && run.result && !limited &&
                  <Suggestions brief={run.output.brief} onAsk={text => followUp.current?.(text)} />}
              </div>
              {!!run.sources.length && <SourceList sources={run.sources} active={active} />}
            </div>
          )}
        </div>
        {run?.output && run.result && !limited && (
          <QuestionForm demo={demo || local} limited={limited} retry={false} locked={false}
            followUp={followUp} run={askNext} />
        )}
      </main>
    </>
  );
}
