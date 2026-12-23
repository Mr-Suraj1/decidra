import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { offline } from "../evals/fixtures";
import { evaluate } from "../evals/run-eval";
import { primary, subset } from "../evals/report";
import { plainAnswer } from "../evals/plain";
import topics from "../evals/topics.json";

const keys = { geminiKey: "synthetic-gemini-token", tavilyKey: "synthetic-tavily-token" };
const temporary: string[] = [];
function workspace() {
  const dir = mkdtempSync(join(tmpdir(), "decidra-eval-"));
  temporary.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("fixed topics and one plain question per category", () => {
  expect(new Set(topics.map(t => t.id)).size).toBe(20);
  expect(new Set(topics.map(t => t.question)).size).toBe(20);
  expect(subset).toHaveLength(5);
  expect(subset.some(t => t.category === "comparison")).toBe(true);
});

test("fixture run keeps incomplete outcomes, blank human sheets and stable checkpoints", async () => {
  const dir = workspace();
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  const { summary } = await evaluate(dir, true, keys);
  expect(summary.states.success).toMatchObject({ count: 18, denominator: 20 });
  expect(summary.states.partial.count).toBe(1);
  expect(summary.states.failed.count).toBe(1);
  expect(summary.citations).toMatchObject({ count: 39, denominator: 39 });
  expect(summary.categories.comparison.primary).toMatchObject({ count: 12, denominator: 20 });
  expect(summary.unsupported).toMatchObject({ count: 18, denominator: 57 });
  expect(summary.reviewerFlags).toBe(18);
  expect(summary.sampleCount).toBe(36);
  const read = (name: string) => JSON.parse(readFileSync(join(dir, name + ".json"), "utf8"));
  for (const s of read("claims.blank").samples) {
    expect(s.verdict).toBe("");
    expect(s.evidence[0].snippet).toBeTruthy();
  }
  for (const pair of read("comparison.blank").pairs) {
    expect(pair.answer).toBe("");
    expect(pair.plain).toBeTruthy();
  }
  expect((await evaluate(dir, true, keys)).summary).toEqual(summary);
  expect(network).not.toHaveBeenCalled();
});

test("quota stops outbound requests, persists the failure and resumes on the next ID", async () => {
  const dir = workspace();
  const send = vi.fn(async () => new Response(null, { status: 429 }));
  for (const n of [1, 2]) {
    const { quota, summary } = await evaluate(dir, false, keys, send);
    expect(quota).toBe(true);
    expect(send).toHaveBeenCalledTimes(n);
    expect(summary.states.failed.count).toBe(n);
    expect(summary.issues[0].code).toBe("provider_rate_limited");
    expect(readFileSync(join(dir, "q01.json"), "utf8")).not.toContain("synthetic-");
  }
});

test("unrelated GitHub repos are excluded", () => {
  const source = { id: "S1", snippet: "a", title: "b", sourceType: "github" as const };
  expect(primary({ ...source, url: "https://github.com/vercel/next.js/releases" })).toBe(true);
  expect(primary({ ...source, url: "https://github.com/somebody/next.js" })).toBe(false);
});

test("plain prompt contains only a question with no grounding tools", async () => {
  await plainAnswer("Upgrade?", keys.geminiKey, async (url, init) => {
    expect(String(url)).toContain("gemini-3.5-flash-lite");
    const payload = JSON.parse(String(init?.body));
    expect(payload.tools).toBeUndefined();
    expect(payload.contents[0].parts).toEqual([{ text: "Upgrade?" }]);
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "Evaluate first" }] } }] });
  });
});

// Mirror a partially completed live run with synthetic data in a private temp directory.
async function seed(dir: string) {
  await evaluate(dir, true, keys);
  for (const topic of topics) {
    const file = join(dir, topic.id + ".json");
    const row = JSON.parse(readFileSync(join(dir, "q01.json"), "utf8"));
    Object.assign(row, topic, { dry: false });
    if (["q02", "q07"].includes(topic.id)) {
      delete row.brief;
      row.terminal = { type: "run_failed", status: "failed", stage: "synthesis",
        errorCode: "provider_unavailable", message: "Unavailable", latencySeconds: 2 };
    }
    writeFileSync(file, JSON.stringify(row));
  }
  for (const t of subset) {
    const file = join(dir, t.id + ".plain.json");
    if (t.id === "q01") writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), dry: false }));
    else rmSync(file);
  }
}

test("retry targets only failed briefs and missing plain answers, retaining failure history", async () => {
  const dir = workspace();
  await seed(dir);
  const read = (name: string) => readFileSync(join(dir, name + ".json"), "utf8");
  const protectedIds = [...topics.map(t => t.id).filter(id => !["q02", "q07"].includes(id)), "q01.plain"];
  const before = protectedIds.map(read);
  const send = vi.fn(offline("q01"));
  const { summary } = await evaluate(dir, false, keys, send, true);
  expect(send).toHaveBeenCalledTimes(10);
  expect(protectedIds.map(read)).toEqual(before);
  expect(summary.states.success.count).toBe(20);
  expect(summary.plainAnswers).toBe(5);
  expect(summary.previousFailures.map(f => [f.id, f.stage, f.code])).toEqual([
    ["q02", "synthesis", "provider_unavailable"], ["q07", "synthesis", "provider_unavailable"],
  ]);
  await evaluate(dir, false, keys, send, true);
  expect(send).toHaveBeenCalledTimes(10);
});

