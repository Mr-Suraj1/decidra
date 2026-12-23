// No access to Tavily, the pipeline, brief, source records or evaluation outputs.
export const model = "gemini-3.5-flash-lite";

type PlainCode = "invalid_api_key" | "provider_rate_limited" | "provider_unavailable" |
  "provider_timeout" | "provider_rejected" | "invalid_provider_response" |
  "plain_incomplete" | "plain_citations";

export class PlainError extends Error {
  constructor(readonly code: PlainCode, readonly httpStatus?: number) { super(code); }
}

const backoffMs = [5_000, 15_000, 30_000];

export async function plainAnswer(question: string, key: string, send: typeof fetch) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestOnce(question, key, send);
    } catch (error) {
      if (!(error instanceof PlainError) || attempt >= backoffMs.length) throw error;
      const retryable = error.code === "provider_unavailable" ||
        (error.code === "provider_rate_limited" && error.httpStatus === 429);
      if (!retryable) throw error;
      await new Promise(resolve => setTimeout(resolve, backoffMs[attempt]));
    }
  }
}

async function requestOnce(question: string, key: string, send: typeof fetch) {
  const timeout = AbortSignal.timeout(60_000);
  let response: Response;
  try {
    response = await send(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", redirect: "error", signal: timeout,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "Give a concise technical decision, reasons, risks and next steps. Use no search, citations, links or references." }] },
        contents: [{ role: "user", parts: [{ text: question }] }],
      }),
    });
  } catch {
    throw new PlainError(timeout.aborted ? "provider_timeout" : "provider_unavailable");
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    const status = response.status;
    const code = [401, 403].includes(status) ? "invalid_api_key"
      : [402, 429, 432].includes(status) ? "provider_rate_limited"
      : status >= 500 ? "provider_unavailable" : "provider_rejected";
    throw new PlainError(code, status);
  }
  try {
    const candidate = (await response.json()).candidates?.[0];
    const answer: string = candidate?.content?.parts?.filter((p: { thought?: boolean }) => !p.thought)
      .map((p: { text: string }) => p.text).join("").trim();
    if (!answer || candidate.finishReason !== "STOP") throw new PlainError("plain_incomplete");
    if (/https?:\/\/|\[S?\d+\]/i.test(answer)) throw new PlainError("plain_citations");
    return answer;
  } catch (error) {
    if (error instanceof PlainError) throw error;
    throw new PlainError(timeout.aborted ? "provider_timeout" : "invalid_provider_response");
  }
}
