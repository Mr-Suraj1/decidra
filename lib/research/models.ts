import { z } from "zod";

const text = z.string().trim().min(1);
const sourceId = z.string().regex(/^S[1-9]\d*$/);

export const ResearchInputSchema = z.strictObject({
  question: text.max(300),
  context: z.string().trim().max(2000).optional(),
  options: z.array(text.max(60)).max(5).optional(),
});
export type ResearchInput = z.infer<typeof ResearchInputSchema>;

export const SourceRecordSchema = z.strictObject({
  id: sourceId,
  title: text,
  url: z.url({ protocol: /^https?$/ }),
  snippet: text.max(500),
  sourceType: z.enum(["official_docs", "release_notes", "github", "blog", "other"]),
  publishedDate: text.optional(),
});
export type SourceRecord = z.infer<typeof SourceRecordSchema>;

export const FindingSchema = z.strictObject({
  text,
  sourceIds: z.array(sourceId),
  supported: z.boolean(),
});
export type Finding = z.infer<typeof FindingSchema>;

export const DecisionBriefSchema = z.strictObject({
  question: ResearchInputSchema.shape.question,
  context: ResearchInputSchema.shape.context,
  recommendation: text,
  confidence: z.enum(["high", "medium", "low"]),
  reasons: z.array(FindingSchema),
  risks: z.array(FindingSchema),
  changeConditions: z.array(text),
  nextSteps: z.array(text),
  unsupportedClaims: z.array(text),
  sources: z.array(SourceRecordSchema),
});
export type DecisionBrief = z.infer<typeof DecisionBriefSchema>;

export const RunResultSchema = z.strictObject({
  status: z.enum(["success", "partial", "failed"]),
  stageReached: text,
  brief: DecisionBriefSchema.optional(),
  error: text.optional(),
  latencySeconds: z.number().nonnegative(),
  costEstimate: z.number().nonnegative().optional(),
});
export type RunResult = z.infer<typeof RunResultSchema>;