test("plain failure is sanitized and independent pending items can finish", async () => {
  const dir = workspace();
  await seed(dir);
  vi.useFakeTimers();
  const send = vi.fn(offline("q01"));
  for (let i = 0; i < 4; i++) {
    send.mockResolvedValueOnce(new Response(keys.geminiKey + topics[4].question, { status: 503 }));
  }
  const run = evaluate(dir, false, keys, send);
  await vi.runAllTimersAsync();
  const { summary } = await run;
  expect(summary.issues).toContainEqual({ id: "q05", stage: "plain", code: "provider_unavailable", httpStatus: 503 });
  expect(summary.pendingPlain).toEqual(["q05"]);
  expect(summary.issues[0]).toMatchObject({ id: "q02", stage: "synthesis", code: "provider_unavailable" });
  const json = readFileSync(join(dir, "summary.json"), "utf8");
  expect(json).not.toContain(keys.geminiKey);
  expect(json).not.toContain(topics[4].question);
});

test("a blocked output path reports storage, not a provider failure", async () => {
  const dir = workspace();
  await seed(dir);
  mkdirSync(join(dir, "q05.plain.json.tmp"));
  await expect(evaluate(dir, false, keys, offline("q01"))).rejects.toMatchObject({
    stage: "output", id: "q05.plain",
  });
  const saved = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  expect(saved.issues.at(-1)).toMatchObject({ id: "q05.plain", stage: "output" });
});

test.each([
  [400, "provider_rejected", 1], [401, "invalid_api_key", 1], [403, "invalid_api_key", 1],
  [429, "provider_rate_limited", 4], [500, "provider_unavailable", 4], [503, "provider_unavailable", 4],
] as const)(
  "plain HTTP %i has a safe code and bounded attempts", async (status, code, count) => {
    vi.useFakeTimers();
    const send = vi.fn(async () => new Response("private", { status }));
    const result = expect(plainAnswer("private", keys.geminiKey, send))
      .rejects.toMatchObject({ code, httpStatus: status });
    await vi.runAllTimersAsync();
    await result;
    expect(send).toHaveBeenCalledTimes(count);
  },
);

test("plain protocol errors are distinct from access and storage", async () => {
  await expect(plainAnswer("private", keys.geminiKey, async () => new Response("{")))
    .rejects.toMatchObject({ code: "invalid_provider_response" });
  await expect(plainAnswer("private", keys.geminiKey, async () => Response.json({
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: "See [1]" }] } }],
  }))).rejects.toMatchObject({ code: "plain_citations" });
});

test("q09-only resume retries real transport after 503 and 429 at 5, 15 and 30 seconds", async () => {
  const dir = workspace();
  await seed(dir);
  await evaluate(dir, false, keys, offline("q01"), true);
  rmSync(join(dir, "q09.plain.json"));
  const existing = [...topics.map(t => t.id), ...subset.filter(t => t.id !== "q09").map(t => t.id + ".plain")];
  const snapshot = () => existing.map(name => readFileSync(join(dir, name + ".json"), "utf8"));
  const before = snapshot();
  vi.useFakeTimers();
  const times: number[] = [];
  const start = Date.now();
  const send = vi.fn<typeof fetch>(async (url, init) => {
    times.push(Date.now() - start);
    const status = [503, 429, 503][times.length - 1];
    return status ? new Response(null, { status }) : offline("q09")(url, init);
  });
  const run = evaluate(dir, false, keys, send, true);
  await vi.runAllTimersAsync();
  const { quota, summary } = await run;
  expect(times).toEqual([0, 5000, 20000, 50000]);
  expect(quota).toBe(false);
  expect(summary.pendingPlain).toEqual([]);
  expect(summary.plainAnswers).toBe(5);
  expect(snapshot()).toEqual(before);
  for (const [, init] of send.mock.calls) {
    expect(JSON.parse(String(init?.body)).contents[0].parts[0].text === topics[8].question).toBe(true);
  }
});

test("persistent plain 429 pauses pending items after the final retry", async () => {
  const dir = workspace();
  await seed(dir);
  vi.useFakeTimers();
  const send = vi.fn(async () => new Response(null, { status: 429 }));
  const run = evaluate(dir, false, keys, send);
  await vi.runAllTimersAsync();
  const { quota, summary } = await run;
  expect(send).toHaveBeenCalledTimes(4);
  expect(quota).toBe(true);
  expect(summary.pendingPlain).toEqual(["q05", "q09", "q13", "q17"]);
  expect(summary.issues).toContainEqual({ id: "q05", stage: "plain", code: "provider_rate_limited", httpStatus: 429 });
});

test("plain output validation never retries", async () => {
  const send = vi.fn(async () => Response.json({ candidates: [] }));
  await expect(plainAnswer("private", keys.geminiKey, send)).rejects.toMatchObject({ code: "plain_incomplete" });
  expect(send).toHaveBeenCalledTimes(1);
});
