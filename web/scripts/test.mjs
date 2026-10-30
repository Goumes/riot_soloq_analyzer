import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const projectDirectory = fileURLToPath(new URL("../", import.meta.url));
const files = readdirSync(new URL("../tests/", import.meta.url))
  .filter((name) => name.endsWith(".test.ts"))
  .sort()
  .map((name) => `tests/${name}`);

if (files.length === 0) {
  throw new Error("No unit test files were found.");
}

const result = spawnSync(
  process.execPath,
  [
    "--experimental-transform-types",
    "--test",
    // Run assertions in the test process. Some restricted environments can
    // report successful child files without executing their registered tests.
    "--experimental-test-isolation=none",
    ...files,
  ],
  { cwd: projectDirectory, stdio: "inherit" },
);

if (result.error) {
  console.error(result.error.message);
}
process.exit(result.status ?? 1);
