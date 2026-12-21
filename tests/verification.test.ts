import { expect, test, vi } from "vitest";
import type { DecisionBrief } from "../lib/research/models";
import { reviewBrief, validateCitations } from "../lib/research/verification";

function fixture(): DecisionBrief {
  return {
    question: "Upgrade?", recommendation: "Test first.", confidence: "medium",
    reasons: [
      { text: "New API", sourceIds: ["S1"], supported: false },
      { text: "Always faster", sourceIds: ["S2"], supported: false },
    ],
    risks: [{ text: "Breaks plugins", sourceIds: ["S3"], supported: false }],
    sources: Array.from({ length: 5 }, (_, index) => ({
      id: `S${index + 1}`, title: `Guide ${index}`, snippet: `Evidence ${index}`,
      url: `https://example.org/${index}`, sourceType: "official_docs",
    })),
    unsupportedClaims: ["Unknown cost"], changeConditions: [], nextSteps: [],
  };
}

const decisions = [
  { index: 0, verdict: "supported", reason: "S1 documents the API." },
  { index: 1, verdict: "overstated", reason: "S2 covers one benchmark." },
  { index: 2, verdict: "unsupported", reason: "S3 omits plugins." },
];

function provider(content = JSON.stringify({ verdicts: decisions })) {
  return vi.fn<typeof fetch>(async () => Response.json({
    choices: [{ finish_reason: "stop", message: { content } }],
  }));
}

const apiKey = "fixture-only";

test("valid citations preserve the brief and report exact counts", () => {
  const brief = fixture();
  const result = validateCitations(brief);
  expect(result.brief).toEqual(brief);
  expect(result.brief).not.toBe(brief);
  expect(result.counts).toEqual({
    checked: 3, kept: 3, moved: 0, totalCitations: 3,
    resolvedCitations: 3, citationResolutionRate: 1,
  });
});

test("fake citation S99 invalidates the entire finding even alongside S1", () => {
  const brief = fixture();
  brief.reasons[0].sourceIds.push("S99");
  const original = structuredClone(brief);
  const result = validateCitations(brief);
  expect(result.brief.reasons).toEqual([brief.reasons[1]]);
  expect(result.brief.unsupportedClaims).toEqual(["Unknown cost", "New API — Unverified citation (S99)"]);
  expect(result.counts).toMatchObject({ checked: 3, kept: 2, moved: 1, citationResolutionRate: 0.75 });
  expect(brief).toEqual(original);
});

test("empty citations lose all reasons even if a risk survives", () => {
  const brief = fixture();
  for (const reason of brief.reasons) reason.sourceIds = [];
  const result = validateCitations(brief);
  expect(result.insufficientEvidence).toBe(true);
  expect(result.brief.reasons).toEqual([]);
  expect(result.brief.risks).toEqual(brief.risks);
  expect(result.brief.unsupportedClaims[1]).toContain("no citations");
});

test("counts distinct citations within each finding in original order", () => {
  const brief = fixture();
  brief.risks[0].sourceIds = ["S3", "S1", "S3"];
  const result = validateCitations(brief);
  expect(result.brief.risks[0].sourceIds).toEqual(["S3", "S1"]);
  expect(result.counts.totalCitations).toBe(4);
});

test("no citations yields zero resolution and skips the reviewer", async () => {
  const brief = fixture();
  for (const finding of [...brief.reasons, ...brief.risks]) finding.sourceIds = [];
  const fetchFn = provider();
  const result = await reviewBrief({ brief, apiKey, fetchFn });
  expect(result.counts.citationResolutionRate).toBe(0);
  expect(result.verificationStatus).toBe("insufficient_evidence");
  expect(fetchFn).not.toHaveBeenCalled();
});

