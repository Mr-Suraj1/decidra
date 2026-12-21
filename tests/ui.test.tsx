// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Home from "../app/page";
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

function setup() {
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({
    start(controller) { stream = controller; },
  })));
  vi.stubGlobal("fetch", fetchFn);
  render(<Home />);
  const generate = screen.getByRole("button", { name: "Generate decision brief" }) as HTMLButtonElement;
  const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  function fill() {
    change("Decision question", brief.question);
    change("Model provider", "openai");
    change("OpenAI API key", "fixture-openai");
    change("Tavily API key", "fixture-tavily");
  }
  async function emit(...events: RunEvent[]) {
    await act(async () => {
      for (const event of events) stream.enqueue(encode(JSON.stringify(event) + "\n"));
    });
  }
  return { fetchFn, generate, change, fill, emit };
}

test("examples only fill the question and both keys are required", () => {
  const { generate, fetchFn, change } = setup();
  expect(generate.disabled).toBe(true);
  fireEvent.click(screen.getByText(/Should we migrate/));
  expect((screen.getByLabelText("Decision question") as HTMLTextAreaElement).value).toContain("Next.js");
  expect(fetchFn).not.toHaveBeenCalled();
  change("Model provider", "openai");
  change("OpenAI API key", "fixture");
  expect(generate.disabled).toBe(true);
  change("Tavily API key", "fixture");
  expect(generate.disabled).toBe(false);
  change("Decision question", "   ");
  expect(generate.disabled).toBe(true);
  fireEvent.click(screen.getByText("Clear keys"));
  expect((screen.getByLabelText("OpenAI API key") as HTMLInputElement).value).toBe("");
});

test("progress, early sources, cited brief, warning, latency and memory-only keys", async () => {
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
  expect(screen.getByText(/Brief complete.*1.25s/)).toBeTruthy();
  expect(screen.getByText("Speed — unsupported").closest(".warning")).toBeTruthy();
  source.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole("button", { name: "[S1]" }));
  expect(source.getAttribute("aria-current")).toBe("true");
  expect(document.activeElement).toBe(source);
  expect(source.scrollIntoView).toHaveBeenCalled();
  const [url, request] = fetchFn.mock.calls[0];
  expect(url).toBe("/api/research");
  expect(JSON.parse(String(request?.body))).toEqual({ question: brief.question });
  expect(request?.headers).toMatchObject({ "x-openai-key": "fixture-openai", "x-tavily-key": "fixture-tavily" });
  expect(localStorage.length + sessionStorage.length).toBe(0);
  vi.stubGlobal("scrollTo", vi.fn());
  fireEvent.click(screen.getByText("New decision"));
  expect((screen.getByLabelText("Tavily API key") as HTMLInputElement).value).toBe("fixture-tavily");
  expect((screen.getByLabelText("Decision question") as HTMLTextAreaElement).value).toBe("");
});

test("partial retains brief and explains missing review", async () => {
  const { fill, generate, emit } = setup();
  fill();
  fireEvent.click(generate);
  await emit({ ...output, brief: { ...brief, unsupportedClaims: [] } },
    { ...success, status: "partial", errorCode: "provider_timeout", message: "Reviewer unavailable." });
  expect(screen.getByText(/Reviewer unavailable/).classList.contains("partial")).toBe(true);
  expect(screen.getByText("Test first")).toBeTruthy();
  expect(screen.getByText("No unsupported claims were flagged")).toBeTruthy();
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

test("switches key links, clears the old credential and sends only the selected key", async () => {
  const { generate, change, fetchFn, emit } = setup();
  expect(screen.getByRole("link", { name: /free Gemini/ }).getAttribute("href"))
    .toBe("https://aistudio.google.com/apikey");
  change("Gemini API key", "first-fixture");
  change("Model provider", "openai");
  expect((screen.getByLabelText("OpenAI API key") as HTMLInputElement).value).toBe("");
  expect(screen.getByRole("link", { name: /OpenAI/ }).getAttribute("href")).toBe("https://platform.openai.com/");
  change("OpenAI API key", "second-fixture");
  change("Model provider", "gemini");
  expect((screen.getByLabelText("Gemini API key") as HTMLInputElement).value).toBe("");
  change("Decision question", brief.question);
  change("Gemini API key", "gemini-fixture");
  change("Tavily API key", "tavily-fixture");
  fireEvent.click(generate);
  await emit(output, success);
  const init = fetchFn.mock.calls[0][1];
  expect(init?.headers).toMatchObject({ "x-model-provider": "gemini", "x-gemini-key": "gemini-fixture" });
  expect(init?.headers).not.toHaveProperty("x-openai-key");
  expect(screen.getByText(/Gemini free tier: \$0/)).toBeTruthy();
  expect(localStorage.length + sessionStorage.length).toBe(0);
});
