// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { append, empty, historyKey, persist, restore, withContext } from "../components/chat";
import { localReply } from "../components/intent";
import SourceList from "../components/SourceList";
import { limits } from "../lib/research/models";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Landing from "../components/Landing";
import Home from "../components/Home";
import { readEvents } from "../components/stream";
import type { RunEvent } from "../lib/research/events";

const sources = [{
  id: "S1", title: "Guide café", snippet: "Evidence", url: "https://example.org/docs",
  sourceType: "official_docs" as const,
}];
const brief = {
  question: "Upgrade?", recommendation: "Test first", confidence: "medium" as const,
  reasons: [{ text: "Feature", sourceIds: ["S1"], supported: true }],
  risks: [], sources, changeConditions: [], nextSteps: [], unsupportedClaims: ["Speed — unsupported"],
};
const success = { type: "run_completed", status: "success", latencySeconds: 1.25 } as const;
const early = { type: "sources_found", sources } as const;
const output = { type: "brief_ready", brief, markdown: "# Upgrade?" } as const;
const encode = (text: string) => new TextEncoder().encode(text);

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("split UTF-8, incomplete lines, invalid events and terminal without a newline", async () => {
  const bytes = encode(`bad\n{"type":"unknown"}\n{"type":"brief_ready"}\n${JSON.stringify(early)}\n${JSON.stringify(success)}`);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const events = [];
  for await (const event of readEvents(stream)) events.push(event);
  expect(events).toEqual([early, success]);
});

function landing() {
  const fetchFn = vi.fn();
  vi.stubGlobal("fetch", fetchFn);
  render(<Landing pixel="pixel" />);
  return { fetchFn };
}

function setup(demo = true, local = false) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({
    start(controller) { stream = controller; },
  })));
  vi.stubGlobal("fetch", fetchFn);
  render(<Home demo={demo} local={local} />);
  const generate = screen.getByRole("button", { name: "Generate brief" }) as HTMLButtonElement;
  const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  function fill() {
    change("Decision question", brief.question);
  }
  async function emit(...events: RunEvent[]) {
    await act(async () => {
      for (const event of events) stream.enqueue(encode(JSON.stringify(event) + "\n"));
    });
  }
  return { fetchFn, generate, change, fill, emit };
}

test("examples work without API-key fields", () => {
  const { generate, fetchFn, change } = setup();
  expect(generate.disabled).toBe(true);
  expect(screen.queryByLabelText(/API key/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Next.js 14 to 15 migration/ }));
  expect((screen.getByLabelText("Decision question") as HTMLTextAreaElement).value).toContain("Next.js");
  expect(document.activeElement).toBe(screen.getByLabelText("Decision question"));
  expect(fetchFn).not.toHaveBeenCalled();
  expect(generate.disabled).toBe(false);
  change("Decision question", "  ");
  expect(generate.disabled).toBe(true);
  });
test("single status follows streamed stages, then resolves to the brief with actions", async () => {
  const { generate, fill, emit } = setup();
  fill();
  fireEvent.click(generate);
  await emit({ type: "stage_started", stage: "search" });
  expect(screen.getByText("Searching the web…")).toBeTruthy();
  await emit(early, { type: "stage_completed", stage: "search", durationMs: 400 });
  expect(screen.getByText("Reading sources…")).toBeTruthy();
  fireEvent.click(screen.getByText("Sources · 1"));
  const link = screen.getByRole("link", { name: /Guide/ });
  expect(link.getAttribute("rel")).toContain("noopener");
  expect(link.getAttribute("target")).toBe("_blank");
  fireEvent.click(screen.getByLabelText("Close Sources"));
  await emit({ type: "stage_started", stage: "synthesis" }, { type: "stage_completed", stage: "synthesis", durationMs: 400 });
  expect(screen.getByText("Drafting the brief…")).toBeTruthy();
  expect(screen.queryByText("Almost done…")).toBeNull();
  await emit({ type: "stage_started", stage: "verification" });
  expect(screen.getByText("Almost done…")).toBeTruthy();
  await emit(output, success);
  expect(screen.getByText("Brief ready · 1.25s")).toBeTruthy();
  expect(document.querySelector(".phase, .steps")).toBeNull();
  expect(screen.queryByText(/0.40s/)).toBeNull();
  expect(Array.from(document.querySelectorAll(".brief h3"), h => h.textContent?.split("medium")[0].trim()))
    .toEqual(["Recommendation", "Key reasons", "Risks and trade-offs", "What would change this", "Suggested next steps", "Flagged claims"]);
  expect(readFileSync("app/globals.css", "utf8")).toContain(".brief .recommendation { background: none");
  expect(screen.getByText("Speed — unsupported")).toBeTruthy();
});

