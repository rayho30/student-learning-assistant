import fs from "node:fs";
import path from "node:path";
import type { KnowledgeEntry, RetrievedReference } from "./types";

const KNOWLEDGE_FILE = path.join(process.cwd(), "data", "knowledge.json");
const DEFAULT_RESULT_LIMIT = 3;

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "if",
  "then",
  "than",
  "so",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "at",
  "by",
  "from",
  "as",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "am",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "can",
  "could",
  "should",
  "would",
  "will",
  "shall",
  "may",
  "might",
  "must",
  "i",
  "me",
  "my",
  "mine",
  "we",
  "us",
  "our",
  "ours",
  "you",
  "your",
  "yours",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "they",
  "them",
  "their",
  "theirs",
  "he",
  "him",
  "his",
  "she",
  "her",
  "hers",
  "what",
  "which",
  "who",
  "whom",
  "whose",
  "when",
  "where",
  "why",
  "how",
  "about",
  "into",
  "over",
  "under",
  "again",
  "more",
  "most",
  "some",
  "any",
  "no",
  "not",
  "only",
  "own",
  "same",
  "too",
  "very",
  "just",
  "also",
  "please",
  "explain",
  "teach",
  "tell",
  "help",
  "give",
  "show",
  "make",
  "create",
  "quiz",
  "question",
  "questions",
  "example",
  "examples",
  "simple",
  "terms",
  "step",
  "steps",
  "basic",
  "basics",
  "s",
  "t",
  "d",
  "ll",
  "ve",
  "re",
  "m",
]);

let cachedKnowledge: KnowledgeEntry[] | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeToken(token: string): string {
  if (
    token.length > 3 &&
    token.endsWith("s") &&
    !token.endsWith("ss") &&
    !token.endsWith("us") &&
    !token.endsWith("is")
  ) {
    return token.slice(0, -1);
  }

  return token;
}

function tokenize(text: string): string[] {
  const rawTokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const tokens: string[] = [];

  for (const token of rawTokens) {
    if (STOP_WORDS.has(token)) continue;

    const normalized = normalizeToken(token);
    if (STOP_WORDS.has(normalized)) continue;

    tokens.push(normalized);
  }

  return tokens;
}

function buildAcronym(topic: string): string | null {
  const words = topic.split(/[^a-zA-Z0-9]+/).filter(Boolean);
  if (words.length < 2) return null;

  return words.map((word) => word[0].toLowerCase()).join("");
}

export function loadKnowledge(): KnowledgeEntry[] {
  if (cachedKnowledge) return cachedKnowledge;

  const raw: unknown = JSON.parse(fs.readFileSync(KNOWLEDGE_FILE, "utf8"));

  if (!Array.isArray(raw)) {
    throw new Error("Knowledge data must be an array.");
  }

  const entries = raw.map((item, index): KnowledgeEntry => {
    if (
      !isRecord(item) ||
      typeof item.topic !== "string" ||
      typeof item.content !== "string"
    ) {
      throw new Error(`Invalid knowledge entry at index ${index}.`);
    }

    const topic = item.topic.trim();
    const content = item.content.trim();

    if (!topic || !content) {
      throw new Error(`Knowledge entry at index ${index} is empty.`);
    }

    return { topic, content };
  });

  cachedKnowledge = entries;
  return entries;
}

export function getKnowledgeTopics(): string[] {
  return loadKnowledge().map((entry) => entry.topic);
}

export function retrieveKnowledge(
  question: string,
  limit: number = DEFAULT_RESULT_LIMIT,
): RetrievedReference[] {
  const queryTokens = new Set(tokenize(question));
  if (queryTokens.size === 0) return [];

  const maxResults = Math.max(1, Math.min(10, Math.floor(limit)));
  const entries = loadKnowledge();

  return entries
    .map((entry, index) => {
      const topicTokens = new Set(tokenize(entry.topic));
      const acronym = buildAcronym(entry.topic);
      if (acronym) topicTokens.add(acronym);

      const contentTokens = new Set(
        tokenize(`${entry.topic} ${entry.content}`),
      );

      let score = 0;
      for (const token of queryTokens) {
        if (topicTokens.has(token)) {
          score += 4;
        } else if (contentTokens.has(token)) {
          score += 1;
        }
      }

      return { entry, index, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxResults)
    .map(({ entry, score }) => ({ ...entry, score }));
}
