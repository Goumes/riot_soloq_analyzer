import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true }],
    },
  },
  globalIgnores([
    "dist/**",
    ".vinext/**",
    ".wrangler/**",
    ".runtime/**",
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
