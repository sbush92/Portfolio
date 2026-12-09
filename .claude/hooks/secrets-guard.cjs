// PreToolUse hook: deny Read/Edit/Write/Grep/Bash access to .env files.
// Fails closed: any internal error blocks the call (exit 2).
// Hooks prevent accidents; they are not a security boundary.
// Spec: docs/specs/hooks.md
"use strict";

const {
  allWords,
  expandBraces,
  hasGlob,
  unescape,
  splitPattern,
  segmentRegExp,
} = require("./lib/shell.cjs");
const { readInput, deny, failClosed } = require("./lib/io.cjs");

const NAME = "secrets-guard";
const ALLOWED = new Set([".env.example"]);
// Names a dot-file glob is tested against.
const CANDIDATES = [
  ".env",
  ".env.local",
  ".env.development",
  ".env.production",
  ".env.test",
];
const PATH_TOOLS = {
  Read: ["file_path"],
  Edit: ["file_path"],
  MultiEdit: ["file_path"],
  Write: ["file_path"],
  NotebookEdit: ["notebook_path", "file_path"],
};

function isSecretName(name) {
  if (ALLOWED.has(name)) return false;
  return name === ".env" || name.startsWith(".env.");
}

function basename(p) {
  return p.replace(/\/+$/, "").split("/").pop() ?? "";
}

/**
 * Why a word (as an escaped pattern) names or could match a secrets file,
 * or null. Checks the whole word and each `=`-separated part of it, after
 * brace expansion.
 */
function secretReason(pattern) {
  for (const expanded of expandBraces(pattern)) {
    for (const part of splitPattern(expanded, "=")) {
      const segments = splitPattern(part, "/");
      const last = segments[segments.length - 1];
      if (!last) continue;
      if (hasGlob(last)) {
        // Like bash without dotglob, a glob reaches a dot-file only when the
        // segment itself starts with a literal dot.
        if (!last.startsWith(".")) continue;
        const re = segmentRegExp(last);
        const hit = CANDIDATES.find((name) => re.test(name));
        if (hit) return `\`${unescape(part)}\` could match ${hit}`;
      } else if (isSecretName(unescape(last))) {
        return `\`${unescape(part)}\` is a secrets file`;
      }
    }
  }
  return null;
}

function checkPathTool(tool, input) {
  for (const key of PATH_TOOLS[tool]) {
    const value = input[key];
    if (value === undefined) continue;
    if (typeof value !== "string") {
      throw new TypeError(`${tool}.${key} must be a string`);
    }
    if (isSecretName(basename(value))) return `${value} is a secrets file`;
  }
  return null;
}

function checkGrep(input) {
  if (input.path !== undefined) {
    if (typeof input.path !== "string") throw new TypeError("Grep.path");
    if (isSecretName(basename(input.path))) {
      return `${input.path} is a secrets file`;
    }
  }
  if (input.glob !== undefined) {
    if (typeof input.glob !== "string") throw new TypeError("Grep.glob");
    // A Grep glob is not shell-quoted: only glob and brace characters matter.
    return secretReason(input.glob.replace(/\\/g, "\\\\"));
  }
  return null;
}

function checkBash(input) {
  for (const word of allWords(input.command)) {
    const reason = secretReason(word.pattern);
    if (reason) return reason;
  }
  return null;
}

function main() {
  const event = readInput();
  const tool = event.tool_name;
  const input = event.tool_input;
  if (typeof tool !== "string" || !input || typeof input !== "object") {
    throw new TypeError("tool_name and tool_input are required");
  }

  let reason = null;
  if (PATH_TOOLS[tool]) reason = checkPathTool(tool, input);
  else if (tool === "Grep") reason = checkGrep(input);
  else if (tool === "Bash") reason = checkBash(input);

  if (reason) {
    deny(
      NAME,
      `${reason}. .env files hold credentials and are off limits ` +
        "(AGENTS.md, Boundaries). Use .env.example for the variable names.",
    );
  }
}

try {
  main();
} catch (error) {
  failClosed(NAME, error);
}
