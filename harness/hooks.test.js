const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const {
  repoRoot,
  readText,
  readJson,
  exists,
  frontmatter,
  section,
  table,
} = require("./helpers");
const { HOOKS_DIR, toolCall } = require("./hook-run");
const { cleanEnv } = require("../test-support/clean-env.cjs");

const SETTINGS = ".claude/settings.json";
const UNLOCK = "mv .claude/settings.json .claude/settings.json.off";

// The Wiring table in docs/specs/hooks.md, plus agent-scope from
// docs/specs/guardrails.md (hooks AC-1 amended to five hooks).
const WIRING = [
  {
    event: "PreToolUse",
    matcher: [
      "Read",
      "Edit",
      "MultiEdit",
      "Write",
      "NotebookEdit",
      "Grep",
      "Bash",
    ],
    hook: "secrets-guard",
    timeout: 10,
  },
  { event: "PreToolUse", matcher: ["Bash"], hook: "merge-guard", timeout: 10 },
  {
    event: "PreToolUse",
    matcher: ["Edit", "MultiEdit", "Write", "NotebookEdit"],
    hook: "agent-scope",
    timeout: 10,
  },
  {
    event: "PostToolUse",
    matcher: ["Edit", "MultiEdit", "Write"],
    hook: "after-edit",
    timeout: 120,
  },
  { event: "Stop", matcher: null, hook: "stop-check", timeout: 300 },
];

/** Every registered command hook as {event, matcher[], command, timeout}. */
function registered() {
  const hooks = readJson(SETTINGS).hooks ?? {};
  return Object.entries(hooks).flatMap(([event, groups]) =>
    groups.flatMap((group) =>
      (group.hooks ?? []).map((h) => ({
        event,
        matcher: group.matcher ? group.matcher.split("|").sort() : null,
        command: h.command,
        type: h.type,
        timeout: h.timeout,
      })),
    ),
  );
}

function launch(hook, input, env) {
  return spawnSync("/bin/sh", [path.join(HOOKS_DIR, "run.sh"), hook], {
    cwd: repoRoot,
    input: JSON.stringify(input),
    encoding: "utf8",
    env,
    timeout: 60_000,
  });
}

