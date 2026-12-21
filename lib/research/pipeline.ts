import { z } from "zod";
import { messages, ResearchError, type ResearchErrorCode } from "./errors";
import { DecisionBriefSchema, RunResultSchema, SourceRecordSchema, type ResearchInput } from "./models";
import { openAIModel, type UsageHandler } from "./providers";
import { renderBriefMarkdown } from "./rendering";
import { searchSources } from "./search";
import { synthesizeBrief } from "./synthesis";
import { reviewBrief } from "./verification";

const stageSchema = z.enum(["search", "synthesis", "verification"]);
const sourcesSchema = SourceRecordSchema.array();
const metrics = RunResultSchema.pick({ latencySeconds: true, costEstimate: true }).shape;
const reason = {
  errorCode: z.enum(Object.keys(messages) as ResearchErrorCode[]),
  message: z.string().min(1),
};

export const RunEventSchema = z.union([
  z.strictObject({ type: z.literal("run_started") }),
  z.strictObject({ type: z.literal("stage_started"), stage: stageSchema }),
  z.strictObject({ type: z.literal("sources_found"), sources: sourcesSchema }),
  z.strictObject({
    type: z.literal("stage_completed"), stage: stageSchema, durationMs: z.number().nonnegative(),
  }),
  z.strictObject({ type: z.literal("brief_ready"), brief: DecisionBriefSchema, markdown: z.string() }),
  z.strictObject({ type: z.literal("run_completed"), status: z.literal("success"), ...metrics }),
  z.strictObject({ type: z.literal("run_completed"), status: z.literal("partial"), ...reason, ...metrics }),
  z.strictObject({
    type: z.literal("run_failed"), status: z.literal("failed"), stage: stageSchema,
    sources: sourcesSchema.optional(), ...reason, ...metrics,
  }),
]);
export type RunEvent = z.infer<typeof RunEventSchema>;

const stages = { search: searchSources, synthesis: synthesizeBrief, verification: reviewBrief };
type PipelineRequest = {
  input: ResearchInput;
  openaiKey: string;
  tavilyKey: string;
  signal?: AbortSignal;
  deadlineMs?: number;
  stages?: typeof stages;
};

// Pull one validated event at a time. A new generator is the only way to retry a run.
export async function* runResearchPipeline({
  input, openaiKey, tavilyKey, signal: external, deadlineMs = 120_000, stages: run = stages,
}: PipelineRequest): AsyncGenerator<RunEvent> {
  const start = performance.now();
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), deadlineMs);
  const signal = external ? AbortSignal.any([external, deadline.signal]) : deadline.signal;
  // Settle even if an injected stage ignores its signal.
  const stopped = new Promise<void>(resolve => {
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
  async function attempt<T>(work: () => Promise<T>) {
    signal.throwIfAborted();
    const value = await Promise.race([work(), stopped.then((): never => {
      throw new ResearchError("provider_timeout");
    })]);
    signal.throwIfAborted();
    return value;
  }

  let cost: number | undefined;
  const onUsage: UsageHandler = usage => {
    const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
    const charge = (usage.prompt_tokens - cached) * openAIModel.input +
      cached * openAIModel.cachedInput + usage.completion_tokens * openAIModel.output;
    cost = (cost ?? 0) + charge / 1_000_000;
  };
  const timing = () => ({
    latencySeconds: (performance.now() - start) / 1000,
    ...(cost !== undefined && { costEstimate: cost }),
  });
  let stage: z.infer<typeof stageSchema> = "search";
  let started = start;
  function begin(next: typeof stage) {
    signal.throwIfAborted();
    stage = next;
    started = performance.now();
    return RunEventSchema.parse({ type: "stage_started", stage });
  }
  function complete() {
    signal.throwIfAborted();
    return RunEventSchema.parse({ type: "stage_completed", stage, durationMs: performance.now() - started });
  }

  try {
    yield RunEventSchema.parse({ type: "run_started" });
    yield begin("search");
    const sources = await attempt(() => run.search({ ...input, apiKey: tavilyKey, signal }));
    if (sources.length < 5) throw new ResearchError("insufficient_evidence", sources);
    yield RunEventSchema.parse({ type: "sources_found", sources });
    yield complete();

    yield begin("synthesis");
    const draft = await attempt(() => run.synthesis({ input, sources, apiKey: openaiKey, signal, onUsage }));
    yield complete();

    yield begin("verification");
    const review = await attempt(() => run.verification({ brief: draft, apiKey: openaiKey, signal, onUsage }));
    const { brief } = review;
    const markdown = renderBriefMarkdown(brief);
    yield complete();
    signal.throwIfAborted();
    yield RunEventSchema.parse({ type: "brief_ready", brief, markdown });

    const partial = review.verificationStatus === "reviewer_unavailable"
      ? { errorCode: review.errorCode, message: `Reviewer unavailable. ${messages[review.errorCode]}` }
      : review.insufficientEvidence
        ? { errorCode: "insufficient_evidence", message: "No supported reasons remain after verification." }
        : undefined;
    yield RunEventSchema.parse({
      type: "run_completed", status: partial ? "partial" : "success", ...partial, ...timing(),
    });
  } catch (error) {
    const failure = signal.aborted ? new ResearchError("provider_timeout")
      : error instanceof ResearchError ? error : new ResearchError("invalid_provider_response");
    const message = deadline.signal.aborted ? "The research deadline expired."
      : external?.aborted ? "Research cancelled by the client." : messages[failure.code];
    yield RunEventSchema.parse({
      type: "run_failed", stage, status: "failed", errorCode: failure.code, message,
      ...(failure.code === "insufficient_evidence" && { sources: failure.sources }),
      ...timing(),
    });
  } finally {
    clearTimeout(timer);
  }
}
