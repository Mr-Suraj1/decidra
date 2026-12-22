// No access to Tavily, the pipeline, brief, source records or evaluation outputs.
export const model = "gemini-3.5-flash-lite";

export async function plainAnswer(question: string, key: string, send: typeof fetch) {
  const response = await send(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(60_000),
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: "Give a concise technical decision, reasons, risks and next steps. Use no search, citations, links or references." }] },
      contents: [{ role: "user", parts: [{ text: question }] }],
    }),
  });
  if (!response.ok) throw new Error("Plain answer unavailable");
  const candidate = (await response.json()).candidates?.[0];
  const answer: string = candidate?.content?.parts?.filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text: string }) => p.text).join("").trim();
  if (!answer || candidate.finishReason !== "STOP" || /https?:\/\/|\[S?\d+\]/i.test(answer)) {
    throw new Error("Invalid plain response");
  }
  return answer;
}
