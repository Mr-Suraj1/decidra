import { expect, test, vi } from "vitest";
import { DecisionBriefSchema, type SourceRecord } from "../lib/research/models";
import { synthesizeBrief } from "../lib/research/synthesis";

const sources: SourceRecord[] = Array.from({ length: 5 }, (_, index) => ({
  id: `S${index + 1}`,
  title: `Guide ${index}`,
  url: `https://example.org/docs/${index}`,
  snippet: `Evidence ${index}`,
  sourceType: "official_docs",
  publishedDate: "2026-01-01",
}));
const request = {
  input: { question: "Upgrade?", context: "Small team", options: ["Stay", "Upgrade"] },
  sources, apiKey: "fixture-only",
};
const draft = {
  recommendation: "Upgrade after testing.",
  confidence: "medium",
  reasons: [{ text: "New features", sourceIds: ["S2"] }],
  risks: [{ text: "Compatibility", sourceIds: ["S1", "S3"] }],
  changeConditions: ["Compatibility fails"],
  nextSteps: ["Run tests"],
  unsupportedClaims: ["Unclear cost"],
};

function provider(content = JSON.stringify(draft)) {
  return vi.fn<typeof fetch>(async () => Response.json({
    choices: [{ finish_reason: "stop", message: { content } }],
  }));
}

test("requests only the writer fields and restores authoritative evidence", async () => {
  const fetchFn = provider();
  const brief = await synthesizeBrief({ ...request, fetchFn });
  expect(DecisionBriefSchema.parse(brief)).toEqual(brief);
  expect(brief.sources).toEqual(sources);
  expect(brief.question).toBe(request.input.question);
  expect(brief.context).toBe(request.input.context);
  expect([...brief.reasons, ...brief.risks].map(f => f.sourceIds)).toEqual([["S2"], ["S1", "S3"]]);
  expect(brief.reasons[0].supported).toBe(false);
  expect(fetchFn).toHaveBeenCalledTimes(1);
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/chat/completions");
  expect(init?.redirect).toBe("error");
  const headers = new Headers(init?.headers);
  expect(headers.get("Authorization")).toBe("Bearer fixture-only");
  headers.delete("Authorization");
  expect(JSON.stringify({ ...init, headers: [...headers] })).not.toContain(request.apiKey);
  const body = JSON.parse(String(init?.body));
  expect(body.response_format.json_schema.strict).toBe(true);
  const data = JSON.parse(body.messages[1].content);
  expect(data).toMatchObject(request.input);
  expect(data.sources).toEqual(sources.map(({ id, title, url, snippet, sourceType }) =>
    ({ id, title, url, snippet, sourceType })));
});

test.each([
  [{ input: { question: " " } }, "invalid_input"],
  [{ sources: [{ ...sources[0], id: "bad" }] }, "invalid_input"],
  [{ apiKey: " " }, "missing_api_key"],
  [{ sources: sources.slice(0, 4) }, "insufficient_evidence"],
] as const)("rejects invalid prerequisites before calling OpenAI (%s)", async (change, code) => {
  const fetchFn = provider();
  await expect(synthesizeBrief({ ...request, ...change, sources: "sources" in change ? [...change.sources] : sources, fetchFn })).rejects.toMatchObject({
    code, sources: code === "insufficient_evidence" ? sources.slice(0, 4) : [],
  });
  expect(fetchFn).not.toHaveBeenCalled();
});

test("moves uncited reasons and risks into unsupported claims", async () => {
  const fetchFn = provider(JSON.stringify({
    ...draft, reasons: [{ text: "Fast", sourceIds: [] }], risks: [{ text: "Slow", sourceIds: [] }],
  }));
  expect(await synthesizeBrief({ ...request, fetchFn })).toMatchObject({
    reasons: [], risks: [], unsupportedClaims: ["Unclear cost", "Fast", "Slow"],
  });
});

test.each(["bad JSON", "{}", JSON.stringify({ ...draft, confidence: "certain" })])(
  "rejects invalid writer output %s", async content => {
    const fetchFn = provider(content);
    await expect(synthesizeBrief({ ...request, fetchFn })).rejects.toMatchObject({
      code: "invalid_provider_response",
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  },
);

test.each([
  [400, "invalid_input", 1], [401, "invalid_api_key", 1], [403, "invalid_api_key", 1],
  [429, "provider_rate_limited", 3], [500, "provider_unavailable", 3],
] as const)("bounds retries for HTTP %i", async (status, code, calls) => {
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status }));
  await expect(synthesizeBrief({ ...request, fetchFn })).rejects.toMatchObject({ code });
  expect(fetchFn).toHaveBeenCalledTimes(calls);
});

test("recovers after a transient server failure", async () => {
  const fetchFn = provider().mockResolvedValueOnce(new Response(null, { status: 500 }));
  expect((await synthesizeBrief({ ...request, fetchFn })).sources).toEqual(sources);
  expect(fetchFn).toHaveBeenCalledTimes(2);
});
