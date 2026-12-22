import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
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
