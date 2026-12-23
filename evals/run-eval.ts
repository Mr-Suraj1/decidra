import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { runResearchPipeline } from "../lib/research/pipeline";
import { searchSources } from "../lib/research/search";
import { synthesizeBrief } from "../lib/research/synthesis";
import { reviewBrief } from "../lib/research/verification";
import { offline } from "./fixtures";
import { RunEventSchema } from "../lib/research/events";
import { model, plainAnswer, PlainError } from "./plain";
import { metrics, report, subset, type Result, type Topic } from "./report";
import topics from "./topics.json";

type Keys = { geminiKey: string; tavilyKey: string };

async function measure(topic: Topic, dry: boolean, keys: Keys, send: typeof fetch) {
  const row: Omit<Result, "terminal"> = {
    ...topic, dry, model, date: new Date().toISOString(), sources: [], stageMs: {}, reviewerFlags: null,
  };
  // Transport injection lets fixtures exercise the same validation, ranking and review.
  for await (const event of runResearchPipeline({
    provider: "gemini", input: { question: topic.question }, ...keys,
    stages: {
      search: args => searchSources({ ...args, fetchFn: send }),
      synthesis: args => synthesizeBrief({ ...args, fetchFn: send }),
      verification: async args => {
        const result = await reviewBrief({ ...args, fetchFn: send });
        if (result.verificationStatus === "reviewed") {
          row.reviewerFlags = result.verdicts.filter(v => v.verdict !== "supported").length;
        }
        return result;
      },
    },
  })) {
    if (event.type === "sources_found") row.sources = event.sources;
    if (event.type === "stage_completed") row.stageMs[event.stage] = event.durationMs;
    if (event.type === "brief_ready") row.brief = event.brief;
    if (event.type === "run_failed" && event.sources) row.sources = event.sources;
    if ("status" in event) return { ...row, terminal: event };
  }
  throw new Error("No terminal event");
}

type OutputCode = "permission_denied" | "storage_full" | "output_locked" | "io_error" |
  "unsafe_output" | "invalid_checkpoint" | "checkpoint_mismatch" | "unexpected_error";
class RunnerError extends Error {
  constructor(readonly id: string, readonly stage: string, readonly code: OutputCode) { super(code); }
}

function ioError(id: string, stage: string, error: unknown) {
  if (error instanceof RunnerError) return error;
  const code = (error as NodeJS.ErrnoException)?.code;
  return new RunnerError(id, stage,
    ["EACCES", "EPERM", "EROFS"].includes(code ?? "") ? "permission_denied"
    : code === "ENOSPC" ? "storage_full" : code === "EBUSY" ? "output_locked"
    : error instanceof SyntaxError ? "invalid_checkpoint" : "io_error");
}

