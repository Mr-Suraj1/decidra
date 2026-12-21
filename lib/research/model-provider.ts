import { z } from "zod";
import { ResearchError } from "./errors";
import { openAIModel, reportUsage, requestJson, type UsageHandler } from "./providers";

export type ModelProvider = "gemini" | "openai";

export type ModelOptions = {
  provider?: ModelProvider;
  apiKey?: string;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  onUsage?: UsageHandler;
};

type Prompt = {
  instructions: string;
  input: string;
  name: string;
  schema: Record<string, unknown>;
};

type Adapter = {
  endpoint: string;
  headers: (key: string) => Record<string, string>;
  body: (prompt: Prompt) => object;
  content: (response: unknown, onUsage?: UsageHandler) => string;
};

const completion = z.object({
  choices: z.array(z.object({
    finish_reason: z.literal("stop"),
    message: z.object({ content: z.string(), refusal: z.null().optional() }),
  })).length(1),
});

const openai: Adapter = {
  endpoint: "https://api.openai.com/v1/chat/completions",
  headers: key => ({ Authorization: `Bearer ${key}` }),
  body: ({ instructions, input, name, schema }) => ({
    model: openAIModel.name,
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: input },
    ],
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
  }),
  content(response, onUsage) {
    reportUsage(response, onUsage);
    return completion.parse(response).choices[0].message.content;
  },
};

const candidate = z.object({
  candidates: z.array(z.object({
    finishReason: z.literal("STOP"),
    content: z.object({
      parts: z.array(z.object({ text: z.string(), thought: z.boolean().optional() })).min(1),
    }),
  })).length(1),
});

const gemini: Adapter = {
  endpoint: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
  headers: key => ({ "x-goog-api-key": key }),
  body: ({ instructions, input, schema }) => ({
    systemInstruction: { parts: [{ text: instructions }] },
    contents: [{ role: "user", parts: [{ text: input }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
  }),
  content(response) {
    const { parts } = candidate.parse(response).candidates[0].content;
    return parts.filter(part => !part.thought).map(part => part.text).join("");
  },
};

type StructuredRequest<T extends z.ZodType> = ModelOptions & {
  key: string;
  instructions: string;
  input: object;
  name: string;
  schema: T;
};

export async function requestStructured<T extends z.ZodType>({
  provider, key, instructions, input, name, schema, fetchFn = fetch, signal, onUsage,
}: StructuredRequest<T>): Promise<z.output<T>> {
  // Existing direct stage callers use OpenAI. The HTTP route always selects a provider.
  const adapter = provider === "gemini" ? gemini : openai;
  const jsonSchema = z.toJSONSchema(schema, { target: "draft-7" });
  delete jsonSchema.$schema;
  const body = JSON.stringify(adapter.body({
    instructions, input: JSON.stringify(input), name, schema: jsonSchema,
  }));
  const payload = await requestJson(requestSignal => fetchFn(adapter.endpoint, {
    method: "POST",
    redirect: "error",
    headers: { ...adapter.headers(key), "Content-Type": "application/json" },
    body,
    signal: requestSignal,
  }), signal, 60_000);

  try {
    return schema.parse(JSON.parse(adapter.content(payload, onUsage)));
  } catch {
    throw new ResearchError("invalid_provider_response");
  }
}
