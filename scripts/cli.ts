import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { askAssistant, isAssistantConfigured } from "../lib/assistant";
import { MAX_HISTORY_MESSAGES } from "../lib/chat-validation";
import type { ChatMessage } from "../lib/types";

async function main(): Promise<void> {
  if (!isAssistantConfigured()) {
    throw new Error("Please configure GROQ_API_KEY in .env");
  }

  console.log("\n==================================");
  console.log(" AI STUDENT LEARNING ASSISTANT");
  console.log("==================================");
  console.log("Type exit to close the application.\n");

  const rl = readline.createInterface({ input, output });
  const history: ChatMessage[] = [];

  rl.setPrompt("Student: ");
  rl.prompt();

  try {
    for await (const line of rl) {
      const question = line.trim();

      if (question.toLowerCase() === "exit") {
        break;
      }

      if (question) {
        try {
          const result = await askAssistant({ message: question, history });

          history.push(
            { role: "user", content: question },
            { role: "assistant", content: result.answer },
          );

          if (history.length > MAX_HISTORY_MESSAGES) {
            history.splice(0, history.length - MAX_HISTORY_MESSAGES);
          }

          console.log("\nAI Assistant:");
          console.log(result.answer);
          console.log(
            "\nRetrieved topics:",
            result.references.length
              ? result.references.map((reference) => reference.topic).join(", ")
              : "No local references found",
          );
          console.log("\n----------------------------------\n");
        } catch (error) {
          console.error(
            "Error:",
            error instanceof Error ? error.message : "Unknown error",
          );
        }
      }

      rl.setPrompt("Student: ");
      rl.prompt();
    }
  } finally {
    rl.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