export async function evaluate(dir: string, dry: boolean, keys: Keys, transport?: typeof fetch, retryFailed = false) {
  try { mkdirSync(dir, { recursive: true }); }
  catch (error) { throw ioError("results", "output", error); }
  const diagnostics: { id: string; stage: string; code: string; httpStatus?: number }[] = [];
  const rows: Result[] = [];
  const answers = new Map<string, string>();
  const path = (name: string) => `${dir}/${name}.json`;
  function save(name: string, value: unknown) {
    try {
      const json = JSON.stringify(value, null, 2);
      if (!dry && Object.values(keys).some(key => json.includes(key))) {
        throw new RunnerError(name, "output", "unsafe_output");
      }
      writeFileSync(path(name) + ".tmp", json + "\n", { mode: 0o600 });
      renameSync(path(name) + ".tmp", path(name));
    } catch (error) {
      throw ioError(name, "output", error);
    }
  }
  function snapshot() {
    const { summary, review, comparisons } = report(rows, dry, answers);
    return { review, comparisons, summary: {
      ...summary,
      issues: [...summary.issues, ...diagnostics],
      pendingPlain: subset.filter(t => !answers.has(t.id)).map(t => t.id),
    } };
  }
  function checkpoint() {
    const { summary, review, comparisons } = snapshot();
    save("summary", summary);
    save("claims.blank", review);
    save("comparison.blank", comparisons);
    return summary;
  }
  try {
    return await resume();
  } catch (error) {
    const failure = error instanceof RunnerError ? error : new RunnerError("runner", "evaluation", "unexpected_error");
    diagnostics.push({ id: failure.id, stage: failure.stage, code: failure.code });
    // Never replace a full summary with an incomplete scan of unreadable checkpoints.
    if (failure.stage !== "checkpoint" && failure.id !== "summary") {
      try { save("summary", snapshot().summary); } catch { /* stderr remains available */ }
    }
    throw failure;
  }
  async function resume() {
    for (const topic of topics) {
      for (const plain of [false, true]) {
        if (plain && !subset.includes(topic)) continue;
        const file = path(topic.id + (plain ? ".plain" : ""));
        if (!existsSync(file)) continue;
        let saved;
        try { saved = JSON.parse(readFileSync(file, "utf8")); }
        catch (error) { throw ioError(topic.id, "checkpoint", error); }
        if (!saved || (plain ? typeof saved.answer !== "string" || !saved.answer.trim()
          : !RunEventSchema.safeParse(saved.terminal).success || !["run_failed", "run_completed"].includes(saved.terminal.type))) {
          throw new RunnerError(topic.id, "checkpoint", "invalid_checkpoint");
        }
        if (saved.model !== model || saved.question !== topic.question || saved.dry !== dry ||
            saved.category !== topic.category || saved.id !== topic.id) throw new RunnerError(topic.id, "checkpoint", "checkpoint_mismatch");
        if (plain) answers.set(topic.id, saved.answer);
        else rows.push(saved);
      }
    }
    let quota = false;
    let calls = 0;
    async function sender(id: string, stage: "pipeline" | "plain"): Promise<typeof fetch> {
      if (dry) return offline(id);
      if (calls++ && !transport) await delay(5000);
      // The baseline handles transient 429s itself. Only latch quota after it gives up.
      if (stage === "plain") return transport ?? fetch;
      return async (url, init) => {
        if (quota) return new Response(null, { status: 429 });
        const response = await (transport ?? fetch)(url, init);
        // Tavily can also signal plan exhaustion outside the standard 429.
        quota ||= [402, 429, 432].includes(response.status);
        return quota && response.status !== 429 ? new Response(null, { status: 429 }) : response;
      };
    }
    checkpoint();
    for (const topic of topics) {
      const index = rows.findIndex(r => r.id === topic.id);
      const old = rows[index];
      if (old && (!retryFailed || old.terminal.status !== "failed")) continue;
      const row: Result = await measure(topic, dry, keys, await sender(topic.id, "pipeline"));
      if (old?.terminal.status === "failed") {
        row.previousFailures = [...(old.previousFailures ?? []), {
          date: old.date, stage: old.terminal.stage, code: old.terminal.errorCode,
        }];
      }
      save(topic.id, { ...row, metrics: metrics([row]) });
      if (old) rows[index] = row;
      else rows.push(row);
      checkpoint();
      if (quota) break;
    }
    for (const topic of subset) {
      if (quota || answers.has(topic.id)) continue;
      let answer: string;
      try {
        answer = await plainAnswer(topic.question, keys.geminiKey, await sender(topic.id, "plain"));
      } catch (error) {
        if (!(error instanceof PlainError)) throw error;
        quota = error.code === "provider_rate_limited";
        diagnostics.push({ id: topic.id, stage: "plain", code: error.code, httpStatus: error.httpStatus });
        checkpoint();
        if (quota || error.code === "invalid_api_key") break;
        continue;
      }
      save(topic.id + ".plain", { ...topic, model, dry, answer });
      answers.set(topic.id, answer);
      checkpoint();
    }
    return { quota, summary: checkpoint() };
  }
}

async function main() {
  const args = process.argv.slice(2);
  const retryFailed = args.includes("--retry-failed");
  if ((retryFailed && args.includes("--force")) || args.some(a => !["--dry-run", "--force", "--retry-failed"].includes(a))) {
    console.error("Use npm run eval -- --retry-failed to resume failed and pending items.");
    process.exitCode = 1;
    return;
  }
  const dry = args.includes("--dry-run");
  if (!dry) {
    const missing = ["GEMINI_API_KEY", "TAVILY_API_KEY"].filter(k => !process.env[k]?.trim());
    if (missing.length) {
      console.error("Missing terminal variables: " + missing.join(", "));
      process.exitCode = 1;
      return;
    }
  }
  const keys = dry ? { geminiKey: "fixture", tavilyKey: "fixture" } :
    { geminiKey: process.env.GEMINI_API_KEY!.trim(), tavilyKey: process.env.TAVILY_API_KEY!.trim() };
  const dir = dry ? "evals/dry-run" : "evals/results";
  if (args.includes("--force") && existsSync(dir)) renameSync(dir, dir + "-archive-" + Date.now());
  const { quota, summary } = await evaluate(dir, dry, keys, undefined, retryFailed);
  for (const issue of summary.issues) {
    console.error(issue.id, issue.stage, issue.code, "httpStatus" in issue ? issue.httpStatus ?? "" : "");
  }
  if (!dry && summary.states.failed.count) process.exitCode = 1;
  if (summary.pendingPlain.length) {
    console.error("Pending plain IDs:", summary.pendingPlain.join(", "));
    process.exitCode = 1;
  }
  console.log(summary.label, summary.runs, "of", summary.planned, "saved.", dir + "/summary.json");
  if (quota) {
    console.warn("Quota reached. Resume with npm run eval -- --retry-failed after reset. Saved attempts stay counted.");
    process.exitCode = 2;
  }
}

if (require.main === module) main().catch(error => {
  const failure = error instanceof RunnerError ? error : ioError("runner", "startup", error);
  console.error(failure.id, failure.stage, failure.code);
  process.exitCode = 1;
});
