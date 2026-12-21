import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/research/route";
import { runResearchPipeline, RunEventSchema, type RunEvent } from "../lib/research/pipeline";

vi.mock("../lib/research/pipeline", async importOriginal => ({
  ...await importOriginal<typeof import("../lib/research/pipeline")>(),
  runResearchPipeline: vi.fn(),
}));
const pipeline = vi.mocked(runResearchPipeline);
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
