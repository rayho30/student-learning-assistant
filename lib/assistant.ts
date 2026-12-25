import Groq from "groq-sdk";
import type { ChatCompletionMessageParam } from "groq-sdk/resources/chat/completions";
import { retrieveKnowledge } from "./knowledge";
import type {
  ChatAnswer,
  ChatMessage,
  ChatStreamEvent,
  ChatTurnInput,
  RetrievedReference,
} from "./types";

export const DEFAULT_MODEL = "openai/gpt-oss-120b";

export const SYSTEM_PROMPT = `You are an intelligent student learning assistant.

Explain academic topics in clear, simple language.
Use examples where useful.
Help with programming and mathematics.
Create quizzes when requested.
Be accurate and do not invent facts.

Use the supplied educational references when relevant.
If the references do not contain the answer, clearly distinguish your general knowledge from them.
Use Markdown when it improves readability, including fenced code blocks for code and lists for steps.`;

export class AssistantConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssistantConfigError";
  }
}

let cachedClient: Groq | null = null;
let cachedApiKey: string | null = null;

function getApiKey(): string {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new AssistantConfigError(
      "GROQ_API_KEY is not configured. Add it to your environment and try again.",
    );
  }
  return apiKey;
}

export function isAssistantConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

function getModel(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
}

function getGroqClient(): Groq {
  const apiKey = getApiKey();

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new Groq({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

const FOLLOW_UP_PATTERN =
  /\b(it|its|that|this|these|those|they|them|their|there|more|another|again|also|else|elaborate|simplif(?:y|ied|ication)?|rephrase|summari[sz]e|continue|example|examples)\b|^\s*(?:why|how|what|really)\s*\??\s*$/i;

export function resolveReferences(
  message: string,
  history: ChatMessage[] = [],
): RetrievedReference[] {
  const directMatches = retrieveKnowledge(message);
  if (directMatches.length > 0) return directMatches;

  if (!FOLLOW_UP_PATTERN.test(message)) return [];

  const previousUserMessage = [...history]
    .reverse()
    .find((item) => item.role === "user");

  if (!previousUserMessage) return [];

  return retrieveKnowledge(`${previousUserMessage.content} ${message}`);
}

export function buildReferenceContext(references: RetrievedReference[]): string {
  if (references.length === 0) {
    return "No matching material found in the local knowledge base.";
  }

  return references
    .map((reference, index) => `[${index + 1}] ${reference.topic}: ${reference.content}`)
    .join("\n");
}

function buildUserPrompt(message: string, referenceContext: string): string {
  return `Question: ${message}

Educational references:
${referenceContext}

Provide a helpful educational answer.`;
}

export interface PreparedChat {
  references: RetrievedReference[];
  messages: ChatCompletionMessageParam[];
}

export function prepareChat(input: ChatTurnInput): PreparedChat {
  const message = input.message.trim();
  if (!message) {
    throw new Error("A message is required.");
  }

  const history = input.history ?? [];
  const references = resolveReferences(message, history);
  const referenceContext = buildReferenceContext(references);

  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((item) =>
      item.role === "user"
        ? { role: "user" as const, content: item.content }
        : { role: "assistant" as const, content: item.content },
    ),
    { role: "user", content: buildUserPrompt(message, referenceContext) },
  ];

  return { references, messages };
}

export async function askAssistant(input: ChatTurnInput): Promise<ChatAnswer> {
  const client = getGroqClient();
  const { references, messages } = prepareChat(input);

  const response = await client.chat.completions.create({
    model: getModel(),
    messages,
    temperature: 0.4,
    stream: false,
  });

  return {
    answer: response.choices[0]?.message?.content?.trim() ?? "",
    references,
  };
}

export async function* streamAssistant(
  input: ChatTurnInput,
  options: { signal?: AbortSignal } = {},
): AsyncGenerator<ChatStreamEvent, void, void> {
  const client = getGroqClient();
  const { references, messages } = prepareChat(input);

  yield { type: "references", references };

  const stream = await client.chat.completions.create(
    {
      model: getModel(),
      messages,
      temperature: 0.4,
      stream: true,
    },
    { signal: options.signal },
  );

  let hasContent = false;

  for await (const chunk of stream) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) {
      hasContent = true;
      yield { type: "delta", text };
    }
  }

  if (!hasContent) {
    throw new Error("The assistant returned an empty response.");
  }

  yield { type: "done" };
}
