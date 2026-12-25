import { describe, expect, it } from "vitest";
import {
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_LENGTH,
  parseChatRequest,
  type ChatRequestParseResult,
} from "../lib/chat-validation";

function parseOk(input: unknown) {
  const result = parseChatRequest(input);
  if (!result.ok) {
    throw new Error(`Expected a valid request, got: ${result.error}`);
  }
  return result.value;
}

function parseError(input: unknown): string {
  const result: ChatRequestParseResult = parseChatRequest(input);
  if (result.ok) {
    throw new Error("Expected the request to be rejected.");
  }
  return result.error;
}

describe("parseChatRequest", () => {
  it("accepts and trims a valid request", () => {
    const value = parseOk({
      message: "  Explain neural networks  ",
      history: [
        { role: "user", content: "  Hello  " },
        { role: "assistant", content: "  Hi there  " },
      ],
    });

    expect(value.message).toBe("Explain neural networks");
    expect(value.history).toEqual([
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi there" },
    ]);
  });

  it("defaults history to an empty array", () => {
    expect(parseOk({ message: "Hello" }).history).toEqual([]);
  });

  it.each([null, undefined, [], "hello", 42])(
    "rejects a non-object body: %j",
    (input) => {
      expect(parseError(input)).toMatch(/JSON object/i);
    },
  );

  it("rejects missing, non-string, and empty messages", () => {
    expect(parseError({})).toMatch(/string/i);
    expect(parseError({ message: 7 })).toMatch(/string/i);
    expect(parseError({ message: "   " })).toMatch(/empty/i);
  });

  it("rejects messages over the length limit", () => {
    expect(
      parseError({ message: "a".repeat(MAX_MESSAGE_LENGTH + 1) }),
    ).toMatch(/characters or fewer/i);
    expect(
      parseOk({ message: "a".repeat(MAX_MESSAGE_LENGTH) }).message,
    ).toHaveLength(MAX_MESSAGE_LENGTH);
  });

  it("rejects malformed history entries", () => {
    expect(parseError({ message: "Hi", history: "nope" })).toMatch(/array/i);
    expect(parseError({ message: "Hi", history: [null] })).toMatch(/object/i);
    expect(
      parseError({ message: "Hi", history: [{ role: "system", content: "x" }] }),
    ).toMatch(/roles/i);
    expect(
      parseError({ message: "Hi", history: [{ role: "user", content: 5 }] }),
    ).toMatch(/string/i);
    expect(
      parseError({ message: "Hi", history: [{ role: "user", content: "  " }] }),
    ).toMatch(/empty/i);
  });

  it("accepts long history entries and truncates them to the budget", () => {
    const value = parseOk({
      message: "Hi",
      history: [{ role: "assistant", content: "a".repeat(9000) }],
    });

    expect(value.history).toHaveLength(1);
    expect(value.history[0].content).toBe("a".repeat(8000));
  });

  it("accepts an oversized history array and keeps the newest messages", () => {
    const history = Array.from({ length: 101 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `message ${index}`,
    }));

    const value = parseOk({ message: "Hi", history });

    expect(value.history).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(value.history[value.history.length - 1].content).toBe("message 100");
  });

  it("keeps only the newest messages within the history limits", () => {
    const history = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `message ${index}`,
    }));

    const value = parseOk({ message: "Next", history });

    expect(value.history).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(value.history[0].content).toBe("message 2");
    expect(value.history[value.history.length - 1].content).toBe("message 9");
  });

  it("truncates the oldest included history message to fit the budget", () => {
    const history = [
      { role: "user", content: "a".repeat(3000) },
      { role: "assistant", content: "b".repeat(3000) },
      { role: "user", content: "c".repeat(3000) },
    ];

    const value = parseOk({ message: "Next", history });

    expect(value.history).toHaveLength(3);
    expect(value.history[0].content).toBe("a".repeat(2000));
    expect(value.history[1].content).toBe("b".repeat(3000));
    expect(value.history[2].content).toBe("c".repeat(3000));
  });
});
