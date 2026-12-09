// Stop hook: if the tree has uncommitted changes, run `npm run check`.
// On failure, block the stop once; on the next stop (stop_hook_active) allow
// it with a warning, so it can never loop.
// Spec: docs/specs/hooks.md
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { readInput, projectDir } = require("./lib/io.cjs");

const NAME = "stop-check";
const TAIL_LINES = 30;
const TIMEOUT = 280_000;

function dirty(root) {
  const r = spawnSync("git", ["status", "--porcelain"], {
    cwd: root,
    encoding: "utf8",
    timeout: 10_000,
  });
  return r.status === 0 && r.stdout.trim() !== "";
}

/** Run `npm run check` with the npm next to this node, stderr merged. */
function runCheck(root) {
  const nodeDir = path.dirname(process.execPath);
  const PATH = `${nodeDir}${path.delimiter}${process.env.PATH ?? ""}`;
  return spawnSync("/bin/sh", ["-c", "npm run check 2>&1"], {
    cwd: root,
    encoding: "utf8",
    timeout: TIMEOUT,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, PATH },
  });
}

function main() {
  const event = readInput();
  const root = projectDir();
  if (!fs.existsSync(path.join(root, "package.json")) || !dirty(root)) return;

  const r = runCheck(root);
  if (r.status === 0) return;

  const output = `${r.stdout ?? ""}${r.error ? `\n${r.error.message}` : ""}`;
  const step = /check failed at step "([^"]+)"/.exec(output)?.[1] ?? "unknown";
  const tail = output.trimEnd().split("\n").slice(-TAIL_LINES).join("\n");

  if (event.stop_hook_active === true) {
    process.stdout.write(
      `${JSON.stringify({
        systemMessage: `${NAME}: ending with npm run check still failing at step "${step}"`,
      })}\n`,
    );
    return;
  }
  process.stdout.write(
    `${JSON.stringify({
      decision: "block",
      reason:
        `${NAME}: npm run check failed at step "${step}". ` +
        `Fix it, or stop again to end with the check red.\n${tail}`,
    })}\n`,
  );
}

try {
  main();
} catch (error) {
  // Never trap the session: report and allow the stop.
  process.stderr.write(
    `${NAME}: skipped after an internal error: ${error?.message ?? error}\n`,
  );
}
