import { isAssistantConfigured, streamAssistant } from "@/lib/assistant";
import { parseChatRequest } from "@/lib/chat-validation";
import type { ChatStreamEvent } from "@/lib/types";

export const runtime = "nodejs";

const MAX_BODY_LENGTH = 32 * 1024;

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request): Promise<Response> {
  let bodyText: string;

  try {
    bodyText = await request.text();
  } catch {
    return jsonError("Could not read the request body.", 400);
  }

  if (bodyText.length > MAX_BODY_LENGTH) {
    return jsonError("Request body is too large.", 413);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(bodyText);
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  const parsed = parseChatRequest(raw);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  if (!isAssistantConfigured()) {
    return jsonError(
      "The assistant is not configured. Set GROQ_API_KEY and restart the server.",
      503,
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        for await (const event of streamAssistant(parsed.value, {
          signal: request.signal,
        })) {
          if (request.signal.aborted) break;
          send(event);
        }
      } catch {
        if (!request.signal.aborted) {
          send({
            type: "error",
            message:
              "The assistant could not complete this response. Please try again.",
          });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // The stream may already be closed after a client disconnect.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
