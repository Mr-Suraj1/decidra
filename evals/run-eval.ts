import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { runResearchPipeline } from "../lib/research/pipeline";
import { searchSources } from "../lib/research/search";
import { synthesizeBrief } from "../lib/research/synthesis";
import { reviewBrief } from "../lib/research/verification";
import { offline } from "./fixtures";
import { model, plainAnswer } from "./plain";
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

export async function evaluate(dir: string, dry: boolean, keys: Keys, transport?: typeof fetch) {
  mkdirSync(dir, { recursive: true });
  const rows: Result[] = [];
  const answers = new Map<string, string>();
  const path = (name: string) => `${dir}/${name}.json`;
  function save(name: string, value: unknown) {
    const json = JSON.stringify(value, null, 2);
    if (!dry && Object.values(keys).some(key => json.includes(key))) throw new Error("Unsafe output");
    writeFileSync(path(name) + ".tmp", json + "\n", { mode: 0o600 });
    renameSync(path(name) + ".tmp", path(name));
  }
  function checkpoint() {
    const { summary, review, comparisons } = report(rows, dry, answers);
    save("summary", summary);
    save("claims.blank", review);
    save("comparison.blank", comparisons);
    return summary;
  }
  for (const topic of topics) {
    for (const plain of [false, true]) {
      if (plain && !subset.includes(topic)) continue;
      const file = path(topic.id + (plain ? ".plain" : ""));
      if (!existsSync(file)) continue;
      const saved = JSON.parse(readFileSync(file, "utf8"));
      if (saved.model !== model || saved.question !== topic.question || saved.dry !== dry ||
          saved.category !== topic.category || saved.id !== topic.id) throw new Error("Different benchmark");
      if (plain) answers.set(topic.id, saved.answer);
      else rows.push(saved);
    }
  }
  let quota = false;
  let calls = 0;
  async function sender(id: string): Promise<typeof fetch> {
    if (dry) return offline(id);
    if (calls++ && !transport) await delay(5000);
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
    if (rows.some(r => r.id === topic.id)) continue;
    const row = await measure(topic, dry, keys, await sender(topic.id));
    save(topic.id, { ...row, metrics: metrics([row]) });
    rows.push(row);
    checkpoint();
    if (quota) break;
  }
  for (const topic of subset) {
    if (quota || answers.has(topic.id)) continue;
    try {
      const answer = await plainAnswer(topic.question, keys.geminiKey, await sender(topic.id));
      save(topic.id + ".plain", { ...topic, model, dry, answer });
      answers.set(topic.id, answer);
      checkpoint();
    } catch {
      if (!quota) throw new Error("Plain answer failed");
    }
  }
  return { quota, summary: checkpoint() };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some(a => !["--dry-run", "--force"].includes(a))) {
    console.error("Use npm run eval [-- --dry-run] [--force].");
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
  const { quota, summary } = await evaluate(dir, dry, keys);
  console.log(summary.label, summary.runs, "of", summary.planned, "saved.", dir + "/summary.json");
  if (quota) {
    console.warn("Quota reached. Resume with npm run eval after reset. Saved attempts stay counted.");
    process.exitCode = 2;
  }
}

if (require.main === module) main().catch(() => {
  console.error("Evaluation stopped. Check output permissions and provider access. Resume with npm run eval. Use --force for a fresh set.");
  process.exitCode = 1;
});
