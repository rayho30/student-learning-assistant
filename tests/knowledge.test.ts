import { describe, expect, it } from "vitest";
import { getKnowledgeTopics, retrieveKnowledge } from "../lib/knowledge";

describe("retrieveKnowledge", () => {
  it("ranks the matching topic first for an acronym query", () => {
    const references = retrieveKnowledge("What is AI?");

    expect(references[0]?.topic).toBe("Artificial Intelligence");
    expect(references[0]?.score).toBeGreaterThan(0);
  });

  it("normalizes plural forms and ignores filler words", () => {
    const references = retrieveKnowledge(
      "Explain neural networks in simple terms with a real-world analogy.",
    );

    expect(references[0]?.topic).toBe("Neural Networks");
  });

  it("matches JavaScript queries after removing quiz instructions", () => {
    const references = retrieveKnowledge("Quiz me on JavaScript basics");

    expect(references[0]?.topic).toBe("JavaScript");
  });

  it("finds Python from a practical example prompt", () => {
    const references = retrieveKnowledge(
      "Show me a practical Python example for a beginner.",
    );

    expect(references[0]?.topic).toBe("Python");
  });

  it("returns an empty list when no local note matches", () => {
    expect(retrieveKnowledge("How do I bake sourdough?")).toEqual([]);
    expect(retrieveKnowledge("the and of")).toEqual([]);
  });

  it("sorts by score, respects the limit, and keeps stable ties", () => {
    const references = retrieveKnowledge(
      "artificial intelligence machine learning JavaScript Python neural networks",
      2,
    );

    expect(references).toHaveLength(2);
    expect(references.map((reference) => reference.topic)).toEqual([
      "Neural Networks",
      "Artificial Intelligence",
    ]);
    expect(references[0].score).toBeGreaterThanOrEqual(references[1].score);
  });
});

describe("getKnowledgeTopics", () => {
  it("lists the topics from the local knowledge base", () => {
    expect(getKnowledgeTopics()).toEqual([
      "Artificial Intelligence",
      "Machine Learning",
      "JavaScript",
      "Python",
      "Neural Networks",
    ]);
  });
});
