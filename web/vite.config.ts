import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";

const privateArtifacts: Plugin = {
  name: "soloq-private-artifacts",
  apply: "build",
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      for (const file of Object.keys(bundle))
        if (/(?:^|\/)\.(?:dev\.vars|env)(?:\.|$)/.test(file))
          delete bundle[file];
    },
  },
};

export default defineConfig(({ command }) => ({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  plugins: [
    react(),
    cloudflare({
      configPath: "./wrangler.jsonc",
      ...(command === "serve"
        ? {
            config: (config) => ({
              vars: { ...config.vars, SOLOQ_LOCAL_DEV: "1" },
            }),
          }
        : {}),
      viteEnvironment: { name: "server" },
      inspectorPort: false,
    }),
    privateArtifacts,
  ],
}));
