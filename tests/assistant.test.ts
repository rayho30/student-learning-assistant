import { describe, expect, it } from "vitest";
import {
  buildReferenceContext,
  prepareChat,
  resolveReferences,
} from "../lib/assistant";
import type { ChatMessage } from "../lib/types";

describe("resolveReferences", () => {
  it("uses the previous user question for follow-up prompts", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Explain neural networks" },
      { role: "assistant", content: "Neural networks are layered models." },
    ];

    const references = resolveReferences("Can you give me an example?", history);

    expect(references[0]?.topic).toBe("Neural Networks");
  });

  it("prefers direct matches over the previous topic", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Explain neural networks" },
    ];

    const references = resolveReferences("What is JavaScript?", history);

    expect(references.map((reference) => reference.topic)).toEqual([
      "JavaScript",
    ]);
  });

  it("returns no references when neither message matches", () => {
    expect(
      resolveReferences("How do I bake sourdough?", [
        { role: "user", content: "Explain Python" },
      ]),
    ).toEqual([]);
  });
});

describe("prepareChat", () => {
  it("puts the system prompt, history, and final question in order", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Explain Python" },
      { role: "assistant", content: "Python is a language." },
    ];

    const prepared = prepareChat({ message: "What is it used for?", history });

    expect(prepared.messages.map((message) => message.role)).toEqual([
      "system",
      "user",
      "assistant",
      "user",
    ]);
    expect(prepared.messages[1]).toMatchObject({
      role: "user",
      content: "Explain Python",
    });
    expect(prepared.messages[3]?.content).toContain("What is it used for?");
    expect(prepared.messages[3]?.content).toContain("Python:");
  });

  it("flags that no local references matched", () => {
    const prepared = prepareChat({ message: "How do I bake sourdough?" });

    expect(prepared.references).toEqual([]);
    expect(prepared.messages[1]?.content).toContain(
      "No matching material found in the local knowledge base.",
    );
  });

  it("rejects an empty message", () => {
    expect(() => prepareChat({ message: "   " })).toThrow(/required/i);
  });
});

describe("buildReferenceContext", () => {
  it("labels references with numbered topics", () => {
    const context = buildReferenceContext([
      {
        topic: "Python",
        content: "Python is a language.",
        score: 4,
      },
    ]);

    expect(context).toBe("[1] Python: Python is a language.");
  });
});
