import "./runtime-env.mjs";
import { fileURLToPath } from "node:url";
import { removeBuildSecrets } from "./build-artifacts.mjs";

const [command, ...args] = process.argv.slice(2);
if (!["dev", "build"].includes(command))
  throw new Error("Expected dev or build.");
if (command === "build")
  process.once("exit", () => {
    try {
      removeBuildSecrets(fileURLToPath(new URL("../dist/", import.meta.url)));
    } catch {
      console.error(
        "No se pudieron retirar los archivos privados de la compilación.",
      );
      process.exitCode = 1;
    }
  });
const cli = new URL("../node_modules/vinext/dist/cli.js", import.meta.url);
process.argv = [process.execPath, fileURLToPath(cli), command, ...args];
await import(cli.href);
