const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  repoRoot,
  readText,
  readJson,
  readYaml,
  exists,
  frontmatter,
  h2Headings,
  section,
  table,
  relativeLinks,
  workspaces,
} = require("./helpers");

const ROOT_SECTIONS = [
  "Product",
  "Status",
  "Commands",
  "Architecture",
  "Dependency rules",
  "Conventions",
  "Definition of done",
  "Boundaries",
  "Limits",
];
const PACKAGE_SECTIONS = ["Commands", "Map", "Gotchas", "Specs"];
const ALLOWED_COPILOT_COMMANDS = new Set(["check", "build"]);

/** Every AGENTS.md: root plus one per workspace. */
function agentsFiles() {
  return ["AGENTS.md", ...workspaces().map((ws) => `${ws}/AGENTS.md`)].filter(
    exists,
  );
}

/** Copilot pointer files: instructions, skills and prompts under .github/. */
function copilotFiles() {
  const found = [];
  const walk = (rel) => {
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) return;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith(".md")) found.push(child);
    }
  };
  for (const dir of ["instructions", "skills", "prompts"])
    walk(`.github/${dir}`);
  return found;
}

/** Every heading in `required` appears in `headings`, in the same order. */
function assertInOrder(file, headings, required) {
  let from = 0;
  for (const name of required) {
    const at = headings.indexOf(name, from);
    assert.ok(
      at !== -1,
      `${file}: missing "## ${name}" (or out of order); has: ${headings.join(", ")}`,
    );
    from = at + 1;
  }
}

/** `npm run <script>` mentions, with the --workspace target if any. */
function npmRunCommands(markdown) {
  return [
    ...markdown.matchAll(
      /npm run ([\w:.-]+)(?:\s+(?:--workspace(?:=|\s+)|-w\s+)([\w./-]+))?/g,
    ),
  ].map((m) => ({ script: m[1], workspace: m[2] }));
}

describe("project-memory", () => {
  it("AC-1: root AGENTS.md has the required sections in order", () => {
    assertInOrder(
      "AGENTS.md",
      h2Headings(readText("AGENTS.md")),
      ROOT_SECTIONS,
    );
  });

  it("AC-2: CLAUDE.md only imports AGENTS.md", () => {
    assert.equal(readText("CLAUDE.md").trim(), "@AGENTS.md");
  });

  it("AC-3: every workspace has an AGENTS.md with Commands, Map, Gotchas, Specs", () => {
    for (const ws of workspaces()) {
      const file = `${ws}/AGENTS.md`;
      assert.ok(exists(file), `${file} is missing`);
      assertInOrder(file, h2Headings(readText(file)), PACKAGE_SECTIONS);
    }
  });

  it("AC-4: every `npm run <script>` named in an AGENTS.md exists", () => {
    for (const file of agentsFiles()) {
      const dir = path.dirname(file);
      for (const { script, workspace } of npmRunCommands(readText(file))) {
        const pkgDir = workspace ?? dir;
        const scripts =
          readJson(path.join(pkgDir, "package.json")).scripts ?? {};
        assert.ok(
          script in scripts,
          `${file}: "npm run ${script}" but ${pkgDir}/package.json has no "${script}" script`,
        );
      }
    }
  });

  it("AC-5: relative links in AGENTS.md and Copilot files resolve", () => {
    for (const file of [...agentsFiles(), ...copilotFiles()]) {
      for (const href of relativeLinks(readText(file))) {
        const target = path.join(path.dirname(file), href);
        assert.ok(
          exists(target),
          `${file}: link "${href}" -> ${target} is missing`,
        );
      }
    }
  });

  it("AC-6: the Limits table names existing files and matches check.yml", () => {
    const body = section(readText("AGENTS.md"), "Limits");
    assert.ok(body, 'AGENTS.md has no "## Limits" section');
    const rows = table(body);
    assert.ok(rows.length > 0, "Limits table is empty");
    for (const row of rows) {
      const files = [...(row["Where set"] ?? "").matchAll(/`([^`]+)`/g)].map(
        (m) => m[1],
      );
      assert.ok(files.length > 0, `Limits row "${row.Limit}" names no file`);
      for (const file of files) {
        assert.ok(
          exists(file),
          `Limits row "${row.Limit}": ${file} is missing`,
        );
      }
    }
    const ciRow = rows.find((row) => row["Where set"].includes("check.yml"));
    assert.ok(ciRow, "Limits table has no row for .github/workflows/check.yml");
    const timeout = readYaml(".github/workflows/check.yml").jobs.check[
      "timeout-minutes"
    ];
    assert.equal(
      Number(/\d+/.exec(ciRow.Value)?.[0]),
      timeout,
      `Limits says "${ciRow.Value}" but check.yml timeout-minutes is ${timeout}`,
    );
  });

  it("AC-7: Copilot files point to AGENTS.md and name only npm run check/build", () => {
    const files = copilotFiles();
    assert.ok(files.length > 0, "no Copilot files found");
    for (const file of files) {
      const markdown = readText(file);
      assert.ok(
        relativeLinks(markdown).some((href) => href.endsWith("AGENTS.md")),
        `${file}: no link to an AGENTS.md`,
      );
      for (const forbidden of [
        /\bnpx\b/,
        /\bnode --(check|test)\b/,
        /\bnpm (test|t)\b/,
      ]) {
        assert.doesNotMatch(markdown, forbidden, `${file}: names ${forbidden}`);
      }
      for (const { script } of npmRunCommands(markdown)) {
        assert.ok(
          ALLOWED_COPILOT_COMMANDS.has(script),
          `${file}: names "npm run ${script}"; only check/build are allowed`,
        );
      }
      if (file.startsWith(".github/instructions/")) {
        assert.ok(
          frontmatter(markdown).applyTo,
          `${file}: lost its applyTo frontmatter`,
        );
      }
    }
  });
});
