import { describe, expect, it } from "vitest";
import { readChatStream } from "../lib/stream-client";
import type { ChatStreamEvent } from "../lib/types";

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

function streamFromBytes(bytes: Uint8Array, chunkSize: number) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        controller.enqueue(bytes.slice(offset, offset + chunkSize));
      }
      controller.close();
    },
  });
}

describe("readChatStream", () => {
  it("parses events split across chunks and handles CRLF", async () => {
    const events: ChatStreamEvent[] = [];

    await readChatStream(
      streamFromChunks([
        '{"type":"references","references":[]}\n{"type":"del',
        'ta","text":"Hel',
        'lo"}\r\n{"type":"done"}',
      ]),
      (event) => events.push(event),
    );

    expect(events).toEqual([
      { type: "references", references: [] },
      { type: "delta", text: "Hello" },
      { type: "done" },
    ]);
  });

  it("decodes multibyte characters split across byte boundaries", async () => {
    const payload = `${JSON.stringify({
      type: "delta",
      text: "café — 学习",
    })}\n`;
    const events: ChatStreamEvent[] = [];

    await readChatStream(
      streamFromBytes(new TextEncoder().encode(payload), 3),
      (event) => events.push(event),
    );

    expect(events).toEqual([{ type: "delta", text: "café — 学习" }]);
  });

  it("ignores blank lines and rejects malformed events", async () => {
    const events: ChatStreamEvent[] = [];

    await readChatStream(
      streamFromChunks(['\n{"type":"done"}\n\n']),
      (event) => events.push(event),
    );
    expect(events).toEqual([{ type: "done" }]);

    await expect(
      readChatStream(streamFromChunks(["not-json\n"]), () => undefined),
    ).rejects.toThrow();

    await expect(
      readChatStream(streamFromChunks(['"hello"\n']), () => undefined),
    ).rejects.toThrow(/malformed/i);
  });
});
