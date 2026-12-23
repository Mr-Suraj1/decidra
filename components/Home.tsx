"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Header from "./Header";
import QuestionForm from "./QuestionForm";
import Sidebar from "./History";
import ThreadTurn from "./ThreadTurn";
import Panel from "./Panel";
import { readEvents } from "./stream";
import { localReply } from "./intent";
import { append, advance, empty, interrupted, persist, restore, sidebarKey, withContext, type History, type Turn } from "./chat";
import type { ResearchInput } from "../lib/research/models";

const sessionLimit = 10;
const subscribe = () => () => {};
function load() {
  if (typeof window === "undefined") return { history: empty, collapsed: false, failed: false };
  try {
    return { history: restore(), collapsed: localStorage.getItem(sidebarKey) === "true", failed: false };
  } catch {
    return { history: empty, collapsed: false, failed: true };
  }
}

export default function Home({ demo = false, local = false }: { demo?: boolean; local?: boolean }) {
  // Render the same empty shell on the server and on the first hydration pass.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const [initial] = useState(load);
  const [data, setData] = useState<History>(initial.history);
  const [failed, setFailed] = useState(initial.failed);
  const [hidden, setHidden] = useState(initial.collapsed);
  const [drawer, setDrawer] = useState(false);
  const [runs, setRuns] = useState(0);
  const limited = runs >= sessionLimit;
  const history = mounted ? data : empty;
  const active = history.chats.find(chat => chat.id === history.active);
  const turns = active?.turns ?? [];
  const last = turns.at(-1);
  const running = !!last && !last.reply && !last.error && last.seconds === undefined;
  const pending = useRef<AbortController | null>(null);
  const followUp = useRef<(text: string) => void>(null);
  const conversation = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (data === initial.history) return;
    try { persist(data); }
    catch { queueMicrotask(() => setFailed(true)); }
  }, [data, initial]);

  useLayoutEffect(() => {
    const el = conversation.current;
    if (!el) return;
    nearBottom.current = true;
    el.lastElementChild?.scrollIntoView?.({ block: "start",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [active?.id, turns.length]);
  useLayoutEffect(() => {
    const el = conversation.current;
    if (el && nearBottom.current && running && last?.phase) el.scrollTop = el.scrollHeight;
  }, [last?.phase, running]);

  function toggleHistory() {
    if (window.matchMedia?.("(max-width: 760px)").matches) return setDrawer(true);
    setHidden(!hidden);
    try { localStorage.setItem(sidebarKey, String(!hidden)); }
    catch { setFailed(true); }
  }

  function updateLast(transform: (turn: Turn) => Turn) {
    setData(current => ({ ...current, chats: current.chats.map(chat =>
      chat.id !== current.active ? chat : { ...chat, turns: [...chat.turns.slice(0, -1), transform(chat.turns.at(-1)!)] }) }));
  }

  function interrupt(error: string) {
    pending.current?.abort();
    pending.current = null;
    updateLast(turn => ({ ...interrupted(turn), error }));
  }

  function open(id: string) {
    setDrawer(false);
    if (id === active?.id) return;
    if (pending.current) interrupt("Run cancelled.");
    setData(current => ({ active: id, chats: current.chats.filter(c => c.turns.some(t => !t.reply)) }));
  }

  function remove(id?: string) {
    if (!id || id === active?.id) {
      if (!window.confirm(id ? "Delete this conversation?" : "Clear all history in this browser?")) return;
      open("");
    }
    setData(current => id ? { ...current, chats: current.chats.filter(c => c.id !== id) } : { ...empty });
  }

  async function start(request: ResearchInput, retry = false) {
    if (pending.current) return;
    const reply = localReply(request.question);
    if (!reply && (limited || !(demo || local))) return;
    const input = reply ? { question: request.question } : retry ? request : withContext(request, turns);
    setData(append(history, active, { input, reply }));
    if (reply) return;
    const controller = new AbortController();
    pending.current = controller;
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
        interrupt(response.status === 429 ? `Run limit reached. Try again in ${wait || 120} seconds.`
          : issue?.errorCode === "invalid_api_key" ? "Check your key lengths (maximum 512 characters)."
          : response.status === 413 ? "Request too large. Shorten your context or options."
          : issue?.errorCode === "missing_api_key" && local ? "Check both keys in .env.local and restart the local server."
          : issue?.errorCode === "missing_api_key" ? "Service unavailable. Please try again later."
          : response.status === 400 ? "Check your question, context and options."
          : "Could not start research. Please try again.");
        return;
      }
      setRuns(count => count + 1);
      for await (const event of readEvents(response.body)) {
        if (controller.signal.aborted) return;
        updateLast(turn => advance(turn, event));
        if ("status" in event) return;
      }
      if (!controller.signal.aborted) interrupt("The stream ended before the run finished.");
    } catch {
      if (!controller.signal.aborted) interrupt("Connection lost. Check your connection and retry.");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  const sidebar = <Sidebar history={history} open={open} remove={remove} />;
  return (
    <>
      <Header app toggleHistory={toggleHistory} />
      <div className="chatShell">
        {(!mounted || !hidden) && !drawer && sidebar}
        {drawer && <Panel label="History" close={() => setDrawer(false)}>{sidebar}</Panel>}
        <main className={last ? "workspace" : "appEmpty"}>
          <div className="sr-only" role="status" aria-live="polite">{last?.reply}</div>
          {last && <div ref={conversation} className="conversation" onScroll={e => {
            const el = e.currentTarget;
            nearBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 80;
          }}>
            {turns.map((turn, i) => <ThreadTurn key={active!.id + i} turn={turn}
              ask={text => followUp.current?.(text)}
              cancel={running && turn === last ? () => interrupt("Run cancelled.") : undefined}
              retry={!running && !limited && (demo || local) ? () => start(turn.input, true) : undefined} />)}
          </div>}
          <div className="entry">
            {!last && <h1>What decision are you making?</h1>}
            {mounted && failed && <p role="alert" className="notice partial">Browser storage unavailable or full. Changes may not be saved.</p>}
            {limited && !running && <p role="status" className="notice partial">
              Demo session limit reached ({sessionLimit} runs). Refresh to start a new session.
            </p>}
            <QuestionForm key={history.active + turns.length} followUp={last ? followUp : undefined}
              demo={demo || local} limited={limited} locked={running} run={start} />
          </div>
        </main>
      </div>
    </>
  );
}
