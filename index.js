import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("./scripts/cli.ts", import.meta.url));
const child = spawn(process.execPath, ["--import", "tsx", cliPath], {
  stdio: "inherit",
});
c
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});

child.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
