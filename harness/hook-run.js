// Runs a Claude Code hook script the way Claude Code does: JSON on stdin,
// CLAUDE_PROJECT_DIR set. Used by the harness/hooks*.test.js files.
// Spec: docs/specs/hooks.md
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { repoRoot } = require("./helpers");
const { cleanEnv } = require("../test-support/clean-env.cjs");

const HOOKS_DIR = path.join(repoRoot, ".claude", "hooks");

/**
 * Run `.claude/hooks/<name>.cjs` directly with node.
 * `input` is an object (sent as JSON) or a raw string.
 */
function runHook(name, input, { cwd = repoRoot, env = {}, projectDir } = {}) {
  const result = spawnSync(
    process.execPath,
    [path.join(HOOKS_DIR, `${name}.cjs`)],
    {
      cwd,
      input: typeof input === "string" ? input : JSON.stringify(input),
      encoding: "utf8",
      env: {
        ...cleanEnv(),
        CLAUDE_PROJECT_DIR: projectDir ?? repoRoot,
        ...env,
      },
      timeout: 120_000,
    },
  );
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

/** PreToolUse input for a tool call. */
function toolCall(tool_name, tool_input, extra = {}) {
  return {
    hook_event_name: "PreToolUse",
    session_id: "test",
    cwd: repoRoot,
    tool_name,
    tool_input,
    ...extra,
  };
}

module.exports = { HOOKS_DIR, runHook, toolCall };
