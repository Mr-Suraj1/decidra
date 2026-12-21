import { expect, test, vi } from "vitest";
import { ResearchError } from "../lib/research/errors";
import type { DecisionBrief, SourceRecord } from "../lib/research/models";
import { runResearchPipeline, RunEventSchema, type RunEvent } from "../lib/research/pipeline";
import { renderBriefMarkdown } from "../lib/research/rendering";
import { searchSources } from "../lib/research/search";
import { synthesizeBrief } from "../lib/research/synthesis";
import { reviewBrief, validateCitations } from "../lib/research/verification";

const sources: SourceRecord[] = Array.from({ length: 5 }, (_, i) => ({
  id: `S${i + 1}`, title: "Guide", snippet: "Evidence", url: `https://example.org/docs/${i}`,
  sourceType: "official_docs",
}));
const input = { question: "Upgrade?" };
const draft: DecisionBrief = {
  ...input, sources, recommendation: "Try it.", confidence: "low",
  reasons: [{ text: "Feature", sourceIds: ["S1"], supported: false }],
  risks: [], unsupportedClaims: [], changeConditions: [], nextSteps: [],
};
const brief = { ...draft, reasons: [{ ...draft.reasons[0], supported: true }] };

function fixture() {
  const stages = {
    search: vi.fn<typeof searchSources>().mockResolvedValue(sources),
    synthesis: vi.fn<typeof synthesizeBrief>().mockResolvedValue(draft),
    verification: vi.fn<typeof reviewBrief>().mockResolvedValue({
      ...validateCitations(brief), verificationStatus: "reviewed", verdicts: [],
    }),
  };
  return { input, stages, openaiKey: "fixture-a", tavilyKey: "fixture-b" };
}

async function collect(options: Parameters<typeof runResearchPipeline>[0]) {
  const events: RunEvent[] = [];
  for await (const event of runResearchPipeline(options)) events.push(RunEventSchema.parse(event));
  expect(events.filter(e => "status" in e)).toEqual([events.at(-1)]);
  expect(events.at(-1)).toMatchObject({ latencySeconds: expect.any(Number) });
  return events;
}

test("emits early evidence, ordered stages and the verified Markdown", async () => {
  const events = await collect(fixture());
  expect(events.map(e => "stage" in e ? [e.type, e.stage] : e.type)).toEqual([
    "run_started", ["stage_started", "search"], "sources_found", ["stage_completed", "search"],
    ["stage_started", "synthesis"], ["stage_completed", "synthesis"],
    ["stage_started", "verification"], ["stage_completed", "verification"],
    "brief_ready", "run_completed",
  ]);
  expect(events[2]).toEqual({ type: "sources_found", sources });
  expect(events.at(-2)).toEqual({ type: "brief_ready", brief, markdown: renderBriefMarkdown(brief) });
  expect(events.at(-1)).toMatchObject({ status: "success" });
  expect(events.at(-1)).not.toHaveProperty("costEstimate");
});

test.each(["return", "throw"])("thin search results (%s) stop before synthesis", async mode => {
  const request = fixture();
  const few = sources.slice(0, 3);
  if (mode === "return") request.stages.search.mockResolvedValue(few);
  else request.stages.search.mockRejectedValue(new ResearchError("insufficient_evidence", few));
  expect((await collect(request)).at(-1)).toMatchObject({
    type: "run_failed", status: "failed", stage: "search", errorCode: "insufficient_evidence", sources: few,
  });
  expect(request.stages.synthesis).not.toHaveBeenCalled();
});

test("killed provider ends synthesis once without rerunning or reviewing", async () => {
  const request = fixture();
  request.stages.synthesis.mockRejectedValue(new ResearchError("provider_unavailable"));
  expect((await collect(request)).at(-1)).toMatchObject({
    type: "run_failed", stage: "synthesis", errorCode: "provider_unavailable",
  });
  expect(request.stages.search).toHaveBeenCalledTimes(1);
  expect(request.stages.synthesis).toHaveBeenCalledTimes(1);
  expect(request.stages.verification).not.toHaveBeenCalled();
});

test("reviewer outage retains citation moves and reports partial", async () => {
  const request = fixture();
  const checked = validateCitations({
    ...draft, risks: [{ text: "Invented", sourceIds: ["S99"], supported: false }],
  });
  request.stages.verification.mockResolvedValue({
    ...checked, verificationStatus: "reviewer_unavailable", errorCode: "provider_timeout",
  });
  const events = await collect(request);
  expect(events.at(-2)).toMatchObject({ type: "brief_ready", brief: checked.brief });
  expect(events.at(-1)).toMatchObject({
    status: "partial", errorCode: "provider_timeout", message: expect.stringContaining("Reviewer unavailable"),
  });
});

test("zero remaining reasons gives a partial brief", async () => {
  const request = fixture();
  request.stages.verification.mockResolvedValue({
    ...validateCitations({ ...draft, reasons: [] }), verificationStatus: "insufficient_evidence",
  });
  expect((await collect(request)).at(-1)).toMatchObject({ status: "partial", errorCode: "insufficient_evidence" });
});

test.each(["deadline", "disconnect"])("interrupts a hung stage on %s", async mode => {
  const request = fixture();
  const controller = new AbortController();
  request.stages.search.mockImplementation(() => new Promise(() => {
    if (mode === "disconnect") queueMicrotask(() => controller.abort());
  }));
  const events = await collect({ ...request, signal: controller.signal, deadlineMs: 25 });
  expect(events.at(-1)).toMatchObject({
    status: "failed", stage: "search", errorCode: "provider_timeout",
    message: expect.stringContaining(mode === "deadline" ? "deadline" : "cancelled"),
  });
  expect(request.stages.search.mock.calls[0][0].signal?.aborted).toBe(true);
  expect(request.stages.synthesis).not.toHaveBeenCalled();
});

test("accumulates reported usage including cached input from both calls", async () => {
  const request = fixture();
  request.stages.synthesis.mockImplementation(async ({ onUsage }) => {
    onUsage?.({ prompt_tokens: 1000, completion_tokens: 100 });
    return draft;
  });
  request.stages.verification.mockImplementation(async ({ onUsage }) => {
    onUsage?.({ prompt_tokens: 100, prompt_tokens_details: { cached_tokens: 100 }, completion_tokens: 10 });
    return { ...validateCitations(brief), verificationStatus: "reviewed", verdicts: [] };
  });
  expect((await collect(request)).at(-1)).toMatchObject({ costEstimate: expect.closeTo(0.0012525, 9) });
});

test("real stages exchange validated provider fixtures and report actual usage", async () => {
  const completion = (output: unknown) => Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(output) } }],
    usage: { prompt_tokens: 100, completion_tokens: 10 },
  });
  const fetchFn = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({
      results: sources.map(({ title, url, snippet }) => ({ title, url, content: snippet })),
    }))
    .mockResolvedValueOnce(completion({
      recommendation: draft.recommendation, confidence: draft.confidence,
      reasons: [{ text: "Feature", sourceIds: ["S1"] }],
      risks: [], changeConditions: [], nextSteps: [], unsupportedClaims: [],
    }))
    .mockResolvedValueOnce(completion({
      verdicts: [{ index: 0, verdict: "supported", reason: "S1 describes the feature." }],
    }));
  vi.stubGlobal("fetch", fetchFn);
  try {
    const events = await collect({ input, openaiKey: "fixture-a", tavilyKey: "fixture-b" });
    expect(events.at(-2)).toMatchObject({ type: "brief_ready", brief });
    expect(events.at(-1)).toMatchObject({ status: "success", costEstimate: expect.closeTo(0.00024, 9) });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
