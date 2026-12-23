// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import SourceList from "../components/SourceList";
import { limits } from "../lib/research/models";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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

function setup(demo = true, local = false) {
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
  test("progress, early sources, cited brief, warning, latency and keyless request", async () => {
  const { generate, fill, emit, fetchFn } = setup();
  fill();
  fireEvent.click(generate);
  await emit({ type: "run_started" }, { type: "stage_started", stage: "search" });
  expect(generate.disabled).toBe(true);
  expect(screen.getByText("running")).toBeTruthy();
  await emit(early, { type: "stage_completed", stage: "search", durationMs: 400 });
  expect(screen.getByText(/completed · 0.40s/)).toBeTruthy();
  const source = screen.getByRole("link", { name: /Guide/ });
  expect(screen.queryByText("Test first")).toBeNull();
  await emit(output, success);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("Brief ready · 1.25s");
  expect(status.textContent).not.toMatch(/gemini|openai|tier|\$/i);
  expect(screen.getByRole("heading", { name: "Flagged claims" })).toBeTruthy();
  expect(screen.getByText("2 claims checked · 1 flagged")).toBeTruthy();
  expect(screen.getByText("Speed — unsupported").closest(".warning")).toBeTruthy();
  source.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole("button", { name: "[S1]" }));
  expect(source.getAttribute("aria-current")).toBe("true");
  expect(document.activeElement).toBe(source);
  expect(source.scrollIntoView).toHaveBeenCalled();
  const [url, request] = fetchFn.mock.calls[0];
  expect(url).toBe("/api/research");
  expect(JSON.parse(String(request?.body))).toEqual({ question: brief.question });
  expect(request?.headers).toMatchObject({ "x-model-provider": "gemini" });
  expect(request?.headers).not.toHaveProperty("x-gemini-key");
  expect(request?.headers).not.toHaveProperty("x-tavily-key");
  expect(localStorage.length + sessionStorage.length).toBe(0);
  expect(document.cookie).toBe("");
  expect(location.href).not.toContain("fixture");
  vi.stubGlobal("scrollTo", vi.fn());
  fireEvent.click(screen.getByText("New decision"));
  expect(screen.queryByLabelText(/API key/i)).toBeNull();
  expect((screen.getByLabelText("Decision question") as HTMLTextAreaElement).value).toBe("");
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
  expect(screen.getByText("Guide café")).toBeTruthy();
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
  expect(generate.disabled).toBe(false);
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
  expect(screen.getAllByText(/Your question is sent to search and AI providers/)).toHaveLength(2);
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
    fireEvent.click(generate);
    await emit({ type: "run_failed", stage: "search", status: "failed", errorCode: "provider_timeout",
      message: "Timeout", latencySeconds: 1 });
    expect(document.activeElement?.id).toBe("outcome");
  }
  expect(fetchFn.mock.calls[0][1]?.headers).toEqual({
    "Content-Type": "application/json", "x-model-provider": "gemini",
  });
  expect(generate.disabled).toBe(true);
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
  expect(document.activeElement).toBe(alert);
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
  const badge = screen.getByText("S10");
  expect(getComputedStyle(badge).whiteSpace).toBe("nowrap");
  const link = screen.getByRole("link", { name: /Guide/ });
  link.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole("button", { name: "[S10]" }));
  expect(document.activeElement).toBe(link);
  expect(link.getAttribute("aria-current")).toBe("true");
  expect(link.scrollIntoView).toHaveBeenCalledOnce();
});

test("landing page presents the decision form without credentials or selectors", () => {
  setup();
  expect(screen.getByRole("heading", { level: 1 }).textContent)
    .toBe("Make the call. Check the evidence.");
  expect(screen.getByRole("textbox", { name: "Decision question" })).toBeTruthy();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(document.querySelector('input[type="password"]')).toBeNull();
});

