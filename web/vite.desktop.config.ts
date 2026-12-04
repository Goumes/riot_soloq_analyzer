import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const webPath = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: webPath("./desktop-preview"),
  publicDir: webPath("./public"),
  envDir: false,
  resolve: { alias: { "@": webPath("./") } },
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5176, strictPort: true },
  preview: { host: "127.0.0.1", port: 5176, strictPort: true },
  build: {
    outDir: webPath("./dist/rank-preview"),
    emptyOutDir: true,
  },
});
