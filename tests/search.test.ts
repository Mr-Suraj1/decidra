import { expect, test, vi } from "vitest";
import { searchSources } from "../lib/research/search";
import { ResearchInputSchema, SourceRecordSchema } from "../lib/research/models";

const input = { question: "  Which library? ", apiKey: "fixture" };
const results = [
  "https://blog.example.com/post",
  "https://example.com/overview",
  "https://github.com/example/library",
  "https://docs.example.com/start/",
  "https://example.com/release-notes",
  "https://example.com/docs/setup",
].map((url, index) => ({ url, title: ` Title ${index} `, content: " snippet " }));

function fixture(payload: unknown = { results }) {
  return vi.fn<typeof fetch>().mockImplementation(async () => Response.json(payload));
}

test("queries only Tavily and ranks and numbers evidence deterministically", async () => {
  const fetchFn = fixture();
  const request = { ...input, options: ["A", " B "], fetchFn };
  const sources = await searchSources(request);
  expect(fetchFn).toHaveBeenCalledExactlyOnceWith("https://api.tavily.com/search", expect.objectContaining({
    method: "POST",
    redirect: "error",
    body: JSON.stringify({ query: "Which library? A B", max_results: 10 }),
  }));
  expect(sources.map(({ id, sourceType, title }) => [id, sourceType, title])).toEqual([
    ["S1", "official_docs", "Title 3"],
    ["S2", "release_notes", "Title 4"],
    ["S3", "official_docs", "Title 5"],
    ["S4", "github", "Title 2"],
    ["S5", "other", "Title 1"],
    ["S6", "blog", "Title 0"],
  ]);
  expect(await searchSources(request)).toEqual(sources);
});

test("deduplicates before truncation and preserves meaningful URL parameters", async () => {
  const fetchFn = fixture({ results: [...results,
    { ...results[3], url: "https://DOCS.example.com/start?utm_source=test#part", content: "x".repeat(501) },
    { ...results[3], url: "https://docs.example.com/start/?gclid=1", content: "y".repeat(502) },
    { ...results[3], url: "https://docs.example.com/start?v=2" },
  ] });
  const sources = await searchSources({ ...input, fetchFn });
  expect(sources).toHaveLength(7);
  expect(sources[0]).toMatchObject({ id: "S1", snippet: "y".repeat(500) });
  expect(sources[3].url).toContain("?v=2");
});

test("drops unusable hits and reports the surviving evidence", async () => {
  const fetchFn = fixture({ results: [
    results[0], results[0], { ...results[1], content: " " },
    ...["file:///example", "javascript:void(0)", "ftp://example.org", "invalid"].map(
      url => ({ ...results[1], url }),
    ),
  ] });
  await expect(searchSources({ ...input, fetchFn })).rejects.toMatchObject({
    code: "insufficient_evidence",
    sources: [expect.objectContaining({ id: "S1", snippet: "snippet", sourceType: "blog" })],
  });
});

test.each([
  [{ question: "  " }, "invalid_input"],
  [{ apiKey: undefined }, "missing_api_key"],
  [{ apiKey: "  " }, "missing_api_key"],
] as const)("rejects invalid request %o before fetching", async (change, code) => {
  const fetchFn = fixture();
  await expect(searchSources({ ...input, ...change, fetchFn })).rejects.toMatchObject({ code });
  expect(fetchFn).not.toHaveBeenCalled();
});

test.each([
  [400, "invalid_input", 1],
  [401, "invalid_api_key", 1],
  [403, "invalid_api_key", 1],
  [429, "provider_rate_limited", 3],
  [500, "provider_unavailable", 3],
] as const)("handles HTTP %i safely", async (status, code, attempts) => {
  const fetchFn = vi.fn<typeof fetch>(async () => new Response("private payload", { status }));
  await expect(searchSources({ ...input, fetchFn })).rejects.toMatchObject({
    code, message: expect.not.stringMatching(/private payload|fixture/),
  });
  expect(fetchFn).toHaveBeenCalledTimes(attempts);
});

test("recovers from a 500 followed by a network interruption", async () => {
  const fetchFn = fixture()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockRejectedValueOnce(new TypeError("offline"));
  expect(await searchSources({ ...input, fetchFn })).toHaveLength(6);
  expect(fetchFn).toHaveBeenCalledTimes(3);
});

test.each([{}, { results: [{ url: 123 }] }])("rejects malformed results", async payload => {
  const fetchFn = fixture(payload);
  await expect(searchSources({ ...input, fetchFn })).rejects.toMatchObject({
    code: "invalid_provider_response",
  });
  expect(fetchFn).toHaveBeenCalledTimes(1);
});

test.each(["timeout", "external"])("aborts on %s without retry", async mode => {
  vi.useFakeTimers();
  try {
    const controller = new AbortController();
    const fetchFn = vi.fn<typeof fetch>((_, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const pending = searchSources({ ...input, fetchFn, signal: controller.signal });
    if (mode === "external") controller.abort();
    else vi.advanceTimersByTime(15_000);
    await expect(pending).rejects.toMatchObject({ code: "provider_timeout" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test("validates model bounds, IDs and URL schemes", () => {
  const record = { title: "Post", url: results[0].url, snippet: "example", sourceType: "blog", id: "S1" };
  expect(SourceRecordSchema.safeParse(record).success).toBe(true);
  expect(SourceRecordSchema.safeParse({ ...record, id: "S0" }).success).toBe(false);
  expect(SourceRecordSchema.safeParse({ ...record, url: "file:///test" }).success).toBe(false);
  expect(ResearchInputSchema.safeParse({ question: " " }).success).toBe(false);
  expect(ResearchInputSchema.safeParse({ question: "a".repeat(301) }).success).toBe(false);
});
