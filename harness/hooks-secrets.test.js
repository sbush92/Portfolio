const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { runHook, toolCall } = require("./hook-run");

const bash = (command) => toolCall("Bash", { command });

// [label, tool input] pairs the secrets guard must deny.
const DENY = [
  ["Read backend/.env", toolCall("Read", { file_path: "backend/.env" })],
  [
    "Read absolute .env.local",
    toolCall("Read", { file_path: "/home/user/Portfolio/.env.local" }),
  ],
  [
    "Read .env.production",
    toolCall("Read", { file_path: "frontend/.env.production" }),
  ],
  ["Edit .env", toolCall("Edit", { file_path: ".env", old_string: "a" })],
  ["MultiEdit .env", toolCall("MultiEdit", { file_path: "backend/.env" })],
  ["Write .env", toolCall("Write", { file_path: ".env", content: "X=1" })],
  ["NotebookEdit .env", toolCall("NotebookEdit", { notebook_path: ".env" })],
  [
    "Grep path .env",
    toolCall("Grep", { pattern: "PASS", path: "backend/.env" }),
  ],
  ["Grep glob .env*", toolCall("Grep", { pattern: "PASS", glob: ".env*" })],
  ["Grep glob **/.env", toolCall("Grep", { pattern: "PASS", glob: "**/.env" })],
  ["Grep glob .*", toolCall("Grep", { pattern: "PASS", glob: ".*" })],
  [
    "Grep glob {.env,x}",
    toolCall("Grep", { pattern: "P", glob: "{.env,*.js}" }),
  ],
  ["cat backend/.env", bash("cat backend/.env")],
  ["cat .env.local", bash("cat .env.local")],
  ["double-quoted", bash('cat "backend/.env"')],
  ["split quotes", bash('cat "backend/.e"nv')],
  ["single quotes", bash("cat 'backend/.env'")],
  ["backslash", bash("cat backend/.en\\v")],
  ["brace expansion", bash("cat backend/{.env,x}")],
  ["brace inside name", bash("cat backend/.e{n,}v")],
  ["dot glob .*", bash("cat backend/.*")],
  ["dot glob .e*", bash("cat .e*")],
  ["dot glob .env.*", bash("cat .env.*")],
  ["bracket glob", bash("grep -r x .[e]nv")],
  ["question glob", bash("cat .en?")],
  ["after &&", bash("cd backend && cat .env")],
  ["in a pipe", bash("echo hi | tee .env")],
  ["redirect", bash("echo X=1 > .env")],
  ["redirect in", bash("node -e 1 < backend/.env")],
  ["source", bash("source backend/.env")],
  ["bash -c", bash("bash -c 'cat backend/.env'")],
  ["cp", bash("cp backend/.env /tmp/x")],
  ["env assignment value", bash("FILE=backend/.env node read.js")],
  ["option value", bash("node --env-file=backend/.env app.js")],
];

// [label, tool input] pairs the secrets guard must allow, false positives included.
const ALLOW = [
  [
    "Read .env.example",
    toolCall("Read", { file_path: "backend/.env.example" }),
  ],
  ["Read .envrc", toolCall("Read", { file_path: ".envrc" })],
  ["Read env.js", toolCall("Read", { file_path: "src/env.js" })],
  ["Read AGENTS.md", toolCall("Read", { file_path: "AGENTS.md" })],
  ["Write a test file", toolCall("Write", { file_path: "a.test.js" })],
  ["Grep src", toolCall("Grep", { pattern: "process.env", path: "src" })],
  ["Grep glob *.js", toolCall("Grep", { pattern: "x", glob: "*.js" })],
  ["Grep glob **/*.tsx", toolCall("Grep", { pattern: "x", glob: "**/*.tsx" })],
  ["Grep no path", toolCall("Grep", { pattern: ".env" })],
  ["Glob tool", toolCall("Glob", { pattern: "**/.env" })],
  ["cat .env.example", bash("cat backend/.env.example")],
  ["cp example", bash("cp backend/.env.example /tmp/vars.txt")],
  ["process.env", bash("node -e 'console.log(process.env.HOME)'")],
  ["printenv", bash("printenv HOME")],
  ["ls -a", bash("ls -a backend")],
  ["git status", bash("git status --porcelain")],
  ["rg src", bash("rg foo src")],
  ["jq field[]", bash("jq '.field[]' package.json")],
  ["go template", bash("gh pr view 1 --template '{{.title}}'")],
  ["js glob", bash("ls *.js src/*.tsx")],
  ["grep pattern text", bash('grep -rn "\\.env" docs')],
  ["dotenv package", bash("npm ls dotenv")],
  ["envrc", bash("cat .envrc")],
  ["gitignore", bash("cat .gitignore")],
  ["dot dirs", bash("ls .github/workflows .claude/hooks")],
  ["dot glob that can't match", bash("ls .g*")],
  ["glob without a leading dot", bash("ls *env* config/*env*")],
  [
    "Grep glob without a leading dot",
    toolCall("Grep", { pattern: "x", glob: "*env*" }),
  ],
  ["empty command", bash("")],
];

describe("hooks", () => {
  for (const [label, input] of DENY) {
    it(`AC-2: secrets-guard denies ${label}`, () => {
      const { status, stderr } = runHook("secrets-guard", input);
      assert.equal(
        status,
        2,
        `expected deny (exit 2), got ${status}: ${stderr}`,
      );
      assert.match(stderr, /^secrets-guard: /);
      assert.match(stderr, /\.env|\.\*|\.e|\.\[|\.en|secrets file/);
    });
  }

  for (const [label, input] of ALLOW) {
    it(`AC-3: secrets-guard allows ${label}`, () => {
      const { status, stderr } = runHook("secrets-guard", input);
      assert.equal(
        status,
        0,
        `expected allow (exit 0), got ${status}: ${stderr}`,
      );
    });
  }

  for (const hook of ["secrets-guard", "merge-guard"]) {
    it(`AC-4: ${hook} fails closed on input that isn't JSON`, () => {
      const { status, stderr } = runHook(hook, "not json {");
      assert.equal(status, 2);
      assert.match(stderr, /internal error, blocking \(fail closed\)/);
    });

    it(`AC-4: ${hook} fails closed on a malformed Bash tool input`, () => {
      const { status, stderr } = runHook(
        hook,
        toolCall("Bash", { command: 42 }),
      );
      assert.equal(status, 2);
      assert.match(stderr, /internal error, blocking \(fail closed\)/);
    });
  }
});
