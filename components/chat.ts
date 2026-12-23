import { z } from "zod";
import { DecisionBriefSchema, limits, ResearchInputSchema, SourceRecordSchema, type ResearchInput } from "../lib/research/models";
import type { RunEvent } from "../lib/research/events";

const turnSchema = z.strictObject({
  input: ResearchInputSchema,
  reply: z.string().optional(),
  error: z.string().optional(),
  sources: SourceRecordSchema.array().optional(),
  output: z.object({ brief: DecisionBriefSchema, markdown: z.string() }).optional(),
  seconds: z.number().nonnegative().optional(),
  reviewed: z.boolean().optional(),
  warning: z.string().optional(),
});
export type Turn = z.infer<typeof turnSchema> & { phase?: string };
const chatSchema = z.strictObject({
  id: z.string().min(1), updated: z.number().int().nonnegative().max(8640000000000000),
  turns: turnSchema.array().min(1),
});
export type Chat = Omit<z.infer<typeof chatSchema>, "turns"> & { turns: Turn[] };
export const historyKey = "decidra-history-v1";
export const sidebarKey = "decidra-sidebar-collapsed";
const store = z.strictObject({ active: z.string(), chats: chatSchema.array().max(30) });
export type History = { active: string; chats: Chat[] };
export const empty: History = { active: "", chats: [] };

export function restore(): History {
  const raw = localStorage.getItem(historyKey);
  if (!raw) return empty;
  try {
    const data = store.parse(JSON.parse(raw));
    if (new Set(data.chats.map(c => c.id)).size !== data.chats.length) throw new Error();
    return data;
  } catch {
    localStorage.removeItem(historyKey);
    return empty;
  }
}

export function append(history: History, active: Chat | undefined, turn: Turn): History {
  const chat = { id: active?.id ?? crypto.randomUUID(), updated: Date.now(), turns: [...(active?.turns ?? []), turn] };
  const others = history.chats.filter(c => c.id !== chat.id);
  // A temporary greeting-only thread must never evict a saved conversation.
  const limit = chat.turns.every(t => t.reply) ? 31 : 30;
  return { active: chat.id, chats: [chat, ...others].slice(0, limit) };
}

export function persist(history: History) {
  const chats = history.chats.filter(chat => chat.turns.some(t => !t.reply));
  if (!chats.length) return localStorage.removeItem(historyKey);
  const active = chats.some(c => c.id === history.active) ? history.active : "";
  localStorage.setItem(historyKey, JSON.stringify({ active, chats }, (key, value) =>
    key === "turns" ? (value as Turn[]).map(interrupted) : value));
}

export function interrupted(turn: Turn): Turn {
  if (turn.reply || turn.seconds !== undefined || turn.error) return turn;
  return { input: turn.input, sources: turn.output?.brief.sources ?? turn.sources,
    error: "Research interrupted. Retry to start again." };
}

export function withContext(input: ResearchInput, turns: Turn[]) {
  const previous = turns.findLast(t => t.output && t.seconds !== undefined);
  if (!previous?.output) return input;
  const summary = "Previous question: " + previous.input.question + "\nRecommendation: " +
    previous.output.brief.recommendation.slice(0, 500);
  return { ...input, context: [input.context, summary].filter(Boolean).join("\n\n").slice(0, limits.context) };
}

export function advance(turn: Turn, event: RunEvent): Turn {
  switch (event.type) {
    case "run_started": return turn;
    case "stage_started":
      return { ...turn, phase: { search: "Searching the web…", synthesis: "Reading sources…",
        verification: "Almost done…" }[event.stage] };
    case "sources_found": return { ...turn, phase: "Reading sources…", sources: event.sources };
    case "stage_completed":
      return event.stage === "synthesis" ? { ...turn, phase: "Drafting the brief…" } : turn;
    case "brief_ready": return { input: turn.input, output: { brief: event.brief, markdown: event.markdown } };
    case "run_completed":
      if (!turn.output) return { input: turn.input, error: "No brief received. Please retry." };
      return { ...turn, seconds: event.latencySeconds, warning: event.status === "partial" ? event.message : undefined,
        reviewed: event.status === "success" || event.errorCode === "insufficient_evidence" };
    case "run_failed":
      return { input: turn.input, sources: event.sources ?? turn.sources,
        error: event.stage[0].toUpperCase() + event.stage.slice(1) + " failed. " + event.message };
  }
}
