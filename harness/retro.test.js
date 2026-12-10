const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { cleanEnv } = require("../test-support/clean-env.cjs");
const {
  readText,
  readJson,
  readYaml,
  exists,
  h2Headings,
  section,
  table,
} = require("./helpers");

const WORKFLOW = ".github/workflows/retro.yml";

function workflow() {
  assert.ok(exists(WORKFLOW), `${WORKFLOW} is missing`);
  return readYaml(WORKFLOW);
}

function job() {
  const jobs = Object.values(workflow().jobs ?? {});
  assert.equal(jobs.length, 1, "retro.yml must have exactly one job");
  return jobs[0];
}

describe("learning-loop", () => {
  it("AC-9: the retro workflow runs monthly with least permissions and no AI model", () => {
    const wf = workflow();
    const on = wf.on ?? wf[true];
    assert.deepEqual(Object.keys(on).sort(), ["schedule", "workflow_dispatch"]);
    assert.deepEqual(on.schedule, [{ cron: "17 6 1 * *" }]);
    const j = job();
    assert.deepEqual(j.permissions ?? wf.permissions, {
      contents: "read",
      issues: "write",
      "pull-requests": "read",
      actions: "read",
    });
    assert.equal(j["timeout-minutes"], 10);

    const text = readText(WORKFLOW);
    assert.doesNotMatch(text, /anthropics\//, "no AI model in the retro job");
    for (const m of text.matchAll(/secrets\.([A-Za-z_]+)/g)) {
      assert.equal(m[1], "GITHUB_TOKEN", `unexpected secret ${m[1]}`);
    }
    const steps = j.steps ?? [];
    for (const step of steps) {
      if (step.run) {
        assert.doesNotMatch(step.run, /\$\{\{\s*github\.event/, step.name);
      }
    }
    const runs = steps.map((s) => s.run ?? "").join("\n");
    assert.match(runs, /node scripts\/retro-collect\.mjs/);
    const open = steps.find((s) => /gh issue create/.test(s.run ?? ""));
    assert.ok(open, "no step runs gh issue create");
    assert.match(String(open.env?.TITLE ?? ""), /^Retro: /);
    const lookup = open.run.search(/select\(\.title == env\.TITLE\)/);
    assert.ok(
      lookup !== -1 && lookup < open.run.indexOf("gh issue create"),
      "the existing-issue check must come before gh issue create",
    );
  });

  it("AC-9: the issue step opens one issue, and none when the title exists", () => {
    const open = job().steps.find((s) => /gh issue create/.test(s.run ?? ""));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "retro-issue-"));
    try {
      const bin = path.join(tmp, "bin");
      fs.mkdirSync(bin);
      const log = path.join(tmp, "gh.log");
      // Fake gh: `gh api` prints EXISTING (the --jq result); every call is logged.
      fs.writeFileSync(
        path.join(bin, "gh"),
        `#!/bin/sh\nprintf '%s\\n' "$*" >> "${log}"\n` +
          `if [ "$1" = api ]; then printf '%s' "$EXISTING"; fi\n`,
        { mode: 0o755 },
      );
      const runStep = (existing) => {
        fs.writeFileSync(log, "");
        fs.writeFileSync(path.join(tmp, "retro.md"), "table\n");
        const r = spawnSync("bash", ["-e", "-c", open.run], {
          cwd: tmp,
          encoding: "utf8",
          env: {
            ...cleanEnv(),
            PATH: `${bin}:/usr/bin:/bin`,
            TITLE: "Retro: 2026-11",
            GITHUB_REPOSITORY: "o/r",
            EXISTING: existing,
          },
        });
        assert.equal(r.status, 0, r.stderr);
        return fs.readFileSync(log, "utf8").split("\n").filter(Boolean);
      };

      const created = runStep("").filter((l) => l.startsWith("issue create"));
      assert.equal(created.length, 1, "one issue when none exists");
      assert.match(created[0], /--title Retro: 2026-11/);
      assert.match(created[0], /--body-file retro\.md/);
      assert.match(
        fs.readFileSync(path.join(tmp, "retro.md"), "utf8"),
        /`retro` skill/,
      );

      const again = runStep("42").filter((l) => l.startsWith("issue create"));
      assert.equal(again.length, 0, "no second issue for the same month");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("AC-11: docs/retros has a lessons log and a template", () => {
    const readme = readText("docs/retros/README.md");
    const log = section(readme, "Lessons log");
    assert.ok(log !== null, "README.md has no ## Lessons log");
    const header = log
      .split("\n")
      .find((l) => /^\s*\|/.test(l))
      ?.split("|")
      .map((c) => c.trim())
      .filter(Boolean);
    assert.deepEqual(header, ["Date", "Lesson", "Encoded in", "Link"]);

    const template = readText("docs/retros/_template.md");
    assert.deepEqual(h2Headings(template), [
      "Window",
      "Data",
      "Steered by hand",
      "Root causes",
      "Changes",
      "Lessons",
    ]);
  });

  it("AC-12: AGENTS.md documents the learning loop", () => {
    const md = readText("AGENTS.md");
    const loop = section(md, "Learning loop") ?? "";
    for (const want of [
      /\.github\/workflows\/retro\.yml/,
      /npm run retro:collect/,
      /`retro`/,
      /lessons log/i,
      /docs\/retros\/README\.md/,
    ]) {
      assert.match(loop, want, `Learning loop must name ${want.source}`);
    }
    assert.doesNotMatch(loop, /planned/i);
    assert.match(section(md, "Skills") ?? "", /\| `retro`/);
    assert.match(section(md, "Commands") ?? "", /npm run retro:collect/);
    assert.match(section(md, "Architecture") ?? "", /docs\/retros\//);
    assert.doesNotMatch(md, /Layer 11/);

    const row = table(section(md, "Limits") ?? "").find((r) =>
      /Retro job timeout/.test(r.Limit ?? ""),
    );
    assert.ok(row, "Limits has no Retro job timeout row");
    assert.equal(row.Value, `${job()["timeout-minutes"]} min`);
    assert.match(row["Where set"], /\.github\/workflows\/retro\.yml/);

    const scripts = readJson("package.json").scripts ?? {};
    assert.equal(scripts["retro:collect"], "node scripts/retro-collect.mjs");
  });
});
