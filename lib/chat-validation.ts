import type { ChatMessage, ChatTurnInput } from "./types";

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_HISTORY_MESSAGES = 8;
export const MAX_HISTORY_TOTAL_LENGTH = 8000;

export type ChatRequestParseResult =
  | { ok: true; value: ChatTurnInput & { history: ChatMessage[] } }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function trimHistory(entries: ChatMessage[]): ChatMessage[] {
  const selected: ChatMessage[] = [];
  let totalLength = 0;

  for (
    let index = entries.length - 1;
    index >= 0 && selected.length < MAX_HISTORY_MESSAGES;
    index -= 1
  ) {
    const entry = entries[index];
    const remaining = MAX_HISTORY_TOTAL_LENGTH - totalLength;
    if (remaining <= 0) break;

    const content =
      entry.content.length > remaining
        ? entry.content.slice(0, remaining)
        : entry.content;

    selected.push({ role: entry.role, content });
    totalLength += content.length;

    if (content.length < entry.content.length) break;
  }

  return selected.reverse();
}

export function parseChatRequest(input: unknown): ChatRequestParseResult {
  if (!isRecord(input)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  if (typeof input.message !== "string") {
    return { ok: false, error: "Message must be a string." };
  }

  const message = input.message.trim();
  if (!message) {
    return { ok: false, error: "Message cannot be empty." };
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }

  let history: ChatMessage[] = [];

  if (input.history !== undefined) {
    if (!Array.isArray(input.history)) {
      return { ok: false, error: "History must be an array." };
    }

    const entries: ChatMessage[] = [];

    for (const item of input.history) {
      if (!isRecord(item)) {
        return { ok: false, error: "Each history item must be an object." };
      }

      if (item.role !== "user" && item.role !== "assistant") {
        return {
          ok: false,
          error: "History roles must be either user or assistant.",
        };
      }

      if (typeof item.content !== "string") {
        return {
          ok: false,
          error: "History message content must be a string.",
        };
      }

      const content = item.content.trim();
      if (!content) {
        return {
          ok: false,
          error: "History messages cannot be empty.",
        };
      }

      entries.push({ role: item.role, content });
    }

    history = trimHistory(entries);
  }

  return { ok: true, value: { message, history } };
}
