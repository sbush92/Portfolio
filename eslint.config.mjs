// Root ESLint config: lints root files (scripts, harness, browser tests, configs).
// Each npm workspace lints itself with its own config, so every workspace
// folder listed in package.json is ignored here. A new workspace needs no
// change to this file. Spec: docs/specs/fast-feedback.md
import { readFileSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

const { workspaces = [] } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);

export default defineConfig([
  globalIgnores([
    ...workspaces.map((dir) => `${dir}/`),
    "**/dist/",
    ".tsupgrader/",
    ".claude/worktrees/",
    "playwright-report/",
    "test-results/",
  ]),
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  tseslint.configs.recommended,
  {
    files: ["scripts/**", "harness/**", "*.config.{js,mjs,ts}"],
    languageOptions: { globals: globals.node },
  },
  {
    // CommonJS test files and harness helpers.
    files: [
      "**/e2e-spec.js",
      "**/*.test.js",
      "**/*.spec.js",
      "harness/**/*.js",
    ],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.mocha,
      },
    },
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // Copilot hook scripts: CommonJS on Node.
    files: [".github/**/*.js"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
]);