describe("hooks", () => {
  it("AC-1: settings.json registers exactly the five hooks through the launcher", () => {
    assert.ok(exists(SETTINGS), `${SETTINGS} is missing`);
    const actual = registered();
    assert.equal(actual.length, WIRING.length, "number of registered hooks");
    for (const want of WIRING) {
      const got = actual.find((h) =>
        h.command?.includes(`run.sh ${want.hook}`),
      );
      assert.ok(got, `${want.hook} is not registered`);
      assert.equal(got.type, "command");
      assert.equal(got.event, want.event, `${want.hook} event`);
      assert.deepEqual(
        got.matcher,
        want.matcher && [...want.matcher].sort(),
        `${want.hook} matcher`,
      );
      assert.equal(got.timeout, want.timeout, `${want.hook} timeout`);
      assert.equal(
        got.command,
        `"$CLAUDE_PROJECT_DIR"/.claude/hooks/run.sh ${want.hook}`,
      );
    }
  });

  describe("launcher", () => {
    let tmp;
    let fakeNvm;
    let emptyBin;

    before(() => {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hooks-launcher-"));
      emptyBin = path.join(tmp, "bin");
      fs.mkdirSync(emptyBin);
      // A fake nvm whose `nvm use` puts a dir holding this node on PATH.
      fakeNvm = path.join(tmp, "nvm");
      const nodeDir = path.join(fakeNvm, "node-bin");
      fs.mkdirSync(nodeDir, { recursive: true });
      fs.symlinkSync(process.execPath, path.join(nodeDir, "node"));
      fs.writeFileSync(
        path.join(fakeNvm, "nvm.sh"),
        `nvm() { PATH="${nodeDir}:$PATH"; export PATH; }\n`,
      );
    });
    after(() => fs.rmSync(tmp, { recursive: true, force: true }));

    const bare = (extra = {}) => ({
      HOME: tmp,
      PATH: emptyBin,
      HOOKS_NO_FALLBACK: "1",
      CLAUDE_PROJECT_DIR: repoRoot,
      ...extra,
    });

    it("AC-9: the launcher finds node through nvm when PATH has none", () => {
      const r = launch(
        "secrets-guard",
        toolCall("Read", { file_path: "backend/.env" }),
        bare({ NVM_DIR: fakeNvm }),
      );
      assert.equal(r.status, 2, r.stderr);
      assert.doesNotMatch(r.stderr, /no Node 22\+ found/, "node was not found");
      assert.match(
        r.stderr,
        /^secrets-guard: backend\/\.env is a secrets file/,
        "the guard itself ran",
      );
    });

    it("AC-9: with no node, the guards fail closed and name the unlock command", () => {
      // agent-scope (docs/specs/guardrails.md) is a guard too.
      for (const hook of ["secrets-guard", "merge-guard", "agent-scope"]) {
        const r = launch(hook, toolCall("Bash", { command: "ls" }), bare());
        assert.equal(r.status, 2, `${hook}: ${r.stderr}`);
        assert.match(
          r.stderr,
          new RegExp(`^${hook}: blocked: no Node 22\\+ found`),
        );
        assert.ok(r.stderr.includes(UNLOCK), `${hook} must name: ${UNLOCK}`);
      }
    });

    it("AC-9: with no node, after-edit and stop-check allow with a warning", () => {
      for (const hook of ["after-edit", "stop-check"]) {
        const r = launch(hook, { hook_event_name: "Stop" }, bare());
        assert.equal(r.status, 0, `${hook}: ${r.stderr}`);
        assert.match(
          r.stderr,
          new RegExp(`^${hook}: skipped: no Node 22\\+ found`),
        );
      }
    });

    it("AC-9: the launcher runs with the inherited environment too", () => {
      const r = launch(
        "merge-guard",
        toolCall("Bash", { command: "gh pr merge 1" }),
        { ...cleanEnv(), CLAUDE_PROJECT_DIR: repoRoot },
      );
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, /^merge-guard: merging is for a human/);
    });
  });

  it("AC-10: AGENTS.md documents the hooks, the unlock command and the limits", () => {
    const agentsMd = readText("AGENTS.md");
    const hooks = section(agentsMd, "Hooks") ?? "";
    for (const name of [
      "secrets-guard",
      "merge-guard",
      "after-edit",
      "stop-check",
    ]) {
      assert.match(
        hooks,
        new RegExp(`\`${name}\``),
        `Hooks must name \`${name}\``,
      );
    }
    assert.ok(hooks.includes(UNLOCK), "Hooks must give the unlock command");
    assert.match(hooks, /not a security boundary/i);
    assert.doesNotMatch(hooks, /planned/i, "Hooks still says planned");

    const rows = table(section(agentsMd, "Limits") ?? "");
    const stop = rows.find((r) => /stop-check/i.test(r.Limit ?? ""));
    assert.ok(stop, "Limits has no stop-check row");
    assert.equal(stop.Value, "1 block per stop");
    assert.match(stop["Where set"], /\.claude\/hooks\/stop-check\.cjs/);

    for (const want of WIRING) {
      const row = rows.find(
        (r) =>
          r.Limit?.includes(`\`${want.hook}\``) && /timeout/i.test(r.Limit),
      );
      assert.ok(row, `Limits has no ${want.hook} timeout row`);
      assert.equal(row.Value, `${want.timeout} s`, `${want.hook} timeout`);
      assert.match(row["Where set"], /\.claude\/settings\.json/);
    }
  });

  it("AC-12: skills is implemented with AC-8 recorded", () => {
    const text = readText("docs/specs/skills.md");
    assert.equal(frontmatter(text).status, "implemented");
    const row = table(section(text, "Results") ?? "").find((r) =>
      /AC-8/.test(r.AC ?? ""),
    );
    assert.ok(row, "skills Results has no AC-8 row");
    assert.match(row.Result, /✅/);
  });
});

describe("guardrails", () => {
  it("AC-6: settings.json registers agent-scope as the fifth hook", () => {
    const actual = registered();
    assert.equal(actual.length, 5, "number of registered hooks");
    const scope = actual.find((h) => h.command?.includes("run.sh agent-scope"));
    assert.ok(scope, "agent-scope is not registered");
    assert.equal(scope.event, "PreToolUse");
    assert.deepEqual(scope.matcher, [
      "Edit",
      "MultiEdit",
      "NotebookEdit",
      "Write",
    ]);
    assert.equal(scope.timeout, 10);
    assert.equal(
      scope.command,
      '"$CLAUDE_PROJECT_DIR"/.claude/hooks/run.sh agent-scope',
    );
  });
});
