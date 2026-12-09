// PostToolUse hook (Edit/MultiEdit/Write): format the edited file, then
// typecheck its package (TypeScript) or lint the file (JavaScript). Errors go
// back to the agent as `path:line:col CODE message`, exit 2.
// Spec: docs/specs/hooks.md
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { readInput, projectDir } = require("./lib/io.cjs");

const NAME = "after-edit";
const TS = /\.(ts|tsx|mts|cts)$/;
const JS = /\.(js|jsx|mjs|cjs)$/;
const WORKSPACES = ["frontend", "backend"];
const TIMEOUT = 100_000;

/** A tool's script under the repo's node_modules (not require.resolve: some
 * packages, like ESLint, don't export their bin). Missing → an error line. */
function tool(root, relScript, errors) {
  const script = path.join(root, "node_modules", relScript);
  if (fs.existsSync(script)) return script;
  errors.push(`${relScript} not found: run npm install`);
  return null;
}

function run(script, args, cwd) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    timeout: TIMEOUT,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function format(root, file, errors) {
  const prettier = tool(root, "prettier/bin/prettier.cjs", errors);
  if (!prettier) return;
  const r = run(
    prettier,
    ["--write", "--ignore-unknown", "--log-level", "warn", file],
    root,
  );
  if (r.status !== 0) {
    const detail = (r.stderr || r.stdout || "").trim().split("\n").slice(0, 10);
    errors.push(...detail.map((line) => `prettier: ${line}`));
  }
}

/** tsc lines `src/a.tsx(1,14): error TS2322: msg` → `pkg/src/a.tsx:1:14 TS2322 msg`. */
function typecheck(root, pkg, errors) {
  const tsc = tool(root, "typescript/bin/tsc", errors);
  if (!tsc) return;
  const cwd = pkg ? path.join(root, pkg) : root;
  const args = pkg
    ? ["-b", "--pretty", "false"]
    : ["-p", "tsconfig.json", "--pretty", "false"];
  const r = run(tsc, args, cwd);
  if (r.status === 0) return;
  const before = errors.length;
  const re = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/;
  for (const line of `${r.stdout}\n${r.stderr}`.split("\n")) {
    const m = re.exec(line.trim());
    if (!m) continue;
    const rel = path
      .relative(root, path.resolve(cwd, m[1]))
      .split(path.sep)
      .join("/");
    errors.push(`${rel}:${m[2]}:${m[3]} ${m[4]} ${m[5]}`);
  }
  if (errors.length === before)
    errors.push(`tsc failed: ${(r.stderr || r.stdout).trim()}`);
}

/** ESLint errors in one file → `path:line:col rule-id message`. */
function lint(root, pkg, file, rel, errors) {
  const eslint = tool(root, "eslint/bin/eslint.js", errors);
  if (!eslint) return;
  const cwd = pkg ? path.join(root, pkg) : root;
  const r = run(eslint, ["--format", "json", "--no-warn-ignored", file], cwd);
  if (r.status === 0) return;
  let results;
  try {
    results = JSON.parse(r.stdout);
  } catch {
    errors.push(`eslint failed: ${(r.stderr || r.stdout).trim()}`);
    return;
  }
  for (const result of results) {
    for (const msg of result.messages) {
      if (msg.severity !== 2) continue;
      errors.push(
        `${rel}:${msg.line ?? 0}:${msg.column ?? 0} ${msg.ruleId ?? "parse-error"} ${msg.message}`,
      );
    }
  }
}

function main() {
  const event = readInput();
  const input = event.tool_input ?? {};
  const target = input.file_path ?? event.tool_response?.filePath;
  if (typeof target !== "string") return;

  const root = projectDir();
  const file = path.resolve(root, target);
  const rel = path.relative(root, file).split(path.sep).join("/");
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return;
  if (rel.split("/").includes("node_modules")) return;
  if (!fs.existsSync(file)) return;

  const pkg = WORKSPACES.find((ws) => rel.startsWith(`${ws}/`)) ?? null;
  const errors = [];
  format(root, file, errors);
  if (TS.test(rel)) typecheck(root, pkg, errors);
  else if (JS.test(rel)) lint(root, pkg, file, rel, errors);

  if (errors.length > 0) {
    process.stderr.write(`${NAME}: ${rel}\n${errors.join("\n")}\n`);
    process.exit(2);
  }
}

try {
  main();
} catch (error) {
  // Never trap the session on a broken formatter: report and carry on.
  process.stderr.write(
    `${NAME}: skipped after an internal error: ${error?.message ?? error}\n`,
  );
  process.exit(0);
}
