const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { repoRoot } = require("./helpers");
const { runHook } = require("./hook-run");

// Probe files live inside the packages so tsc and ESLint see them; each test
// removes its probe. They are not gitignored, because Prettier skips ignored files.
const FRONTEND_PROBE = "frontend/src/__after_edit_probe__.tsx";
const BACKEND_PROBE = "backend/__after_edit_probe__.js";

function edited(relPath, tool_name = "Write") {
  const file_path = path.isAbsolute(relPath)
    ? relPath
    : path.join(repoRoot, relPath);
  return {
    hook_event_name: "PostToolUse",
    session_id: "test",
    cwd: repoRoot,
    tool_name,
    tool_input: { file_path },
    tool_response: { filePath: file_path, success: true },
  };
}

function write(relPath, content) {
  fs.writeFileSync(path.join(repoRoot, relPath), content);
}

describe("hooks", () => {
  afterEach(() => {
    for (const probe of [FRONTEND_PROBE, BACKEND_PROBE]) {
      fs.rmSync(path.join(repoRoot, probe), { force: true });
    }
  });

  it("AC-7: after-edit formats a frontend file and reports its type error as file:line:col TS code", () => {
    write(FRONTEND_PROBE, 'export   const probe:number="not a number"\n');
    const { status, stderr } = runHook("after-edit", edited(FRONTEND_PROBE));
    assert.equal(
      fs.readFileSync(path.join(repoRoot, FRONTEND_PROBE), "utf8"),
      'export const probe: number = "not a number";\n',
      "file was not formatted",
    );
    assert.equal(status, 2, stderr);
    assert.match(
      stderr,
      /^after-edit: frontend\/src\/__after_edit_probe__\.tsx/,
    );
    assert.match(
      stderr,
      /frontend\/src\/__after_edit_probe__\.tsx:1:\d+ TS2322 /,
    );
  });

  it("AC-7: after-edit is silent for a clean file", () => {
    write(FRONTEND_PROBE, "export const probe = 1;\n");
    const { status, stdout, stderr } = runHook(
      "after-edit",
      edited(FRONTEND_PROBE, "Edit"),
    );
    assert.equal(status, 0, stderr);
    assert.equal(stdout, "");
    assert.equal(stderr, "");
  });

  it("AC-7: after-edit reports a backend lint error as file:line:col rule-id", () => {
    write(BACKEND_PROBE, "const unused = 1;\n");
    const { status, stderr } = runHook("after-edit", edited(BACKEND_PROBE));
    assert.equal(status, 2, stderr);
    assert.match(
      stderr,
      /backend\/__after_edit_probe__\.js:1:7 no-unused-vars /,
    );
  });

  it("AC-7: after-edit does nothing for a file outside the repo", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "after-edit-"));
    const outside = path.join(dir, "x.ts");
    fs.writeFileSync(outside, "const   x:number='a'\n");
    try {
      const { status, stdout, stderr } = runHook("after-edit", edited(outside));
      assert.equal(status, 0, stderr);
      assert.equal(stdout + stderr, "");
      assert.equal(fs.readFileSync(outside, "utf8"), "const   x:number='a'\n");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
