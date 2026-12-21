import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { ResearchError } from "./errors";

// Standard USD per million tokens, checked 2026-12-21.
// https://developers.openai.com/api/docs/models/gpt-5.4-mini
export const openAIModel = {
  name: "gpt-5.4-mini", input: 0.75, cachedInput: 0.075, output: 4.50,
} as const;

const tokens = z.number().int().nonnegative();
const usageSchema = z.object({
  prompt_tokens: tokens,
  completion_tokens: tokens,
  prompt_tokens_details: z.object({ cached_tokens: tokens.optional() }).nullish(),
});

export type UsageHandler = (usage: z.infer<typeof usageSchema>) => void;

export function reportUsage(payload: unknown, onUsage?: UsageHandler) {
  if (!onUsage) return;
  const parsed = z.object({ usage: usageSchema }).safeParse(payload);
  if (!parsed.success) return;
  const usage = parsed.data.usage;
  if ((usage.prompt_tokens_details?.cached_tokens ?? 0) <= usage.prompt_tokens) {
    onUsage(usage);
  }
}

const maxRetries = 2;

async function requestOnce(
  request: (signal: AbortSignal) => Promise<Response>,
  timeoutMs: number,
  external?: AbortSignal,
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const signal = external
    ? AbortSignal.any([controller.signal, external])
    : controller.signal;

  try {
    signal.throwIfAborted();
    const response = await request(signal);
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 401 || response.status === 403) {
        throw new ResearchError("invalid_api_key");
      }
      if (response.status === 429) throw new ResearchError("provider_rate_limited");
      if (response.status >= 500) throw new ResearchError("provider_unavailable");
      throw new ResearchError("invalid_input");
    }
    return await response.json();
  } catch (error) {
    if (signal.aborted) throw new ResearchError("provider_timeout");
    if (error instanceof ResearchError) throw error;
    if (error instanceof SyntaxError) throw new ResearchError("invalid_provider_response");
    throw new ResearchError("provider_unavailable");
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestJson(
  request: (signal: AbortSignal) => Promise<Response>,
  signal?: AbortSignal,
  timeoutMs = 15_000,
): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestOnce(request, timeoutMs, signal);
    } catch (error) {
      if (
        !(error instanceof ResearchError) ||
        attempt >= maxRetries ||
        !["provider_unavailable", "provider_rate_limited"].includes(error.code)
      ) throw error;

      try {
        await delay(150 * 2 ** attempt, undefined, { signal });
      } catch {
        throw new ResearchError("provider_timeout");
      }
    }
  }
}
