import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/research/route";
import { runResearchPipeline, RunEventSchema, type RunEvent } from "../lib/research/pipeline";

vi.mock("../lib/research/pipeline", async importOriginal => ({
  ...await importOriginal<typeof import("../lib/research/pipeline")>(),
  runResearchPipeline: vi.fn(),
}));
const pipeline = vi.mocked(runResearchPipeline);

test("local credentials require explicit same-origin loopback development and never apply to production", async () => {
  const local = { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000",
    "sec-fetch-site": "same-origin", "x-use-local-keys": "1", "x-model-provider": "gemini",
    "x-openai-key": "", "x-tavily-key": "" };
  try {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("DECIDRA_LOCAL_KEYS", "1");
    vi.stubEnv("GEMINI_API_KEY", "fixture-model");
    vi.stubEnv("TAVILY_API_KEY", "fixture-search");
    pipeline.mockImplementation(async function* () { yield { type: "run_started" } as const; });
    for (const override of [{ origin: "https://example.test" }, { "x-use-local-keys": "" },
      { "sec-fetch-site": "cross-site" }, { host: "example.test", origin: "http://example.test" },
      { "x-model-provider": "openai" }]) {
      expect((await post(body, { ...local, ...override })).status).toBe(400);
    }
    const response = await post(body, local);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("fixture");
    expect(pipeline).toHaveBeenCalledWith(expect.objectContaining({
      geminiKey: "fixture-model", tavilyKey: "fixture-search",
    }));
    vi.stubEnv("VERCEL", "1");
    expect((await post(body, local)).status).toBe(400);
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("NODE_ENV", "production");
    expect((await post(body, local)).status).toBe(400);
    expect(pipeline).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
  }
});
beforeEach(() => { pipeline.mockReset(); });

const body = JSON.stringify({ question: " Upgrade? " });
const headers = { "x-model-provider": "openai", "x-openai-key": "fixture-a", "x-tavily-key": "fixture-b" };
function post(payload = body, extra: Record<string, string> = {}) {
  return POST(new Request("https://example.test/api/research", {
    method: "POST", headers: { ...headers, ...extra }, body: payload,
  }));
}

test.each(["x-tavily-key", "x-openai-key"])("requires %s without fallback", async key => {
  const response = await post(body, { [key]: " " });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ errorCode: "missing_api_key", message: expect.stringContaining(key) });
  expect(pipeline).not.toHaveBeenCalled();
});

test.each(["{", '{"question":"   "}', '{"question":"hi","apiKey":"fixture"}'])(
  "rejects invalid body before streaming", async payload => {
    const response = await post(payload);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ errorCode: "invalid_input" });
    expect(pipeline).not.toHaveBeenCalled();
  },
);

test("limits declared and actual body bytes before JSON parsing", async () => {
  expect((await post(body, { "content-length": "16385" })).status).toBe(413);
  expect((await post("é".repeat(8193))).status).toBe(413);
  expect(pipeline).not.toHaveBeenCalled();
});

test("streams schema-valid lines before the terminal result is available", async () => {
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  pipeline.mockImplementation(async function* (): AsyncGenerator<RunEvent> {
    yield { type: "run_started" };
    await gate;
    yield { type: "run_failed", stage: "search", status: "failed",
      errorCode: "provider_timeout", message: "Timed out", latencySeconds: 1 };
  });
  const response = await post();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("application/x-ndjson");
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const first = decoder.decode((await reader.read()).value);
  expect(first.endsWith("\n")).toBe(true);
  finish();
  const last = decoder.decode((await reader.read()).value);
  expect((await reader.read()).done).toBe(true);
  const lines = (first + last).trim().split("\n");
  expect(lines.map(line => RunEventSchema.parse(JSON.parse(line)).type)).toEqual(["run_started", "run_failed"]);
  expect(pipeline).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    input: { question: "Upgrade?" }, openaiKey: "fixture-a", tavilyKey: "fixture-b",
  }));
});

test("cancelling the response aborts provider work", async () => {
  pipeline.mockImplementation(async function* ({ signal }): AsyncGenerator<RunEvent> {
    yield { type: "run_started" };
    if (!signal?.aborted) await new Promise(resolve => signal?.addEventListener("abort", resolve));
  });
  const response = await post();
  await response.body!.cancel();
  expect(pipeline.mock.calls[0][0].signal?.aborted).toBe(true);
});

test.each([undefined, "gemini", "unknown"])("validates provider %s and its own key", async provider => {
  const requestHeaders = new Headers(headers);
  if (provider) requestHeaders.set("x-model-provider", provider);
  else requestHeaders.delete("x-model-provider");
  const response = await POST(new Request("https://example.test/api/research", {
    method: "POST", headers: requestHeaders, body,
  }));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject(provider === "unknown"
    ? { errorCode: "invalid_input" }
    : { errorCode: "missing_api_key", message: expect.stringContaining("x-gemini-key") });
  expect(pipeline).not.toHaveBeenCalled();
});