test("partial retains brief and explains missing review", async () => {
  const { fill, generate, emit } = setup();
  fill();
  fireEvent.click(generate);
  await emit({ ...output, brief: { ...brief, unsupportedClaims: [] } },
    { ...success, status: "partial", errorCode: "provider_timeout", message: "Reviewer unavailable." });
  expect(screen.getByText("Brief ready with warnings · 1.25s")).toBeTruthy();
  expect(screen.getByText(/Reviewer unavailable/).classList.contains("partial")).toBe(true);
  expect(screen.getByText("Test first")).toBeTruthy();
  expect(screen.getByText("Review incomplete · 0 flagged")).toBeTruthy();
  expect(screen.queryByText(/All claims checked/)).toBeNull();
  expect(screen.getByText("Retry")).toBeTruthy();
});

test("failure preserves sources and retries only on click", async () => {
  const { fill, generate, emit, fetchFn } = setup();
  fill();
  fireEvent.click(generate);
  await emit(early, { type: "run_failed", status: "failed", stage: "synthesis",
    errorCode: "provider_timeout", message: "Timeout", latencySeconds: 3 });
  expect(screen.getByText(/Synthesis failed/)).toBeTruthy();
  expect(screen.getByText("Sources · 1")).toBeTruthy();
  expect(fetchFn).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Retry"));
  expect(fetchFn).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText("Cancel"));
  expect(fetchFn.mock.calls[1][1]?.signal?.aborted).toBe(true);
  expect(screen.getByText("Run cancelled.")).toBeTruthy();
});

test.each([400, 413])("HTTP %i restores editable form with inline error", async status => {
  const { fill, generate, fetchFn } = setup();
  fetchFn.mockResolvedValueOnce(Response.json({ errorCode: "invalid_input" }, { status }));
  fill();
  fireEvent.click(generate);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByText("Retry")).toBeTruthy();
  expect(screen.getByLabelText("Follow-up question").matches(":disabled")).toBe(false);
});

test("unavailable server keys prevent a run", () => {
  const { generate, change, fetchFn } = setup(false);
  change("Decision question", brief.question);
  expect(generate.disabled).toBe(true);
  expect(screen.getByText("Service unavailable")).toBeTruthy();
  expect(fetchFn).not.toHaveBeenCalled();
  });
  test("keyless form privacy and input limits", () => {
  const { change } = setup();
  expect(screen.queryByLabelText(/API key/i)).toBeNull();
  expect(screen.queryByText(/API keys/i)).toBeNull();
  expect(screen.getAllByText(/Your question is sent to search and AI providers/)).toHaveLength(1);
  expect(screen.queryByText(/Google may use/)).toBeNull();
  for (const button of screen.getAllByRole("button", { name: "Privacy" })) {
    fireEvent.click(button);
    expect(screen.getByText(/Tavily receives.*Gemini receives.*Google may use/)).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByText(/Google may use/)).toBeNull();
  }
  expect(screen.getByLabelText("Decision question").getAttribute("maxlength")).toBe(String(limits.question));
  fireEvent.click(screen.getByText(/Add context/));
  expect(screen.getByLabelText("Context").getAttribute("maxlength")).toBe(String(limits.context));
  change("Options to compare", "one,two");
  expect(screen.getByText(`2/${limits.options} options · ${limits.option} characters each`)).toBeTruthy();
});

