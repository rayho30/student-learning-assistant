export interface StarterPrompt {
  kind: string;
  title: string;
  prompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    kind: "Explain",
    title: "Neural networks, minus the jargon",
    prompt: "Explain neural networks in simple terms with a real-world analogy.",
  },
  {
    kind: "Practice",
    title: "Quiz me on JavaScript basics",
    prompt:
      "Quiz me on JavaScript basics with five questions and check my answers one at a time.",
  },
  {
    kind: "Compare",
    title: "AI versus machine learning",
    prompt:
      "Compare artificial intelligence and machine learning and explain how they relate.",
  },
  {
    kind: "Build",
    title: "A practical Python example",
    prompt:
      "Show me a short, practical Python example for a beginner and explain how it works.",
  },
];
