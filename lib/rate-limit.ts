import { isIP } from "node:net";

// Best effort per warm instance. Cold starts and separate instances have independent budgets.
const capacity = 5;
const refillMs = 10 * 60_000 / capacity;
const buckets = new Map<string, { tokens: number; at: number }>();

export function retryAfter(headers: Headers) {
  // This hint is for throttling only, never authentication.
  const first = headers.get("x-forwarded-for")?.split(",", 1)[0].trim() ?? "";
  const id = isIP(first) ? first : "unknown";
  const now = Date.now();
  const previous = buckets.get(id);
  const tokens = previous ? Math.min(capacity, previous.tokens + (now - previous.at) / refillMs) : capacity;
  if (tokens < 1) return Math.ceil((1 - tokens) * refillMs / 1000);
  buckets.delete(id);
  if (buckets.size >= 10000) buckets.delete(buckets.keys().next().value!);
  buckets.set(id, { tokens: tokens - 1, at: now });
  return 0;
}
