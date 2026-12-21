import { expect, test, vi } from "vitest";
import { DecisionBriefSchema } from "../lib/research/models";
import { synthesizeBrief } from "../lib/research/synthesis";
import { reviewBrief } from "../lib/research/verification";

const request = {
  input: { question: "Upgrade?" },
  provider: "gemini" as const,
  apiKey: "fixture-only",
  sources: Array.from({ length: 5 }, (_, index) => ({
    id: `S${index + 1}`, title: "Guide", snippet: "Evidence",
    sourceType: "official_docs" as const, url: `https://example.org/docs/${index}`,
  })),
};

const draft = {
  recommendation: "Test first", confidence: "medium",
  reasons: [
    { text: "Feature", sourceIds: ["S1"] },
    { text: "Fast", sourceIds: ["S2"] },
    { text: "Uncited", sourceIds: [] },
  ],
  risks: [{ text: "Breakage", sourceIds: ["S3"] }],
  changeConditions: [], nextSteps: [], unsupportedClaims: [],
};

function fixture(text: string) {
  return vi.fn<typeof fetch>(async () => Response.json({
    candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
  }));
}

test("Gemini requests a constrained brief, preserves evidence and flags uncited reasons", async () => {
  const fetchFn = fixture(JSON.stringify(draft));
  const brief = await synthesizeBrief({ ...request, fetchFn });
  expect(DecisionBriefSchema.parse(brief)).toEqual(brief);
  expect(brief.sources).toEqual(request.sources);
  expect(brief.reasons).toHaveLength(2);
  expect(brief.unsupportedClaims).toEqual(["Uncited"]);
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
  expect(init?.headers).toMatchObject({ "x-goog-api-key": request.apiKey });
  expect(init?.body).not.toContain(request.apiKey);
  const config = JSON.parse(String(init?.body)).generationConfig;
  expect(config.responseMimeType).toBe("application/json");
  expect(config.responseJsonSchema.required).toContain("reasons");
});

test("Gemini review applies all three verdicts in finding order", async () => {
  const brief = await synthesizeBrief({ ...request, fetchFn: fixture(JSON.stringify(draft)) });
  const fetchFn = fixture(JSON.stringify({ verdicts: [
    { index: 0, verdict: "supported", reason: "S1 confirms it." },
    { index: 1, verdict: "overstated", reason: "S2 is limited." },
    { index: 2, verdict: "unsupported", reason: "S3 omits it." },
  ] }));
  const result = await reviewBrief({ ...request, brief, fetchFn });
  expect(result.verificationStatus).toBe("reviewed");
  expect(result.brief.reasons).toEqual([{ ...draft.reasons[0], supported: true }]);
  expect(result.brief.risks).toEqual([]);
  expect(result.brief.unsupportedClaims).toEqual([
    "Uncited", "Fast — overstated: S2 is limited.", "Breakage — unsupported: S3 omits it.",
  ]);
});

test.each([
  [429, "provider_rate_limited", 3], [401, "invalid_api_key", 1],
  [403, "invalid_api_key", 1], [500, "provider_unavailable", 3],
] as const)("Gemini HTTP %i uses bounded error handling", async (status, code, attempts) => {
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status }));
  await expect(synthesizeBrief({ ...request, fetchFn })).rejects.toMatchObject({ code });
  expect(fetchFn).toHaveBeenCalledTimes(attempts);
});

test.each(["bad JSON", "{}"])("Gemini rejects invalid structured output %s", async text => {
  await expect(synthesizeBrief({ ...request, fetchFn: fixture(text) }))
    .rejects.toMatchObject({ code: "invalid_provider_response" });
});
