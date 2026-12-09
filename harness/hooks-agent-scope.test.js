const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { repoRoot } = require("./helpers");
const { runHook, toolCall } = require("./hook-run");

const edit = (file_path, agent_type, tool = "Edit") =>
  toolCall(tool, { file_path }, agent_type ? { agent_type } : {});

// [agent_type, path, "allow" | "deny"]: the table in docs/specs/guardrails.md.
const CASES = [
  ["planner", "README.md", "deny"],
  ["reviewer", "README.md", "deny"],
  ["planner", "harness/x.test.js", "deny"],
  ["test-writer", "harness/x.test.js", "allow"],
  ["test-writer", "frontend/src/App.test.tsx", "allow"],
  ["test-writer", "test-support/fixtures/posts.json", "allow"],
  ["test-writer", "playwright/home.spec.ts", "allow"],
  ["test-writer", "backend/test-int/blog.int.test.js", "allow"],
  ["test-writer", "frontend/src/App.tsx", "deny"],
  ["test-writer", "docs/specs/x.md", "deny"],
  ["test-writer", "package.json", "deny"],
  ["implementer", "frontend/src/App.tsx", "allow"],
  ["implementer", ".github/workflows/check.yml", "allow"],
  ["implementer", "frontend/src/App.test.tsx", "deny"],
  ["implementer", "backend/test-int/x.js", "deny"],
  ["implementer", "test-support/clean-env.cjs", "deny"],
  ["implementer", "playwright/fixtures.ts", "deny"],
  ["implementer", "docs/specs/x.md", "deny"],
  // Paths are made relative to the project and normalized first.
  ["implementer", "frontend/../harness/x.test.js", "deny"],
  ["test-writer", "frontend/../frontend/src/App.tsx", "deny"],
  ["test-writer", path.join(repoRoot, "harness", "x.test.js"), "allow"],
  ["implementer", path.join(repoRoot, "docs", "specs", "x.md"), "deny"],
  ["implementer", "/etc/passwd", "deny"],
  ["test-writer", "../outside.test.js", "deny"],
  // The main session and other agents are not limited by this hook.
  [null, "docs/specs/x.md", "allow"],
  ["Explore", "frontend/src/App.test.tsx", "allow"],
  ["general-purpose", "docs/specs/x.md", "allow"],
];

function expectDecision(result, want, label) {
  if (want === "allow") {
    assert.equal(
      result.status,
      0,
      `${label} should be allowed: ${result.stderr}`,
    );
  } else {
    assert.equal(result.status, 2, `${label} should be denied`);
    assert.match(result.stderr, /^agent-scope: /m, label);
  }
}

describe("guardrails", () => {
  describe("agent-scope", () => {
    for (const [agent, file, want] of CASES) {
      it(`AC-5: ${agent ?? "main session"} editing ${file} → ${want}`, () => {
        expectDecision(runHook("agent-scope", edit(file, agent)), want, file);
      });
    }

    for (const tool of ["Write", "MultiEdit"]) {
      it(`AC-5: ${tool} is checked like Edit`, () => {
        const r = runHook(
          "agent-scope",
          edit("docs/specs/x.md", "implementer", tool),
        );
        expectDecision(r, "deny", tool);
      });
    }

    it("AC-5: NotebookEdit is checked through notebook_path", () => {
      const deny = toolCall(
        "NotebookEdit",
        { notebook_path: "docs/specs/x.ipynb" },
        { agent_type: "test-writer" },
      );
      expectDecision(runHook("agent-scope", deny), "deny", "notebook");
      const allow = toolCall(
        "NotebookEdit",
        { notebook_path: "harness/x.test.ipynb" },
        { agent_type: "test-writer" },
      );
      expectDecision(runHook("agent-scope", allow), "allow", "notebook");
    });

    it("AC-5: the deny message names the agent, the rule and the path", () => {
      const r = runHook(
        "agent-scope",
        edit("frontend/src/App.test.tsx", "implementer"),
      );
      assert.equal(r.status, 2);
      assert.match(
        r.stderr,
        /implementer may not edit tests, fixtures or specs/,
      );
      assert.match(r.stderr, /frontend\/src\/App\.test\.tsx/);
    });

    it("AC-5: a project agent with no file path is denied", () => {
      const r = runHook(
        "agent-scope",
        toolCall("Edit", {}, { agent_type: "implementer" }),
      );
      expectDecision(r, "deny", "no path");
    });

    it("AC-5: unreadable input fails closed", () => {
      const r = runHook("agent-scope", "{not json");
      assert.equal(r.status, 2);
      assert.match(
        r.stderr,
        /agent-scope: internal error, blocking \(fail closed\)/,
      );
    });
  });
});
