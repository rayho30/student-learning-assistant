export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface KnowledgeEntry {
  topic: string;
  content: string;
}

export interface RetrievedReference extends KnowledgeEntry {
  score: number;
}

export interface ChatTurnInput {
  message: string;
  history?: ChatMessage[];
}

export interface ChatAnswer {
  answer: string;
  references: RetrievedReference[];
}

export type ChatStreamEvent =
  | { type: "references"; references: RetrievedReference[] }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };
