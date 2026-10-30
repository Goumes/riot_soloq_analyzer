import { existsSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

/** Cloudflare may copy dev vars into dist; runtime reads the original private file. */
export function removeBuildSecrets(directory) {
  if (!existsSync(directory)) return 0;
  let removed = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) removed += removeBuildSecrets(path);
    else if (/^\.(?:dev\.vars|env)(?:\.|$)/.test(entry.name)) {
      unlinkSync(path);
      removed++;
    }
  }
  return removed;
}
