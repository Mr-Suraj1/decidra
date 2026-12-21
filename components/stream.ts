import { RunEventSchema, type RunEvent } from "../lib/research/events";

function parseLine(line: string) {
  try {
    return RunEventSchema.safeParse(JSON.parse(line)).data;
  } catch {
    return undefined;
  }
}

export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<RunEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      const lines = (pending + decoder.decode(value, { stream: !done })).split("\n");
      pending = done ? "" : lines.pop() ?? "";
      for (const line of lines) {
        const event = parseLine(line);
        if (!event) continue;
        yield event;
        if ("status" in event) return;
      }
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