test("reviews only resolved evidence and preserves flag order despite shuffled verdicts", async () => {
  const brief = fixture();
  brief.reasons.unshift({ text: "Invented", sourceIds: ["S99"], supported: false });
  const original = structuredClone(brief);
  const fetchFn = provider(JSON.stringify({ verdicts: [...decisions].reverse() }));
  const result = await reviewBrief({ brief, apiKey, fetchFn });
  expect(result.verificationStatus).toBe("reviewed");
  expect(result.brief.reasons).toEqual([{ ...brief.reasons[1], supported: true }]);
  expect(result.brief.risks).toEqual([]);
  expect(result.brief.unsupportedClaims).toEqual([
    "Unknown cost", "Invented — Unverified citation (S99)",
    "Always faster — overstated: S2 covers one benchmark.",
    "Breaks plugins — unsupported: S3 omits plugins.",
  ]);
  expect(brief).toEqual(original);
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/chat/completions");
  expect(init?.redirect).toBe("error");
  const body = JSON.parse(String(init?.body));
  expect(body.response_format.json_schema.strict).toBe(true);
  expect(init?.body).not.toContain(apiKey);
  const evidence = JSON.parse(body.messages[1].content);
  expect(evidence.findings).toHaveLength(3);
  expect(evidence.sources).toEqual(brief.sources.slice(0, 3).map(({ id, title, snippet }) =>
    ({ id, title, snippet })));
});

test("review can remove every remaining reason", async () => {
  const fetchFn = provider(JSON.stringify({ verdicts: decisions.map(item =>
    ({ ...item, verdict: "unsupported" })) }));
  const result = await reviewBrief({ brief: fixture(), apiKey, fetchFn });
  expect(result.insufficientEvidence).toBe(true);
  expect(result.brief.reasons).toEqual([]);
});

test.each([
  ["malformed JSON", "bad"],
  ["missing verdict", JSON.stringify({ verdicts: decisions.slice(1) })],
  ["duplicate index", JSON.stringify({ verdicts: [decisions[0], decisions[0], decisions[2]] })],
  ["unknown index", JSON.stringify({ verdicts: [...decisions.slice(0, 2), { ...decisions[2], index: 99 }] })],
  ["foreign citation", JSON.stringify({ verdicts: [{ ...decisions[0], reason: "S99 confirms." }, ...decisions.slice(1)] })],
])("rejects %s without applying partial verdicts", async (_, content) => {
  const brief = fixture();
  const fetchFn = provider(content);
  expect(await reviewBrief({ brief, apiKey, fetchFn })).toMatchObject({
    brief, verificationStatus: "reviewer_unavailable", errorCode: "invalid_provider_response",
  });
  expect(fetchFn).toHaveBeenCalledTimes(1);
});

test.each([
  [400, "invalid_input", 1], [401, "invalid_api_key", 1], [403, "invalid_api_key", 1],
  [429, "provider_rate_limited", 3], [500, "provider_unavailable", 3],
] as const)("HTTP %i keeps citation checks and bounds attempts", async (status, errorCode, attempts) => {
  const brief = fixture();
  brief.risks[0].sourceIds = ["S99"];
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status }));
  const result = await reviewBrief({ brief, apiKey, fetchFn });
  expect(result).toMatchObject({
    ...validateCitations(brief), verificationStatus: "reviewer_unavailable", errorCode,
  });
  expect(fetchFn).toHaveBeenCalledTimes(attempts);
});

test("missing key fails before fetching", async () => {
  const fetchFn = provider();
  await expect(reviewBrief({ brief: fixture(), fetchFn })).rejects.toMatchObject({ code: "missing_api_key" });
  expect(fetchFn).not.toHaveBeenCalled();
});

test.each(["deadline", "external"])("preserves the checked brief on %s abort", async mode => {
  vi.useFakeTimers();
  try {
    const brief = fixture();
    const controller = new AbortController();
    const fetchFn = vi.fn<typeof fetch>((_, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("cancelled")));
    }));
    const pending = reviewBrief({ brief, apiKey, fetchFn, signal: controller.signal });
    if (mode === "external") controller.abort();
    else vi.advanceTimersByTime(60_000);
    expect(await pending).toMatchObject({
      brief, verificationStatus: "reviewer_unavailable", errorCode: "provider_timeout",
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
