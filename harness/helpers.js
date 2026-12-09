// Shared helpers for harness tests: tests that check the harness config itself.
const fs = require("node:fs");
const path = require("node:path");
const YAML = require("yaml");

const repoRoot = path.resolve(__dirname, "..");

function readText(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

function readJson(relPath) {
  return JSON.parse(readText(relPath));
}

function readYaml(relPath) {
  return YAML.parse(readText(relPath));
}

function workflowFiles() {
  const dir = path.join(repoRoot, ".github", "workflows");
  return fs
    .readdirSync(dir)
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => `.github/workflows/${name}`);
}

/** Every `uses: actions/setup-node` step across all jobs of a workflow. */
function setupNodeSteps(workflow) {
  return Object.values(workflow.jobs ?? {})
    .flatMap((job) => job.steps ?? [])
    .filter((step) => /^actions\/setup-node@/.test(step.uses ?? ""));
}

module.exports = {
  repoRoot,
  readText,
  readJson,
  readYaml,
  workflowFiles,
  setupNodeSteps,
};
