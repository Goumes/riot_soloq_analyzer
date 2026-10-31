import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const webRoot = fileURLToPath(new URL("../", import.meta.url));
const runtimeRoot = process.env.SOLOQ_DATA_DIR
  ? join(process.env.SOLOQ_DATA_DIR, ".runtime")
  : join(webRoot, ".runtime");
const defaults = {
  CLOUDFLARE_CF_FETCH_ENABLED: "false",
  WRANGLER_SEND_METRICS: "false",
  WRANGLER_WRITE_LOGS: "false",
  WRANGLER_LOG_PATH: join(runtimeRoot, "wrangler", "logs", "wrangler.log"),
  WRANGLER_REGISTRY_PATH: join(runtimeRoot, "wrangler", "dev-registry"),
  MINIFLARE_REGISTRY_PATH: join(runtimeRoot, "wrangler", "registry"),
};
for (const [name, value] of Object.entries(defaults)) process.env[name] ??= value;
for (const directory of [
  dirname(process.env.WRANGLER_LOG_PATH),
  process.env.WRANGLER_REGISTRY_PATH,
  process.env.MINIFLARE_REGISTRY_PATH,
]) mkdirSync(directory, { recursive: true });