test("shared demo sends no keys, resets the session on reload", async () => {
  const { change, generate, emit, fetchFn } = setup(true);
  change("Decision question", "Upgrade?");
  expect(generate.disabled).toBe(false);
    for (let i = 0; i < 10; i++) {
    fireEvent.click(i ? screen.getAllByText("Retry").at(-1)! : generate);
    await emit({ type: "run_failed", stage: "search", status: "failed", errorCode: "provider_timeout",
      message: "Timeout", latencySeconds: 1 });

  }
  expect(fetchFn.mock.calls[0][1]?.headers).toEqual({
    "Content-Type": "application/json", "x-model-provider": "gemini",
  });
  expect(screen.getAllByText("Retry").every(el => el.matches(":disabled"))).toBe(true);
  expect(screen.getByText(/Demo session limit reached/)).toBeTruthy();
  cleanup();
  setup(true);
  expect(screen.queryByText(/Demo session limit reached/)).toBeNull();
});

test("hostile source text stays text and unsafe URLs cannot be opened", () => {
  const title = "<img src=x>";
  const snippet = "<script>text</script>";
  render(<SourceList active="" sources={[{ ...sources[0], title, snippet, url: "javascript:void(0)" }]} />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(document.querySelector("img,script")).toBeNull();
  expect(document.body.textContent).toContain(title);
  expect(document.body.textContent).toContain(snippet);
});

test("a rejected run shows safe retry timing and never echoes provider details", async () => {
  const { fetchFn, generate, fill } = setup();
  fill();
  fetchFn.mockResolvedValueOnce(Response.json({ message: "fixture-openai" },
    { status: 429, headers: { "Retry-After": "42" } }));
  fireEvent.click(generate);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("42 seconds");
  expect(alert.textContent).not.toContain("fixture");
  expect(screen.getByText("Retry")).toBeTruthy();
});

test("localhost can submit with just a server selection flag", () => {
  const { fill, generate, fetchFn } = setup(false, true);
  fill();
  fireEvent.click(generate);
  expect(fetchFn.mock.calls[0][1]?.headers).toEqual({
    "Content-Type": "application/json", "x-model-provider": "gemini", "x-use-local-keys": "1",
  });
});

test("theme toggle changes the document and persists only the preference", () => {
  const { fill } = setup();
  fill();
  const toggle = screen.getByRole("button", { name: /Dark mode/ });
  for (const theme of ["dark", "light"]) {
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe(theme);
    expect(localStorage.getItem("decidra-theme")).toBe(theme);
    expect(localStorage.length).toBe(1);
  }
});

test("S10 stays in a single-line badge and its citation highlights the source", async () => {
  const { fill, generate, emit } = setup();
  const tenth = { ...sources[0], id: "S10", sourceType: "github" as const };
  fill();
  fireEvent.click(generate);
  await emit({ ...output, brief: { ...brief, sources: [tenth],
    reasons: [{ ...brief.reasons[0], sourceIds: ["S10"] }] } }, success);
  const chip = screen.getByRole("button", { name: "[S10]" });
  chip.focus();
  fireEvent.click(chip);
  const badge = screen.getByText("S10");
  expect(getComputedStyle(badge).whiteSpace).toBe("nowrap");
  const link = screen.getByRole("link", { name: /Guide/ });
  expect(document.activeElement).toBe(link);
  expect(link.getAttribute("aria-current")).toBe("true");
  fireEvent(screen.getByRole("dialog"), new Event("cancel"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(chip);
});

test("app page presents the decision form without credentials or selectors", () => {
  setup();
  expect(screen.getByRole("heading", { level: 1 }).textContent)
    .toBe("What decision are you making?");
  expect(screen.getByRole("textbox", { name: "Decision question" })).toBeTruthy();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(document.querySelector('input[type="password"]')).toBeNull();
});

test.each(["changeConditions", "nextSteps"])("follow-up from %s prefills a fresh question without submitting", async field => {
  vi.stubGlobal("scrollTo", vi.fn());
  const { generate, fill, emit, fetchFn } = setup();
  fill();
  fireEvent.click(generate);
  await emit({ ...output, brief: { ...brief, [field]: ["Measure migration time"] } }, success);
  expect(screen.getByRole("heading", { name: "Ask next" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Measure migration time" }));
  const input = screen.getByLabelText("Follow-up question") as HTMLTextAreaElement;
  expect(input.value).toContain("Measure migration time");
  expect(document.activeElement).toBe(input);
  expect(fetchFn).toHaveBeenCalledTimes(1);
});

test("initial theme is light unless the visitor saved a choice", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  const script = layout.match(/<script nonce=\{nonce\}>\{`([\s\S]+?)`\}<\/script>/)![1];
  const initialize = new Function(script);
  initialize();
  expect(document.documentElement.dataset.theme).toBe("light");
  localStorage.setItem("decidra-theme", "dark");
  initialize();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("Try pills fill only, Shift+Enter inserts a line and Enter starts research", () => {
  const { fetchFn } = setup();
  const input = screen.getByLabelText("Decision question") as HTMLTextAreaElement;
  for (const button of document.querySelectorAll(".examples button")) {
    fireEvent.click(button);
    expect(input.value).toBe(button.getAttribute("title"));
  }
  expect(fireEvent.keyDown(input, { key: "Enter", shiftKey: true })).toBe(true);
  expect(fetchFn).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(fetchFn).toHaveBeenCalledOnce();
  expect(document.querySelector(".questionBubble")?.textContent).toBe(input.value);
});

test("benchmark labels include the measured denominators and human judgments", () => {
  landing();
  expect(Array.from(document.querySelectorAll(".metrics dd"), x => x.textContent))
    .toEqual(["20/20", "100%", "90%", "5/5"]);
  expect(screen.getByText(/135\/135/)).toBeTruthy();
  expect(screen.getByText(/fully supported in human review \(36\/40\)/)).toBeTruthy();
  expect(screen.getByText(/judged faster to verify/)).toBeTruthy();
});

test("Markdown download preserves streamed bytes", async () => {
  const { fill, generate, emit } = setup();
  fill();
  fireEvent.click(generate);
  const markdown = "# café\r\n\n**Evidence** [S1]  \n";
  await emit({ ...output, markdown }, success);
  const create = vi.fn(() => "blob:brief");
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = create;
    static revokeObjectURL = vi.fn();
  });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const menu = screen.getByRole("button", { name: "Download" });
  fireEvent.click(menu);
  expect(screen.queryByText(/PDF|Word document/)).toBeNull();
  expect(click).toHaveBeenCalledOnce();
  const reader = new FileReader();
  const bytes = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
  reader.readAsArrayBuffer(vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob);
  expect(Array.from(new Uint8Array(await bytes as ArrayBuffer))).toEqual(Array.from(encode(markdown)));
});

test("compact orange question bar contains Generate and only counts entered characters", () => {
  const { generate, change, fetchFn } = setup();
  const css = readFileSync("app/globals.css", "utf8");
  expect(css).toMatch(/--brand: #EA580C/i);
  expect(css).toMatch(/--brand: #FB923C/i);
  expect(css).toMatch(/\.primary \{[^}]*background: var\(--button\)/);
  const input = screen.getByLabelText("Decision question") as HTMLTextAreaElement;
  expect(input.rows).toBe(1);
  expect(generate.classList.contains("send")).toBe(true);
  expect(generate.disabled).toBe(true);
  expect(generate.parentElement?.title).toBe("Generate brief");
  expect(css).toMatch(/\.primary\.send \{[^}]*border-radius: 50%/);
  expect(input.closest(".questionBar")?.contains(generate)).toBe(true);
  expect(screen.queryByText("0/300")).toBeNull();
  change("Decision question", "Why?");
  expect(screen.getByText("4/300")).toBeTruthy();
  expect(screen.getByText("Try:")).toBeTruthy();
  expect(fetchFn).not.toHaveBeenCalled();
});

test("complete live briefs count their own checked claims", async () => {
  const { generate, fill, emit } = setup();
  fill();
  fireEvent.click(generate);
  await emit({ ...output, brief: { ...brief, unsupportedClaims: [] } }, success);
  expect(screen.getByText("1 claim checked · 0 flagged")).toBeTruthy();
  expect(screen.getByText("All claims checked against their sources — nothing flagged.")).toBeTruthy();
});

test("FAQ has three expandable questions without triggering research", () => {
  const { fetchFn } = landing();
  const rows = document.querySelectorAll(".faq summary");
  expect(Array.from(rows, row => row.textContent)).toEqual([
    "How is this different from Perplexity or ChatGPT?",
    "Where do the sources come from?",
    "Is it free?",
  ]);
  for (const row of rows) {
    fireEvent.click(row);
    expect(row.closest("details")?.open).toBe(true);
  }
  expect(fetchFn).not.toHaveBeenCalled();
});

test("local Geist fonts, hero description, and decorative footer", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  expect(layout).toContain("next/font/local");
  expect(layout).toContain("Geist-Variable.woff2");
  expect(layout).toContain("GeistMono-Variable.woff2");
  expect(layout).not.toMatch(/https?:|next\/font\/google/);
  landing();
  expect(document.querySelector(".intro h1 + p")?.textContent).toContain("Ask a migration");
  expect(document.querySelectorAll(".heroActions a")).toHaveLength(2);
  expect(document.querySelector(".footerMark")?.getAttribute("aria-hidden")).toBe("true");
});

test("landing navigation, real decision examples and no composer", () => {
  const { fetchFn } = landing();
  const nav = screen.getByRole("navigation", { name: "Sections" });
  expect(Array.from(nav.querySelectorAll("a"), a => a.hash)).toEqual(["#how-it-works", "#benchmark", "#faq"]);
  expect(screen.getAllByRole("link", { name: "Start a decision" }).map(link => link.getAttribute("href")))
    .toEqual(["/app", "/app"]);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(document.querySelector("#example")).toBeNull();
  expect(document.querySelector(".intro h1")?.textContent).toBe("Make the call. Check the evidence.");
  expect(Array.from(document.querySelectorAll(".beat h2"), el => el.textContent))
    .toEqual(["Migration decisions", "Library and framework choices", "Architecture adoption"]);
  const questions = JSON.parse(readFileSync("evals/topics.json", "utf8"));
  for (const id of ["q01", "q05", "q09"]) {
    const topic = questions.find((item: { id: string }) => item.id === id);
    expect(document.querySelector(".story")?.textContent).toContain(topic.question);
  }
  expect(fetchFn).not.toHaveBeenCalled();
});

test("walkthrough can be paused and resumed without research", () => {
  const { fetchFn } = landing();
  fireEvent.click(screen.getByRole("button", { name: "Pause demo" }));
  expect(document.querySelector(".demo")?.getAttribute("data-paused")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Play demo" }));
  expect(document.querySelector(".demo")?.getAttribute("data-paused")).toBe("false");
  expect(fetchFn).not.toHaveBeenCalled();
});

test("reduced motion shows the final q01 frame without autoplay", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  landing();
  expect(screen.queryByRole("button", { name: "Pause demo" })).toBeNull();
  expect(document.querySelector(".demo")?.getAttribute("data-complete")).toBe("true");
  expect(document.querySelector(".demo [data-highlight=true] .sourceId")?.textContent).toBe("S8");
});

function submit(text: string) {
  const field = screen.getByLabelText(/^(Decision|Follow-up) question$/);
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key: "Enter" });
}

test.each(["hey", "hi!", "thanks", "test", "who are you", "explain git", "git ke bare smjhao",
  "heyyy", "Docker kya hai", "how does Kubernetes work", "what is Docker", "batao", "good job", "how does this work"])
("local reply to %s never starts research or enters history", text => {
  const { fetchFn } = setup();
  submit(text);
  expect(document.querySelector(".questionBubble")?.textContent).toBe(text);
  expect(screen.getByRole("status").textContent).toContain("decision");
  fireEvent.click(screen.getByText("LangChain vs LangGraph?"));
  expect((screen.getByLabelText("Follow-up question") as HTMLTextAreaElement).value).toContain("LangChain");
  expect(fetchFn).not.toHaveBeenCalled();
  expect(localStorage.getItem(historyKey)).toBeNull();
});

test.each(["Redis vs Memcached?", "Should we migrate to Next.js 15?", "Docker?", "Postgres", "explain Git vs GitHub"])
("technical decision %s passes", text => {
  const { fetchFn } = setup();
  submit(text);
  expect(fetchFn).toHaveBeenCalledOnce();
});

test("follow-ups keep ordered turns and independent actions, with bounded context", async () => {
  const { emit, fetchFn, change } = setup();
  const writeText = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  submit("Upgrade?");
  await emit(output, success);
  submit("hello!");
  expect(fetchFn).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Add context"));
  change("Context", "Small team");
  submit("What about scaling?");
  expect(JSON.parse(String(fetchFn.mock.calls[1][1]?.body))).toEqual({
    question: "What about scaling?", context: "Small team\n\nPrevious question: Upgrade?\nRecommendation: Test first",
  });
  await emit({ ...output, markdown: "# Second" }, success);
  expect(Array.from(document.querySelectorAll(".questionBubble"), el => el.textContent)).toEqual(["Upgrade?", "hello!", "What about scaling?"]);
  expect(screen.getAllByText("Decision brief")).toHaveLength(2);
  for (const button of screen.getAllByLabelText("Copy")) await act(async () => { fireEvent.click(button); });
  expect(writeText.mock.calls).toEqual([[output.markdown], ["# Second"]]);
  await act(async () => { fireEvent.click(screen.getAllByLabelText("Share")[1]); });
  expect(writeText).toHaveBeenCalledTimes(3);
  const share = vi.fn();
  vi.stubGlobal("navigator", { share });
  await act(async () => { fireEvent.click(screen.getAllByLabelText("Share")[0]); });
  expect(share).toHaveBeenCalledWith({ title: brief.question, text: output.markdown });
  expect(withContext({ question: "Upgrade?", context: "x".repeat(1999) },
    [{ input: { question: "Git?" }, output, seconds: 1 }]).context?.length).toBe(limits.context);
  fireEvent.click(screen.getByText("New decision"));
  expect(document.querySelector(".turn")).toBeNull();
  fireEvent.click(screen.getByTitle("Upgrade?"));
  expect(document.querySelectorAll(".turn")).toHaveLength(3);
  cleanup();
  setup();
  expect(screen.getAllByText("Decision brief")).toHaveLength(2);
  expect(screen.getAllByLabelText("Copy")).toHaveLength(2);
  fireEvent.click(screen.getAllByText("Sources · 1")[0]);
  expect(screen.getByRole("dialog")).toBeTruthy();
});

test("history confirmation only for current chat or clear-all", async () => {
  const confirm = vi.fn(() => true);
  vi.stubGlobal("confirm", confirm);
  const { emit } = setup();
  for (const q of ["Git?", "Docker?"]) {
    fireEvent.click(screen.getByText("New decision"));
    submit(q);
    await emit(output, success);
  }
  fireEvent.click(screen.getByLabelText("Delete Git?"));
  expect(confirm).not.toHaveBeenCalled();
  confirm.mockReturnValueOnce(false);
  fireEvent.click(screen.getByLabelText("Delete Docker?"));
  expect(screen.getByTitle("Docker?")).toBeTruthy();
  fireEvent.click(screen.getByText("Clear all history"));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(historyKey)).toBeNull();
});

test("corrupt storage resets, quota failure leaves the thread usable", async () => {
  localStorage.setItem(historyKey, '{"bad":true}');
  setup();
  expect(localStorage.getItem(historyKey)).toBeNull();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error(); });
  submit("Redis?");
  expect(await screen.findByText(/Browser storage unavailable/)).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  expect(screen.getByText("Run cancelled.")).toBeTruthy();
});

test("refresh converts incomplete requests to retryable interruptions", () => {
  persist({ active: "a", chats: [{ id: "a", updated: 1, turns: [{ input: { question: "Docker?" }, phase: "Searching" }] }] });
  expect(restore().chats[0].turns[0].error).toContain("interrupted");
  expect(localReply("explain why we should adopt Docker")).toBeUndefined();
});
test("30 most recent research chats survive extra greeting-only turns", () => {
  let data = empty;
  for (let i = 0; i <= 30; i++) data = append(data, undefined, { input: { question: "Git " + i } });
  const greeting = { input: { question: "hi" }, reply: "Hello" };
  data = append(data, undefined, greeting);
  persist(append(data, data.chats[0], greeting));
  const saved = restore();
  expect(saved.chats).toHaveLength(30);
  expect(saved.chats[0].turns[0].input.question).toBe("Git 30");
  expect(saved.chats.at(-1)?.turns[0].input.question).toBe("Git 1");
});
