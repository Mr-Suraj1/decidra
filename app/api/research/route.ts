import { demoKeys } from "../../../lib/demo";
import { retryAfter } from "../../../lib/rate-limit";
import { messages } from "../../../lib/research/errors";
import { ResearchInputSchema } from "../../../lib/research/models";
import { runResearchPipeline } from "../../../lib/research/pipeline";

export const maxDuration = 300;
const maxBytes = 16 * 1024;

function localCredentials(request: Request) {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL ||
      process.env.DECIDRA_LOCAL_KEYS !== "1") return;
  const host = request.headers.get("host");
  if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      request.headers.get("origin") !== `http://${host}` ||
      request.headers.get("sec-fetch-site") !== "same-origin") return;
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const tavily = process.env.TAVILY_API_KEY?.trim();
  if (gemini && tavily) return { gemini, tavily };
}

function tooLarge() {
  return Response.json({ errorCode: "invalid_input", message: "Request exceeds 16 KiB." }, { status: 413 });
}

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge();
  const reader = request.body?.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      bytes.set(value, size);
      size += value.length;
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    return ResearchInputSchema.parse(JSON.parse(text));
  } catch {
    return Response.json({ errorCode: "invalid_input", message: messages.invalid_input }, { status: 400 });
  } finally {
    reader?.releaseLock();
  }
}

export async function POST(request: Request) {
  const input = await readBody(request);
  if (input instanceof Response) return input;
  const provider = request.headers.get("x-model-provider") ?? "gemini";
  if (provider !== "gemini" && provider !== "openai") {
    return Response.json({
      errorCode: "invalid_input", message: "Choose gemini or openai for x-model-provider.",
    }, { status: 400 });
  }
  const header = `x-${provider}-key`;
  const names = ["x-gemini-key", "x-openai-key", "x-tavily-key"];
  if (names.some(name => (request.headers.get(name)?.length ?? 0) > 512)) {
    return Response.json({ errorCode: "invalid_api_key", message: "API keys cannot exceed 512 characters." },
      { status: 400 });
  }
  // Never combine visitor and owner credentials, even for a partial pair.
  const byok = names.some(name => request.headers.has(name));
  const shared = provider === "gemini" && !byok
    ? request.headers.get("x-use-local-keys") === "1" ? localCredentials(request) : demoKeys()
    : undefined;
  const modelKey = shared?.gemini ?? request.headers.get(header)?.trim();
  const tavilyKey = shared?.tavily ?? request.headers.get("x-tavily-key")?.trim();
  if (!modelKey || !tavilyKey) {
    const missing = [!modelKey && header, !tavilyKey && "x-tavily-key"].filter(Boolean);
    return Response.json({
      errorCode: "missing_api_key", message: `Missing required headers: ${missing.join(", ")}.`,
    }, { status: 400 });
  }

  const seconds = retryAfter(request.headers);
  if (seconds) {
    return Response.json({ errorCode: "rate_limited", message: `Try again in ${seconds} seconds.` },
      { status: 429, headers: { "Retry-After": String(seconds), "Cache-Control": "no-store" } });
  }

  const model = provider === "gemini"
    ? { provider, geminiKey: modelKey } as const
    : { provider, openaiKey: modelKey } as const;
  const disconnect = new AbortController();
  const signal = AbortSignal.any([request.signal, disconnect.signal]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for await (const event of runResearchPipeline({ input, ...model, tavilyKey, signal })) {
        if (disconnect.signal.aborted) return;
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      if (!disconnect.signal.aborted) controller.close();
    },
    cancel() {
      disconnect.abort();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
