import { z } from "zod";
import { messages, type ResearchErrorCode } from "./errors";
import { DecisionBriefSchema, RunResultSchema, SourceRecordSchema } from "./models";

export const stageSchema = z.enum(["search", "synthesis", "verification"]);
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
