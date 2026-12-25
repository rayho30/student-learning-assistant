import type { ChatStreamEvent } from "./types";

function parseStreamEvent(line: string): ChatStreamEvent {
  const parsed: unknown = JSON.parse(line);

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as { type?: unknown }).type !== "string"
  ) {
    throw new Error("Malformed stream event.");
  }

  return parsed as ChatStreamEvent;
}

export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatStreamEvent) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let lineBreak = buffer.indexOf("\n");
      while (lineBreak !== -1) {
        const line = buffer.slice(0, lineBreak).replace(/\r$/, "").trim();
        buffer = buffer.slice(lineBreak + 1);

        if (line) {
          onEvent(parseStreamEvent(line));
        }

        lineBreak = buffer.indexOf("\n");
      }
    }

    buffer += decoder.decode();

    const finalLine = buffer.replace(/\r$/, "").trim();
    if (finalLine) {
      onEvent(parseStreamEvent(finalLine));
    }
  } finally {
    reader.releaseLock();
  }
}
