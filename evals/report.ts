import type { DecisionBrief, SourceRecord } from "../lib/research/models";
import type { RunEvent } from "../lib/research/events";
import topics from "./topics.json";
import { model } from "./plain";

export type Topic = typeof topics[number];
export type Result = Topic & {
  date: string; model: string; dry: boolean;
  sources: SourceRecord[]; brief?: DecisionBrief;
  terminal: Extract<RunEvent, { status: string }>;
  stageMs: Record<string, number>;
  reviewerFlags: number | null;
  previousFailures?: { date: string; stage: string; code: string }[];
};
export const pending = "Not Verified (human check pending)";
export const subset = topics.filter((t, i) => topics.findIndex(x => x.category === t.category) === i);
const repos = new Set([
  "vercel/next.js", "facebook/react", "vuejs/core", "vuejs/vue", "nodejs/node",
  "langchain-ai/langchain", "langchain-ai/langgraph", "langchain-ai/langgraphjs", "langchain-ai/langchainjs",
  "reduxjs/redux-toolkit", "pmndrs/zustand", "fastapi/fastapi", "encode/django-rest-framework",
  "vitest-dev/vitest", "jestjs/jest", "pgvector/pgvector", "postgres/postgres", "mongodb/mongo",
  "sqlite/sqlite", "redis/redis", "prisma/prisma", "oven-sh/bun", "cloudflare/workerd",
  "duckdb/duckdb", "kubernetes/kubernetes", "open-telemetry/opentelemetry-collector",
]);

export function primary(source: SourceRecord) {
  if (source.sourceType !== "github") return ["official_docs", "release_notes"].includes(source.sourceType);
  const url = new URL(source.url);
  return url.hostname === "github.com" && repos.has(url.pathname.split("/").slice(1, 3).join("/").toLowerCase());
}

function findings(row: Result) {
  return row.brief ? [...row.brief.reasons, ...row.brief.risks] : [];
}

function ratio(count: number, denominator: number) {
  return { count, denominator, rate: denominator ? count / denominator : null };
}

function timing(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return { n, median: n ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 : null };
}

export function metrics(rows: Result[]) {
  const sources = rows.flatMap(r => r.sources);
  const briefs = rows.filter(r => r.brief);
  const ids = rows.flatMap(r => findings(r).flatMap(f => f.sourceIds.map(id => r.sources.some(s => s.id === id))));
  const flagged = rows.reduce((n, r) => n + (r.brief?.unsupportedClaims.length ?? 0), 0);
  const slow = briefs.slice().sort((a, b) => b.terminal.latencySeconds - a.terminal.latencySeconds)[0];
  const reviewed = rows.filter(r => r.reviewerFlags !== null);
  return {
    runs: rows.length, briefs: briefs.length,
    states: Object.fromEntries(["success", "partial", "failed"].map(status =>
      [status, ratio(rows.filter(r => r.terminal.status === status).length, rows.length)])),
    previousFailures: rows.flatMap(r => (r.previousFailures ?? []).map(f => ({ id: r.id, ...f }))),
    issues: rows.flatMap(({ id, terminal: t }) => t.status === "success" ? [] :
      [{ id, status: t.status, stage: t.status === "failed" ? t.stage : "verification", code: t.errorCode, reason: t.message }]),
    citations: ratio(ids.filter(Boolean).length, ids.length),
    primary: ratio(sources.filter(primary).length, sources.length),
    unsupported: ratio(flagged, flagged + rows.flatMap(findings).length),
    flaggedPerBrief: briefs.length ? flagged / briefs.length : null,
    reviewerFlags: reviewed.reduce((n, r) => n + (r.reviewerFlags ?? 0), 0), reviewed: reviewed.length,
    allRunSeconds: timing(rows.map(r => r.terminal.latencySeconds)),
    briefSeconds: timing(briefs.map(r => r.terminal.latencySeconds)),
    slowestBrief: slow ? { id: slow.id, seconds: slow.terminal.latencySeconds } : null,
    stageMs: Object.fromEntries(["search", "synthesis", "verification"].map(stage =>
      [stage, timing(rows.flatMap(r => stage in r.stageMs ? [r.stageMs[stage]] : []))])),
    geminiFreeTierUsdPerBrief: briefs.length && !rows[0].dry ? 0 : null,
    humanClaimSupport: pending,
  };
}

export function report(rows: Result[], dry: boolean, answers: Map<string, string>) {
  const samples = rows.filter(r => r.terminal.status === "success").flatMap(r => {
    const eligible = findings(r).filter(f => f.sourceIds.length);
    // Spread selections over reasons and risks, without choosing by apparent quality.
    return eligible.filter((_, i) => i === 0 || i === eligible.length - 1).map(f => ({
      id: r.id, question: r.question, claim: f.text, sourceIds: f.sourceIds,
      evidence: r.sources.filter(s => f.sourceIds.includes(s.id)), verdict: "",
    }));
  });
  const pairs = subset.map(t => ({
    ...t, brief: rows.find(r => r.id === t.id)?.brief ?? null, plain: answers.get(t.id) ?? null,
    prompt: "Which one could you verify faster, and why?", answer: "",
  }));
  const label = dry ? "Offline fixtures only" : "Live";
  return {
    summary: {
      label, model, datesUTC: [...new Set(rows.map(r => r.date.slice(0, 10)))],
      planned: topics.length, remaining: topics.length - rows.length, ...metrics(rows),
      categories: Object.fromEntries(subset.map(t => [t.category, metrics(rows.filter(r => r.category === t.category))])),
      sampleCount: samples.length, plainAnswers: answers.size, baselineVerdict: pending,
    },
    review: { label, humanClaimSupport: pending, choices: ["supported", "partly supported", "not supported"], samples },
    comparisons: { label, verdict: pending, pairs },
  };
}
