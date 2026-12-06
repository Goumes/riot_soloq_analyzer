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

export default defineConfig(({ command }) => {
  const desktopDev = command === "serve" && process.env.SOLOQ_DESKTOP_DEV_CONFIG;
  const desktopState = process.env.SOLOQ_DESKTOP_DEV_STATE;
  if (desktopDev && !desktopState)
    throw new Error("Falta el directorio aislado para los datos de escritorio.");
  return {
    resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
    server: { host: "127.0.0.1", port: 5173, strictPort: true },
    plugins: [
      react(),
      cloudflare({
        configPath: desktopDev || "./wrangler.jsonc",
        ...(desktopDev && desktopState && {
          persistState: { path: desktopState },
          remoteBindings: false,
          tunnel: false,
        }),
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
  };
});