test("timeline shows only streamed durations and real workflow stages", async () => {
  const { generate, fill, emit } = setup();
  fill();
  fireEvent.click(generate);
  const steps = screen.getByRole("list", { name: "Research progress" });
  expect(Array.from(steps.querySelectorAll("strong"), e => e.textContent))
    .toEqual(["Search the web", "Draft the brief", "Verify findings"]);
  expect(steps.querySelectorAll(".running").length).toBe(0);
  await emit({ type: "stage_started", stage: "search" },
    { type: "stage_completed", stage: "search", durationMs: 1270 },
    { type: "stage_started", stage: "synthesis" });
  expect(steps.querySelector(".completed")?.textContent).toContain("1.27s");
  expect(steps.querySelector(".running strong")?.textContent).toBe("Draft the brief");
  expect(steps.querySelector(".pending strong")?.textContent).toBe("Verify findings");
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

test("saved q01 example links to real sources and gives way to live progress", () => {
  const { generate, fetchFn } = setup();
  expect(screen.getByRole("heading", { name: "Should we migrate from Next.js 14 to Next.js 15 now?" })).toBeTruthy();
  const source = document.getElementById("S10")!;
  expect(source.getAttribute("href")).toBe("https://www.luckymedia.dev/blog/next-js-15-an-early-look-and-release-date");
  source.scrollIntoView = vi.fn();
  const chip = screen.getByRole("button", { name: "[S10]" });
  fireEvent.mouseEnter(chip);
  expect(source.hasAttribute("data-preview")).toBe(true);
  fireEvent.mouseLeave(chip);
  expect(source.hasAttribute("data-preview")).toBe(false);
  fireEvent.focus(chip);
  expect(source.hasAttribute("data-preview")).toBe(true);
  expect(source.scrollIntoView).not.toHaveBeenCalled();
  fireEvent.blur(chip);
  fireEvent.click(chip);
  expect(source.getAttribute("aria-current")).toBe("true");
  expect(document.activeElement).toBe(source);
  expect(source.scrollIntoView).toHaveBeenCalledOnce();
  for (const button of document.querySelectorAll(".examples button")) {
    fireEvent.click(button);
    expect((screen.getByLabelText("Decision question") as HTMLTextAreaElement).value).toBe(button.getAttribute("title"));
  }
  expect(fetchFn).not.toHaveBeenCalled();
  fireEvent.click(generate);
  expect(screen.queryByText("Example decision brief")).toBeNull();
  expect(screen.queryByText("How it works")).toBeNull();
  expect(screen.queryByText("20/20")).toBeNull();
  expect(screen.queryByText("Frequently asked questions")).toBeNull();
});

test("benchmark labels include the measured denominators and human judgments", () => {
  setup();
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
  fireEvent.click(screen.getByText("Download Markdown"));
  expect(click).toHaveBeenCalledOnce();
  const reader = new FileReader();
  const bytes = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
  reader.readAsArrayBuffer(vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob);
  expect(Array.from(new Uint8Array(await bytes as ArrayBuffer))).toEqual(Array.from(encode(markdown)));
});

test("compact indigo question bar contains Generate and only counts entered characters", () => {
  const { generate, change, fetchFn } = setup();
  const css = readFileSync("app/globals.css", "utf8");
  expect(css).toMatch(/--indigo: #4F46E5/i);
  expect(css).toMatch(/--indigo: #818CF8/i);
  expect(css).toMatch(/\.primary \{[^}]*background: var\(--indigo\)/);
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

test("example and complete live briefs count their own checked claims", async () => {
  const { generate, fill, emit } = setup();
  expect(screen.getByText("3 claims checked · 0 flagged", { selector: ".claims .row span" })).toBeTruthy();
  expect(screen.getByText(/All claims checked against their sources/).closest(".clear")).toBeTruthy();
  fill();
  fireEvent.click(generate);
  await emit({ ...output, brief: { ...brief, unsupportedClaims: [] } }, success);
  expect(screen.getByText("1 claim checked · 0 flagged")).toBeTruthy();
  expect(screen.getByText("All claims checked against their sources — nothing flagged.")).toBeTruthy();
});

test("FAQ has three expandable questions without triggering research", () => {
  const { fetchFn } = setup();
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

test("local Geist fonts, no hero description, and decorative footer", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  expect(layout).toContain("next/font/local");
  expect(layout).toContain("Geist-Variable.woff2");
  expect(layout).toContain("GeistMono-Variable.woff2");
  expect(layout).not.toMatch(/https?:|next\/font\/google/);
  setup();
  expect(document.querySelector(".intro h1 + p")).toBeNull();
  expect(document.querySelector(".footerMark")?.getAttribute("aria-hidden")).toBe("true");
});

test("section links target the example without research and disappear in the workspace", () => {
  vi.stubGlobal("scrollTo", vi.fn());
  const { generate, fill, fetchFn } = setup();
  const nav = screen.getByRole("navigation", { name: "Sections" });
  expect(Array.from(nav.querySelectorAll("a"), a => a.hash)).toEqual(["#example", "#benchmark", "#faq"]);
  const link = screen.getByRole("link", { name: "See an example brief" });
  expect(link.getAttribute("href")).toBe("#example");
  expect(document.querySelector("#example")).toBeTruthy();
  fireEvent.click(link);
  expect(fetchFn).not.toHaveBeenCalled();
  fill();
  fireEvent.click(generate);
  expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  expect(document.querySelector(".demo")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Decidra" }));
  expect(fetchFn.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(screen.getByRole("navigation", { name: "Sections" })).toBeTruthy();
});

test("walkthrough can be paused and resumed without research", () => {
  const { fetchFn } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Pause demo" }));
  expect(document.querySelector(".demo")?.getAttribute("data-paused")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Play demo" }));
  expect(document.querySelector(".demo")?.getAttribute("data-paused")).toBe("false");
  expect(fetchFn).not.toHaveBeenCalled();
});

test("reduced motion shows the final q01 frame without autoplay", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  setup();
  expect(screen.queryByRole("button", { name: "Pause demo" })).toBeNull();
  expect(document.querySelector(".demo")?.getAttribute("data-complete")).toBe("true");
  expect(document.querySelector(".demo [data-highlight=true] .sourceId")?.textContent).toBe("S8");
});

test("submitting a follow-up keeps the workspace and uses the new question", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  const { generate, fill, emit, change, fetchFn } = setup();
  fill();
  fireEvent.click(generate);
  await emit(output, success);
  change("Follow-up question", "What about scaling?");
  fireEvent.click(document.querySelector(".nextComposer .send")!);
  expect(fetchFn).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetchFn.mock.calls[1][1]?.body)).question).toBe("What about scaling?");
  expect((screen.getByLabelText("Decision question") as HTMLTextAreaElement).value).toBe("What about scaling?");
  expect(screen.queryByText("Example decision brief")).toBeNull();
  expect(screen.getByText("Cancel")).toBeTruthy();
});
